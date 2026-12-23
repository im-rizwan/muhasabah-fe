/**
 * The API contract, as types read from the backend's OpenAPI spec
 * (`generated/schema.ts`, made by `npm run api:types` and checked in CI).
 *
 * A `Route` is one operation the spec has, written `'METHOD /path'` with the
 * spec's own path pattern (`'PUT /tracking/quran/{id}'`). Everything a call
 * sends is typed from it: path parameters, query and body. What it gets back
 * is typed by the response contract (`responses.ts`), whose zod schemas are
 * pinned to the spec at compile time (`ContractMismatch` below) and checked
 * against every real answer in development and tests.
 */
import type { paths } from './generated/schema';
import type { OnDevice } from './on-device';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Every path in the contract, without the /v1 prefix that `Config.apiUrl` already has. */
export type ApiPath = keyof paths extends infer P ? (P extends `/v1${infer Rest}` ? Rest : never) : never;

type Operation<P extends ApiPath, M extends Method> = paths[`/v1${P}`][Lowercase<M>];

type SpecRoute = {
  [P in ApiPath]: { [M in Method]: Operation<P, M> extends object ? `${M} ${P}` : never }[Method];
}[ApiPath];
/** Every operation: the spec's (`'GET /tracking/quran'`, `'DELETE /auth/sessions/{id}'`, …) and those the app answers itself. */
export type Route = SpecRoute | keyof OnDevice;

export type RouteMethod<R extends Route> = R extends `${infer M extends Method} ${string}` ? M : never;
export type RoutePath<R extends Route> = R extends `${Method} ${infer P extends ApiPath}` ? P : never;

type OperationOf<R extends Route> = NonNullable<Operation<RoutePath<R>, RouteMethod<R>>>;
type Parameters<R extends Route> = OperationOf<R> extends { parameters: infer A } ? A : never;

type ParamsIn<P extends string> = P extends `${string}{${infer Name}}${infer Rest}` ? Name | ParamsIn<Rest> : never;
/** `{ id: string }` for `'/tracking/quran/{id}'`; `undefined` for a path without parameters. */
export type PathParams<R extends Route> = R extends keyof OnDevice ? ([ParamsIn<R>] extends [never] ? undefined : Record<ParamsIn<R>, string>) : Parameters<R> extends { path: infer A } ? (A extends object ? A : undefined) : undefined;

/** The query the spec allows (`undefined` when it takes none). */
export type Query<R extends Route> = Parameters<R> extends { query?: infer Q } ? (Q extends object ? Q : undefined) : undefined;

type RequestBodyOf<R extends Route> = OperationOf<R> extends { requestBody?: infer RB } ? NonNullable<RB> : never;

/** The JSON body the spec describes for this operation (`undefined` when it takes none). */
export type Body<R extends Route> = R extends keyof OnDevice
  ? OnDevice[R]
  : [RequestBodyOf<R>] extends [never]
  ? undefined
  : RequestBodyOf<R> extends { content: { 'application/json': infer B } }
    ? B
    : undefined;

type SuccessContent<R extends Route> = OperationOf<R> extends { responses: infer Rs }
  ? { [C in keyof Rs]: C extends 200 | 201 ? (Rs[C] extends { content: { 'application/json': infer J } } ? J : unknown) : never }[keyof Rs]
  : unknown;

/**
 * What the spec says a success answer carries: the `data` of the
 * `{ success, data }` envelope, or the whole body for the few answers
 * without one (/health). `unknown` when the spec gives no schema.
 */
export type SpecData<R extends Route> = R extends keyof OnDevice ? unknown : [SuccessContent<R>] extends [never]
  ? unknown
  : SuccessContent<R> extends { data?: infer D }
    ? D
    : SuccessContent<R>;

/** The URL for a route: its pattern with each `{param}` filled in (encoded). */
export function routeUrl<R extends Route>(route: R, params?: PathParams<R>): string {
  return fillRoute(route, params as Record<string, string | number> | undefined);
}

/** `routeUrl` without the types, for code that is already typed by its caller. */
export function fillRoute(route: string, params?: Record<string, string | number>): string {
  const pattern = route.slice(route.indexOf(' ') + 1);
  return pattern.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const value = params?.[name];
    if (value === undefined || value === '') throw new Error(`${route}: missing path parameter "${name}"`);
    return encodeURIComponent(String(value));
  });
}

/** A route's method and pattern, and a matcher for concrete URLs (`/tracking/quran/abc?x=1`). */
export function compileRoute(route: string): { method: string; test: (url: string) => boolean; params: number } {
  const space = route.indexOf(' ');
  const method = route.slice(0, space);
  const pattern = route.slice(space + 1);
  const source = pattern.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '[^/]+');
  const regex = new RegExp(`^${source}$`);
  return { method, test: (url) => regex.test(url.split('?')[0]!), params: (pattern.match(/\{/g) ?? []).length };
}

// ---------------------------------------------------------------------------
// Compile-time comparison of what the app expects with what the spec says
// ---------------------------------------------------------------------------

type Defined<T> = Exclude<T, undefined>;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** The spec says nothing about the shape: `{}` with no properties, `Record<string, never>`, or no schema. */
type Unmodelled<S> = unknown extends S
  ? true
  : [S] extends [Record<string, never>]
    ? string extends keyof S
      ? true
      : [keyof S] extends [never]
        ? true
        : false
    : false;

type IsObject<T> = [T] extends [readonly unknown[]] ? false : [T] extends [object] ? true : false;

/**
 * Every place where the app's view of a response (`A`, usually a zod
 * schema's type) and the spec's (`S`) disagree, as readable strings:
 *
 * - `"<path>: not in the spec"`: the app reads a field the spec doesn't document;
 * - `"<path>: null differs"`: one side allows null and the other doesn't;
 * - `"<path>: type differs"`: the types differ (an enum, a number for a string…).
 *
 * The spec marks no field required, so whether a field must be present is
 * the app's to say (and the runtime check holds it to that); everything else
 * must agree. Fields the spec has and the app doesn't read are fine.
 */
export type ContractMismatch<A, S, P extends string = ''> =
  Unmodelled<Defined<S>> extends true
    ? never
    : Same<null extends Defined<A> ? true : false, null extends Defined<S> ? true : false> extends false
      ? `${P}: null differs`
      : CompareNonNull<NonNullable<A>, NonNullable<S>, P>;

type CompareNonNull<A, S, P extends string> = Unmodelled<S> extends true
  ? never
  : [A] extends [readonly (infer AI)[]]
    ? [S] extends [readonly (infer SI)[]]
      ? ContractMismatch<AI, SI, `${P}[]`>
      : `${P}: type differs`
    : IsObject<A> extends true
      ? IsObject<S> extends true
        ? { [K in keyof A & string]-?: K extends keyof S ? ContractMismatch<A[K], S[K], `${P}.${K}`> : `${P}.${K}: not in the spec` }[keyof A & string]
        : `${P}: type differs`
      : Same<A, S> extends true
        ? never
        : `${P}: type differs`;
