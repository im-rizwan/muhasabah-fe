import { appendFileSync } from 'node:fs';
import { request } from 'node:http';
import { request as requestTls } from 'node:https';
import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { isProd, prodAccountProblem, prodPaceMs } from './target';

/**
 * jest-expo resolves axios's browser build, which has no Node http adapter,
 * so the e2e tests send requests with node:http (node:https for a deployed
 * backend) directly. Mirrors axios semantics: rejects with an AxiosError
 * carrying the response for >= 400.
 *
 * Against production (E2E_TARGET=prod, e2e/target.ts) requests go one at a
 * time, paced to stay well under the backend's per-account limit, and a 429
 * waits out the window once. With E2E_REQUEST_LOG set, each request is logged
 * (time, method, path, status, duration) to that file.
 *
 * Against production it is also the backstop under the suites' own skips:
 * no request leaves unless E2E_EMAIL is a test account's address
 * (prodAccountProblem), and it refuses outright to register an account (but
 * the test account's own, in E2E_PROD_STEP=register), to delete one or to
 * change its email (refusedInProd).
 */
const send = (config: InternalAxiosRequestConfig): Promise<AxiosResponse> =>
  new Promise((resolve, reject) => {
    // The vault's requests give the whole address (api/vault.ts)
    const url = new URL(/^https?:/.test(config.url ?? '') ? config.url! : (config.baseURL ?? '') + (config.url ?? ''));
    // Query parameters (axios's `params`), which the browser build would have serialised
    for (const [k, v] of Object.entries((config.params ?? {}) as Record<string, unknown>)) {
      if (v !== undefined && v !== null) url.searchParams.append(k, String(v));
    }
    const headers = AxiosHeaders.from(config.headers).toJSON() as Record<string, string>;
    const body = typeof config.data === 'string' ? config.data : config.data ? JSON.stringify(config.data) : undefined;
    const req = (url.protocol === 'https:' ? requestTls : request)(
      url,
      { method: (config.method ?? 'get').toUpperCase(), headers: { ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let data: unknown = text;
          try {
            data = text ? JSON.parse(text) : null;
          } catch {
            /* not JSON */
          }
          const response = { status: res.statusCode ?? 0, statusText: res.statusMessage ?? '', data, headers: res.headers as Record<string, string>, config };
          if (response.status >= 400) reject(new AxiosError(`Request failed with status code ${response.status}`, undefined, config, req, response));
          else resolve(response);
        });
      }
    );
    req.on('error', (e) => reject(new AxiosError(e.message, 'ERR_NETWORK', config, req)));
    if (body) req.write(body);
    req.end();
  });

/** Sends it, and with E2E_REQUEST_LOG set appends time, method, path, status and duration to that file. */
async function logged(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const started = Date.now();
  const log = (status: number | string) => {
    const file = process.env.E2E_REQUEST_LOG;
    if (!file) return;
    const line = [new Date(started).toISOString(), (config.method ?? 'get').toUpperCase(), (config.url ?? '').split('?')[0], status, `${Date.now() - started}ms`];
    appendFileSync(file, `${line.join('\t')}\n`);
  };
  try {
    const res = await send(config);
    log(res.status);
    return res;
  } catch (error) {
    log((error as AxiosError).response?.status ?? (error as AxiosError).code ?? 'error');
    throw error;
  }
}

/** A request body as an object, whether axios has serialised it or not. */
function bodyOf(data: unknown): Record<string, unknown> {
  if (typeof data === 'string') {
    try {
      return (JSON.parse(data) ?? {}) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return (data ?? {}) as Record<string, unknown>;
}

const lower = (v: unknown) => String(v ?? '').trim().toLowerCase();

/**
 * Production: why this request must not leave, or null. Registering is the
 * test account's own first step only (E2E_PROD_STEP=register with E2E_EMAIL);
 * nothing deletes an account or changes an address, whatever the route.
 */
export function refusedInProd(config: Pick<InternalAxiosRequestConfig, 'method' | 'baseURL' | 'url' | 'data'>): string | null {
  const method = (config.method ?? 'get').toUpperCase();
  const path = new URL((config.baseURL ?? '') + (config.url ?? ''), 'http://e2e.invalid').pathname.replace(/\/+$/, '');
  if (/\/auth\/register$/.test(path)) {
    if (process.env.E2E_PROD_STEP !== 'register') return 'registers an account (only E2E_PROD_STEP=register does, for the test account)';
    if (!process.env.E2E_EMAIL || lower(bodyOf(config.data).email) !== lower(process.env.E2E_EMAIL)) return 'registers an address other than E2E_EMAIL';
    return null;
  }
  if (/delete-account/.test(path)) return 'deletes the account';
  if (method === 'DELETE' && /\/(users|auth)(\/(me|account|profile))?$/.test(path)) return 'deletes the account';
  if (method !== 'GET' && /\/users\/(me\/)?email(\/|$)/.test(path)) return "changes the account's email";
  return null;
}

/** Production: refuses before anything is sent (and logs the refusal with E2E_REQUEST_LOG). */
function guarded(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const why = prodAccountProblem() ?? refusedInProd(config);
  if (!why) return paced(config);
  const route = `${(config.method ?? 'get').toUpperCase()} ${(config.url ?? '').split('?')[0]}`;
  const file = process.env.E2E_REQUEST_LOG;
  if (file) appendFileSync(file, `${[new Date().toISOString(), ...route.split(' '), 'refused', '0ms'].join('\t')}\n`);
  return Promise.reject(new Error(`[e2e prod] refused to send ${route}: ${why}`));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let nextSlot = 0;

type PacedConfig = InternalAxiosRequestConfig & { _rateLimited?: boolean };

/** Production only: requests at least `prodPaceMs` apart, a 429 waited out once. */
async function paced(config: PacedConfig): Promise<AxiosResponse> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + prodPaceMs;
  if (at > now) await sleep(at - now);
  try {
    return await logged(config);
  } catch (error) {
    const response = (error as AxiosError).response;
    if (response?.status === 429 && !config._rateLimited) {
      // RateLimit-Reset is the seconds until the window resets
      const reset = Number(response.headers['ratelimit-reset']) || 60;
      console.warn(`[e2e prod] 429 on ${config.method?.toUpperCase()} ${config.url}: waiting ${reset}s for the rate-limit window`);
      nextSlot = Date.now() + (reset + 1) * 1000;
      return paced({ ...config, _rateLimited: true });
    }
    throw error;
  }
}

export const nodeHttpAdapter: AxiosAdapter = (config) => (isProd ? guarded(config) : logged(config));
