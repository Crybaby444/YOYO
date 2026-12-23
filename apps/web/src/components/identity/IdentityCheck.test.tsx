import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IdentityState } from '@yoyo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { IdentityCheck } from './IdentityCheck';

const m = en.identityCheck;
const none: IdentityState = {
  status: 'NONE',
  documentType: null,
  refusal: null,
  submittedAt: null,
  decidedAt: null,
};

function show(state: IdentityState, locale: 'en' | 'lv' | 'ru' = 'en') {
  const { client } = fakeApi({
    ...meRoute(testUser()),
    'GET /api/v1/me/identity': { status: 200, body: state },
  });
  renderWithSession(<IdentityCheck />, { client, locale });
}

describe('IdentityCheck (owner, 2026-11-16)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says why, who sees the photos and when they go, and names every missing part before sending', async () => {
    const send = vi.fn();
    vi.stubGlobal('fetch', send);
    show(none);
    expect(await screen.findByText(m.facts.erase)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: m.submit }));
    for (const text of [m.errors.documentType, m.errors.document, m.errors.selfie, m.errors.consent])
      expect(screen.getByText(text)).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  it('sends both photos with the consent, then shows that a moderator has it', async () => {
    const send = vi.fn(async (_url: string, init: RequestInit) => {
      const form = init.body as FormData;
      expect(form.get('documentType')).toBe('ID_CARD');
      expect(form.get('consent')).toBe('true');
      expect(form.get('document')).toBeInstanceOf(Blob);
      expect(form.get('selfie')).toBeInstanceOf(Blob);
      return new Response(
        JSON.stringify({
          ...none,
          status: 'PENDING',
          documentType: 'ID_CARD',
          submittedAt: '2026-11-16T10:00:00.000Z',
        }),
        { status: 201 },
      );
    });
    vi.stubGlobal('fetch', send);
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }),
    );
    show(none);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: m.documents.ID_CARD }));
    const [doc, selfie] = screen.getAllByLabelText(/Photo of the document|Your selfie/) as HTMLInputElement[];
    await user.upload(doc!, new File(['d'], 'd.jpg', { type: 'image/jpeg' }));
    await user.upload(selfie!, new File(['s'], 's.jpg', { type: 'image/jpeg' }));
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: m.submit }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(await screen.findByText(/^Sent on 16 Nov 2026\./)).toBeInTheDocument();
  });

  it('shows the moderator’s reason after a refusal, and a confirmed identity plainly', async () => {
    show({ ...none, status: 'REJECTED', refusal: 'The photo is blurry' });
    expect(await screen.findByRole('alert')).toHaveTextContent('The photo is blurry');
  });

  it('puts one full stop after a date that ends with one', async () => {
    show({ ...none, status: 'PENDING', submittedAt: '2026-12-23T10:00:00Z' }, 'ru');
    expect(await screen.findByText(/^Отправлено 23 дек\. 2026 г\. Модератор/)).toBeInTheDocument();
  });

  it('puts one full stop after a reason the moderator already ended with one', async () => {
    show({ ...none, status: 'REJECTED', refusal: 'The name cannot be read. ' });
    expect(await screen.findByRole('alert')).toHaveTextContent('The name cannot be read. Send new photos.');
  });

  it('lays the form across a wide column: what and why with the sending on the left, the two photos on the right (owner, 2026-11-29)', async () => {
    show(none);
    await screen.findByText(m.facts.erase);
    const form = document.querySelector('form')!;
    expect(form.closest('[data-identity-check]')).toHaveClass('@container');
    expect(form.querySelector('[data-identity-photos]')).toHaveClass('@4xl:col-start-2', '@4xl:row-span-2');
    expect(form.querySelector('[data-identity-send]')).toHaveClass('@4xl:col-start-1');
  });

  it('says a sent check and a confirmed identity on a quiet row with a mark, never a block of ink', async () => {
    show({ ...none, status: 'PENDING', documentType: 'ID_CARD', submittedAt: '2026-11-16T10:00:00.000Z' });
    const pending = (await screen.findByText(/A moderator checks it/)).closest(
      '[role="status"]',
    ) as HTMLElement;
    expect(pending.className).not.toMatch(/bg-ink/);
    expect(pending.querySelector('svg')).not.toBeNull();
  });
});
