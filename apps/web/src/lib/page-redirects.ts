/** One entry of Next.js `redirects()` (a path on this site). */
interface PageRedirect {
  source: string;
  destination: string;
  permanent: boolean;
}

/**
 * Pages that moved (308, for good). What is Yoyo is merged into the home (owner, 2026-12-18): its
 * address in every language leads to that language's home (English has no prefix; `/en/…` goes straight to `/`).
 * Sign in and sign up are one flow: `/register` leads to `/login` in every language; Next.js carries the
 * query (`?next=`, `?step=`) along. `/register/password` keeps its own address.
 */
export function pageRedirects(): PageRedirect[] {
  return [
    { source: '/what-is-yoyo', destination: '/', permanent: true },
    { source: '/en/what-is-yoyo', destination: '/', permanent: true },
    { source: '/:locale(lv|ru)/what-is-yoyo', destination: '/:locale', permanent: true },
    { source: '/register', destination: '/login', permanent: true },
    { source: '/en/register', destination: '/login', permanent: true },
    { source: '/:locale(lv|ru)/register', destination: '/:locale/login', permanent: true },
  ];
}
