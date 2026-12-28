import { readFileSync } from 'fs';
import { join } from 'path';
import { Config } from '@/constants/config';
import { agreement } from '../agreement';

/**
 * The box at sign-up needs both pages and their day. With only some of them a
 * release would ask nobody, without a word, so a build has all three or none,
 * in .env.production and eas.json alike.
 */
const root = join(__dirname, '../../../..');
const NAMES = ['EXPO_PUBLIC_TERMS_URL', 'EXPO_PUBLIC_PRIVACY_URL', 'EXPO_PUBLIC_TERMS_VERSION'] as const;
const file = Object.fromEntries(
  readFileSync(join(root, '.env.production'), 'utf8')
    .split('\n')
    .filter((line) => /^EXPO_PUBLIC_/.test(line))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]),
) as Record<string, string | undefined>;
const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8')) as { build: Record<string, { env?: Record<string, string> }> };

it('gives every release build both pages and their day, or none of them', () => {
  const local = NAMES.map((name) => file[name] ?? '');
  expect([0, 3]).toContain(local.filter(Boolean).length);
  for (const profile of ['preview', 'production']) expect(NAMES.map((name) => eas.build[profile]!.env?.[name] ?? '')).toEqual(local);
  const [terms, privacy, version] = local;
  if (!terms) return;
  for (const url of [terms, privacy]) expect(url).toMatch(/^https:\/\/[^\s?#]+$/);
  expect(version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(new Date(`${version}T00:00:00Z`).toISOString().slice(0, 10)).toBe(version);
});

it('asks for an agreement only with all three', () => {
  const all = { termsUrl: 'https://a.example/t', privacyUrl: 'https://a.example/p', termsVersion: '2027-01-15' };
  const was = { ...Config };
  try {
    for (const missing of ['termsUrl', 'privacyUrl', 'termsVersion']) {
      Object.assign(Config, all, { [missing]: '' });
      expect(agreement()).toBeNull();
    }
    Object.assign(Config, all);
    expect(agreement()).toEqual({ termsUrl: all.termsUrl, privacyUrl: all.privacyUrl, version: '2027-01-15' });
  } finally {
    Object.assign(Config, was);
  }
});
