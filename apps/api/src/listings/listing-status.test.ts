import { type ListingStatus } from '@yoyo/shared';
import { describe, expect, it } from 'vitest';
import { nextStatus } from './listing-status';

describe('nextStatus', () => {
  it('publishes drafts and rejected listings at once: no review step (owner, 2026-12-18)', () => {
    expect(nextStatus('DRAFT', 'submit')).toBe('PUBLISHED');
    expect(nextStatus('REJECTED', 'submit')).toBe('PUBLISHED');
    for (const status of ['PENDING_REVIEW', 'PUBLISHED', 'HIDDEN', 'ARCHIVED'] as const) {
      expect(nextStatus(status, 'submit'), status).toBeNull();
    }
  });

  it('takes a live listing down (a moderator acting on a report): it needs changes before it returns', () => {
    expect(nextStatus('PUBLISHED', 'takedown')).toBe('REJECTED');
    expect(nextStatus('HIDDEN', 'takedown')).toBe('REJECTED');
    for (const status of ['DRAFT', 'PENDING_REVIEW', 'REJECTED', 'ARCHIVED'] as const) {
      expect(nextStatus(status, 'takedown'), status).toBeNull();
    }
  });

  it('hides published listings and shows hidden ones again', () => {
    expect(nextStatus('PUBLISHED', 'hide')).toBe('HIDDEN');
    expect(nextStatus('HIDDEN', 'unhide')).toBe('PUBLISHED');
    expect(nextStatus('DRAFT', 'hide')).toBeNull();
    expect(nextStatus('PUBLISHED', 'unhide')).toBeNull();
  });

  it('keeps a live listing live on any edit, content or terms: nothing goes back to review', () => {
    expect(nextStatus('PUBLISHED', 'edit')).toBe('PUBLISHED');
    expect(nextStatus('HIDDEN', 'edit')).toBe('HIDDEN');
  });

  it('keeps drafts, rejected listings and listings in review where they are on any edit', () => {
    for (const status of ['DRAFT', 'REJECTED', 'PENDING_REVIEW'] as const) {
      expect(nextStatus(status, 'edit')).toBe(status);
    }
  });

  it('removes drafts and rejected listings, and archives listings that were live', () => {
    expect(nextStatus('DRAFT', 'delete')).toBe('REMOVED');
    expect(nextStatus('REJECTED', 'delete')).toBe('REMOVED');
    expect(nextStatus('PUBLISHED', 'delete')).toBe('ARCHIVED');
    expect(nextStatus('HIDDEN', 'delete')).toBe('ARCHIVED');
    expect(nextStatus('PENDING_REVIEW', 'delete')).toBe('ARCHIVED');
  });

  it('refuses everything on an archived listing', () => {
    const actions = ['submit', 'takedown', 'hide', 'unhide', 'edit', 'delete'] as const;
    for (const action of actions) expect(nextStatus('ARCHIVED' as ListingStatus, action), action).toBeNull();
    expect(nextStatus('ARCHIVED', 'edit')).toBeNull();
  });
});
