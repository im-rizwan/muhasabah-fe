#!/usr/bin/env node
/**
 * Generates src/api/generated/schema.ts from the backend's OpenAPI spec
 * (openapi-typescript), or checks that the committed file is current.
 *
 *   npm run api:types                       # from the backend's public main branch
 *   npm run api:types -- ../track-your-life/openapi.yaml   # from a local file or any URL
 *   npm run api:types -- --check [spec]     # exits 1 if the committed schema.ts differs
 *
 * The spec may also come from API_SPEC. The default is the backend's
 * committed spec on GitHub (im-rizwan/track-your-life, main), so CI fails as
 * soon as the backend's contract moves ahead of the app (.github/workflows/ci.yml).
 * After regenerating, `npm run typecheck` shows every place the app no longer
 * matches the contract (src/api/schemas.ts pins each response to it).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_SPEC = 'https://raw.githubusercontent.com/im-rizwan/track-your-life/main/openapi.yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(root, 'src/api/generated/schema.ts');
const bin = resolve(root, 'node_modules/.bin/openapi-typescript');

const args = process.argv.slice(2);
const check = args.includes('--check');
const spec = args.find((a) => !a.startsWith('--')) ?? process.env.API_SPEC ?? DEFAULT_SPEC;
const source = /^https?:\/\//.test(spec) ? spec : resolve(process.cwd(), spec);

function generate(out) {
  execFileSync(bin, [source, '-o', out], { stdio: ['ignore', 'ignore', 'inherit'] });
}

if (!check) {
  generate(target);
  console.log(`src/api/generated/schema.ts generated from ${spec}`);
  process.exit(0);
}

const dir = mkdtempSync(join(tmpdir(), 'api-types-'));
try {
  const fresh = join(dir, 'schema.ts');
  generate(fresh);
  if (readFileSync(fresh, 'utf8') === readFileSync(target, 'utf8')) {
    console.log(`src/api/generated/schema.ts matches ${spec}`);
  } else {
    console.error(`src/api/generated/schema.ts is out of date with ${spec}.`);
    console.error('Run `npm run api:types`, then `npm run typecheck` and fix what no longer matches the contract.');
    try {
      execFileSync('git', ['diff', '--no-index', '--stat', target, fresh], { stdio: 'inherit' });
    } catch {
      /* git diff exits 1 when the files differ */
    }
    process.exitCode = 1;
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
