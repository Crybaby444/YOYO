import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { ApiError } from '@/lib/session/api-error';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { useErrorText } from './error-text';

function Text({ error }: { error: unknown }) {
  return <p>{useErrorText()(error)}</p>;
}

const show = (error: unknown) =>
  renderWithSession(<Text error={error} />, { client: fakeApi(meRoute(null)).client });

describe('useErrorText without an answer', () => {
  it('blames the connection only when the request could not be sent', () => {
    show(ApiError.network(new TypeError('Failed to fetch')));
    expect(screen.getByText(en.errors.NETWORK)).toBeVisible();
  });

  it('says it is our side when the server took the request and never answered', () => {
    show(ApiError.network(new DOMException('No answer', 'TimeoutError')));
    expect(screen.getByText(en.errors.INTERNAL)).toBeVisible();
  });
});
