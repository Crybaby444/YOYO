'use client';

import { UsernameSchema, type PublicProfile, type PublicUser } from '@yoyo/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { Link } from '@/i18n/navigation';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';
import { SettingsSection } from './SettingsSection';

/** What the form holds right now (as typed). */
export type ProfileDraft = { name: string; username: string; city: string; about: string };

/**
 * The public profile as it will read with the form's values, the way the API makes it (apps/api
 * common/public-name.ts): the first word of the name, never the surname; `@username`, or the first name while
 * there is none. A username that is not valid yet shows as typed, so the preview follows every key.
 */
export function previewUser(
  user: PublicUser,
  draft: ProfileDraft,
  profile: PublicProfile['user'] | undefined,
): PublicProfile['user'] {
  const firstName = draft.name.trim().split(/\s+/)[0] || null;
  const parsed = UsernameSchema.safeParse(draft.username);
  const username = parsed.success ? parsed.data : draft.username.trim().replace(/^@/, '') || null;
  return {
    listingCount: 0,
    followers: 0,
    following: 0,
    completedDeals: 0,
    rating: null,
    reviewCount: 0,
    responseMinutes: null,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    ...profile,
    id: user.id,
    name: username ? `@${username}` : (firstName ?? user.name),
    firstName,
    username,
    city: draft.city.trim() || null,
    about: draft.about.trim() || null,
    memberSince: profile?.memberSince ?? user.createdAt,
    identityVerified: user.identityVerified,
  };
}

/**
 * The top of Settings → Profile: your profile's header exactly as others see it (the profile's own
 * ProfileHeader), redrawn as you type. Its numbers come from your public profile.
 */
export function ProfilePreview({ user, draft }: { user: PublicUser; draft: ProfileDraft }) {
  const t = useTranslations('settings.profile');
  const client = useApiClient();
  const profile = useQuery({
    queryKey: ['profile-preview', user.id],
    queryFn: async () =>
      (await unwrap(client.GET('/api/v1/users/{id}', { params: { path: { id: user.id } } }))).user,
    staleTime: 60_000,
  });

  return (
    <section aria-labelledby="profile-preview-title" className="flex flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 sm:px-1">
        <h2 id="profile-preview-title" className="type-label text-ink/80">
          {t('previewTitle')}
        </h2>
        <Link
          href={`/u/${user.id}`}
          className="text-ink/75 hover:text-ink text-sm font-bold underline decoration-1 underline-offset-4 max-sm:-my-3 max-sm:py-3"
        >
          {t('openProfile')}
        </Link>
      </header>
      <SettingsSection>
        <p className="text-ink/70 -mb-1 text-sm">{t('previewIntro')}</p>
        <div className="border-ink/10 border-t pt-6 pb-1">
          <ProfileHeader user={previewUser(user, draft, profile.data)} preview={{ pending: !profile.data }} />
        </div>
      </SettingsSection>
    </section>
  );
}
