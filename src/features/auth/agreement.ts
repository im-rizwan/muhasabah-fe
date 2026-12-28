import { Config } from '@/constants/config';

/** Said before anybody signs up, on the phone and on the website. Rizwan left these countries out for now (24 December 2026). */
export const NOT_OFFERED = 'Muhasabah isn’t offered yet to people who live in the European Economic Area, the UK or Switzerland.';

export interface Agreement {
  termsUrl: string;
  privacyUrl: string;
  /** The day on both pages, which the server keeps with the account. */
  version: string;
}

/**
 * What a new person agrees to, or null while the pages aren't public: nobody
 * can agree to a page that isn't there. A build has all three or none
 * (terms-config.test.ts).
 */
export function agreement(): Agreement | null {
  const { termsUrl, privacyUrl, termsVersion: version } = Config;
  return termsUrl && privacyUrl && version ? { termsUrl, privacyUrl, version } : null;
}
