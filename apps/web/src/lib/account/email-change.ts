'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmailChange } from '@yoyo/shared';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';

const KEY = ['me', 'email-change'] as const;

/**
 * The email change waiting for its link. Asked again whenever the person comes back to the tab: the link is
 * opened somewhere else (another tab, the phone), and the row should not keep waiting after that.
 */
export function useEmailChange() {
  const client = useApiClient();
  return useQuery({
    queryKey: KEY,
    queryFn: () => unwrap(client.GET('/api/v1/me/email-change')),
    refetchOnWindowFocus: 'always',
  });
}

/** Ask for a change (throws the API's error, for the form to show). */
export function useRequestEmailChange() {
  const client = useApiClient();
  const store = useStore();
  return async (body: { newEmail: string; password: string; code?: string | undefined }) =>
    store(await unwrap(client.POST('/api/v1/me/email-change', { body })));
}

export function useResendEmailChange() {
  const client = useApiClient();
  const store = useStore();
  return useMutation({
    mutationFn: () => unwrap(client.POST('/api/v1/me/email-change/resend')),
    onSuccess: store,
  });
}

export function useCancelEmailChange() {
  const client = useApiClient();
  const store = useStore();
  return useMutation({
    mutationFn: async () => {
      await unwrap(client.DELETE('/api/v1/me/email-change'));
    },
    onSuccess: () => store({ pending: null }),
  });
}

function useStore() {
  const queryClient = useQueryClient();
  return (change: EmailChange) => {
    queryClient.setQueryData<EmailChange>(KEY, change);
  };
}
