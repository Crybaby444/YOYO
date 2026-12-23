'use client';

import {
  keepPreviousData,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';

/** Who you follow is private: signing out drops these keys with the rest. */
const followKeys = {
  ids: ['following', 'ids'] as const,
  list: ['following', 'list'] as const,
  feed: (page: number) => ['following', 'feed', page] as const,
};

export function useFollowingIds() {
  const client = useApiClient();
  const { status } = useSession();
  return useQuery({
    queryKey: followKeys.ids,
    queryFn: async () => new Set((await unwrap(client.GET('/api/v1/me/following/ids'))).ids),
    enabled: status === 'authenticated',
    staleTime: 60_000,
  });
}

/** Follow or unfollow at once on screen, then tell the API; a failure puts it back. */
export function useToggleFollow(userId: string) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['follow', userId],
    scope: { id: `follow-${userId}` },
    mutationFn: async (follow: boolean) => {
      const path = { params: { path: { id: userId } } };
      await unwrap(
        follow
          ? client.POST('/api/v1/users/{id}/follow', path)
          : client.DELETE('/api/v1/users/{id}/follow', path),
      );
    },
    onMutate: async (follow) => {
      await queryClient.cancelQueries({ queryKey: followKeys.ids });
      await queryClient.cancelQueries({ queryKey: ['people-of', userId] });
      const before = queryClient.getQueryData<Set<string>>(followKeys.ids);
      const next = new Set(before ?? []);
      if (follow) next.add(userId);
      else next.delete(userId);
      queryClient.setQueryData(followKeys.ids, next);
      return { before };
    },
    onError: (_e, _v, ctx) => queryClient.setQueryData(followKeys.ids, ctx?.before),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['following'] });
      // Their followers, the list and the number: the API has just counted you in (or out).
      void queryClient.invalidateQueries({ queryKey: ['people-of', userId] });
    },
  });
}

export function useFollowing() {
  const client = useApiClient();
  const { status } = useSession();
  return useQuery({
    queryKey: followKeys.list,
    queryFn: async () => (await unwrap(client.GET('/api/v1/me/following'))).items,
    enabled: status === 'authenticated',
  });
}

export function useFollowFeed(page: number) {
  const client = useApiClient();
  const { status } = useSession();
  return useQuery({
    queryKey: followKeys.feed(page),
    queryFn: async () => unwrap(client.GET('/api/v1/me/following/feed', { params: { query: { page } } })),
    enabled: status === 'authenticated',
    placeholderData: keepPreviousData,
    refetchInterval: 60_000, // new items of the people you follow: a minute is soon enough
  });
}

/** Who follows a person (a public list, asked for only when opened). Whom they follow is never shown. */
export function useFollowersOf(userId: string, enabled: boolean) {
  const client = useApiClient();
  return useQuery({
    queryKey: ['people-of', userId, 'followers'],
    enabled,
    queryFn: async () =>
      (await unwrap(client.GET('/api/v1/users/{id}/followers', { params: { path: { id: userId } } }))).items,
  });
}

/**
 * How many follow a person, with your own follow counted at once. `onPage` is the number the page came with:
 * the site and the browser (Back) keep pages for a while, so it can be older than your follow. For someone you
 * follow, or have just unfollowed, the API's own number is asked for and kept for the visit. Each number is
 * kept with whether it counts you, so a press shows at once and a refused follow goes back by itself.
 */
export function useFollowerCount(userId: string, onPage: number): number {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const ids = useFollowingIds();
  const now = ids.data?.has(userId);
  const [atFirst, setAtFirst] = useState<boolean | null>(null);
  if (now !== undefined && atFirst === null) setAtFirst(now);

  const key = ['people-of', userId, 'count'];
  const known = queryClient.getQueryData(key) !== undefined;
  const pressing = useIsMutating({ mutationKey: ['follow', userId] }) > 0;
  const live = useQuery({
    queryKey: key,
    enabled: !pressing && (now === true || (known && now !== undefined)),
    gcTime: Infinity,
    queryFn: async () => {
      const { user } = await unwrap(client.GET('/api/v1/users/{id}', { params: { path: { id: userId } } }));
      const withYou = queryClient.getQueryData<Set<string>>(followKeys.ids)?.has(userId) ?? false;
      return { followers: user.followers, withYou };
    },
  });

  if (now === undefined) return onPage;
  if (live.data) return live.data.followers + Number(now) - Number(live.data.withYou);
  return onPage + Number(now) - Number(atFirst ?? now);
}
