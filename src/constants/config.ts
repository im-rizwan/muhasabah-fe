/**
 * The live API on Render (muhasabah-api, the Go server). A release build, made locally
 * with Gradle or on EAS, talks to it unless EXPO_PUBLIC_API_URL says
 * otherwise. Free plan: it sleeps when idle and takes up to a minute to wake
 * (api/wake.ts).
 */
export const PRODUCTION_API_URL = 'https://muhasabah-api.onrender.com/api/v1';

/**
 * Expo inlines every `process.env.EXPO_PUBLIC_*` below into the JavaScript
 * bundle when it is built, from the shell or the project's .env files (see
 * .env.example). For a release bundle Expo reads `.env.production.local`,
 * `.env.local`, `.env.production` and `.env`; for `expo start`,
 * `.env.development.local`, `.env.local`, `.env.development` and `.env`. So a
 * local backend for development belongs in `.env.development.local`, where a
 * release build never picks it up. Metro caches the inlined values: after
 * changing a .env file, clear its cache (`npx expo start -c`, or
 * docs/RELEASE_ANDROID.md before a release build).
 */
export const Config = {
  apiUrl: process.env.EXPO_PUBLIC_API_URL || PRODUCTION_API_URL,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV || (__DEV__ ? 'development' : 'production'),
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  /**
   * The Terms and the Privacy Policy, for the box at sign-up and Settings ›
   * Your privacy, and the day on both pages ("2027-01-15"), which the server
   * keeps with a new account. All three or none, and only once the pages are
   * public (features/auth/agreement.ts).
   */
  termsUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  privacyUrl: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
  termsVersion: process.env.EXPO_PUBLIC_TERMS_VERSION ?? '',
  /**
   * Support address for "Contact support" (screen 32). Release builds set it in
   * eas.json and .env.production; without it the notice shows its title only.
   */
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? '',
  /**
   * Where the phone app can be had, for the website (components/ui/PhoneOnly.tsx).
   * Empty until the apps are in the stores: until then the site only says that
   * something is in the phone app.
   */
  phoneAppUrl: process.env.EXPO_PUBLIC_PHONE_APP_URL ?? '',
};
