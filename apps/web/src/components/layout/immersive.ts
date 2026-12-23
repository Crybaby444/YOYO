/**
 * Pages with nothing of the site around them: the admin panel, a tool with its own frame (owner, 2026-11-16:
 * the site's header spacer left an empty band above it), and the sign-in and sign-up screens, which bring their
 * own minimal bar (a focused flow, no site navigation), in any language. What is Yoyo was the other one
 * until it was merged into the home.
 */
export function isImmersive(pathname: string): boolean {
  return (
    /^(\/[a-z]{2})?\/admin(\/|$)/.test(pathname) ||
    /^(\/[a-z]{2})?\/(login|register)(\/password)?\/?$/.test(pathname)
  );
}
