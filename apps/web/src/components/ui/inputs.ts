/** Text inputs (DESIGN.md): pill, 1px ink outline, paper surface, at least 44px tall, 16px text (no zoom on iOS). */
export const INPUT_CLASS =
  'min-h-11 w-full rounded-pill border border-ink bg-surface px-4 text-base text-ink placeholder:text-ink/60 aria-[invalid=true]:border-2';

/** Multi-line text: the same, with card corners. */
export const TEXTAREA_CLASS =
  'min-h-32 w-full rounded-media border border-ink bg-surface px-4 py-3 text-base text-ink placeholder:text-ink/60 aria-[invalid=true]:border-2';

/** The same input one step taller (48px), level with an `lg` button: the sign-in screens. */
export const INPUT_CLASS_LG = INPUT_CLASS.replace('min-h-11', 'min-h-12');
