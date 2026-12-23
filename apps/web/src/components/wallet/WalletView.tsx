'use client';

import { LEDGER_KINDS, WALLET_PAGE_SIZE, type LedgerKind, type WalletSummary } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { CountUp } from '@/components/motion/CountUp';
import { Reveal } from '@/components/motion/Reveal';
import { TransitionLink } from '@/components/motion/TransitionLink';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { formatMoment } from '@/lib/deals/dates';
import { useMoney } from '@/lib/deals/money';
import { useWallet, useWalletHistory } from '@/lib/deals/queries';
import { useErrorText } from '@/lib/forms/error-text';
import { MoneyDialog, type MoneyMode } from './MoneyDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Sheet } from '@/components/ui/Sheet';
import { PageHeader } from '@/components/ui/PageHeader';

type Tile = { key: 'available' | 'deposits' | 'incoming' | 'earned'; cents: number; hint?: string };

/** The four sums on sheets, the available one ringed; each counts up the first time it is seen. */
function BalanceTiles({ summary }: { summary: WalletSummary }) {
  const t = useTranslations('wallet');
  const money = useMoney();
  const tiles: Tile[] = [
    { key: 'available', cents: summary.balanceCents },
    { key: 'deposits', cents: summary.depositsCents, hint: t('depositsHint') },
    { key: 'incoming', cents: summary.incomingCents, hint: t('incomingHint') },
    { key: 'earned', cents: summary.earnedCents, hint: t('earnedHint') },
  ];
  return (
    <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile, index) => (
        <Reveal
          key={tile.key}
          index={index}
          // The money you can spend is the page's moment (DESIGN.md "Surfaces"): on the moment's flat ground.
          className={`rounded-media @container flex min-w-0 flex-col gap-2 p-5 ${tile.key === 'available' ? 'moment border-ink border' : 'sheet border-ink/15 border'}`}
        >
          <dt className="text-ink/70 text-sm font-semibold">{t(tile.key)}</dt>
          <dd
            // One line whatever the sum: it shrinks with its tile (three across on a laptop, one on a phone).
            className="font-display text-[clamp(1.5rem,14cqi,var(--text-display-m))] leading-[0.9] font-black whitespace-nowrap tabular-nums"
            data-tile={tile.key}
          >
            <CountUp value={tile.cents} format={money} />
          </dd>
          {tile.hint && <dd className="text-ink/80 max-w-[34ch] text-sm">{tile.hint}</dd>}
        </Reveal>
      ))}
    </dl>
  );
}

