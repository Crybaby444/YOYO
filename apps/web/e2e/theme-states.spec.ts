import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import en from '../messages/en.json' with { type: 'json' };

/**
 * One ground per theme: with every old ground name now the page's own ground, a state
 * that used to show by a "second paper" (hover:bg-mist, a soft-accent chosen pill) drew nothing. Each control
 * of the style guide must still show hover, keyboard focus and (for a toggle) chosen, in the light and in the
 * dark theme: its own paint (fill, edge, type, outline, ring, lift) differs from the resting one.
 *
 * Reduced motion turns transitions off, so the state is read at once. Set SHOTS_DIR to also keep a picture of
 * every state.
 */
const sg = en.styleguide;

type Control = { name: string; find: (page: Page) => Locator; states: ('hover' | 'focus')[] };

const CONTROLS: Control[] = [
  {
    name: 'primary-button',
    find: (p) => p.getByRole('button', { name: sg.primary, exact: true }).first(),
    states: ['hover', 'focus'],
  },
  {
    name: 'ghost-button',
    find: (p) => p.getByRole('button', { name: sg.ghost }),
    states: ['hover', 'focus'],
  },
  {
    name: 'link-button',
    find: (p) => p.getByRole('main').getByRole('link', { name: sg.link }),
    states: ['hover', 'focus'],
  },
  {
    name: 'icon-button',
    find: (p) => p.getByRole('button', { name: sg.iconButton }),
    states: ['hover', 'focus'],
  },
  {
    name: 'chip',
    find: (p) => p.getByRole('button', { name: sg.categories.electronics, exact: true }),
    states: ['hover', 'focus'],
  },
  {
    name: 'field',
    find: (p) => p.getByRole('textbox', { name: sg.fieldEmail }),
    states: ['focus'],
  },
];

/**
 * What a person sees of a control's own state: its paint, edge, type, outline, ring and lift (Tailwind 4 moves
 * with `translate`, not `transform`). Fill and edge are laid over the page's ground and read back as the pixel
 * a person sees, so a "second paper" that now equals the ground (the old `hover:bg-mist`) counts as no change.
 */
function look(control: Locator) {
  return control.evaluate((el) => {
    const s = getComputedStyle(el);
    const ground = getComputedStyle(document.body).backgroundColor;
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const seen = (colour: string) => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = ground;
      pen.fillRect(0, 0, 1, 1);
      pen.fillStyle = colour;
      pen.fillRect(0, 0, 1, 1);
      return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)].join(',');
    };
    const edge = s.borderTopStyle === 'none' || s.borderTopWidth === '0px' ? 'none' : seen(s.borderTopColor);
    const outline = s.outlineStyle === 'none' ? 'none' : `${s.outlineWidth} ${seen(s.outlineColor)}`;
    return [
      seen(s.backgroundColor),
      edge,
      s.color,
      outline,
      s.boxShadow,
      s.transform,
      s.translate,
      s.scale,
      s.textDecorationLine,
    ].join(' | ');
  });
}

async function shoot(page: Page, control: Locator, file: string) {
  const dir = process.env['SHOTS_DIR'];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  if (!box) return;
  const pad = 16;
  await page.screenshot({
    path: join(dir, file),
    clip: {
      x: Math.max(0, box.x - pad),
      y: Math.max(0, box.y - pad),
      width: box.width + 2 * pad,
      height: box.height + 2 * pad,
    },
  });
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme, contextOptions: { reducedMotion: 'reduce' } });

    for (const control of CONTROLS) {
      test(`${control.name} shows ${control.states.join(' and ')}`, async ({ page }) => {
        await page.goto('/styleguide');
        const el = control.find(page);
        await el.scrollIntoViewIfNeeded();
        // Away from every control, so the resting look is the resting one.
        await page.mouse.move(1, 1);
        const rest = await look(el);
        await shoot(page, el, `state-${theme}-${control.name}-rest.png`);

        if (control.states.includes('hover')) {
          await el.hover();
          await expect.poll(() => look(el)).not.toBe(rest);
          await shoot(page, el, `state-${theme}-${control.name}-hover.png`);
          await page.mouse.move(1, 1);
          await expect.poll(() => look(el)).toBe(rest);
        }

        if (control.states.includes('focus')) {
          // A key first, so the browser treats the focus as a keyboard one (:focus-visible).
          await page.keyboard.press('Shift');
          await el.focus();
          await expect.poll(() => look(el)).not.toBe(rest);
          await shoot(page, el, `state-${theme}-${control.name}-focus.png`);
        }
      });
    }

    test('a chosen chip differs from one not chosen, and choosing it changes it', async ({ page }) => {
      await page.goto('/styleguide');
      const chosen = page.getByRole('button', { name: sg.categories.tools, exact: true });
      const other = page.getByRole('button', { name: sg.categories.electronics, exact: true });
      await expect(chosen).toHaveAttribute('aria-pressed', 'true');
      await expect(other).toHaveAttribute('aria-pressed', 'false');
      await page.mouse.move(1, 1);
      const off = await look(other);
      expect(await look(chosen)).not.toBe(off);
      await shoot(page, chosen, `state-${theme}-chip-chosen.png`);

      await other.click();
      await expect(other).toHaveAttribute('aria-pressed', 'true');
      await page.mouse.move(1, 1);
      expect(await look(other)).not.toBe(off);
    });
  });
}
