import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { startTransition } from 'react';
import { describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import ru from '../../../messages/ru.json';
import { renderWithIntl } from '@/test/render';
import CatalogErrorPage from './c/error';
import LocaleError from './error';

describe('error page', () => {
  it('explains the failure in the visitor language and asks the server again on retry', async () => {
    const retry = vi.fn();
    renderWithIntl(<LocaleError error={new Error('boom')} retry={retry} />);

    expect(screen.getByRole('heading', { level: 1, name: en.error.title })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: en.error.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: en.error.back })).toHaveAttribute('href', '/');
  });

  it('keeps the visitor on their language', () => {
    renderWithIntl(<LocaleError error={new Error('boom')} retry={() => {}} />, 'ru');
    expect(screen.getByRole('heading', { level: 1, name: ru.error.title })).toBeVisible();
    expect(screen.getByRole('link', { name: ru.error.back })).toHaveAttribute('href', '/ru');
  });

  it('never shows the raw error message to visitors', () => {
    renderWithIntl(<LocaleError error={new Error('SELECT * FROM secrets failed')} retry={() => {}} />);
    expect(screen.queryByText(/SELECT \* FROM secrets/)).toBeNull();
  });

  it.each([
    ['every page', LocaleError, en.error.retry],
    ['the catalog', CatalogErrorPage, en.catalog.error.retry],
  ])('%s: "Try again" is busy until the server has answered', async (_, ErrorPage, label) => {
    let answer = () => {};
    // As Next's own `retry`: a transition that lasts until the server's answer.
    const retry = () => startTransition(() => new Promise<void>((done) => (answer = done)));
    renderWithIntl(<ErrorPage error={new Error('boom')} retry={retry} />);
    await userEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-busy', 'true');
    await act(async () => answer());
    expect(screen.getByRole('button', { name: label })).not.toHaveAttribute('aria-busy');
  });
});
