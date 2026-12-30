import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse } from 'axios';
import { CursorAhead } from '@/ledger/sync';
import { FakeAccount, Refused } from './fakeVault';

/** One request as it goes over the wire. */
export interface Sent {
  method: string;
  /** The whole address. */
  url: string;
  headers: Record<string, string>;
  body: unknown;
}
const STATUS: Record<string, number> = { VAULT_NOT_FOUND: 404, TRANSFER_NOT_FOUND: 404, ARRIVAL_NOT_FOUND: 404, WRITE_TOKEN_WRONG: 403, KEY_REPLACED: 403, NEXT_NOT_FOUND: 404, CONFIRM_PASSWORD: 403, INVALID_PASSWORD: 403, UNAUTHORIZED: 401, INVALID_CREDENTIALS: 401 };

/**
 * The new server as ENCRYPTION.md describes it, at the end of the wire: signing
 * in, and `/v2`. It knows an email address and locked boxes, and answers
 * everything else with 404. `sent` is all that ever left the app.
 */
export class FakeBackend {
  readonly sent: Sent[] = [];
  offline = false;
  deleted = false;
  /** On every device. */
  signedOut = false;
  private newEmail = '';
  readonly account = new FakeAccount();
  constructor(public email: string, readonly password: string) {
    this.account.password = password;
  }
  readonly user = { id: '3f1c7f6e-1111-4222-8333-444455556666', email: '', isEmailVerified: true, lastLoginAt: null, isActive: true, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-01T09:00:00.000Z' };

  readonly adapter: AxiosAdapter = async (config) => {
    const url = `${config.url?.startsWith('http') ? '' : config.baseURL}${config.url}${config.params ? `?${new URLSearchParams(config.params as Record<string, string>).toString()}` : ''}`;
    const body: unknown = typeof config.data === 'string' && config.data ? JSON.parse(config.data) : config.data;
    const headers = AxiosHeaders.from(config.headers as AxiosHeaders).toJSON() as Record<string, string>;
    this.sent.push({ method: String(config.method).toUpperCase(), url, headers, body });
    if (this.offline) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    const answer = (status: number, data: unknown): AxiosResponse => ({ status, statusText: '', data, headers: { 'content-type': 'application/json' }, config });
    try {
      return answer(200, { success: true, data: await this.handle(`${String(config.method).toUpperCase()} ${new URL(url).pathname.replace(/^\/api/, '')}`, body as any, (name) => headers[Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase()) ?? '']) });
    } catch (error) {
      const code = error instanceof CursorAhead ? 'CURSOR_AHEAD' : error instanceof Refused ? error.code : null;
      if (!code) throw error;
      if (code === 'NETWORK_ERROR') throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      throw new AxiosError(code, 'ERR_BAD_REQUEST', config, undefined, answer(STATUS[code] ?? 409, { success: false, error: { code, message: code, details: code === 'VAULT_NOT_FOUND' ? { lastRemovalAt: this.account.erased } : undefined } }));
    }
  };

  private async handle(what: string, body: any, header: (name: string) => string | undefined): Promise<unknown> {
    const one = header('Vault-Id');
    const api = one ? this.account.api.at(one) : this.account.api;
    const token = header('Vault-Write-Token');
    const signedIn = { user: { ...this.user, email: this.email }, tokens: { accessToken: 'access', refreshToken: 'refresh' } };
    switch (what) {
      case 'POST /v1/auth/login':
        if (body.password !== this.password) throw new Refused('INVALID_CREDENTIALS');
        return signedIn;
      case 'POST /v1/auth/verify-email':
        return signedIn;
      case 'GET /v1/auth/session':
        return signedIn.user;
      case 'POST /v1/auth/logout':
        return null;
    }
    // A new device that shows a QR code isn't signed in. It has its claim, and says nothing else of itself
    const arriving = what.startsWith('POST /v2/arrivals') ? what.slice('POST /v2/arrivals'.length) : null;
    if (arriving !== null && ['', '/collect', '/enter', '/over'].includes(arriving)) {
      if (header('Authorization')) throw new Error(`${what} says who is signed in`);
      const { arriving: api } = this.account;
      const answer = await (arriving === '' ? api.begin : arriving === '/collect' ? api.collect : arriving === '/enter' ? api.enter : api.over)(body.id, body.claim);
      if (answer === null && (arriving === '/collect' || arriving === '/enter')) throw new Refused('ARRIVAL_NOT_FOUND');
      return arriving === '/enter' ? signedIn : answer;
    }
    // At once with the key; without it both wait
    const has = async () => {
      const vault = await api.read();
      if (!('vaultId' in vault)) return true;
      if (token) await api.waits(vault.vaultId, token);
      return !!token;
    };
    const DUE = '2027-01-06T10:00:00.000Z';
    const reading = what === 'DELETE /v2/vault/removal' || what === 'GET /v2/vault/removal';
    if (!reading && header('Authorization') !== 'Bearer access') throw new Error(`${what} without a session: ${header('Authorization')}`);
    switch (what) {
      case 'POST /v1/users/email/request':
        this.newEmail = body.newEmail;
        return { message: 'sent' };
      case 'POST /v1/users/email/confirm':
        if (!(await has())) return { message: 'waiting', changeDue: DUE };
        this.email = this.newEmail;
        return { message: 'changed' };
      case 'GET /v1/auth/sessions':
        return [];
      case 'POST /v1/auth/logout-all':
        this.signedOut = true;
        return null;
      case 'POST /v1/auth/delete-account/initiate':
        return { message: 'sent' };
      case 'POST /v1/auth/delete-account/confirm':
        if (!(await has())) return { message: 'waiting', removalDue: DUE };
        this.deleted = true;
        return { message: 'deleted' };
      case 'GET /v2/vault': {
        const vault = await api.read();
        if (!('vaultId' in vault)) throw new Refused('VAULT_NOT_FOUND');
        return vault;
      }
      case 'PUT /v2/vault':
        return api.write(body);
      case 'POST /v2/vault/joined':
        return api.joined(body, token!);
      case 'POST /v2/next':
        return api.begin(body, token!);
      case 'POST /v2/next/records':
        return api.ready(body.next, body.changes, token!);
      case 'POST /v2/next/take':
        return api.take(body, token!);
      case 'POST /v2/confirm':
        return api.confirm(body.password);
      case 'POST /v2/vault/removal':
        return api.remove(token);
      case 'GET /v2/vault/removal':
        return api.waits(header('Vault-Id')!, token!);
      case 'DELETE /v2/vault/removal':
        return api.stop(header('Vault-Id')!, token!);
      case 'GET /v2/records':
        return api.records(token ?? '').read(header('Vault-After') ?? '0', header('Vault-Now') ?? null);
      case 'POST /v2/records':
        return api.records(token!).save(body.changes, body.line);
      case 'PUT /v2/now':
        return api.records(token!).saveNow(body);
      case 'POST /v2/transfers':
        return api.leave(body.id, body.box, token!);
      case 'POST /v2/transfers/collect': {
        const box = await api.collect(body.id);
        if (!box) throw new Refused('TRANSFER_NOT_FOUND');
        return { box };
      }
      case 'POST /v2/transfers/done':
        return api.collected(body.id);
      default:
        throw new Error(`The new server has no ${what}`);
    }
  }
}
