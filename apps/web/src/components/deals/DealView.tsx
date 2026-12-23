'use client';

import { DealChat } from '@/components/chat/DealChat';
import { isMyTurn, turnKey } from '@/lib/deals/status';
import type { BookingView } from '@yoyo/shared';
import { useLocale, useNow, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { Button } from '@/components/ui/Button';
import { formatMoment, formatPeriod } from '@/lib/deals/dates';
import { addDays, todayIn } from '@/lib/listings/calendar';
import { useDeal, useDealHistory, useRefreshAfterDeal } from '@/lib/deals/queries';
import { useErrorText } from '@/lib/forms/error-text';
import { ApiError } from '@/lib/session/api-error';
import { ContractCard } from './ContractCard';
import { DealActions } from './DealActions';
import { DealPhotos } from './DealPhotos';
import { DealStatusBadge } from './DealStatusBadge';
import { DealSummary } from './DealSummary';
import { DealTimeline } from './DealTimeline';
import { DealReviewsPanel } from '@/components/reviews/DealReviewsPanel';
import { PageHeader } from '@/components/ui/PageHeader';
import { DealClosing } from './DealClosing';
import { Sheet } from '@/components/ui/Sheet';

/** Answers that mean "the deal moved on while you were looking": read it again and say so. */
const MOVED = new Set(['DEADLINE_PASSED', 'ACTION_NOT_ALLOWED', 'INVALID_STATUS', 'IDEMPOTENCY_KEY_REUSED']);

/** The item's cover; during a move from "My deals" it glides from the card into place (motion.css). */
export function DealCover({
  booking,
  size,
}: {
  booking: Pick<BookingView, 'id' | 'listing'>;
  size: 'card' | 'page';
}) {
  return (
    <div
      data-deal-cover={booking.id}
      style={
        { '--vt-name': `deal-cover-${booking.id.replace(/[^A-Za-z0-9_-]/g, '')}` } as React.CSSProperties
      }
      className={`border-ink/15 bg-mist rounded-media shrink-0 overflow-hidden border ${size === 'page' ? 'size-24 sm:size-28' : 'size-20'}`}
    >
      {booking.listing.coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage
        <img
          src={booking.listing.coverUrl}
          alt=""
          width={160}
          height={120}
          className="size-full object-cover"
        />
      ) : (
        <span
          aria-hidden="true"
          className="bg-mist text-ink grid size-full place-items-center text-2xl font-black"
        >
          {Array.from(booking.listing.title)[0]?.toLocaleUpperCase() ?? 'Y'}
        </span>
      )}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Sheet className="flex flex-col gap-2">
      <h2 className="type-label text-ink/70">{title}</h2>
      {children}
    </Sheet>
  );
}

/**
 * The deal page (spec §4.4, route /bookings/:id): who, what, when, where the deal is and what comes
 * next, the buttons this side may press, the contract, the money and the item's photos. The other
 * side may act at any time: the page reads the deal again on focus and when a deadline runs out, and
 * a step refused because the deal moved on reads it again and says so.
 */
