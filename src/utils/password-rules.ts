/**
 * The backend's password rules (muhasabah-backend/src/core/utils/common-schemas.ts,
 * passwordSchema): 8+ characters, at most 72 bytes, an uppercase and a
 * lowercase letter, a number and a symbol. Spaces are allowed.
 *
 * Only these real rules are shown (PasswordField.md). The 72-byte limit is
 * shown only as an error when someone reaches it.
 *
 * TODO(api-issue-41): the OpenAPI schemas still say only minLength 8; these
 * rules come from the backend source and the design copy.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/** UTF-8 byte length (bcrypt ignores everything past 72 bytes). */
export function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export interface PasswordRequirement {
  label: string;
  met: boolean;
}

/** The four requirement rows, in the order the designs show them. */
export function passwordRequirements(value: string): PasswordRequirement[] {
  return [
    { label: '8 or more characters', met: value.length >= PASSWORD_MIN_LENGTH },
    { label: 'Upper and lower case', met: /[A-Z]/.test(value) && /[a-z]/.test(value) },
    { label: 'A number', met: /[0-9]/.test(value) },
    { label: 'A symbol, like ! or #', met: /[^A-Za-z0-9]/.test(value) },
  ];
}

export function isPasswordTooLong(value: string): boolean {
  return utf8ByteLength(value) > PASSWORD_MAX_BYTES;
}

/** True when the server will accept it as a new password. */
export function meetsPasswordRules(value: string): boolean {
  return passwordRequirements(value).every((r) => r.met) && !isPasswordTooLong(value);
}
