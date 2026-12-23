import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { apiError, fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { ProfileForm } from './ProfileForm';

const push = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({
    push,
    replace,
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const bar = en.settings.saveBar;
const p = en.settings.profile;
const NAME = en.auth.fields.fullName;

const anna = testUser({ name: 'Anna Bērziņa', username: 'anna.b', city: 'Rīga', about: 'Tools.' });

/** The public profile the preview takes its numbers from. */
const publicProfile: FakeRoutes = {
  'GET /api/v1/users/user-1': {
    status: 200,
    body: {
      user: {
        id: 'user-1',
        name: '@anna.b',
        firstName: 'Anna',
        username: 'anna.b',
        city: 'Rīga',
        about: 'Tools.',
        memberSince: '2026-11-01T10:00:00.000Z',
        emailVerified: true,
        phoneVerified: false,
        identityVerified: true,
        completedDeals: 7,
        listingCount: 12,
        rating: 4.8,
        reviewCount: 3,
        responseMinutes: null,
        followers: 34,
        following: 5,
      },
      listings: [],
    },
  },
};

const echo: FakeRoutes = {
  'PATCH /api/v1/me': (body) => ({ status: 200, body: { user: { ...anna, ...(body as object) } } }),
};

function renderProfile(routes: FakeRoutes = echo, user = anna) {
  const { client, calls } = fakeApi({ ...meRoute(user), ...publicProfile, ...routes });
  const view = renderWithSession(<ProfileForm user={user} />, { client });
  return { calls, ...view };
}

const preview = () => document.querySelector('[data-profile-preview]') as HTMLElement;
const saveBar = () => document.querySelector('[data-save-bar]') as HTMLElement;

describe('ProfileForm', () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('starts from the profile, with no save bar until something changes', async () => {
    renderProfile();
    expect(screen.getByLabelText(NAME, { exact: true })).toHaveValue('Anna Bērziņa');
    expect(screen.getByLabelText(en.auth.fields.username)).toHaveValue('anna.b');
    expect(screen.getByLabelText(p.city)).toHaveValue('Rīga');
    expect(screen.getByLabelText(p.about)).toHaveValue('Tools.');
    expect(saveBar()).toHaveAttribute('data-save-bar', 'hidden');
    expect(saveBar()).not.toBeVisible();
    expect(screen.queryByRole('button', { name: bar.save })).toBeNull();
  });

  it('says that others see only the first name and the full name goes on contracts', () => {
    renderProfile();
    expect(screen.getByLabelText(NAME, { exact: true })).toHaveAccessibleDescription(
      en.auth.register.fullNameHint,
    );
    expect(en.auth.register.fullNameHint).toMatch(/Others see your first name/);
    expect(en.auth.register.fullNameHint).toMatch(/rental contracts/);
  });

  it('draws the profile header as others see it and redraws it as you type', async () => {
    const user = userEvent.setup();
    renderProfile();
    const header = preview();
    // The numbers come from the public profile.
    await waitFor(() => expect(within(header).getByText('12')).toBeInTheDocument());
    expect(within(header).getByText('34')).toBeInTheDocument();
    expect(within(header).getByText('7')).toBeInTheDocument();
    expect(within(header).getByText('Anna')).toBeInTheDocument();
    expect(within(header).getByText('@anna.b')).toBeInTheDocument();
    expect(within(header).getByText('Rīga · On Yoyo since November 2026')).toBeInTheDocument();
    expect(within(header).getByRole('img', { name: en.profile.hero.verified })).toBeInTheDocument();
    // Nothing in it to press, no second h1, never the surname.
    expect(within(header).queryAllByRole('button')).toHaveLength(0);
    expect(within(header).queryAllByRole('heading')).toHaveLength(0);
    expect(header).not.toHaveTextContent('Bērziņa');

    const name = screen.getByLabelText(NAME, { exact: true });
    await user.clear(name);
    await user.type(name, 'Jānis Ozols');
    await user.clear(screen.getByLabelText(en.auth.fields.username));
    await user.type(screen.getByLabelText(en.auth.fields.username), 'janis.o');
    await user.clear(screen.getByLabelText(p.city));
    await user.type(screen.getByLabelText(p.city), 'Jelgava');
    await user.type(screen.getByLabelText(p.about), ' Bikes too.');

    expect(within(header).getByText('Jānis')).toBeInTheDocument();
    expect(within(header).getByText('@janis.o')).toBeInTheDocument();
    expect(within(header).getByText(/^Jelgava · /)).toBeInTheDocument();
    expect(within(header).getByText('Tools. Bikes too.')).toBeInTheDocument();
    expect(header).not.toHaveTextContent('Ozols');
  });

  it('shows the bar while there are changes; Discard puts the saved profile back', async () => {
    const user = userEvent.setup();
    const { calls } = renderProfile();
    const city = screen.getByLabelText(p.city);
    await user.clear(city);
    await user.type(city, 'Liepāja');

    expect(saveBar()).toHaveAttribute('data-save-bar', 'dirty');
    expect(within(saveBar()).getByRole('status')).toHaveTextContent(bar.unsaved);
    await user.click(screen.getByRole('button', { name: bar.discard }));

    expect(city).toHaveValue('Rīga');
    expect(saveBar()).toHaveAttribute('data-save-bar', 'hidden');
    expect(within(preview()).getByText(/^Rīga · /)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false);
  });

  it('typing a field back to what was saved is no change', async () => {
    const user = userEvent.setup();
    renderProfile();
    const city = screen.getByLabelText(p.city);
    await user.type(city, 'x');
    expect(saveBar()).toHaveAttribute('data-save-bar', 'dirty');
    await user.type(city, '{Backspace}');
    expect(saveBar()).toHaveAttribute('data-save-bar', 'hidden');
  });

  it('saves the changes and says "Saved" in the bar, which then goes', async () => {
    const user = userEvent.setup();
    const { calls } = renderProfile();
    const name = screen.getByLabelText(NAME, { exact: true });
    await user.clear(name);
    await user.type(name, 'Anna Ozola');
    await user.click(screen.getByRole('button', { name: bar.save }));

    await waitFor(() => expect(saveBar()).toHaveAttribute('data-save-bar', 'saved'));
    expect(within(saveBar()).getByRole('status')).toHaveTextContent(bar.saved);
    expect(screen.queryByRole('button', { name: bar.save })).toBeNull();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      name: 'Anna Ozola',
      city: 'Rīga',
      about: 'Tools.',
    });
    // No toast: the bar says it.
    expect(screen.getAllByText(bar.saved)).toHaveLength(1);
    await waitFor(() => expect(saveBar()).toHaveAttribute('data-save-bar', 'hidden'), { timeout: 4000 });
  });

  it('sends a changed username, and only then', async () => {
    const user = userEvent.setup();
    const { calls } = renderProfile({
      ...echo,
      'GET /api/v1/auth/username-available': { status: 200, body: { available: true } },
    });
    const username = screen.getByLabelText(en.auth.fields.username);
    await user.clear(username);
    await user.type(username, 'anna.ozola');
    await user.click(screen.getByRole('button', { name: bar.save }));
    await waitFor(() => expect(saveBar()).toHaveAttribute('data-save-bar', 'saved'));
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ username: 'anna.ozola' });
  });

  it('keeps Save off while a field is invalid, and says why at the field', async () => {
    const user = userEvent.setup();
    renderProfile();
    const name = screen.getByLabelText(NAME, { exact: true });
    await user.clear(name);

    expect(screen.getByRole('button', { name: bar.save })).toBeDisabled();
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    await user.type(name, 'A');
    await waitFor(() => expect(screen.getByRole('button', { name: bar.save })).toBeEnabled());
    expect(name).not.toHaveAttribute('aria-invalid');
  });

  it('keeps Save off while the username is taken', async () => {
    const user = userEvent.setup();
    renderProfile({
      ...echo,
      'GET /api/v1/auth/username-available': { status: 200, body: { available: false } },
    });
    const username = screen.getByLabelText(en.auth.fields.username);
    await user.clear(username);
    await user.type(username, 'ilze');

    expect(await screen.findByText(en.identity.usernameTaken)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: bar.save })).toBeDisabled();
  });

  it('keeps Save and Discard off while saving', async () => {
    const user = userEvent.setup();
    let answer: (reply: { status: number; body: unknown }) => void = () => {};
    renderProfile({
      'PATCH /api/v1/me': () => new Promise((resolve) => (answer = resolve)),
    });
    await user.type(screen.getByLabelText(p.city), '!');
    await user.click(screen.getByRole('button', { name: bar.save }));

    const save = screen.getByRole('button', { name: bar.save });
    await waitFor(() => expect(save).toBeDisabled());
    expect(save).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('button', { name: bar.discard })).toBeDisabled();
    await act(async () => answer({ status: 200, body: { user: { ...anna, city: 'Rīga!' } } }));
    await waitFor(() => expect(saveBar()).toHaveAttribute('data-save-bar', 'saved'));
  });

  it('counts the characters of "about" up to 500, inside the field', async () => {
    const user = userEvent.setup();
    renderProfile();
    const about = screen.getByLabelText(p.about);
    const counter = document.querySelector('[data-about-counter]') as HTMLElement;
    expect(counter).toHaveTextContent('6 / 500');
    // The counter sits in the textarea's own box, in its corner.
    expect(counter.closest('.relative')).toBe(about.parentElement);
    await user.type(about, ' More');
    expect(counter).toHaveTextContent('11 / 500');
    expect(about).toHaveAttribute('maxLength', '500');
  });

  it('shows the server’s field errors at the fields', async () => {
    const user = userEvent.setup();
    renderProfile({
      'PATCH /api/v1/me': apiError(400, 'VALIDATION_FAILED', { fields: { city: 'Too long' } }),
    });
    await user.type(screen.getByLabelText(p.city), '!');
    await user.click(screen.getByRole('button', { name: bar.save }));

    const city = screen.getByLabelText(p.city);
    await waitFor(() => expect(city).toHaveAttribute('aria-invalid', 'true'));
    expect(city).toHaveFocus();
    expect(saveBar()).toHaveAttribute('data-save-bar', 'dirty');
  });

  it('says a failure of the whole form in the bar, and Discard clears it', async () => {
    const user = userEvent.setup();
    renderProfile({ 'PATCH /api/v1/me': apiError(500, 'INTERNAL') });
    await user.type(screen.getByLabelText(p.city), '!');
    await user.click(screen.getByRole('button', { name: bar.save }));

    const alert = await within(saveBar()).findByRole('alert');
    expect(alert).toBeVisible();
    expect(saveBar()).toHaveAttribute('data-save-bar', 'dirty');
    await user.click(screen.getByRole('button', { name: bar.discard }));
    await user.type(screen.getByLabelText(p.city), '!');
    expect(within(saveBar()).queryByRole('alert')).toBeNull();
  });

  describe('leaving with unsaved changes', () => {
    function link(href: string) {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = 'Somewhere';
      document.body.append(a);
      return a;
    }
    afterEach(() => document.querySelectorAll('body > a').forEach((a) => a.remove()));

    it('asks in its own dialog, not window.confirm; Keep editing stays', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      const user = userEvent.setup();
      renderProfile();
      await user.type(screen.getByLabelText(p.city), '!');
      const away = link('/u/someone');

      const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      fireEvent(away, click);
      expect(click.defaultPrevented).toBe(true);
      const dialog = await screen.findByRole('dialog', { name: bar.leaveTitle });
      expect(dialog).toHaveTextContent(bar.leaveText);
      expect(confirm).not.toHaveBeenCalled();

      await user.click(within(dialog).getByRole('button', { name: bar.keepEditing }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(push).not.toHaveBeenCalled();
      expect(screen.getByLabelText(p.city)).toHaveValue('Rīga!');
    });

    it('Leave goes where the link pointed', async () => {
      const user = userEvent.setup();
      renderProfile();
      await user.type(screen.getByLabelText(p.city), '!');
      fireEvent.click(link('/lv/u/someone?tab=items'));

      const dialog = await screen.findByRole('dialog', { name: bar.leaveTitle });
      await user.click(within(dialog).getByRole('button', { name: bar.leave }));
      expect(push).toHaveBeenCalledWith('/lv/u/someone?tab=items');
    });

    it('lets links go freely without changes, and leaves new tabs and other sites alone', async () => {
      const user = userEvent.setup();
      renderProfile();
      const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
      fireEvent(link('/u/someone'), plain);
      expect(screen.queryByRole('dialog')).toBeNull();

      await user.type(screen.getByLabelText(p.city), '!');
      const blank = link('/u/someone');
      blank.target = '_blank';
      fireEvent.click(blank);
      fireEvent.click(link('https://example.com/elsewhere'));
      fireEvent(
        link('/u/someone'),
        new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true }),
      );
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('holds Back and Forward before the address changes (Navigation API), and repeats them on Leave', async () => {
      const navigation = Object.assign(new EventTarget(), { currentEntry: { index: 3 } });
      Object.defineProperty(window, 'navigation', { value: navigation, configurable: true });
      const go = vi.spyOn(window.history, 'go').mockImplementation(() => {});
      try {
        const user = userEvent.setup();
        renderProfile();
        const traverse = (index: number) =>
          Object.assign(new Event('navigate', { cancelable: true }), {
            navigationType: 'traverse',
            destination: { index },
          });

        // Clean: Back goes.
        const clean = traverse(2);
        navigation.dispatchEvent(clean);
        expect(clean.defaultPrevented).toBe(false);

        await user.type(screen.getByLabelText(p.city), '!');
        const back = traverse(2);
        act(() => void navigation.dispatchEvent(back));
        expect(back.defaultPrevented).toBe(true);
        const dialog = await screen.findByRole('dialog', { name: bar.leaveTitle });
        await user.click(within(dialog).getByRole('button', { name: bar.keepEditing }));
        expect(go).not.toHaveBeenCalled();

        // A link (push) is not a traversal: the click guard has it, not this one.
        const push = Object.assign(new Event('navigate', { cancelable: true }), {
          navigationType: 'push',
          destination: { index: 4 },
        });
        navigation.dispatchEvent(push);
        expect(push.defaultPrevented).toBe(false);

        act(() => void navigation.dispatchEvent(traverse(1)));
        await user.click(
          within(await screen.findByRole('dialog', { name: bar.leaveTitle })).getByRole('button', {
            name: bar.leave,
          }),
        );
        expect(go).toHaveBeenCalledWith(-2);
      } finally {
        go.mockRestore();
        delete (window as { navigation?: unknown }).navigation;
      }
    });

    it('asks before the page is reloaded or closed', async () => {
      const user = userEvent.setup();
      renderProfile();
      const clean = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(clean);
      expect(clean.defaultPrevented).toBe(false);

      await user.type(screen.getByLabelText(p.city), '!');
      const dirty = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });
  });

  describe('asked for by another page (?next=)', () => {
    const NEXT = '/listings/drill';
    beforeEach(() =>
      window.history.replaceState(null, '', `/settings/profile?next=${encodeURIComponent(NEXT)}`),
    );
    afterEach(() => window.history.replaceState(null, '', '/'));

    async function chooseUsername(before: typeof anna) {
      const user = userEvent.setup();
      renderProfile(
        {
          'PATCH /api/v1/me': (body) => ({
            status: 200,
            body: { user: { ...before, ...(body as object) } },
          }),
          'GET /api/v1/auth/username-available': { status: 200, body: { available: true } },
        },
        before,
      );
      await user.type(screen.getByLabelText(en.auth.fields.username), 'anna.new');
      await user.click(await screen.findByRole('button', { name: bar.save }));
    }

    it('goes back there once the username was the last thing missing', async () => {
      await chooseUsername(testUser({ username: null }));
      await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(NEXT));
    });

    it('goes on to the two ticks when they are missing too, still knowing the way back', async () => {
      await chooseUsername(testUser({ username: null, dataConsent: false }));
      await waitFor(() =>
        expect(replace).toHaveBeenCalledExactlyOnceWith(
          `/settings/account?next=${encodeURIComponent(NEXT)}#consents`,
        ),
      );
    });
  });

  it('leaves the language and the consent ticks to Settings → Account', () => {
    renderProfile(echo, testUser({ adultConfirmed: false, dataConsent: false }));
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
