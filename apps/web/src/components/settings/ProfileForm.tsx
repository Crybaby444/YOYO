'use client';

import { NameSchema, UsernameSchema, type PublicUser } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { FormError } from '@/components/auth/FormError';
import { useUsernameCheck, UsernameStatusLine } from '@/components/auth/IdentityFields';
import { RetryAfterNotice } from '@/components/auth/RetryAfterNotice';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS, TEXTAREA_CLASS } from '@/components/ui/inputs';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useLeaveGuard } from '@/lib/forms/use-leave-guard';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient, useSession } from '@/lib/session/SessionProvider';
import { ProfilePreview, type ProfileDraft } from './ProfilePreview';
import { SaveBar, type SaveBarState } from './SaveBar';
import { SettingsSection } from './SettingsSection';
import { useReturnToAsker } from './use-return-to-asker';

const ABOUT_MAX = 500;
/** How long "Saved" stays in the bar before it goes. */
const SAVED_FOR_MS = 2500;

/** The editable profile (the API turns an empty city or about into "none"). */
const ProfileFormSchema = z.object({
  name: NameSchema,
  username: UsernameSchema,
  city: z.string().trim().max(60),
  about: z.string().trim().max(ABOUT_MAX),
});

function draftOf(user: PublicUser): ProfileDraft {
  return {
    name: user.name,
    username: user.username ?? '',
    city: user.city ?? '',
    about: user.about ?? '',
  };
}

/**
 * Settings → Profile: what others see. On top the profile's header as others will see
 * it, redrawn as you type; under it the name, the username (is it free?), the city and the few words. Nothing
 * is saved until Save: a bar floats at the bottom while there are changes (Discard puts the saved profile
 * back), says "Saved" when it is done, and leaving the page with changes asks first. The language and the two
 * consent ticks are the account's, in Settings → Account.
 */
export function ProfileForm({ user }: { user: PublicUser }) {
  const t = useTranslations('settings.profile');
  const tBar = useTranslations('settings.saveBar');
  const tAuth = useTranslations('auth');
  const client = useApiClient();
  const { setUser } = useSession();
  const returnToAsker = useReturnToAsker();
  const [justSaved, setJustSaved] = useState(false);

  const { form, submit, formError, retryInSeconds, busy, disabled, fieldError, clearFormError } = useApiForm(
    ProfileFormSchema,
    {
      defaultValues: draftOf(user),
      mode: 'onChange',
      onSubmit: async (values) => {
        const { username, ...rest } = values;
        const body = { ...rest, ...(username !== (user.username ?? '') ? { username } : {}) };
        const { user: saved } = await unwrap(client.PATCH('/api/v1/me', { body }));
        setUser(saved);
        form.reset(draftOf(saved));
        setJustSaved(true);
        returnToAsker(saved);
      },
    },
  );

  const draft = form.watch() as ProfileDraft;
  const dirty = form.formState.isDirty;
  const username = useUsernameCheck(draft.username ?? '', user.username);
  const valid = ProfileFormSchema.safeParse(draft).success && username?.available !== false;
  const guard = useLeaveGuard(dirty);

  // "Saved" stays a moment, then the bar goes; typing again turns it back into "Unsaved changes".
  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), SAVED_FOR_MS);
    return () => clearTimeout(timer);
  }, [justSaved]);
  if (dirty && justSaved) setJustSaved(false);

  const bar: SaveBarState = dirty || busy ? 'dirty' : justSaved ? 'saved' : 'hidden';
  const aboutLength = (draft.about ?? '').length;

  function discard() {
    form.reset();
    clearFormError();
  }

  return (
    <div className="stack-sheets">
      <ProfilePreview user={user} draft={draft} />
      <form noValidate onSubmit={submit} aria-label={t('title')} className="stack-sheets">
        <SettingsSection>
          {/* Fields side by side where there is room, never one beside an empty cell (owner): name and
              username, then the city across; from 56rem all three in one row. "About" takes a row of its own. */}
          <div className="grid gap-5 @3xl:grid-cols-2 @3xl:gap-x-6 @4xl:grid-cols-3">
            <Field
              label={tAuth('fields.fullName')}
              hint={tAuth('register.fullNameHint')}
              error={fieldError('name')}
            >
              <input
                type="text"
                autoComplete="name"
                maxLength={60}
                className={INPUT_CLASS}
                {...form.register('name')}
              />
            </Field>
            <div className="flex flex-col gap-1.5">
              <Field
                label={tAuth('fields.username')}
                hint={tAuth('register.usernameHint')}
                error={fieldError('username')}
              >
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={21}
                  className={INPUT_CLASS}
                  {...form.register('username')}
                />
              </Field>
              <UsernameStatusLine status={username} />
            </div>
            <Field
              label={t('city')}
              hint={t('cityHint')}
              error={fieldError('city')}
              className="@3xl:col-span-2 @4xl:col-span-1"
            >
              <input
                type="text"
                autoComplete="address-level2"
                maxLength={60}
                className={INPUT_CLASS}
                {...form.register('city')}
              />
            </Field>
            <Field
              label={t('about')}
              hint={t('aboutHint')}
              error={fieldError('about')}
              className="@3xl:col-span-2 @4xl:col-span-3"
              corner={
                <span data-about-counter="" className="text-ink/70 tabular-nums">
                  {aboutLength} / {ABOUT_MAX}
                </span>
              }
            >
              <textarea
                rows={4}
                maxLength={ABOUT_MAX}
                className={`${TEXTAREA_CLASS} pb-9`}
                {...form.register('about')}
              />
            </Field>
          </div>
        </SettingsSection>
        <SaveBar
          state={bar}
          busy={busy}
          canSave={valid && !disabled}
          onDiscard={discard}
          error={
            formError || retryInSeconds > 0 ? (
              <div className="-ms-3 flex flex-col gap-2">
                <FormError message={formError} />
                <RetryAfterNotice seconds={retryInSeconds} />
              </div>
            ) : null
          }
        />
      </form>
      <Dialog open={guard.pending} onClose={guard.stay} title={tBar('leaveTitle')}>
        <p className="text-ink/80 mb-6">{tBar('leaveText')}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="ghost" onClick={guard.leave}>
            {tBar('leave')}
          </Button>
          <Button onClick={guard.stay} data-autofocus="">
            {tBar('keepEditing')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
