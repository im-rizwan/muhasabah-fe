import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * EXPO_PUBLIC_SUPPORT_EMAIL reaches a release build two ways: eas.json's env
 * for EAS builds, and the committed .env.production for local Gradle builds
 * (docs/RELEASE_ANDROID.md). Both must say the same thing.
 */
const root = join(__dirname, '../../../..');

function fromEnvFile(name: string): string | undefined {
  const line = readFileSync(join(root, name), 'utf8')
    .split('\n')
    .find((l) => l.startsWith('EXPO_PUBLIC_SUPPORT_EMAIL='));
  return line?.slice('EXPO_PUBLIC_SUPPORT_EMAIL='.length).trim();
}

it('sets the same support email for local release builds and every shipped EAS profile', () => {
  const local = fromEnvFile('.env.production');
  expect(local).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  const eas = JSON.parse(readFileSync(join(root, 'eas.json'), 'utf8'));
  for (const profile of ['preview', 'production']) {
    expect(eas.build[profile].env.EXPO_PUBLIC_SUPPORT_EMAIL).toBe(local);
  }
});
