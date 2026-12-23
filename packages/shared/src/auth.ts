import { z } from 'zod';
import { FullNameSchema, UsernameSchema } from './identity';
import { LOCALES } from './locale';
import { THEME_PREFERENCES } from './theme';

export const ROLES = ['USER', 'ADMIN'] as const;

export type Role = (typeof ROLES)[number];

/** Trimmed and lowercased first, so `  Anna@Mail.LV ` and `anna@mail.lv` are one and the same account. */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Taken exactly as typed: spaces count. */
export const PasswordSchema = z.string().min(8).max(128);

export const NameSchema = z.string().trim().min(1).max(60);

/**
 * Owner, 2026-11-16: the full name, a username (people are found by it), and two ticks instead of a birth
 * date: "I am 18 or older" and "I agree to the processing of my data".
 */
export const RegisterRequestSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  name: FullNameSchema,
  username: UsernameSchema,
  adult: z.literal(true),
  dataConsent: z.literal(true),
  locale: z.enum(LOCALES).optional(),
});

export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

/** Any non-empty password is checked: rules for new passwords do not apply to signing in. */
export const LoginRequestSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1).max(128),
  /** The 6-digit code from the authenticator app, for an account with two-step sign-in. */
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

export type LoginRequest = z.infer<typeof LoginRequestSchema>;

/** Apps send the refresh token in the body; the site sends nothing (the cookie carries it). */
export const RefreshRequestSchema = z.object({
  refreshToken: z.string().min(1).max(256).optional(),
});

/** The token from an email link (`…?token=…`). */
export const EmailTokenRequestSchema = z.object({ token: z.string().min(1).max(256) });

export const ForgotPasswordRequestSchema = z.object({ email: EmailSchema });

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(1).max(256),
  password: PasswordSchema,
});

/** Optional profile text: trimmed, and an empty string clears the field (stored as null). */
const ProfileText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

/** Only these fields can change here; anything else in the body is ignored. */
export const UpdateProfileRequestSchema = z.object({
  name: NameSchema.optional(),
  /** Change your username (unique). */
  username: UsernameSchema.optional(),
  /** Given once, by accounts made through Google or before the ticks were asked: 18 or older. */
  adult: z.literal(true).optional(),
  /** Given once, the same way: consent to the processing of personal data. */
  dataConsent: z.literal(true).optional(),
  city: ProfileText(60),
  about: ProfileText(500),
  locale: z.enum(LOCALES).optional(),
  theme: z.enum(THEME_PREFERENCES).optional(),
});

export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: PasswordSchema,
});

/**
 * Ask to move the account to another address. The current password always, and the 6-digit code too
 * when two-step sign-in is on. The email itself changes only once the link sent to `newEmail` is opened.
 */
export const ChangeEmailRequestSchema = z.object({
  newEmail: EmailSchema,
  password: z.string().min(1).max(128),
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

/** The change waiting for its link to be opened, or null when there is none. */
export const EmailChangeSchema = z.object({
  pending: z
    .object({
      email: z.string(),
      /** When the link in the last email stops working. */
      expiresAt: z.iso.datetime(),
    })
    .nullable(),
});

export type EmailChange = z.infer<typeof EmailChangeSchema>;

/** The link worked. Only the address: whoever opens the link is not necessarily signed in, or the right person. */
export const EmailChangedSchema = z.object({ email: z.string() });

export type EmailChanged = z.infer<typeof EmailChangedSchema>;

/** Accounts with a password confirm the deletion with it; Google-only accounts have none to give. */
export const DeleteAccountRequestSchema = z.object({
  password: z.string().min(1).max(128).optional(),
});

/** E.164 (`+` and 7–15 digits); spaces, dashes, dots and brackets people type are dropped first. */
export const PhoneRequestSchema = z.object({
  phone: z
    .string()
    .transform((value) => value.replace(/[\s\-().]/g, ''))
    .pipe(
      z.string().regex(/^\+[1-9]\d{6,14}$/, 'Enter the number in international format, e.g. +37120000000'),
    ),
});

export const PhoneVerifyRequestSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'The code has 6 digits'),
});

/** The signed-in user as the API shows them to themselves. Never carries secrets. */
export const PublicUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  /** How people find you (`@username`); null only for accounts that have not chosen one yet. */
  username: z.string().min(1).nullable(),
  /** A birth date given before 2026-11-16 (YYYY-MM-DD), else null; no longer asked. */
  birthDate: z.string().min(1).nullable(),
  /** Confirmed being 18 or older (the sign-up tick); renting and lending need it. */
  adultConfirmed: z.boolean(),
  /** Agreed to the processing of personal data; renting and lending need it. */
  dataConsent: z.boolean(),
  city: z.string().nullable(),
  about: z.string().nullable(),
  locale: z.enum(LOCALES),
  theme: z.enum(THEME_PREFERENCES),
  role: z.enum(ROLES),
  /** For an administrator: their staff role (what part of the admin panel they work in); null otherwise. */
  staffRole: z.enum(['OWNER', 'MODERATOR', 'SUPPORT', 'FINANCE', 'EDITOR']).nullable(),
  emailVerified: z.boolean(),
  /** False for accounts that only sign in with Google: no password to change or to confirm a deletion with. */
  hasPassword: z.boolean(),
  /** The confirmed phone number (E.164), or null. */
  phone: z.string().nullable(),
  phoneVerified: z.boolean(),
  /** A moderator has confirmed who this is (identity check); needed to lend, rent and sign. */
  identityVerified: z.boolean(),
  createdAt: z.iso.datetime(),
});

