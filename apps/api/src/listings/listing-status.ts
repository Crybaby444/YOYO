import type { ListingStatus } from '@yoyo/shared';

/**
 * What happens to a listing. `edit` is any change by the owner; `takedown` is a moderator acting on a
 * report. There is no review step: a listing goes live when its owner publishes it (owner, 2026-12-18).
 */
export type ListingAction = 'submit' | 'takedown' | 'hide' | 'unhide' | 'edit' | 'delete';

/** `REMOVED`: the listing is deleted for good (it was never public). */
type NextStatus = ListingStatus | 'REMOVED';

const LIVE: ReadonlySet<ListingStatus> = new Set(['PUBLISHED', 'HIDDEN']);

/**
 * The only table of listing status changes (plan 6, Task 2; pre-moderation dropped 2026-12-18).
 * Returns the status after `action`, or null when the action is not allowed in `current` (the API
 * answers 409 INVALID_STATUS).
 *
 * | From                       | Action           | To                                   |
 * |----------------------------|------------------|--------------------------------------|
 * | DRAFT, REJECTED            | submit           | PUBLISHED                            |
 * | PUBLISHED, HIDDEN          | takedown         | REJECTED (a moderator, on a report)  |
 * | PUBLISHED                  | hide             | HIDDEN                               |
 * | HIDDEN                     | unhide           | PUBLISHED                            |
 * | any but ARCHIVED           | edit             | unchanged                            |
 * | DRAFT, REJECTED            | delete           | REMOVED                              |
 * | PUBLISHED, HIDDEN, PENDING | delete           | ARCHIVED                             |
 * | ARCHIVED                   | anything         | not allowed                          |
 *
 * PENDING_REVIEW stays in the schema only for listings sent before the change; a one-off script
 * publishes them (docs/RELEASE-DAY.md). Whether a deleted listing is removed or archived is finally
 * decided by `publishedAt`: one that was ever published is archived (deals that point at it keep their
 * item), one that never was is removed, whatever its status.
 */
export function nextStatus(current: ListingStatus, action: ListingAction): NextStatus | null {
  if (current === 'ARCHIVED') return null;
  switch (action) {
    case 'submit':
      return current === 'DRAFT' || current === 'REJECTED' ? 'PUBLISHED' : null;
    case 'takedown':
      return LIVE.has(current) ? 'REJECTED' : null;
    case 'hide':
      return current === 'PUBLISHED' ? 'HIDDEN' : null;
    case 'unhide':
      return current === 'HIDDEN' ? 'PUBLISHED' : null;
    case 'edit':
      return current;
    case 'delete':
      return current === 'DRAFT' || current === 'REJECTED' ? 'REMOVED' : 'ARCHIVED';
  }
}
