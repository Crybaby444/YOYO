import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import ru from '../../../messages/ru.json';
import { fakeApi, meRoute, testUser, type FakeRoutes } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { DeleteAccount } from './DeleteAccount';

const replace = vi.fn();
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/settings/account',
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));

const s = en.settings.security;

function renderDelete(
  user: ReturnType<typeof testUser>,
  routes: FakeRoutes = {},
  locale: 'en' | 'ru' = 'en',
) {
  const { client, calls } = fakeApi({ ...meRoute(user), ...routes });
  renderWithSession(<DeleteAccount hasPassword={user.hasPassword} />, { client, locale });
  return calls;
}

describe('DeleteAccount', () => {
  beforeEach(() => replace.mockClear());

  it('for a Google-only account asks for no password (Review Focus 4)', async () => {
    const user = userEvent.setup();
    const calls = renderDelete(testUser({ hasPassword: false }), { 'DELETE /api/v1/me': { status: 204 } });

    await user.click(screen.getByRole('button', { name: s.delete.open }));
    const dialog = screen.getByRole('dialog', { name: s.delete.title });
    expect(within(dialog).queryByLabelText(en.auth.fields.password)).toBeNull();
    await user.type(
      within(dialog).getByLabelText(s.delete.confirmLabel.replace('{word}', s.delete.word)),
      s.delete.word,
    );
    await user.click(within(dialog).getByRole('button', { name: s.delete.submit }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    expect(calls.find((c) => c.method === 'DELETE')?.body).toEqual({});
  });

  it('deletes an account with a password only after the word and the password', async () => {
    const user = userEvent.setup();
    const calls = renderDelete(testUser(), {}, 'ru');
    const d = ru.settings.security.delete;

    await user.click(screen.getByRole('button', { name: d.open }));
    const dialog = screen.getByRole('dialog', { name: d.title });
    const submit = within(dialog).getByRole('button', { name: d.submit });
    expect(submit).toBeDisabled();

    await user.type(
      within(dialog).getByLabelText(d.confirmLabel.replace('{word}', d.word)),
      d.word.toLowerCase(),
    );
    expect(submit).toBeEnabled(); // the word is checked without regard to letter case
    await user.click(submit);
    expect(await within(dialog).findByText(ru.validation.required)).toBeVisible();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
});