export function DealView({ id }: { id: string }) {
  const t = useTranslations('deal');
  const ts = useTranslations('dealStatus');
  const locale = useLocale();
  const errorText = useErrorText();
  const deal = useDeal(id);
  const history = useDealHistory(id);
  const refresh = useRefreshAfterDeal();
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const lastStatus = useRef<string | null>(null);
  const now = useNow({ updateInterval: 60_000 });

  const status = deal.data?.status;
  useEffect(() => {
    if (!status) return;
    if (lastStatus.current && lastStatus.current !== status)
      setAnnounce(t('changed', { status: ts(status) }));
    lastStatus.current = status;
  }, [status, t, ts]);

  const reload = useCallback(() => {
    void refresh();
  }, [refresh]);

  const onError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && MOVED.has(error.code)) {
        setNotice(t('moved'));
        void refresh();
      } else setNotice(errorText(error));
    },
    [errorText, refresh, t],
  );

  if (deal.isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <span className="sr-only">{t('loading')}</span>
        <div aria-hidden="true" className="flex items-center gap-5">
          <div className="bg-ink/10 rounded-media size-24 animate-pulse sm:size-28" />
          <div className="bg-ink/10 rounded-pill h-10 w-2/3 animate-pulse" />
        </div>
        <div aria-hidden="true" className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="rounded-media border-ink/20 bg-surface h-[32rem] animate-pulse border" />
          <div className="rounded-media border-ink/20 bg-surface h-72 animate-pulse border" />
        </div>
      </div>
    );
  }

  if (deal.isError) {
    const missing = deal.error instanceof ApiError && deal.error.code === 'NOT_FOUND';
    return missing ? (
      <section role="alert" className="flex flex-col items-center gap-4 px-6 py-14 text-center">
        <h1 className="type-title [overflow-wrap:anywhere] hyphens-auto">{t('notFound')}</h1>
        <p className="max-w-lead">{t('notFoundBody')}</p>
        <Button href="/bookings">{t('back')}</Button>
      </section>
    ) : (
      <div
        role="alert"
        className="sheet border-ink/15 rounded-media flex flex-col items-start gap-3 border p-5 sm:p-6"
      >
        <p className="font-bold">{t('loadFailed')}</p>
        <p>{errorText(deal.error)}</p>
        <Button variant="ghost" onClick={() => void deal.refetch()}>
          {t('retry')}
        </Button>
      </div>
    );
  }

  const booking = deal.data;
  const title = t('title', { item: booking.listing.title });
  const parties =
    booking.viewerRole === 'RENTER'
      ? t('youRent', { name: booking.owner.name })
      : booking.viewerRole === 'OWNER'
        ? t('youLend', { name: booking.renter.name })
        : t('adminView', { renter: booking.renter.name, owner: booking.owner.name });
  const myTurn = isMyTurn(booking, now);
  const turn = t(turnKey(booking, now));
  const canAct = booking.actions.some((a) => a !== 'RESOLVE');
  const closed = ['COMPLETED', 'DECLINED', 'EXPIRED', 'CANCELLED'].includes(booking.status);
  const completed = booking.status === 'COMPLETED';
  // Yoyo reminds both sides the day before the handover and the day before the last day (the API's
  // RemindersService); the page says so while that day is still ahead, so nobody has to keep it in mind.
  const today = todayIn(booking.timeZone, now);
  const reminder =
    booking.viewerRole === 'ADMIN'
      ? null
      : booking.status === 'PAID' && today < addDays(booking.period.start, -1)
        ? t('remindHandover')
        : booking.status === 'ACTIVE' && today < addDays(booking.period.end, -1)
          ? t('remindReturn')
          : null;

  return (
    <div className="stack-page" data-deal={booking.id} data-deal-status={booking.status}>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
      <PageHeader
        title={title}
        crumbs={
          <TransitionLink
            href="/bookings"
            className="rounded-pill ease-yoyo -ml-2 inline-flex min-h-11 items-center gap-2 self-start px-2 text-sm font-bold transition-transform duration-150 hover:-translate-x-0.5 sm:min-h-10"
          >
            <span aria-hidden="true">←</span> {t('back')}
          </TransitionLink>
        }
        media={<DealCover booking={booking} size="page" />}
        meta={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-base">
            <DealStatusBadge status={booking.status} />
            {!closed && (
              <span
                data-turn={myTurn ? 'mine' : 'theirs'}
                className={`rounded-pill inline-flex min-h-7 items-center border px-3 text-sm font-bold ${myTurn ? 'bg-accent text-accent-fg border-accent' : 'border-ink/40'}`}
              >
                {turn}
              </span>
            )}
            <span>{parties}</span>
            <span className="font-bold">
              {t('period', {
                period: formatPeriod(booking.period.start, booking.period.end, locale),
                days: booking.quote.days,
              })}
            </span>
          </div>
        }
      />

      <div className="layout-split">
        <div className="stack-sheets min-w-0">
          {/* A completed deal's one step left is the review: it comes first, the history after it. */}
          {completed && booking.viewerRole !== 'ADMIN' && (
            <DealReviewsPanel
              bookingId={booking.id}
              otherName={booking.viewerRole === 'RENTER' ? booking.owner.name : booking.renter.name}
            />
          )}
          <DealTimeline booking={booking} history={history.data ?? []} onDeadline={reload} />
          <DealChat booking={booking} />
          {/* The renter's note to the request is their first line in the chat above (the API writes it there). */}
          {booking.declineReason && (
            <Panel title={t('declined')}>
              <p className="[overflow-wrap:anywhere] whitespace-pre-line">{booking.declineReason}</p>
            </Panel>
          )}
          {booking.cancellation && (
            <Panel title={t('cancelled', { by: t(`by.${booking.cancellation.by}`) })}>
              {booking.cancellation.reason && (
                <p className="[overflow-wrap:anywhere] whitespace-pre-line">{booking.cancellation.reason}</p>
              )}
              <p className="text-sm">{formatMoment(booking.cancellation.at, locale, booking.timeZone)}</p>
            </Panel>
          )}
          {booking.damage && (
            <Panel title={t('damage.title')}>
              <p className="[overflow-wrap:anywhere] whitespace-pre-line">{booking.damage.description}</p>
            </Panel>
          )}
          {booking.dispute && (
            <Sheet tone="danger" className="flex flex-col gap-2" data-dispute="">
              <h2 className="type-label">
                {t('dispute.title')} · {t(`dispute.reason.${booking.dispute.reason}`)}
              </h2>
              {booking.dispute.note && (
                <p className="[overflow-wrap:anywhere] whitespace-pre-line">{booking.dispute.note}</p>
              )}
              {booking.dispute.resolution ? (
                <div className="flex flex-col gap-1">
                  <p className="font-bold" data-resolution={booking.dispute.resolution.decision}>
                    {t(`dispute.decision.${booking.dispute.resolution.decision}`)}
                  </p>
                  <p className="[overflow-wrap:anywhere] whitespace-pre-line">
                    {booking.dispute.resolution.comment}
                  </p>
                </div>
              ) : (
                <p className="text-sm font-bold">{t('dispute.waiting')}</p>
              )}
            </Sheet>
          )}
          <DealPhotos booking={booking} />
        </div>

        {/* On a phone the step to take comes first, right under the header (audit 2026-11-14): the aside
            dissolves into the grid and its first panel moves to the top; the rest follows the timeline. */}
        <aside className="stack-sheets max-lg:contents lg:sticky lg:top-24">
          {/* The page's moment (DESIGN.md "Surfaces"): your turn is drawn as the moment; a completed deal gets its
              own, the deposit back and the review. */}
          {completed && booking.viewerRole !== 'ADMIN' ? (
            <DealClosing booking={booking} />
          ) : (
            <Sheet
              aria-labelledby="deal-turn"
              tone={myTurn && !closed ? 'night' : 'quiet'}
              className="flex flex-col gap-3 max-lg:order-first"
            >
              <h2 id="deal-turn" className="type-label">
                {closed ? t('closedTitle') : turn}
              </h2>
              {notice && (
                <p
                  role="alert"
                  className="rounded-media border-ink/15 flex items-start gap-2 border p-3 text-sm font-bold"
                >
                  <span
                    aria-hidden="true"
                    className="bg-ink text-canvas border-ink/15 mt-0.5 inline-block size-4 shrink-0 rounded-full border"
                  />
                  {notice}
                </p>
              )}
              {canAct ? (
                <DealActions
                  booking={booking}
                  onError={(error) => {
                    onError(error);
                  }}
                />
              ) : closed && booking.viewerRole === 'RENTER' && booking.status !== 'COMPLETED' ? (
                // A deal that did not happen is not a dead end for the renter: what happened, then the next item.
                <>
                  <p className="text-ink/80 leading-relaxed">
                    {t(
                      `closedNext.${booking.status === 'DECLINED' ? 'declined' : booking.status === 'EXPIRED' ? 'expired' : 'cancelled'}`,
                    )}
                  </p>
                  <Button href="/c" className="self-start">
                    {t('closedNext.find')}
                  </Button>
                </>
              ) : (
                <p className="text-sm">{t('nothingToDo')}</p>
              )}
              {reminder && <p className="text-ink/70 text-sm">{reminder}</p>}
            </Sheet>
          )}
          <ContractCard booking={booking} />
          <DealSummary booking={booking} />
        </aside>
      </div>
    </div>
  );
}
