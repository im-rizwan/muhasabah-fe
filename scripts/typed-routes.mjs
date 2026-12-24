#!/usr/bin/env node
/**
 * Writes expo-router's typed routes (.expo/types/router.d.ts) from src/app,
 * the file `expo start` generates (app.json: experiments.typedRoutes), so
 * `npm run typecheck` checks every href against the real routes in CI too,
 * where no dev server runs. A push to a route that doesn't exist, or a
 * dynamic route without its param, then fails the type check.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const requireContext = require('expo-router/build/testing-library/require-context-ponyfill').default;
const { EXPO_ROUTER_CTX_IGNORE } = require('expo-router/_ctx-shared');
// Since Expo 57 the generator is in the package behind `expo start`, which only Expo's own tools depend on
const from = (request, name) => createRequire(request.resolve(`${name}/package.json`));
const cli = from(from(require, 'expo'), '@expo/cli');
const { getTypedRoutesDeclarationFile } = cli('@expo/router-server/build/typed-routes/generate');

const ctx = requireContext(resolve(root, 'src/app'), true, EXPO_ROUTER_CTX_IGNORE);
const declaration = getTypedRoutesDeclarationFile(ctx);
if (!declaration) {
  console.error('typed-routes: expo-router produced no declarations for src/app');
  process.exit(1);
}
const out = resolve(root, '.expo/types/router.d.ts');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, declaration);
