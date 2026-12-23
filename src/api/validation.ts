import { z } from 'zod';
import { compileRoute } from './contract';
import { ContractError } from './errors';
import { responseContract, responses } from './responses';
import { errorEnvelope } from './schemas';

/**
 * Checks every answer from our API against the response contract
 * (`responses.ts`), so a mismatch between what the app expects and what the
 * backend sends shows up the first time it happens, not as a crash somewhere
 * downstream:
 *
 * - tests (unit and e2e): the request fails with a ContractError naming the
 *   route and every field that didn't match, and it is logged with console.error;
 * - development builds: console.error (a red LogBox), the answer still goes through;
 * - release builds: off, nothing is checked.
 *
 * A route the app calls that has no contract fails the same way, so every
 * endpoint is covered. Answers from the host's proxy while the server wakes
 * (wake.ts: an HTML page, or a 502/503/504 without our error envelope) are
 * not our API's and are never checked, and neither are the /health pings
 * that wait for it (client.ts).
 */
export type ValidationMode = 'off' | 'warn' | 'throw';

function defaultMode(): ValidationMode {
  if (process.env.NODE_ENV === 'test') return 'throw';
  return __DEV__ ? 'warn' : 'off';
}

let mode: ValidationMode = defaultMode();
/** Mismatches seen in 'throw' mode, so a test fails even when the code under test swallowed the error (jest.setup.ts). */
let violations: ContractError[] = [];
/** Routes whose success answer passed its contract (the contract tests check that every route was). */
const checked = new Set<string>();

export function validationMode(): ValidationMode {
  return mode;
}

/** Tests only: e.g. 'off' in a test of the client's own mechanics that answers with stand-in data. */
export function __setValidationModeForTests(next: ValidationMode | 'default'): void {
  mode = next === 'default' ? defaultMode() : next;
}

/** Tests only: the mismatches seen since the last call (and forgets them). */
export function __takeContractViolationsForTests(): ContractError[] {
  const seen = violations;
  violations = [];
  return seen;
}

const routes = Object.keys(responses)
  .map((route) => ({ route, ...compileRoute(route) }))
  // A literal segment wins over a parameter: fewer parameters first
  .sort((a, b) => a.params - b.params);

/** The contract route a request was for, e.g. `PUT /tracking/quran/{id}` for `PUT /tracking/quran/abc`. */
export function matchRoute(method: string, url: string): string | null {
  const m = method.toUpperCase();
  return routes.find((r) => r.method === m && r.test(url))?.route ?? null;
}

const envelope = (data: z.ZodType) => z.object({ success: z.literal(true), data, message: z.string().optional() });
const noBody = z.union([z.null(), z.undefined(), z.literal('')]);

function fail(route: string, status: number, problem: string): void {
  const error = new ContractError(route, status, problem);
  console.error(`[api contract] ${error.message}`);
  if (mode === 'throw') {
    violations.push(error);
    throw error;
  }
}

/** Checks one answer; throws a ContractError in tests when it doesn't match. */
export function checkResponse(method: string | undefined, url: string | undefined, status: number, body: unknown): void {
  // Locked boxes: whether one is right is seen by opening it (ledger/sync.ts), and vault/__tests__/leaks.test.ts lists the requests
  if (mode === 'off' || !url || url.includes('/v2/')) return;
  const request = `${(method ?? 'get').toUpperCase()} ${url.split('?')[0]}`;
  const route = matchRoute(method ?? 'get', url);
  if (!route) return fail(request, status, 'no response contract for this route: add it to src/api/responses.ts');

  if (status >= 400) {
    const result = errorEnvelope.safeParse(body);
    if (!result.success) fail(`${route} (${status})`, status, `the error envelope doesn't match: ${z.prettifyError(result.error)}`);
    return;
  }
  const contract = responseContract(route)!;
  if (contract.kind === 'empty') {
    if (status !== 204 || !noBody.safeParse(body).success) return fail(route, status, `expected 204 with no body, got ${status}`);
    checked.add(route);
    return;
  }
  const schema = contract.kind === 'raw' ? contract.schema : envelope(contract.schema);
  const result = schema.safeParse(body);
  if (!result.success) return fail(route, status, z.prettifyError(result.error));
  checked.add(route);
}


/** Tests only: the routes answered with a success that matched the contract, since the module loaded. */
export function __checkedRoutesForTests(): ReadonlySet<string> {
  return checked;
}
