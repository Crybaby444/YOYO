import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import siteLv from '../../../messages/site/lv.json';
import { fakeApi, meRoute } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { SiteFooter } from './SiteFooter';

vi.mock('@/i18n/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/navigation')>()),
  usePathname: () => '/terms',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(),
}));

function renderFooter() {
  const { client } = fakeApi(meRoute(null));
  return renderWithSession(<SiteFooter />, { client, locale: 'lv', hasSession: false });
}

describe('SiteFooter', () => {
  it('links every service and legal page in the page language, on the centre axis', () => {
    renderFooter();
    const nav = screen.getByRole('navigation', { name: siteLv.footer.pagesLabel });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      [siteLv.footer.links.howItWorks, '/lv/how-it-works'],
      [siteLv.footer.links.faq, '/lv/faq'],
      [siteLv.footer.links.terms, '/lv/terms'],
      [siteLv.footer.links.privacy, '/lv/privacy'],
      [siteLv.footer.links.cookies, '/lv/cookies'],
    ]);
    // What is Yoyo is merged into the home: no link to it anywhere.
    expect(screen.getByRole('contentinfo').querySelector('a[href$="/what-is-yoyo"]')).toBeNull();
    expect(screen.getByRole('contentinfo').querySelector('[data-footer-body]')).toHaveClass('text-center');
  });

  it('gives the contact address as an email link', () => {
    renderFooter();
    expect(screen.getAllByRole('link', { name: 'support@yoyo.rent' })[0]).toHaveAttribute(
      'href',
      'mailto:support@yoyo.rent',
    );
  });

  it('has no "Before you write" line and no "Lend your things" link; the address stays (owner, T-113)', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo');
    expect(footer.querySelector('[data-before-you-write]')).toBeNull();
    expect(within(footer).queryByText(/Pirms rakstāt/)).toBeNull();
    expect(within(footer).queryByRole('link', { name: 'Iznomāt savas lietas' })).toBeNull();
    expect(footer.querySelector('a[href="/lv/listings/new"]')).toBeNull();
    expect(within(footer).getByRole('link', { name: 'support@yoyo.rent' })).toBeVisible();
  });

  it('repeats nothing the header has: no languages, and no theme choice (one light theme, owner 2026-12-09)', () => {
    renderFooter();
    expect(screen.queryByRole('navigation', { name: siteLv.footer.languageLabel })).toBeNull();
    expect(screen.queryByRole('link', { name: 'English' })).toBeNull();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('is the page footer landmark', () => {
    renderFooter();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('signs off with the wordmark as decoration only, and no tagline or column headings (v16)', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo');
    const mark = footer.querySelector('[data-footer-wordmark]');
    expect(mark).toHaveAttribute('aria-hidden', 'true');
    expect(mark).toHaveTextContent('YOYO');
    expect(within(footer).queryByText(siteLv.footer.tagline)).toBeNull();
    expect(footer.querySelectorAll('h2')).toHaveLength(0);
  });

  it('keeps the documents row centred: no empty item when the cookie settings are off', () => {
    renderFooter();
    const nav = screen.getByRole('navigation', { name: siteLv.footer.pagesLabel });
    const rows = nav.querySelectorAll('ul');
    for (const item of rows[1]!.querySelectorAll('li')) expect(item.textContent?.trim()).not.toBe('');
  });
});
