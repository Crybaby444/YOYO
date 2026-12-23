'use client';

import type { ListingPhoto } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { sharedPhotoStyle } from '@/components/catalog/ListingCard';
import { Dialog } from '@/components/ui/Dialog';
import { IconButton } from '@/components/ui/IconButton';

/** A swipe shorter than this (px) is a tap, not a swipe. */
const SWIPE_PX = 40;

type Props = { listingId: string; title: string; photos: ListingPhoto[] };

/** How the photos are laid out from the laptop width: one wide tile, two side by side, or one big and two. */
type Layout = 'one' | 'two' | 'mosaic';

const LAYOUT: Record<Layout, { list: string; first: string }> = {
  one: { list: 'lg:aspect-[3/2]', first: '' },
  two: { list: 'lg:aspect-[2/1] lg:grid-cols-2', first: '' },
  mosaic: { list: 'lg:aspect-[2/1] lg:grid-cols-[2fr_1fr] lg:grid-rows-2', first: 'lg:row-span-2' },
};

/**
 * The item's photos. On a phone one strip to swipe, a photo to a screen width with a
 * "1 / N" counter; from the laptop width a mosaic: one big photo and two beside it (two photos side by side,
 * one photo wide). Every tile opens the full screen at its photo, "All N photos" at the one in view. Each box
 * is sized before its photo loads, so nothing jumps. The first photo shares its name with the catalog card's
 * cover (globals.css), so the cover grows into it when the item is opened from the catalog.
 */
export function Gallery({ listingId, title, photos }: Props) {
  const t = useTranslations('item.gallery');
  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(0);
  const [open, setOpen] = useState(false);
  const count = photos.length;

  if (count === 0) {
    return (
      <div
        id="photos"
        className="border-ink/15 bg-mist rounded-media text-ink/70 grid aspect-[4/3] scroll-mt-24 place-items-center border text-sm font-bold lg:aspect-[2/1]"
      >
        {t('noPhotos')}
      </div>
    );
  }

  const layout: Layout = count === 1 ? 'one' : count === 2 ? 'two' : 'mosaic';
  const show = (at: number) => {
    setIndex(at);
    setOpen(true);
  };

  return (
    <div id="photos" data-gallery="" data-layout={layout} className="relative scroll-mt-24">
      <ul
        aria-label={t('thumbnails')}
        onScroll={(event) => {
          const strip = event.currentTarget;
          if (!strip.clientWidth) return;
          setInView(Math.min(count - 1, Math.max(0, Math.round(strip.scrollLeft / strip.clientWidth))));
        }}
        className={`border-ink/15 rounded-media max-lg:has-[:focus-visible]:outline-ink flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain border max-lg:has-[:focus-visible]:outline-2 max-lg:has-[:focus-visible]:outline-offset-3 lg:grid lg:gap-2 lg:overflow-visible lg:rounded-none lg:border-0 [&::-webkit-scrollbar]:hidden ${LAYOUT[layout].list}`}
      >
        {/* The photo's frame cuts what stands outside it, the button's focus ring too: the frame wears it. */}
        {photos.map((photo, at) => (
          <li
            key={photo.id}
            className={`bg-mist lg:rounded-media lg:border-ink/15 lg:has-[:focus-visible]:outline-ink aspect-[4/3] w-full shrink-0 snap-center lg:aspect-auto lg:min-h-0 lg:w-auto lg:overflow-hidden lg:border lg:has-[:focus-visible]:outline-2 lg:has-[:focus-visible]:outline-offset-3 ${
              at === 0 ? LAYOUT[layout].first : at > 2 ? 'lg:hidden' : ''
            }`}
          >
            <button
              type="button"
              aria-label={t('show', { number: at + 1, count })}
              onClick={() => show(at)}
              className="group block size-full cursor-zoom-in"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- sized by the API's storage */}
              <img
                {...(at === 0 && { 'data-shared-photo': '', style: sharedPhotoStyle(listingId) })}
                src={photo.urls.card}
                srcSet={`${photo.urls.card} 640w, ${photo.urls.full} 2048w`}
                sizes={at === 0 ? '(min-width: 1024px) 40vw, 100vw' : '(min-width: 1024px) 20vw, 100vw'}
                alt={t('photoAlt', { title, number: at + 1, count })}
                width={photo.width}
                height={photo.height}
                {...(at === 0 ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
                className="ease-yoyo size-full object-cover transition-opacity duration-200 group-hover:opacity-90 motion-reduce:transition-none"
              />
            </button>
          </li>
        ))}
      </ul>
      {count > 1 && (
        <span
          aria-hidden="true"
          data-gallery-counter=""
          className="bg-canvas text-ink border-ink/15 rounded-pill pointer-events-none absolute top-3 left-3 border px-2.5 py-0.5 text-sm font-bold tabular-nums lg:hidden"
        >
          {inView + 1} / {count}
        </span>
      )}
      <button
        type="button"
        onClick={() => show(inView)}
        className="bg-canvas text-ink border-ink rounded-pill ease-yoyo absolute right-3 bottom-3 inline-flex min-h-11 items-center gap-2 border px-3 text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.96] motion-reduce:transition-none sm:min-h-10"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
          <path
            d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
        {t('open', { count })}
      </button>
      <GalleryDialog
        open={open}
        onClose={() => setOpen(false)}
        photos={photos}
        index={index}
        onIndex={setIndex}
        title={title}
      />
    </div>
  );
}

type DialogProps = {
  open: boolean;
  onClose(): void;
  photos: ListingPhoto[];
  index: number;
  onIndex(index: number): void;
  title: string;
};

function GalleryDialog({ open, onClose, photos, index, onIndex, title }: DialogProps) {
  const t = useTranslations('item.gallery');
  const start = useRef<number | null>(null);
  const count = photos.length;
  const go = (by: number) => onIndex((index + by + count) % count);
  const photo = photos[index];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(-1);
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (start.current === null) return;
    const moved = event.clientX - start.current;
    start.current = null;
    if (Math.abs(moved) >= SWIPE_PX) go(moved < 0 ? 1 : -1);
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} wide>
      {photo && (
        <div className="flex flex-col gap-4" onKeyDown={onKeyDown}>
          <div
            className="border-ink/15 bg-mist rounded-media relative grid aspect-[4/3] touch-pan-y place-items-center overflow-hidden border"
            onPointerDown={(event) => (start.current = event.clientX)}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (start.current = null)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- the whole photo, up to 2048 px */}
            <img
              key={photo.id}
              src={photo.urls.full}
              alt={t('photoAlt', { title, number: index + 1, count })}
              className="animate-pop-in max-h-full max-w-full object-contain"
              draggable={false}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <IconButton label={t('previous')} onClick={() => go(-1)} disabled={count < 2}>
              <span aria-hidden="true">←</span>
            </IconButton>
            <p className="font-display m-0 text-3xl leading-none font-black tabular-nums" aria-live="polite">
              <span className="sr-only">{t('counter', { number: index + 1, count })}</span>
              <span aria-hidden="true">
                {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </span>
            </p>
            <IconButton label={t('next')} onClick={() => go(1)} disabled={count < 2}>
              <span aria-hidden="true">→</span>
            </IconButton>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="self-end text-sm font-bold underline underline-offset-4 max-sm:min-h-11 max-sm:min-w-11 max-sm:text-right"
          >
            {t('close')}
          </button>
        </div>
      )}
    </Dialog>
  );
}
