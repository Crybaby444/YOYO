'use client';

import { useTranslations } from 'next-intl';
import { ShareButton } from '@/components/catalog/ShareButton';
import { MessageOwnerButton } from '@/components/chat/MessageOwnerButton';
import { ProfileMoreMenu } from '@/components/profile/ProfileMoreMenu';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useFollowersOf } from '@/lib/people/queries';
import { useSession } from '@/lib/session/SessionProvider';
import { FollowButton } from './FollowButton';
import { PersonCard } from './PersonCard';

/**
 * On a phone the main buttons share the line equally, smaller in a header under 22rem (a 320px phone), and go
 * under each other only where their words still do not fit; the round button keeps its place at the end. From a
 * 32rem header (a computer) they are one compact group sized to their words, on the edge of the name above them
 * (owner: no stretched bar). Every action is 44px high, a finger's target, the round one 44px across.
 */
const ROW = 'flex w-full gap-2 @lg:w-auto @lg:self-start';
const MAINS =
  'flex min-w-0 flex-1 flex-wrap gap-2 @lg:flex-none @max-[22rem]:[&_:is(a,button)]:px-2.5 @max-[22rem]:[&_:is(a,button)]:text-xs';
const MAIN = 'min-h-11 flex-1 whitespace-nowrap @lg:flex-none @lg:px-6';

/**
 * A profile's actions (owner, 2026-12-11): on someone else's Follow, Message and "⋯" (share, report); on your
 * own the same row with Edit profile and a round Share in their places (owner: your header is
 * the one others see, plus the way to edit it). Your deals, wallet and messages live in the header and the
 * account menu.
 */
export function ProfileActions({ userId, name }: { userId: string; name: string }) {
  const t = useTranslations('profile');
  const { status, user } = useSession();

  // Whose profile this is shows only with the session: until then the row keeps its place, so your own
  // profile never flashes "Follow".
  if (status === 'loading') {
    return (
      <div className={ROW} aria-hidden="true" data-profile-actions="loading">
        <span className="bg-ink/10 rounded-pill h-11 flex-1 @lg:w-40 @lg:flex-none" />
        <span className="bg-ink/10 rounded-pill size-11 shrink-0" />
      </div>
    );
  }
  if (user?.id === userId) {
    return (
      <div className={ROW} data-profile-actions="own">
        <div className={MAINS}>
          <Button variant="ghost" href="/settings/profile" className={MAIN}>
            {t('edit')}
          </Button>
        </div>
        <ShareButton title={name} withoutQuery label={t('share')} />
      </div>
    );
  }
  return (
    <div className={ROW} data-profile-actions="other">
      <div className={MAINS}>
        <FollowButton userId={userId} name={name} className={MAIN} />
        <MessageOwnerButton ownerId={userId} label={t('message')} size="md" className={MAIN} />
      </div>
      <ProfileMoreMenu userId={userId} name={name} />
    </div>
  );
}

/** Who follows the person, asked for only when opened. */
export function FollowersDialog({
  userId,
  name,
  open,
  onClose,
}: {
  userId: string;
  name: string;
  open: boolean;
  onClose(): void;
}) {
  const t = useTranslations('profile');
  const people = useFollowersOf(userId, open);
  return (
    <Dialog open={open} onClose={onClose} title={t('followersOf', { name })}>
      {people.isPending ? (
        <p className="text-ink/70">{t('loading')}</p>
      ) : people.isError ? (
        <div className="flex flex-col items-start gap-4">
          <p role="alert">{t('followersFailed')}</p>
          <Button variant="ghost" onClick={() => void people.refetch()}>
            {t('retry')}
          </Button>
        </div>
      ) : people.data.length === 0 ? (
        <p className="text-ink/70">{t('noFollowers', { name })}</p>
      ) : (
        // A person's card is the list item itself; following a link to a profile closes the list.
        <ul
          className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto text-left"
          onClick={(event) => (event.target as HTMLElement).closest('a') && onClose()}
        >
          {people.data.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </ul>
      )}
    </Dialog>
  );
}
