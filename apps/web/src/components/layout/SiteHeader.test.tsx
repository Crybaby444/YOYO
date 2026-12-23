import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import dealsEn from '../../../messages/deals/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { stubMatchMedia } from '@/test/match-media';
import { renderWithSession } from '@/test/render';
import { SiteHeader } from './SiteHeader';

let pathname = '/';
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const banner = () => screen.getByRole('banner');
/** The phone capsule's right side: round search, "+ Lend an item", the menu. */
const phoneBar = () => banner().querySelector<HTMLElement>('.ml-auto.lg\\:hidden')!;
/** The computer's wide search field (always in the bar from lg). */
const computerField = () =>
  banner().querySelector<HTMLInputElement>('[data-header-search].lg\\:block [role="combobox"]');
/** The phone's search field: there only while the round button has stretched it out. */
const phoneField = () =>
  banner().querySelector<HTMLInputElement>('[data-header-search].lg\\:hidden [role="combobox"]');

beforeEach(() => {
  pathname = '/';
});

describe('SiteHeader (the floating capsule, the phone menu and the app tab bar)', () => {
  it('links the mark to the home page', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    expect(within(banner()).getByRole('link', { name: en.nav.homeLabel })).toHaveAttribute('href', '/');
  });

  it("paints a visitor's Sign in in the first render when the server saw no session hint (T-114)", () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client, hasSession: false, hinted: false });
    expect(within(banner()).getByRole('link', { name: en.header.signIn })).toBeInTheDocument();
    expect(banner().querySelector('[data-account-pending]')).toBeNull();
  });

  it('keeps the room of messages, notifications and the account while the session loads (T-114)', () => {
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SiteHeader />, { client, hinted: true });
    const pending = banner().querySelector('[data-account-pending]');
    expect(pending).toHaveAttribute('aria-hidden', 'true');
    expect(pending?.children).toHaveLength(3);
  });

  it('offers a visitor ONE way in: Sign in, an outlined pill, no Sign up beside it (T-123)', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    const signIn = await within(banner()).findByRole('link', { name: en.header.signIn });
    expect(signIn).toHaveAttribute('href', '/login');
    expect(signIn).toHaveClass('border-ink');
    expect(within(banner()).queryByRole('link', { name: en.header.signUp })).toBeNull();
    expect(banner().querySelector('a[href^="/register"]')).toBeNull();
    expect(within(banner()).queryByRole('button', { name: new RegExp(`^${en.header.account}`) })).toBeNull();
  });

  it('shows a signed-in user their initials, lending and messages', async () => {
    const { client } = fakeApi(meRoute(testUser({ name: 'Anna Bērziņa' })));
    renderWithSession(<SiteHeader />, { client });
    const avatar = await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    expect(avatar).toHaveTextContent('AB');
    // The phone bar's black "+ Lend an item" pill and the computer's filled "+ Lend an item".
    const lends = within(banner()).getAllByRole('link', { name: en.header.lendItem });
    expect(lends).toHaveLength(2);
    for (const link of lends) expect(link).toHaveAttribute('href', '/listings/new');
    expect(within(banner()).getByRole('link', { name: en.header.messages })).toHaveAttribute(
      'href',
      '/messages',
    );
  });

  it('keeps the language one compact menu', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    const languages = within(banner()).getAllByRole('button', {
      name: new RegExp(`^${en.language.label}: English,\\s*en$`),
    });
    expect(languages.length).toBeGreaterThan(0);
    expect(languages[0]).toHaveAttribute('aria-haspopup', 'menu');
  });

  it('takes Catalog to its one page (no menu of categories in the bar); What is Yoyo is not in the bar (T-083)', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    const nav = within(banner()).getByRole('navigation', { name: en.nav.main });
    expect(within(nav).getByRole('link', { name: en.nav.catalog })).toHaveAttribute('href', '/c');
    expect(within(nav).queryByRole('button', { name: en.nav.catalog })).toBeNull();
    expect(within(nav).queryByRole('link', { name: 'Tools' })).toBeNull();
    // What is Yoyo left the navigation (owner, 2026-12-17): the home's side tab and the footer lead there.
    expect(within(nav).getAllByRole('link')).toHaveLength(1);
    expect(banner().querySelector('a[href="/what-is-yoyo"]')).toBeNull();
  });

  // Saved and How it works left the bar (owner, 2026-12-18): Saved stays in the account menu, How it
  // works in the footer. Their names are spelled out: the bar's own `nav.howItWorks` key went with it.
  describe('the computer navigation: Catalog only (owner, T-113)', () => {
    const navLinks = () =>
      within(within(banner()).getByRole('navigation', { name: en.nav.main }))
        .getAllByRole('link')
        .map((l) => [l.textContent, l.getAttribute('href')]);

    const noSavedNoHowItWorks = () => {
      expect(banner().querySelector('a[href="/how-it-works"]')).toBeNull();
      expect(banner().querySelector('a[href="/saved"], a[href*="next=%2Fsaved"]')).toBeNull();
      expect(within(banner()).queryByRole('link', { name: 'How it works' })).toBeNull();
      expect(within(banner()).queryByRole('link', { name: en.saved.title })).toBeNull();
    };

    it('gives a visitor Catalog alone: no How it works, no Saved', async () => {
      const { client } = fakeApi(meRoute(null));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('link', { name: en.header.signIn });
      expect(navLinks()).toEqual([[en.nav.catalog, '/c']]);
      noSavedNoHowItWorks();
    });

    it('gives a signed-in person Catalog alone: no How it works, no Saved in the bar', async () => {
      const { client } = fakeApi(meRoute(testUser()));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
      expect(navLinks()).toEqual([[en.nav.catalog, '/c']]);
      noSavedNoHowItWorks();
    });

    it.each([
      ['/c', [en.nav.catalog]],
      ['/search', [en.nav.catalog]],
      ['/how-it-works', []],
      ['/saved', []],
    ])('marks the page you are on (%s) and only that one', async (at, label) => {
      pathname = at;
      const { client } = fakeApi(meRoute(testUser()));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
      const nav = within(banner()).getByRole('navigation', { name: en.nav.main });
      const current = within(nav)
        .getAllByRole('link')
        .filter((l) => l.getAttribute('aria-current') === 'page');
      expect(current.map((l) => l.textContent)).toEqual(label);
    });

    it('leaves the admin header as it was: Catalog only, no lending', async () => {
      const { client } = fakeApi(meRoute(testUser({ role: 'ADMIN' })));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
      expect(navLinks()).toEqual([[en.nav.catalog, '/c']]);
      expect(within(banner()).queryByRole('link', { name: en.header.lendItem })).toBeNull();
      expect(banner().querySelector('[data-header-lend]')).toBeNull();
    });
  });

  describe('"Lend an item", the filled pill with a + back in the computer’s right group (owner, T-123)', () => {
    const computerLend = () => banner().querySelector<HTMLAnchorElement>('.lg\\:flex [data-header-lend]')!;

    it('takes a visitor through sign-in to the listing builder; it stands before the one Sign in', async () => {
      const { client } = fakeApi(meRoute(null));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('link', { name: en.header.signIn });
      expect(computerLend()).toHaveAttribute('href', '/login?next=%2Flistings%2Fnew');
      expect(computerLend()).toHaveAccessibleName(en.header.lendItem);
      expect(computerLend().closest('.lg\\:flex')).toHaveClass('hidden');
      const order = Array.from(banner().querySelectorAll('.lg\\:flex a'), (a) =>
        a.getAttribute('href'),
      ).filter((href) => ['/login?next=%2Flistings%2Fnew', '/login'].includes(href ?? ''));
      expect(order).toEqual(['/login?next=%2Flistings%2Fnew', '/login']);
    });

    it('is filled, flat, with a + that turns on hover (none with reduced motion), and the full name on every width', async () => {
      const { client } = fakeApi(meRoute(null));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('link', { name: en.header.signIn });
      const pill = computerLend();
      expect(pill).toHaveClass('bg-cta', 'text-cta-fg', 'h-10', 'uppercase', 'group');
      expect(pill.className).not.toMatch(/shadow/);
      expect(pill).not.toHaveClass('border-ink/30');
      const plus = pill.querySelector('svg');
      expect(plus).toHaveAttribute('aria-hidden', 'true');
      expect(plus).toHaveClass(
        'group-hover:rotate-90',
        'duration-300',
        'ease-yoyo',
        'motion-reduce:transition-none',
      );
      expect(plus?.compareDocumentPosition(pill.querySelector('span')!)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(pill).toHaveTextContent(en.header.lendItem);
      expect(pill.querySelector('.sr-only, [class*="sr-only"]')).toBeNull();
      // 1024–1279px: the mark stands without the wordmark and Catalog without its icon; the phone bar keeps
      // its wordmark.
      const brand = within(banner()).getByRole('link', { name: en.nav.homeLabel });
      expect(brand.lastElementChild).toHaveClass('lg:max-xl:hidden');
      expect(brand.lastElementChild).not.toHaveClass('hidden');
      const catalog = within(within(banner()).getByRole('navigation', { name: en.nav.main })).getByRole(
        'link',
        {
          name: en.nav.catalog,
        },
      );
      expect(catalog.querySelector('svg')).toHaveClass('max-xl:hidden');
    });

    it('is in the bar while the session loads, so nothing in the bar moves when it arrives', async () => {
      const { client } = fakeApi(meRoute(null));
      renderWithSession(<SiteHeader />, { client });
      // Before the session answers: already there, with the plain address (the builder sends a visitor on).
      expect(computerLend()).toHaveAttribute('href', '/listings/new');
      await within(banner()).findByRole('link', { name: en.header.signIn });
      expect(computerLend()).toHaveAttribute('href', '/login?next=%2Flistings%2Fnew');
    });

    it('takes a signed-in person straight to the listing builder', async () => {
      const { client } = fakeApi(meRoute(testUser()));
      renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
      expect(computerLend()).toHaveAttribute('href', '/listings/new');
      expect(computerLend()).toHaveClass('bg-cta');
    });

    it('leaves the phone capsule as it was (T-027): mark, round search, black "+ Lend an item", menu', async () => {
      for (const who of [null, testUser()]) {
        const { client } = fakeApi(meRoute(who));
        const { unmount } = renderWithSession(<SiteHeader />, { client });
        await within(banner()).findByRole(who ? 'button' : 'link', {
          name: who ? new RegExp(`^${en.header.account}`) : en.header.signIn,
        });
        const phoneBar = banner().querySelector('.ml-auto.lg\\:hidden') as HTMLElement;
        const items = Array.from(phoneBar.children, (el) => el.getAttribute('aria-label') ?? el.textContent);
        expect(items).toEqual([en.nav.search, en.header.lendItem, en.header.openMenu]);
        const pill = within(phoneBar).getByRole('link', { name: en.header.lendItem });
        expect(pill).toHaveAttribute('href', '/listings/new');
        expect(pill).toHaveClass('bg-cta');
        unmount();
      }
    });
  });

  it('has one search button, in the same place on every page, the home too (owner, 2026-11-29: no search that comes and goes)', async () => {
    for (const at of ['/', '/c']) {
      pathname = at;
      const { client } = fakeApi(meRoute(null));
      const { unmount } = renderWithSession(<SiteHeader />, { client });
      expect(within(banner()).getByRole('button', { name: en.nav.search })).toBeInTheDocument();
      // Folded: only the computer's wide field is a box, the phone has the round button.
      expect(phoneField()).toBeNull();
      expect(within(banner()).getAllByRole('combobox')).toEqual([computerField()]);
      unmount();
    }
  });

  it('stretches the search out inside the bar, not under it: lending and the menu step aside, Escape folds it back', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    const capsule = banner().querySelector('[data-header-capsule]') as HTMLElement;
    await user.click(within(banner()).getByRole('button', { name: en.nav.search }));
    expect(screen.queryByRole('dialog', { name: en.nav.search })).toBeNull();
    const box = phoneField()!;
    expect(capsule).toContainElement(box);
    expect(box).toHaveAccessibleName(en.nav.search);
    expect(box).toHaveFocus();
    expect(within(banner()).queryByRole('button', { name: en.header.openMenu })).toBeNull();
    // The phone bar's pill steps aside (the computer's "+ Lend an item" lives in the lg group).
    expect(within(phoneBar()).queryByRole('link', { name: en.header.lendItem })).toBeNull();
    await user.keyboard('{Escape}');
    expect(phoneField()).toBeNull();
    expect(within(phoneBar()).getByRole('link', { name: en.header.lendItem })).toBeInTheDocument();
    expect(within(banner()).getByRole('button', { name: en.header.openMenu })).toBeInTheDocument();
    expect(within(banner()).getByRole('button', { name: en.nav.search })).toHaveFocus();
  });

  it('folds the search back with its own close button', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    await user.click(within(banner()).getByRole('button', { name: en.nav.search }));
    await user.click(within(banner()).getByRole('button', { name: en.nav.closeSearch }));
    expect(phoneField()).toBeNull();
    expect(within(banner()).getByRole('button', { name: en.nav.search })).toHaveFocus();
  });

  it('folds the search back after searching, on the results page too, and when the click lands elsewhere', async () => {
    pathname = '/search';
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(
      <>
        <p>Elsewhere</p>
        <SiteHeader />
      </>,
      { client },
    );
    await user.click(within(banner()).getByRole('button', { name: en.nav.search }));
    await user.type(phoneField()!, 'tent{Enter}');
    expect(phoneField()).toBeNull();
    await user.click(within(banner()).getByRole('button', { name: en.nav.search }));
    expect(phoneField()).not.toBeNull();
    await user.click(screen.getByText('Elsewhere'));
    expect(phoneField()).toBeNull();
  });

  it('sends the slash key to the computer’s field, but not while typing in another field', async () => {
    // jsdom lays nothing out: make every element count as shown, as on a computer.
    const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get: () => document.body,
    });
    try {
      pathname = '/c';
      const user = userEvent.setup();
      const { client } = fakeApi(meRoute(null));
      renderWithSession(
        <>
          <input aria-label="Other field" />
          <SiteHeader />
        </>,
        { client },
      );
      await user.click(screen.getByLabelText('Other field'));
      await user.keyboard('/');
      expect(screen.getByLabelText('Other field')).toHaveValue('/');
      expect(computerField()).not.toHaveFocus();
      (document.activeElement as HTMLElement).blur();
      await user.keyboard('/');
      expect(computerField()).toHaveFocus();
      expect(phoneField()).toBeNull();
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetParent);
    }
  });

  it('on the results page, opens the search with what was searched', async () => {
    pathname = '/search';
    window.history.replaceState(null, '', '/search?q=drill');
    try {
      const user = userEvent.setup();
      const { client } = fakeApi(meRoute(null));
      renderWithSession(<SiteHeader />, { client });
      await user.click(within(banner()).getByRole('button', { name: en.nav.search }));
      const box = phoneField() as HTMLInputElement;
      expect(box).toHaveValue('drill');
      // The words are selected, so typing replaces them (like an address bar); the bar has one ×, the one that folds it.
      expect([box.selectionStart, box.selectionEnd]).toEqual([0, 5]);
      expect(within(banner()).queryByRole('button', { name: en.catalog.search.clear })).toBeNull();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('keeps the country, the language and the theme together in one group (A-T-072 §4.3)', async () => {
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    const group = banner().querySelector('[data-preferences]') as HTMLElement;
    // The one theme toggle of the header is in the group (computer widths only), nowhere else in the bar.
    // jsdom's OS theme is light, so the toggle offers dark.
    const theme = within(banner()).getByRole('button', { name: en.theme.toDark });
    expect(within(banner()).getAllByRole('button', { name: /theme/i })).toEqual([theme]);
    expect(group).toContainElement(theme);
    expect(group.closest('.lg\\:flex')).toHaveClass('hidden');
    expect(within(group).getByRole('button', { name: /Latvia/ })).toBeInTheDocument();
    expect(
      within(group).getByRole('button', { name: new RegExp(`^${en.language.label}: English`) }),
    ).toBeInTheDocument();
  });

  it('keeps the account menu for computers: on a phone the account is in the menu', async () => {
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SiteHeader />, { client });
    const avatar = await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    // The account menu lives in the computer's group, which a phone never shows.
    expect(avatar.closest('.lg\\:flex')).toHaveClass('hidden');
    const menuButton = within(banner()).getByRole('button', { name: en.header.openMenu });
    expect(menuButton).toHaveAttribute('aria-haspopup', 'dialog');
    expect(menuButton.closest('.lg\\:hidden')).not.toBeNull();
  });

  it('opens the phone menu: the public name, the tiles with Saved and Settings, no tile alone on a row, sign out', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SiteHeader />, { client });
    await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    await user.click(within(banner()).getByRole('button', { name: en.header.openMenu }));
    const menu = screen.getByRole('dialog', { name: en.header.menu });
    const profile = within(menu).getByRole('link', { name: new RegExp(en.mySpace.menu) });
    expect(profile).toHaveAttribute('href', '/u/user-1');
    // The same name the profile shows, never the full name.
    expect(profile).toHaveTextContent('@anna.b');
    expect(within(menu).queryByText('Anna Bērziņa')).toBeNull();

    const tiles = menu.querySelector('ul.grid') as HTMLElement;
    const links = within(tiles).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      [en.header.messages, '/messages'],
      [dealsEn.notifications.title, '/notifications'],
      [dealsEn.dealsMenu.myDeals, '/bookings'],
      [dealsEn.dealsMenu.wallet, '/wallet'],
      [en.saved.title, '/saved'],
      [en.header.settings, '/settings'],
    ]);
    // Two columns and an even number of tiles: every row is full.
    expect(tiles).toHaveClass('grid-cols-2');
    expect(links.length % 2).toBe(0);
    // Settings has one place in the menu: its tile.
    expect(within(menu).getAllByRole('link', { name: en.header.settings })).toHaveLength(1);
    const languages = within(menu).getByRole('navigation', { name: en.language.label });
    expect(within(languages).getAllByRole('link')).toHaveLength(3);
    expect(within(menu).getByRole('button', { name: en.header.signOut })).toBeInTheDocument();
  });

  it('marks the open page’s tile in the phone menu, Saved too', async () => {
    pathname = '/saved';
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(testUser()));
    renderWithSession(<SiteHeader />, { client });
    await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    await user.click(within(banner()).getByRole('button', { name: en.header.openMenu }));
    const menu = screen.getByRole('dialog', { name: en.header.menu });
    expect(within(menu).getByRole('link', { name: en.saved.title })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the first name in the phone menu before a username is chosen', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(testUser({ username: null })));
    renderWithSession(<SiteHeader />, { client });
    await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    await user.click(within(banner()).getByRole('button', { name: en.header.openMenu }));
    const menu = screen.getByRole('dialog', { name: en.header.menu });
    const profile = within(menu).getByRole('link', { name: new RegExp(en.mySpace.menu) });
    expect(within(profile).getByText('Anna')).toBeInTheDocument();
    expect(within(menu).queryByText('Anna Bērziņa')).toBeNull();
  });

  it('lists the pages in the phone menu: Home, Catalog — no How it works, no What is Yoyo (T-083, T-113)', async () => {
    for (const who of [null, testUser()]) {
      const user = userEvent.setup();
      const { client } = fakeApi(meRoute(who));
      const { unmount } = renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole(who ? 'button' : 'link', {
        name: who ? new RegExp(`^${en.header.account}`) : en.header.signIn,
      });
      await user.click(within(banner()).getByRole('button', { name: en.header.openMenu }));
      const menu = screen.getByRole('dialog', { name: en.header.menu });
      const pages = within(menu).getByRole('navigation', { name: en.nav.main });
      expect(
        within(pages)
          .getAllByRole('link')
          .map((l) => [l.textContent, l.getAttribute('href')]),
      ).toEqual([
        [en.nav.home, '/'],
        [en.nav.catalog, '/c'],
      ]);
      // How it works left the phone menu too (owner); the footer keeps it.
      expect(menu.querySelector('a[href="/how-it-works"]')).toBeNull();
      expect(menu.querySelector('a[href="/what-is-yoyo"]')).toBeNull();
      unmount();
    }
  });

  it('gives a visitor no account tiles in the phone menu, only lending and the one Sign in (T-123)', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SiteHeader />, { client });
    await within(banner()).findByRole('link', { name: en.header.signIn });
    await user.click(within(banner()).getByRole('button', { name: en.header.openMenu }));
    const menu = screen.getByRole('dialog', { name: en.header.menu });
    expect(within(menu).queryByRole('link', { name: en.saved.title })).toBeNull();
    expect(within(menu).queryByRole('link', { name: en.header.settings })).toBeNull();
    expect(within(menu).getByRole('link', { name: en.header.signIn })).toHaveAttribute('href', '/login');
    expect(within(menu).queryByRole('link', { name: en.header.signUp })).toBeNull();
    expect(menu.querySelector('a[href^="/register"]')).toBeNull();
  });

  it('has no tab bar on the phone website (owner, 2026-12-10: the menu carries the navigation)', async () => {
    const { client } = fakeApi(meRoute(testUser()));
    const { container } = renderWithSession(<SiteHeader />, { client });
    await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
    expect(container.querySelector('[data-tab-bar]')).toBeNull();
  });

  describe('in the installed app (display-mode: standalone)', () => {
    beforeEach(() => {
      window.matchMedia = (query: string) =>
        ({
          matches: query.includes('display-mode: standalone'),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList;
    });
    afterEach(() => stubMatchMedia(false));

    it('gives phones a tab bar: home, catalog, lend, messages, you', async () => {
      const { client } = fakeApi(meRoute(testUser()));
      const { container } = renderWithSession(<SiteHeader />, { client });
      await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
      const bar = container.querySelector('[data-tab-bar]') as HTMLElement;
      expect(within(bar).getByRole('link', { name: en.nav.home })).toHaveAttribute('href', '/');
      expect(within(bar).getByRole('link', { name: en.nav.catalog })).toHaveAttribute('href', '/c');
      expect(within(bar).getByRole('link', { name: en.header.lendItem })).toHaveAttribute(
        'href',
        '/listings/new',
      );
      expect(within(bar).getByRole('link', { name: en.header.messages })).toHaveAttribute(
        'href',
        '/messages',
      );
      expect(within(bar).getByRole('link', { name: en.nav.you })).toHaveAttribute('href', '/u/user-1');
    });

    it.each(['/u/user-1', '/saved', '/settings/profile', '/bookings', '/wallet'])(
      'lights You on %s',
      async (at) => {
        pathname = at;
        const { client } = fakeApi(meRoute(testUser()));
        const { container } = renderWithSession(<SiteHeader />, { client });
        await within(banner()).findByRole('button', { name: new RegExp(`^${en.header.account}`) });
        const bar = container.querySelector('[data-tab-bar]') as HTMLElement;
        expect(within(bar).getByRole('link', { name: en.nav.you })).toHaveAttribute('aria-current', 'page');
      },
    );

    it('lets a visitor sign in from the You tab', async () => {
      const { client } = fakeApi(meRoute(null));
      const { container } = renderWithSession(<SiteHeader />, { client });
      const bar = await waitFor(() => {
        const found = container.querySelector('[data-tab-bar]');
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      expect(await within(bar).findByRole('link', { name: en.header.signIn })).toHaveAttribute(
        'href',
        '/login',
      );
    });
  });
});
