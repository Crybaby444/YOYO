'use client';

import { AdminEmpty } from './panel/parts';
import { displayFit } from '@/lib/display-fit';
import { useQueryClient } from '@tanstack/react-query';
import { ADMIN_LISTINGS_PAGE_SIZE, type AdminListing } from '@yoyo/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useErrorText } from '@/lib/forms/error-text';
import { findPath } from '@/lib/listings/categories';
import { useCategories, useModerationQueue } from '@/lib/listings/queries';
import { ApiError, unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';
import { ModerationCard } from './ModerationCard';
import { EditListingDialog, type ListingFixes } from './EditListingDialog';
import { MoveCategoryDialog } from './MoveCategoryDialog';
import { adminKeys } from '@/lib/admin/queries';

/**
 * Listings filed under «Other», to move to the category they belong to or fix (spec §4.8), administrators
 * only (the page is behind RequireRole; the API checks the role anyway). There is no review queue:
 * listings go live without review and moderators work from reports (owner, 2026-12-18; /admin/reports).
 * Each change carries the version shown, so an owner's change made meanwhile is never overwritten (409 →
 * the queue reloads with the latest version).
 */
export function ModerationQueue({ page }: { page: number }) {
  const t = useTranslations('moderation');
  const locale = useLocale();
  const errorText = useErrorText();
  const toast = useToast();
  const client = useApiClient();
  const queryClient = useQueryClient();
  const query = useModerationQueue(page);
  const categories = useCategories().data ?? [];
  const [moving, setMoving] = useState<AdminListing | null>(null);
  const [editing, setEditing] = useState<AdminListing | null>(null);
  const pageHref = (number: number) => `/admin/listings?page=${number}`;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Fixes a listing's words or prices; the owner hears about it in the bell. */
  async function edit(listing: AdminListing, fixes: ListingFixes) {
    setBusyId(listing.id);
    setNotice(null);
    try {
      await unwrap(
        client.PATCH('/api/v1/admin/listings/{id}', {
          params: { path: { id: listing.id } },
          body: { ...fixes, version: listing.version },
        }),
      );
      toast.show(t('edit.done'));
      setEditing(null);
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 409 ? t('changed') : errorText(error));
      setEditing(null);
    } finally {
      setBusyId(null);
      await queryClient.invalidateQueries({ queryKey: ['listings', 'queue'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview });
    }
  }

  /** Files a listing under another category; the owner gets an email in their language. */
  async function move(listing: AdminListing, categoryId: string) {
    setBusyId(listing.id);
    setNotice(null);
    try {
      await unwrap(
        client.POST('/api/v1/admin/listings/{id}/category', {
          params: { path: { id: listing.id } },
          body: { categoryId, version: listing.version },
        }),
      );
      const name = findPath(categories, categoryId)
        .map((node) => node.names[locale as keyof typeof node.names])
        .join(' · ');
      toast.show(t('move.done', { category: name }));
    } catch (error) {
      setNotice(error instanceof ApiError && error.status === 409 ? t('changed') : errorText(error));
    } finally {
      setMoving(null);
      setBusyId(null);
      await queryClient.invalidateQueries({ queryKey: ['listings', 'queue'] });
      void queryClient.invalidateQueries({ queryKey: adminKeys.overview });
    }
  }

  const total = query.data?.total ?? 0;
  const items = query.data?.items ?? [];
  const from = (page - 1) * ADMIN_LISTINGS_PAGE_SIZE + 1;
  const to = from + items.length - 1;
  const pages = Math.max(1, Math.ceil(total / ADMIN_LISTINGS_PAGE_SIZE));

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="@container flex flex-col gap-2">
        <h1
          style={displayFit(t('title'), { max: '3.5rem' })}
          className="font-display text-display-fit leading-[0.85] font-black uppercase"
        >
          {t('title')}
        </h1>
        <p className="leading-relaxed">{t('otherIntro')}</p>
      </header>

      {notice && (
        <p role="alert" className="bg-mist rounded-media border-ink/15 text-ink border p-4 font-bold">
          {notice}
        </p>
      )}

      {query.isPending ? (
        <div aria-busy="true" className="flex flex-col gap-6">
          {[0, 1].map((key) => (
            <div
              key={key}
              aria-hidden="true"
              className="border-ink/20 bg-surface rounded-media h-96 animate-pulse border"
            />
          ))}
        </div>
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
      ) : items.length === 0 ? (
        <AdminEmpty title={t('otherEmptyTitle')} hint={t('otherEmptyBody')} />
      ) : (
        <>
          <p role="status" className="text-sm font-bold">
            {t('showing', { from, to, total })}
          </p>
          <ul className="flex flex-col gap-6">
            {items.map((listing) => (
              <li key={`${listing.id}:${listing.version}`} className="animate-pop-in">
                <ModerationCard
                  listing={listing}
                  categories={categories}
                  busy={busyId === listing.id}
                  onMove={() => setMoving(listing)}
                  onEdit={() => setEditing(listing)}
                />
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label={t('pages')} className="flex flex-wrap justify-between gap-3">
              {page > 1 ? (
                <Button variant="ghost" href={pageHref(page - 1)}>
                  {t('previous')}
                </Button>
              ) : (
                <span />
              )}
              {page < pages && (
                <Button variant="ghost" href={pageHref(page + 1)}>
                  {t('next')}
                </Button>
              )}
            </nav>
          )}
        </>
      )}

      {moving && (
        <MoveCategoryDialog
          key={moving.id}
          categories={categories}
          currentId={moving.categoryId}
          title={moving.title ?? ''}
          busy={busyId === moving.id}
          onClose={() => setMoving(null)}
          onMove={(categoryId) => void move(moving, categoryId)}
        />
      )}

      {editing && (
        <EditListingDialog
          key={editing.id}
          listing={editing}
          busy={busyId === editing.id}
          onClose={() => setEditing(null)}
          onSave={(fixes) => void edit(editing, fixes)}
        />
      )}
    </div>
  );
}
