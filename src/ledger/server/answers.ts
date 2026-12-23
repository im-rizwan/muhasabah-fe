import type { ZodError, ZodType } from 'zod';

/**
 * The small server inside the app: the same requests and the same answers as
 * the one on the internet, from what this device keeps. So every screen, and
 * everything that waits to be saved, works as before, with no internet and
 * nothing about a person's entries leaving the phone.
 *
 * It answers word for word what the server of 22 December 2026 (d94ec5c)
 * answers. `__tests__/replay.test.ts` holds it to that, with what the server's
 * own 700 tests asked and got.
 */
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface Asked {
  method: Method;
  /** After /v1, without the query: `/tracking/dhikr`. */
  path: string;
  query?: Record<string, unknown>;
  body?: unknown;
  /** The Idempotency-Key: the same write sent again is saved once. */
  key?: string;
}
export interface Answered {
  status: number;
  body: unknown;
}

/** A refusal, as the server words it. */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'Refusal';
  }
}
export const wrong = (message: string, code?: string) => new Refusal(400, message, code);
export const notFound = (what: string) => new Refusal(404, `${what} not found`);

/** One request a handler answers. `path` holds the `{id}` parts, `body` and `query` are checked already. */
export interface Call<B = any, Q = any> {
  path: Record<string, string>;
  body: B;
  query: Q;
  key: string | undefined;
}
export interface Done {
  status: number;
  data?: unknown;
  message?: string;
}
export const ok = (data: unknown, message?: string): Done => ({ status: 200, data, ...(message ? { message } : null) });
export const made = (data: unknown, message: string): Done => ({ status: 201, data, message });
export const gone: Done = { status: 204 };

export interface Checks {
  path?: ZodType;
  body?: ZodType;
  query?: ZodType;
}
export interface Route {
  method: Method;
  pattern: string;
  parts: string[];
  checks: Checks;
  /** Keys of a body the server doesn't answer to are dropped by the check, as there. */
  answer: (call: Call) => Done | Promise<Done>;
}

export const route = (name: `${Method} /${string}`, checks: Checks, answer: Route['answer']): Route => {
  const [method, pattern] = name.split(' ') as [Method, string];
  return { method, pattern, parts: pattern.split('/').slice(1), checks, answer };
};

function matched(route: Route, parts: readonly string[]): Record<string, string> | null {
  if (route.parts.length !== parts.length) return null;
  const path: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    const want = route.parts[i]!;
    if (want.startsWith('{')) path[want.slice(1, -1)] = decodeURIComponent(parts[i]!);
    else if (want !== parts[i]) return null;
  }
  return path;
}

const issuesOf = (location: string, error: ZodError) => error.issues.map((i) => ({ location, path: i.path.map(String).join('.'), message: i.message }));

/** Checks a request the way the server does: everything wrong with it at once, body first. */
function checked(checks: Checks, call: Call): Call {
  const issues: { location: string; path: string; message: string }[] = [];
  const read = (location: 'params' | 'body' | 'query', schema: ZodType | undefined, value: unknown): any => {
    if (!schema) return value;
    const result = schema.safeParse(value);
    if (result.success) return result.data;
    issues.push(...issuesOf(location, result.error));
    return value;
  };
  const path = read('params', checks.path, call.path);
  const body = read('body', checks.body, call.body);
  const query = read('query', checks.query, call.query);
  if (issues.length) throw new Refusal(422, issues.map((i) => i.message).join('; '), 'VALIDATION_ERROR', issues);
  return { ...call, path, body, query };
}

/** Finds who answers, checks what was sent and puts the answer in the server's envelope. */
export function answerer(routes: readonly Route[]) {
  return async (asked: Asked): Promise<Answered> => {
    const parts = asked.path.split('/').slice(1);
    try {
      for (const route of routes) {
        if (route.method !== asked.method) continue;
        const path = matched(route, parts);
        if (!path) continue;
        const done = await route.answer(checked(route.checks, { path, body: asked.body, query: asked.query ?? {}, key: asked.key }));
        return { status: done.status, body: done.status === 204 ? null : { success: true, data: done.data, ...(done.message ? { message: done.message } : null) } };
      }
      throw new Refusal(404, `Route ${asked.path} not found`);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      const { status, code = 'OPERATIONAL_ERROR', message, details } = error;
      return { status, body: { success: false, error: { code, message, ...(details !== undefined ? { details } : null) } } };
    }
  };
}
