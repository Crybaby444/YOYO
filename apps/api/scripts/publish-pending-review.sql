-- One-off (owner 2026-12-18): listings go live without review, so every listing still waiting
-- in the old review queue (status PENDING_REVIEW) is published. Run once, at the release that ships
-- this change, AFTER the new API is deployed (so no new PENDING_REVIEW rows appear). The command is in
-- docs/RELEASE-DAY.md. Safe to run twice: the second run changes nothing.
--
-- A listing in review was complete when it was sent, and the API keeps listings in review complete,
-- so nothing incomplete goes live. The first publication date is kept when there is one (a listing
-- that was live before and went back to review after an edit). The version counts up, as on every
-- status change, so an editor open on the old version reloads instead of overwriting.
-- Followers and saved searches are not told about these listings (the API does that only when the
-- owner publishes); the catalog shows them at once.

BEGIN;

SELECT count(*) AS waiting_before FROM "Listing" WHERE "status" = 'PENDING_REVIEW';

UPDATE "Listing"
SET "status" = 'PUBLISHED',
    "publishedAt" = COALESCE("publishedAt", "submittedAt", now()),
    "version" = "version" + 1
WHERE "status" = 'PENDING_REVIEW';

SELECT count(*) AS waiting_after FROM "Listing" WHERE "status" = 'PENDING_REVIEW';

COMMIT;
