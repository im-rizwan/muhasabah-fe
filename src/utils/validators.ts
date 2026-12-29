import { z } from 'zod';
import { isPasswordTooLong, meetsPasswordRules } from './password-rules';

/**
 * Field messages. Most are the designed copy from the screen HTML. The ones
 * marked PROPOSED cover cases the designs don't draw (an empty field); they
 * follow the same voice and are listed for design review.
 */
export const messages = {
  emailIncomplete: 'This email looks incomplete. Check the part after the @.', // 08
  emailEmpty: 'Enter your email address.', // PROPOSED
  passwordRules: 'Your password needs the items not yet ticked.', // 08
  passwordTooLong: 'That password is too long. Try a shorter one.', // PROPOSED: over 72 bytes
  passwordEmpty: 'Enter your password.', // PROPOSED: sign-in and current-password fields
  passwordWrongCurrent: 'That’s not your current password. Try again, or reset it by email.', // 45
  passwordSame: 'Choose a password that’s different from your current one.', // 46
  passwordWrongDelete: 'That password isn’t right. Try again, or reset it by email.', // 58
  nameCharacters: 'Names can use letters from any language, spaces, apostrophes and hyphens. Please remove numbers and symbols.', // 20
  nameEmpty: 'Enter the name you’d like us to use.', // PROPOSED
  nameLength: 'Use between 2 and 50 letters.', // PROPOSED
  age: 'Enter an age between 18 and 120, or leave it blank.', // 20, with 18 for the design's 6 (DESIGN_NOTES: minimum age 18)
  cityEmpty: 'Enter your city or town.', // PROPOSED
  countryEmpty: 'Choose your country.', // PROPOSED
  codeIncomplete: 'Enter all 6 digits of the code.', // PROPOSED
  codeWrong: 'That code isn’t right, or it has expired. Use the newest email, or send a new code.', // 12, 36, 62, 70
  emailTaken: 'That email already has an account. Try a different one.', // PROPOSED
  emailSame: 'That’s already your email.', // PROPOSED
  emailUnusable: 'That email can’t be used for this account. Try a different one.', // 66
} as const;

/** The backend's emailSchema: trimmed, lower-cased, at most 254 characters. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** The backend's DISPLAY_NAME_PATTERN: letters and marks in any script, spaces, ' ’ -, ZWNJ. */
const DISPLAY_NAME_PATTERN = /^[\p{L}\p{M}\s'’\-‌]+$/u;

export const normaliseEmail = (value: string) => value.trim().toLowerCase();

export const emailField = z
  .string()
  .transform(normaliseEmail)
  .superRefine((value, ctx) => {
    if (!value) ctx.addIssue({ code: 'custom', message: messages.emailEmpty });
    else if (value.length > 254 || !EMAIL_PATTERN.test(value)) ctx.addIssue({ code: 'custom', message: messages.emailIncomplete });
  });

/** A new password: the four rules, at most 72 bytes. */
export const newPasswordField = z.string().superRefine((value, ctx) => {
  if (isPasswordTooLong(value)) ctx.addIssue({ code: 'custom', message: messages.passwordTooLong });
  else if (!meetsPasswordRules(value)) ctx.addIssue({ code: 'custom', message: messages.passwordRules });
});

/** An existing password: only that it's there (never hint at rules on sign-in). */
export const currentPasswordField = z.string().min(1, messages.passwordEmpty);

export const displayNameField = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, ' '))
  .superRefine((value, ctx) => {
    if (!value) ctx.addIssue({ code: 'custom', message: messages.nameEmpty });
    else if (!DISPLAY_NAME_PATTERN.test(value)) ctx.addIssue({ code: 'custom', message: messages.nameCharacters });
    else if (value.length < 2 || value.length > 50) ctx.addIssue({ code: 'custom', message: messages.nameLength });
  });

/**
 * Muhasabah is for people aged 18 and over (owner decision, 24 December; 13
 * before, and 6 in the PRD). Sign-up asks for that first
 * (features/auth/AgeQuestion.tsx). The age itself stays optional.
 */
export const AGE_MIN = 18;
export const AGE_MAX = 120;

/** Optional; whole number 18–120 when given. */
export const ageField = z
  .string()
  .transform((v) => v.trim())
  .superRefine((value, ctx) => {
    if (!value) return;
    const n = Number(value);
    if (!/^\d+$/.test(value) || !Number.isInteger(n) || n < AGE_MIN || n > AGE_MAX) ctx.addIssue({ code: 'custom', message: messages.age });
  })
  .transform((v) => (v ? Number(v) : undefined));

export const cityField = z
  .string()
  .transform((v) => v.trim().replace(/\s+/g, ' '))
  .refine((v) => v.length >= 2 && v.length <= 100, messages.cityEmpty);

export const countryField = z.string().min(2, messages.countryEmpty);

export const codeField = z.string().regex(/^\d{6}$/, messages.codeIncomplete);

// Forms ---------------------------------------------------------------------

export const registerSchema = z.object({ email: emailField, password: newPasswordField });
export const signInSchema = z.object({ email: emailField, password: currentPasswordField });
export const emailOnlySchema = z.object({ email: emailField });
export const newPasswordSchema = z.object({ password: newPasswordField });
export const changePasswordSchema = z
  .object({ currentPassword: currentPasswordField, newPassword: newPasswordField })
  .refine((v) => v.currentPassword !== v.newPassword, { path: ['newPassword'], message: messages.passwordSame });
export const aboutSchema = z.object({ displayName: displayNameField, age: ageField });
export const whereSchema = z.object({ city: cityField, country: countryField });
export const changeEmailSchema = z.object({ newEmail: emailField, password: currentPasswordField });
