'use client';

import type { BookingView } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useDealConversation } from '@/lib/chat/queries';
import { Thread } from './MessagesView';
import { Sheet } from '@/components/ui/Sheet';

/**
 * The deal's own chat (owner, 2026-11-16: deals have their own chat; Messages are personal): write to the
 * other side next to the steps; deal steps appear in it as lines. On a phone it stands above the steps:
 * under them it was near the middle of a page four screens long. The card itself is its frame there, and all of
 * it stands on the card's edge: a second frame inside took 42px from every line.
 */
export function DealChat({ booking }: { booking: BookingView }) {
  const t = useTranslations('chat');
  const conversation = useDealConversation(booking.id, booking.viewerRole !== 'ADMIN');
  if (booking.viewerRole === 'ADMIN') return null;
  return (
    <Sheet aria-labelledby="deal-chat" className="flex flex-col gap-3 max-sm:-order-1" data-deal-chat="">
      <h2 id="deal-chat" className="type-block">
        {t('inDealTitle')}
      </h2>
      <div className="rounded-media border-ink/15 bg-surface flex h-[min(34rem,70svh)] flex-col overflow-hidden border max-sm:-mx-5 max-sm:-mb-5 max-sm:h-auto max-sm:max-h-[min(28rem,70svh)] max-sm:rounded-t-none max-sm:border-x-0 max-sm:border-b-0 max-sm:[&>[role=log]]:px-5 max-sm:[&>form]:px-5 max-sm:[&>form>p]:px-0 max-sm:[&>header]:px-5">
        {conversation.data ? (
          <Thread id={conversation.data.id} inDeal />
        ) : (
          <div aria-busy="true" className="flex-1" />
        )}
      </div>
    </Sheet>
  );
}
