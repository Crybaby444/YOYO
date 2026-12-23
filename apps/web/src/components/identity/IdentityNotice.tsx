'use client';

import { useTranslations } from 'next-intl';
import { completeProfileHref, profileFinished } from '@/components/settings/sections';
import { Button } from '@/components/ui/Button';
import { usePathname } from '@/i18n/navigation';
import { useProviders } from '@/lib/auth/providers';
import { useIdentityState } from '@/lib/identity/queries';
import { useSession } from '@/lib/session/SessionProvider';

/**
 * What a signed-in person still needs before they can lend or rent (owner, 2026-11-16), or null when
 * nothing: a username (Settings → Profile) and the two sign-up ticks (Settings → Account), then an identity confirmed by a moderator.
 */
export function useDealReadiness(): 'ready' | 'profile' | 'identity' | 'pending' | 'unknown' {
  const { status, user } = useSession();
  const providers = useProviders();
  const required = providers.data?.identityRequired ?? true;
  const needsCheck =
    status === 'authenticated' && !!user && user.role !== 'ADMIN' && required && !user.identityVerified;
  const check = useIdentityState(needsCheck);
  if (status !== 'authenticated' || !user || user.role === 'ADMIN') return 'ready';
  if (!profileFinished(user)) return 'profile';
  if (!providers.data) return 'unknown';
  if (!needsCheck) return 'ready';
  return check.data?.status === 'PENDING' ? 'pending' : 'identity';
}

/**
 * The box shown in place of "Publish" or "Request to rent" until the person is ready. `expensive`:
 * a deal of high value asks for a confirmed identity even where ordinary rentals do not (audit D4).
 * `back`: where to return when it is done; this page's address by default.
 */
export function IdentityNotice({
  action,
  readiness,
  back,
}: {
  action: 'lend' | 'rent' | 'expensive';
  readiness: ReturnType<typeof useDealReadiness>;
  back?: string | undefined;
}) {
  const t = useTranslations('identityCheck.notice');
  const pathname = usePathname();
  const { user } = useSession();
  if (readiness === 'ready' || readiness === 'unknown') return null;
  const next = back ?? pathname;
  const href =
    readiness === 'profile' && user
      ? completeProfileHref(user, next)
      : `/verify-identity?next=${encodeURIComponent(next)}`;
  return (
    <div
      role="status"
      className="border-ink/20 rounded-media flex flex-col items-start gap-3 border p-4"
      data-identity-notice={readiness}
    >
      <p className="text-base leading-relaxed">
        {t(`${readiness}.${readiness === 'profile' && action === 'expensive' ? 'rent' : action}`)}
      </p>
      {readiness !== 'pending' && (
        <Button size="md" href={href}>
          {t(`${readiness}.button`)}
        </Button>
      )}
    </div>
  );
}