function History() {
  const t = useTranslations('wallet');
  const tk = useTranslations('ledgerKind');
  const locale = useLocale();
  const money = useMoney();
  const errorText = useErrorText();
  const [kind, setKind] = useState<LedgerKind | 'ALL'>(() => {
    if (typeof window === 'undefined') return 'ALL';
    const value = new URL(window.location.href).searchParams.get('kind');
    return (LEDGER_KINDS as readonly string[]).includes(value ?? '') ? (value as LedgerKind) : 'ALL';
  });
  const [page, setPage] = useState(1);
  const query = useWalletHistory(kind, page);
  const pages = Math.max(1, Math.ceil((query.data?.total ?? 0) / WALLET_PAGE_SIZE));

  function choose(next: LedgerKind | 'ALL') {
    setKind(next);
    setPage(1);
    const url = new URL(window.location.href);
    if (next === 'ALL') url.searchParams.delete('kind');
    else url.searchParams.set('kind', next);
    window.history.replaceState(window.history.state, '', url);
  }

  return (
    <section aria-labelledby="wallet-history" className="stack-section">
      <h2 id="wallet-history" className="type-section sm:text-center">
        {t('history')}
      </h2>
      <div
        role="group"
        aria-label={t('filters')}
        className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center-safe sm:px-0"
      >
        {(['ALL', ...LEDGER_KINDS] as const).map((k, index) => (
          <Chip
            key={k}
            pressed={kind === k}
            onPressedChange={() => choose(k)}
            tilt={index % 2 ? 'right' : 'left'}
            className="shrink-0"
          >
            {k === 'ALL' ? t('all') : tk(k)}
          </Chip>
        ))}
      </div>
      {query.isPending ? (
        <ul aria-busy="true" className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((k) => (
            <li key={k} aria-hidden="true" className="bg-ink/10 h-16 animate-pulse" />
          ))}
        </ul>
      ) : query.isError ? (
        <div
          role="alert"
          className="sheet border-ink/15 rounded-media flex flex-col items-start gap-3 border p-5 sm:p-6"
        >
          <p className="font-bold">{t('loadFailed')}</p>
          <p>{errorText(query.error)}</p>
          <Button variant="ghost" onClick={() => void query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : query.data.items.length === 0 ? (
        <EmptyState headingLevel={3} title={kind === 'ALL' ? t('emptyAll') : t('empty')} />
      ) : (
        <>
          <Sheet as="div" pad="none" className="overflow-hidden">
            <ul className="divide-ink/10 flex flex-col divide-y" data-ledger="">
              {query.data.items.map((item) => {
                const incoming = item.amountCents > 0;
                return (
                  <li
                    key={`${item.id}-${item.amountCents}`}
                    // On a phone the deal's link has the row's whole width under the kind and the amount.
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)_auto] max-sm:gap-x-3 max-sm:gap-y-0 sm:px-5"
                    data-ledger-kind={item.kind}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid size-9 shrink-0 place-items-center rounded-full border max-sm:row-span-2 ${incoming ? 'bg-ink border-ink text-canvas' : 'border-ink text-ink'}`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="size-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={incoming ? 'M12 19V5m0 14-6-6m6 6 6-6' : 'M12 5v14m0-14-6 6m6-6 6 6'} />
                      </svg>
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col max-sm:contents">
                      <span className="font-bold max-sm:col-start-2">{tk(item.kind)}</span>
                      <span className="flex flex-wrap gap-x-3 text-sm max-sm:contents">
                        <time dateTime={item.createdAt} className="max-sm:col-start-2 max-sm:text-sm">
                          {formatMoment(item.createdAt, locale, 'Europe/Riga')}
                        </time>
                        {item.bookingId && (
                          <TransitionLink
                            href={`/bookings/${item.bookingId}`}
                            className="font-bold [overflow-wrap:anywhere] underline underline-offset-2 max-sm:col-span-2 max-sm:col-start-2 max-sm:-mb-3 max-sm:min-w-11 max-sm:justify-self-start max-sm:py-3 max-sm:text-sm"
                          >
                            {item.listingTitle ? t('deal', { item: item.listingTitle }) : t('dealFallback')}
                          </TransitionLink>
                        )}
                      </span>
                    </div>
                    <span
                      className="font-display ml-auto text-3xl leading-none font-black tabular-nums max-sm:col-start-3 max-sm:row-span-2 max-sm:row-start-1 max-sm:text-2xl max-sm:leading-none"
                      data-amount={item.amountCents}
                    >
                      {incoming ? '+' : ''}
                      {money(item.amountCents)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Sheet>
          {pages > 1 && (
            <nav
              aria-label={t('page', { page, pages })}
              className="flex flex-wrap items-center justify-center gap-3"
            >
              <Button variant="ghost" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
                ← {t('previous')}
              </Button>
              <span className="text-sm font-bold tabular-nums">{t('page', { page, pages })}</span>
              <Button variant="ghost" onClick={() => setPage((p) => p + 1)} disabled={page >= pages}>
                {t('next')} →
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

/**
 * The wallet (spec §4.5): what is available, frozen in deposits, waiting for handover and earned;
 * top-ups and withdrawals through the test card provider; every ledger movement with a link to its deal.
 */
export function WalletView() {
  const t = useTranslations('wallet');
  const errorText = useErrorText();
  const wallet = useWallet();
  const [mode, setMode] = useState<MoneyMode | null>(null);

  return (
    <div className="stack-page">
      <PageHeader
        title={t('title')}
        action={
          <>
            <Button onClick={() => setMode('topUp')} disabled={!wallet.data}>
              {t('topUp')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setMode('withdraw')}
              disabled={!wallet.data || wallet.data.balanceCents === 0}
            >
              {t('withdraw')}
            </Button>
          </>
        }
      />

      {wallet.isPending ? (
        <div aria-busy="true" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} aria-hidden="true" className="bg-ink/10 rounded-media h-32 animate-pulse" />
          ))}
        </div>
      ) : wallet.isError ? (
        <div
          role="alert"
          className="sheet border-ink/15 rounded-media flex flex-col items-start gap-3 border p-5 sm:p-6"
        >
          <p className="font-bold">{t('loadFailed')}</p>
          <p>{errorText(wallet.error)}</p>
          <Button variant="ghost" onClick={() => void wallet.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : (
        <BalanceTiles summary={wallet.data} />
      )}

      <History />

      {mode && wallet.data && (
        <MoneyDialog mode={mode} balanceCents={wallet.data.balanceCents} onClose={() => setMode(null)} />
      )}
    </div>
  );
}
