'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/session/api-error';
import { useSession } from '@/lib/session/SessionProvider';

export type LinkProblem = 'used' | 'expired' | 'invalid';

/** Which "link problem" screen an email-link error stands for, or null for other failures. */
export function linkProblemOf(error: unknown): LinkProblem | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code === 'TOKEN_USED') return 'used';
  if (error.code === 'TOKEN_EXPIRED') return 'expired';
  if (error.code === 'VALIDATION_FAILED' && error.fields?.['token']) return 'invalid';
  return null;
}

type EmailLinkState<T> =
  | { kind: 'checking' }
  | { kind: 'done'; result: T }
  | { kind: 'problem'; problem: LinkProblem }
  | { kind: 'failed'; error: unknown };

/** One request per token for the life of the page, even if React mounts the view twice. */
const attempts = new Map<string, Promise<unknown>>();

/**
 * A page opened from an email (`?token=…`): sends the token once on opening and says how it went. After a
 * success the session is asked for again, so a signed-in person sees the change everywhere.
 */
export function useEmailLink<T>(
  token: string | null,
  send: (token: string) => Promise<T>,
): { state: EmailLinkState<T>; retry(): void } {
  const { refresh } = useSession();
  const [state, setState] = useState<EmailLinkState<T>>(
    token ? { kind: 'checking' } : { kind: 'problem', problem: 'invalid' },
  );
  const latest = useRef({ send, refresh });
  useEffect(() => {
    latest.current = { send, refresh };
  });

  const check = useCallback(
    (fresh: boolean) => {
      if (!token) return;
      if (fresh) attempts.delete(token);
      let attempt = attempts.get(token) as Promise<T> | undefined;
      if (!attempt) {
        attempt = latest.current.send(token);
        attempts.set(token, attempt);
      }
      attempt.then(
        (result) => {
          setState({ kind: 'done', result });
          void latest.current.refresh();
        },
        (error: unknown) => {
          const problem = linkProblemOf(error);
          setState(problem ? { kind: 'problem', problem } : { kind: 'failed', error });
        },
      );
    },
    [token],
  );

  useEffect(() => check(false), [check]);

  return {
    state,
    retry: () => {
      setState({ kind: 'checking' });
      check(true);
    },
  };
}
