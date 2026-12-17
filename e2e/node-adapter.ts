import { request } from 'node:http';
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';

/**
 * jest-expo resolves axios's browser build, which has no Node http adapter,
 * so the e2e tests send requests with node:http directly. Mirrors axios
 * semantics: rejects with an AxiosError carrying the response for >= 400.
 */
export const nodeHttpAdapter: AxiosAdapter = (config) =>
  new Promise((resolve, reject) => {
    const url = new URL((config.baseURL ?? '') + (config.url ?? ''));
    // Query parameters (axios's `params`), which the browser build would have serialised
    for (const [k, v] of Object.entries((config.params ?? {}) as Record<string, unknown>)) {
      if (v !== undefined && v !== null) url.searchParams.append(k, String(v));
    }
    const headers = AxiosHeaders.from(config.headers).toJSON() as Record<string, string>;
    const body = typeof config.data === 'string' ? config.data : config.data ? JSON.stringify(config.data) : undefined;
    const req = request(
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
