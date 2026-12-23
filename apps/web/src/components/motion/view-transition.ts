/**
 * A view transition (the page switch, the language switch) runs only when motion is welcome and the
 * browser can do it; otherwise the change lands in one step.
 */
export function shouldAnimateViewTransition(
  prefersReducedMotion: boolean,
  supportsViewTransition: boolean,
): boolean {
  return !prefersReducedMotion && supportsViewTransition;
}
