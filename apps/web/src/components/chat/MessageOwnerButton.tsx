'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useOpenDirect } from '@/lib/chat/queries';
import { useSession } from '@/lib/session/SessionProvider';

/**
 * "Write a message" to a person (an item's owner, or anyone from their profile): opens the personal
 * conversation with them in Messages (owner, 2026-11-16: Messages are personal; a deal has its own chat).
 * `about` is an item to mention: the message box starts with its link. A visitor signs in first.
 */
export function MessageOwnerButton({
  ownerId,
  about,
  label,
  size = 'lg',
  className = '',
}: {
  ownerId: string;
  about?: { id: string; title: string } | undefined;
  label?: string;
  size?: 'lg' | 'md';
  className?: string;
}) {
  const t = useTranslations('chat');
  const { status, user } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const open = useOpenDirect();
  const text = label ?? t('messageOwner');

  if (user?.id === ownerId) return null;
  // While the session is being read the button waits; only a visitor is sent to sign in.
  if (status === 'loading') {
    return (
      <Button variant="ghost" size={size} disabled className={className}>
        {text}
      </Button>
    );
  }
  if (status !== 'authenticated') {
    return (
      <Button
        variant="ghost"
        size={size}
        href={`/login?next=${encodeURIComponent(pathname)}`}
        className={className}
      >
        {text}
      </Button>
    );
  }
  return (
    // No box around the button: in a row (a profile's actions) it is one of the buttons, as it is for a guest.
    <>
      <Button
        variant="ghost"
        size={size}
        className={className}
        loading={open.isPending || open.isSuccess}
        onClick={() =>
          open.mutate(ownerId, {
            onSuccess: (c) =>
              router.push(
                about ? `/messages/${c.id}?about=${encodeURIComponent(about.id)}` : `/messages/${c.id}`,
              ),
          })
        }
      >
        {text}
      </Button>
      {open.isError && (
        <p role="alert" className="w-full text-sm font-semibold">
          {t('sendFailed')}
        </p>
      )}
    </>
  );
}
