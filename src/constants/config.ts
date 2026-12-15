export const Config = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.muhasabah.app/v1',
  appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'development',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  /**
   * Links in "By continuing, you agree to the Terms and Privacy Policy"
   * (screen 07). Shown as plain words until set.
   */
  termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
  /**
   * Product decision: no support email yet, so "Contact support" (screen 32)
   * stays hidden until one is set.
   */
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? '',
};
