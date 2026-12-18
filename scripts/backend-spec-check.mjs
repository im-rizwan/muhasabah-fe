#!/usr/bin/env node
/**
 * Checks that the backend's committed openapi.yaml is what its code builds
 * (swagger-jsdoc over the route JSDoc, src/core/config/swagger.config.ts), so
 * the spec the app's types are generated from (scripts/api-types.mjs) is the
 * backend's real contract. Run from the backend's folder, with its packages
 * installed and its environment loaded:
 *
 *   cd backend && set -a && . tests/.env.test && set +a && npx tsx ../scripts/backend-spec-check.mjs
 *
 * `servers` is left out: the backend fills it from its environment.
 * Exits 1 and lists the paths that differ when the spec is stale.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const backend = process.cwd();
const requireBackend = createRequire(join(backend, 'package.json'));
const yaml = requireBackend('js-yaml');
const { swaggerSpec } = requireBackend('./src/core/config/swagger.config');

const committed = yaml.load(readFileSync(join(backend, 'openapi.yaml'), 'utf8'));
const built = JSON.parse(JSON.stringify(swaggerSpec));
delete committed.servers;
delete built.servers;

const stable = (value) =>
  JSON.stringify(value, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));

if (stable(committed) === stable(built)) {
  console.log(`The backend's openapi.yaml matches its code (${Object.keys(built.paths).length} paths).`);
} else {
  const differing = [...new Set([...Object.keys(committed.paths ?? {}), ...Object.keys(built.paths ?? {})])].filter(
    (p) => stable(committed.paths?.[p]) !== stable(built.paths?.[p])
  );
  const parts = ['openapi', 'info', 'tags', 'components', 'security'].filter((k) => stable(committed[k]) !== stable(built[k]));
  console.error("The backend's openapi.yaml is stale: regenerate it from the route JSDoc in the backend repo.");
  if (parts.length) console.error(`  differs in: ${parts.join(', ')}`);
  for (const p of differing) console.error(`  path: ${p}`);
  process.exitCode = 1;
}
