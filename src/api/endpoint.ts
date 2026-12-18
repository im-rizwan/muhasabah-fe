import type { Body, PathParams, Query, RouteMethod } from './contract';
import { fillRoute } from './contract';
import type { AppRoute } from './responses';

/**
 * What a call to a route takes, all typed from the spec: `path` when its
 * pattern has parameters, `query` when it takes one, `body` when it has a
 * request body. A field the spec doesn't have, or a wrong type, doesn't compile.
 */
export type CallOptions<R extends AppRoute> = (PathParams<R> extends undefined ? { path?: undefined } : { path: PathParams<R> }) &
  (Query<R> extends undefined ? { query?: undefined } : object extends Query<R> ? { query?: Query<R> } : { query: Query<R> }) &
  (Body<R> extends undefined ? { body?: undefined } : { body: Body<R> });

/** Options are only required when the route needs a path parameter, a query or a body. */
export type OptionsArg<R extends AppRoute, Extra = object> = object extends CallOptions<R> ? [options?: CallOptions<R> & Extra] : [options: CallOptions<R> & Extra];

/** Routes that write (everything but GET). */
export type WriteRoute = { [R in AppRoute]: RouteMethod<R> extends 'GET' ? never : R }[AppRoute];

/** One write as the outbox persists and sends it (src/sync/types.ts OutboxRequest). */
export interface WriteRequest<R extends WriteRoute = WriteRoute> {
  method: Exclude<RouteMethod<R>, 'GET'>;
  path: string;
  body?: Body<R>;
}

/**
 * Builds an offline write (`OfflineMutationDefinition.request`) from its
 * route, typed by the spec: `write('PUT /tracking/quran/{id}', { path: { id }, body })`.
 * The result is plain JSON, as the outbox persists it.
 */
export function write<R extends WriteRoute>(route: R, ...[options]: OptionsArg<R>): WriteRequest<R> {
  const opts = (options ?? {}) as { path?: Record<string, string>; body?: unknown };
  const method: string = route.slice(0, route.indexOf(' '));
  const path = fillRoute(route, opts.path);
  return (opts.body !== undefined ? { method, path, body: opts.body } : { method, path }) as unknown as WriteRequest<R>;
}
