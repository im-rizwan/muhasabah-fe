import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PRODUCTION_API_URL } from '../config';

const root = join(__dirname, '../../..');

/** At go-live the address changes in one place, `PRODUCTION_API_URL`. Were it forgotten in the web app's security header, the browser would block every request. */
it('lets the web app talk to the server that the app is built for, and to no other', () => {
  const policy = /name: Content-Security-Policy\s+value: "([^"]+)"/.exec(readFileSync(join(root, 'render.yaml'), 'utf8'))![1]!;
  const connect = policy.split(';').map((part) => part.trim().split(/\s+/)).find(([name]) => name === 'connect-src')!.slice(1);
  expect(connect).toEqual(["'self'", new URL(PRODUCTION_API_URL).origin, 'https://geocoding-api.open-meteo.com', 'https://api.bigdatacloud.net']);
});

it('says the same about where someone is in the phone’s own question and in the app', () => {
  const app = readFileSync(join(root, 'app.json'), 'utf8');
  const screen = readFileSync(join(root, 'src/app/onboarding/where.tsx'), 'utf8');
  const said = /body="(We use this only to work out your prayer times and the way to the Qibla\.[^"]+)"/.exec(screen)![1]!;
  expect(app.split(said)).toHaveLength(3);
});
