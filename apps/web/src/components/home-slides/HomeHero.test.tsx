import { screen, within } from '@testing-library/react';
import type { Locale } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import lv from '../../../messages/lv.json';
import ru from '../../../messages/ru.json';
import { renderWithIntl } from '@/test/render';
import { HomeHero } from './HomeHero';

const MESSAGES = { en, lv, ru } as const;
const prefix = (locale: Locale) => (locale === 'en' ? '' : `/${locale}`);

describe('The home’s first screen (T-119: the YOYO wordmark centred, the two ways in at the bottom right)', () => {
  for (const locale of ['en', 'lv', 'ru'] as const)
    it(`in ${locale}: the wordmark alone in the middle, the two ways in under it; no promise, no motion`, () => {
      const m = MESSAGES[locale];
      renderWithIntl(<HomeHero />, locale);
      const hero = document.querySelector('[data-home-slide="hero"]') as HTMLElement;

      // One H1: the wordmark named "Yoyo" and a one-line description only screen readers and search engines get.
      const h1 = screen.getByRole('heading', { level: 1 });
      expect(h1).toHaveAccessibleName(`Yoyo ${m.market.hero.title}`);
      const mark = within(h1).getByRole('img', { name: 'Yoyo' });
      expect(mark).toHaveAttribute('data-hero-wordmark');
      expect(mark).toHaveTextContent(/^YOYO$/);
      expect(mark.style.getPropertyValue('--wordmark-em')).toMatch(/^\d+(\.\d+)?$/);
      const description = h1.querySelector('[data-hero-description]') as HTMLElement;
      expect(description).toHaveTextContent(m.market.hero.title);
      expect(description).toHaveClass('sr-only');
      // The wordmark is centred in the first screen's room.
      expect(h1.className).toMatch(/place-self-center|self-center/);
      expect(h1.className).toMatch(/text-center/);

      // No visible promise any more (owner, 2026-12-18), and no "nearby" promise in what the first screen says.
      expect(hero.querySelector('[data-hero-promise]')).toBeNull();
      expect(m.market.hero).not.toHaveProperty('line1');
      expect(m.market.hero).not.toHaveProperty('line2');
      expect(hero.textContent).not.toMatch(/nearby|tuvumā|tepat|рядом/i);

      // No hanging yo-yo, no string, no picture, no scene, no letter animation.
      expect(hero.querySelector('[data-hero-yoyo], svg, canvas, img')).toBeNull();
      expect(hero.querySelector('[data-letter], [data-word], .animate-step-in')).toBeNull();
      expect(h1.outerHTML).not.toMatch(/animate-|transition|will-change/);
      expect(hero.innerHTML).not.toMatch(/shadow-|gradient/);

      // Find a thing (filled) and Lend an item (outlined) at the bottom right, nothing else to click.
      const actions = hero.querySelector('[data-hero-actions]') as HTMLElement;
      expect(actions.className).toMatch(/sm:justify-end/);
      expect(actions.className).toMatch(/self-end/);
      const links = within(hero).getAllByRole('link');
      expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
        [m.market.hero.find, `${prefix(locale)}/search`],
        [m.market.lend.cta, `${prefix(locale)}/listings/new`],
      ]);
      expect(links[0]!.className).toMatch(/bg-cta/);
      expect(links[1]!.className).not.toMatch(/bg-cta/);

      // No search box, no chips, no side tab.
      expect(hero.querySelector('[data-hero-search], [role="search"], input, [data-popular-now]')).toBeNull();
      expect(hero.querySelector('[data-about-tab]')).toBeNull();
    });
});
