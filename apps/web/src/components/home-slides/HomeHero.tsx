import { useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/Button';
import { LIST_ITEM_HREF } from '@/lib/site';
import { HomeSlide } from './HomeSlide';

/**
 * The width of the word YOYO in the display face, in em: Sofia Sans Extra Condensed 900 at -0.01em tracking, with
 * its kerning (Y–O pull in), measured in Chromium on 2026-12-18 (1.718). The per-glyph table of the old heading
 * (`GLYPH_EM`) has no kerning and comes out 8% wider, which left the word short of the right edge.
 */
const WORDMARK_EM = 1.72;

/** The width of one YO, which is a whole line on a phone, measured the same way on 2026-12-21. */
const HALF_EM = 0.875;

/**
 * Below 640px the two buttons are an equal pair across the width, one row in every language (so the word stands
 * in the same place in EN, LV and RU); from 640px they keep their own width at the right.
 */
const PAIR = 'w-full px-4 whitespace-nowrap sm:w-auto sm:px-6';

/**
 * The home's first screen (owner, 2026-12-18: "отцентрируй заголовок, и «найти» и «сдать
 * в аренду» кнопки поставь справа снизу"): the huge YOYO, still, alone in the middle of the first screen's room,
 * and under it, at the bottom right on the content edge (on a phone an equal pair across the width), "Find a thing" (filled, → `/search`) and "Lend an item"
 * (outlined, → `/listings/new`). No promise line, no scene, no motion: plain server-rendered text in the display
 * face, crisp at every size, theme-correct with no script and the page's largest paint. The word fills the
 * page's width on one line (`hero-wordmark` in globals.css; on a phone in two, YO over YO, so it fills the tall
 * first screen down to the buttons at the thumb), capped by the screen's height so the two ways in stay
 * on the first screen. The room is two rows (`hero-room`): the word centred in the first, the buttons in the
 * second, so the word sits a little above the screen's middle, where the eye puts the centre.
 *
 * The H1 is the wordmark, named "Yoyo", and one line that says what Yoyo is, for screen readers and search
 * engines only (`sr-only`).
 */
export function HomeHero() {
  const t = useTranslations('market');
  return (
    <HomeSlide id="hero" first labelledBy="home-title">
      <h1 id="home-title" className="col-span-full row-start-1 m-0 place-self-center text-center">
        <span
          role="img"
          aria-label="Yoyo"
          data-hero-wordmark=""
          style={{ '--wordmark-em': WORDMARK_EM, '--wordmark-half-em': HALF_EM } as CSSProperties}
          className="font-display hero-wordmark block leading-[0.7] font-black tracking-[-0.01em] whitespace-nowrap uppercase"
        >
          YOYO
        </span>{' '}
        <span data-hero-description="" className="sr-only">
          {t('hero.title')}
        </span>
      </h1>
      <div
        data-hero-actions=""
        className="col-span-full row-start-2 grid grid-cols-2 gap-3 self-end sm:flex sm:flex-wrap sm:justify-end"
      >
        <Button href="/search" size="lg" className={PAIR}>
          {t('hero.find')}
        </Button>
        {LIST_ITEM_HREF && (
          <Button href={LIST_ITEM_HREF} size="lg" variant="ghost" className={PAIR}>
            {t('lend.cta')}
          </Button>
        )}
      </div>
    </HomeSlide>
  );
}
