import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { Answered, Asked } from './index';

/** What is answered here. Accounts, sessions, email changes and /health are the server's own. */
const OURS = /^\/(tracking|customization|routine|own|reminders|reference|prayer-times|quran)(\/|$)|^\/users\/(profile|onboarding)(\/|$)/;
export const answeredHere = (path: string): boolean => OURS.test(path);

/** An answer as axios gives it: one that refuses is thrown, as it would be from the network. */
export function delivered(config: InternalAxiosRequestConfig, { status, body }: Answered): AxiosResponse {
  // A copy, as an answer over the wire is: a screen that changes it can't change the records
  const data: unknown = body === null ? '' : JSON.parse(JSON.stringify(body));
  const response = { status, statusText: '', data, headers: { 'content-type': 'application/json' }, config } as AxiosResponse;
  if (status < 400) return response;
  throw new AxiosError(`Request failed with status code ${status}`, status < 500 ? AxiosError.ERR_BAD_REQUEST : AxiosError.ERR_BAD_RESPONSE, config, undefined, response);
}

export function askedOf(config: InternalAxiosRequestConfig): Asked {
  const [path, search] = String(config.url ?? '').split('?') as [string, string | undefined];
  const query: Record<string, unknown> = Object.fromEntries(new URLSearchParams(search ?? ''));
  // As they'd be in an address: all text, and one that isn't set isn't there
  for (const [k, v] of Object.entries((config.params ?? {}) as Record<string, unknown>)) if (v !== undefined && v !== null) query[k] = String(v);
  const body: unknown = typeof config.data === 'string' && config.data ? JSON.parse(config.data) : (config.data ?? undefined);
  const key = config.headers?.get?.('Idempotency-Key');
  return { method: String(config.method ?? 'get').toUpperCase() as Asked['method'], path, query, body, ...(typeof key === 'string' && key ? { key } : null) };
}

/** Answers what this device keeps from this device, and sends the rest on. */
export const localAdapter =
  (ask: (asked: Asked) => Promise<Answered>, onward: AxiosAdapter): AxiosAdapter =>
  async (config) => {
    const asked = askedOf(config);
    return answeredHere(asked.path) ? delivered(config, await ask(asked)) : onward(config);
  };