export type PublicUser = z.infer<typeof PublicUserSchema>;

export const UserResponseSchema = z.object({ user: PublicUserSchema });

export type UserResponse = z.infer<typeof UserResponseSchema>;

/** A 6-digit code from an email or an authenticator app. */
const SixDigits = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'The code has 6 digits');

/**
 * Step 1 of the email-code sign-in, for new and existing people alike: the API sends a code and
 * answers 202 either way, so nobody learns whether an account exists. Asking again sends a new code.
 */
export const EmailCodeRequestSchema = z.object({
  email: EmailSchema,
  /** The language of the email (the page's); an existing account's own language otherwise. */
  locale: z.enum(LOCALES).optional(),
});

export type EmailCodeRequest = z.infer<typeof EmailCodeRequestSchema>;

/** Step 2: the code from the email, and the authenticator code when the account has two-step sign-in. */
export const EmailCodeVerifyRequestSchema = z.object({
  email: EmailSchema,
  code: SixDigits,
  totp: SixDigits.optional(),
});

export type EmailCodeVerifyRequest = z.infer<typeof EmailCodeVerifyRequestSchema>;

/**
 * The right code: an existing account is signed in (session cookies); a new address gets a short-lived
 * ticket for step 3, which creates the account.
 */
export const EmailCodeVerifyResponseSchema = z.object({
  status: z.enum(['signed-in', 'new']),
  /** `signed-in`: the account, now signed in. */
  user: PublicUserSchema.optional(),
  /** `new`: proof that this browser read the mailbox; works once, for 30 minutes. */
  ticket: z.string().optional(),
  /** `new`: when the ticket stops working. */
  expiresAt: z.iso.datetime().optional(),
});

export type EmailCodeVerifyResponse = z.infer<typeof EmailCodeVerifyResponseSchema>;

/** Step 3 "Tell us about yourself": the ticket from step 2, the full name and the two ticks. */
export const EmailCodeRegisterRequestSchema = z.object({
  ticket: z.string().min(1).max(256),
  name: FullNameSchema,
  adult: z.literal(true),
  dataConsent: z.literal(true),
  locale: z.enum(LOCALES).optional(),
});

export type EmailCodeRegisterRequest = z.infer<typeof EmailCodeRegisterRequestSchema>;

/** The tokens are in the body only for apps (refresh token sent in the body, or a Bearer header). */
export const RefreshResponseSchema = z.object({
  user: PublicUserSchema,
  accessToken: z.string().optional(),
  refreshToken: z.string().optional(),
});

export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;

/** What an administrator sees about a user: the public shape plus moderation marks. */
export const AdminUserSchema = PublicUserSchema.extend({
  blockedAt: z.iso.datetime().nullable(),
  deletedAt: z.iso.datetime().nullable(),
});

export type AdminUser = z.infer<typeof AdminUserSchema>;

export const ADMIN_USERS_PAGE_SIZE = 20;

export const AdminUsersQuerySchema = z.object({
  /** Part of an email or a name, any letter case. */
  search: z.string().trim().max(100).optional(),
  /** 1-based page of ADMIN_USERS_PAGE_SIZE users, newest first. */
  page: z.coerce.number().int().min(1).max(100_000).optional(),
});

export const AdminUsersResponseSchema = z.object({
  items: z.array(AdminUserSchema),
  total: z.number().int(),
});

export type AdminUsersResponse = z.infer<typeof AdminUsersResponseSchema>;

/** Which sign-in and confirmation methods this deployment offers. */
export const ProvidersResponseSchema = z.object({
  google: z.boolean(),
  /** Sign in with Apple (owner, 2026-11-16), on when the Apple Services ID and key are configured. */
  apple: z.boolean(),
  /** False until a real SMS provider is configured: a "phone confirmed" mark must mean something. */
  phone: z.boolean(),
  /** Lending and renting need an identity confirmed by a moderator (owner, 2026-11-16). */
  identityRequired: z.boolean(),
});

export type ProvidersResponse = z.infer<typeof ProvidersResponseSchema>;

export const GoogleStartQuerySchema = z.object({
  /** Where to land on the site afterwards: a path on the site only (anything else becomes `/`). */
  returnTo: z.string().max(2048).optional(),
});

/** What Google appends to the callback URL. */
export const GoogleCallbackQuerySchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(256).optional(),
  error: z.string().max(256).optional(),
});

/** Two-step sign-in set-up: the secret for the authenticator app (as text and as an otpauth:// link for a QR code). */
export const TwoFactorSetupSchema = z.object({ secret: z.string().min(1), uri: z.string().min(1) });
export type TwoFactorSetup = z.infer<typeof TwoFactorSetupSchema>;
export const TwoFactorCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/) });
export const TwoFactorStatusSchema = z.object({ enabled: z.boolean() });
export type TwoFactorStatus = z.infer<typeof TwoFactorStatusSchema>;
