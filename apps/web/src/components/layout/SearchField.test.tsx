import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SearchField } from './SearchField';

let pathname = '/';
vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

const headerBox = () => document.querySelector<HTMLElement>('[data-header-search]')!;
const headerField = () => screen.getByRole('combobox', { name: en.nav.search, hidden: true });

// jsdom lays nothing out, so every element would count as hidden (`offsetParent === null`), as on a phone.
const offsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!;
beforeEach(() => {
  pathname = '/';
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get: () => document.body,
  });
});
afterEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', offsetParent);
});

describe('SearchField on the home (T-112: the home has no search box of its own any more)', () => {
  it('is there on the home from the first paint, and the slash key and Ctrl K reach it', async () => {
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SearchField />, { client });
    expect(headerBox()).not.toHaveAttribute('data-away');
    expect(headerBox()).not.toHaveAttribute('inert');
    expect(headerBox()).not.toHaveClass('invisible');
    await user.keyboard('/');
    expect(headerField()).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('{Control>}k{/Control}');
    expect(headerField()).toHaveFocus();
  });

  it('is always there on every other page', async () => {
    pathname = '/search';
    const user = userEvent.setup();
    const { client } = fakeApi(meRoute(null));
    renderWithSession(<SearchField />, { client });
    expect(headerBox()).not.toHaveAttribute('data-away');
    expect(headerBox()).not.toHaveAttribute('inert');
    await user.keyboard('/');
    expect(headerField()).toHaveFocus();
  });
});
