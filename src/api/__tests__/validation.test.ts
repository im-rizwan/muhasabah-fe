import { AxiosError, type AxiosAdapter } from 'axios';
import { __setAdapterForTests, request, warmUp } from '../client';
import { routeUrl } from '../contract';
import { write } from '../endpoint';
import { ContractError } from '../errors';
import { __setValidationModeForTests, __takeContractViolationsForTests, checkResponse, matchRoute } from '../validation';
import { __resetWakeForTests } from '../wake';

jest.mock('@/services/secure-storage', () => ({
  secureStorage: { get: async () => null, set: async () => undefined, remove: async () => undefined },
}));

const user = {
  id: 'cmx1',
  email: 'a@example.com',
  isEmailVerified: true,
  displayName: 'Āʼishah',
  age: null,
  city: 'Pune',
  country: 'India',
  isOnboarded: true,
  latitude: 18.52,
  longitude: 73.86,
  timezone: 'Asia/Kolkata',
  lastLoginAt: null,
  isActive: true,
  createdAt: '2026-12-18T09:51:31.990Z',
  updatedAt: '2026-12-18T09:51:32.077Z',
};

let errorSpy: jest.SpyInstance;
beforeEach(() => {
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  errorSpy.mockRestore();
  __setValidationModeForTests('default');
});

const expectMismatch = (fn: () => void, text: RegExp) => {
  let caught: unknown;
  try {
    fn();
  } catch (e) {
    caught = e;
  }
  expect(caught).toBeInstanceOf(ContractError);
  expect((caught as ContractError).code).toBe('CONTRACT_MISMATCH');
  expect((caught as ContractError).message).toMatch(text);
  // Broken on purpose: don't let jest.setup.ts fail the test for it
  expect(__takeContractViolationsForTests()).toHaveLength(1);
};

describe('matching a request to its route', () => {
  it('finds the route pattern, a literal segment winning over a parameter', () => {
    expect(matchRoute('get', '/tracking/summary/days?startDate=x')).toBe('GET /tracking/summary/days');
    expect(matchRoute('get', '/tracking/summary')).toBe('GET /tracking/summary');
    expect(matchRoute('put', '/tracking/quran/cmx9')).toBe('PUT /tracking/quran/{id}');
    expect(matchRoute('post', '/customization/skills/s1/topics/t1/archive')).toBe('POST /customization/skills/{skillId}/topics/{topicId}/archive');
    expect(matchRoute('post', '/customization/skills/s1/archive')).toBe('POST /customization/skills/{id}/archive');
    expect(matchRoute('get', '/tracking/quran/cmx9')).toBeNull(); // the app never reads one log
  });

  it('builds URLs from route patterns, encoding each parameter', () => {
    expect(routeUrl('DELETE /auth/sessions/{id}', { id: 'a/b c' })).toBe('/auth/sessions/a%2Fb%20c');
    expect(write('PATCH /customization/skills/{skillId}/topics/{topicId}', { path: { skillId: 's1', topicId: 't1' }, body: { isPending: false } })).toEqual({
      method: 'PATCH',
      path: '/customization/skills/s1/topics/t1',
      body: { isPending: false },
    });
    expect(write('DELETE /tracking/dhikr/{id}', { path: { id: 'd1' } })).toEqual({ method: 'DELETE', path: '/tracking/dhikr/d1' });
    expect(() => routeUrl('DELETE /auth/sessions/{id}', { id: '' })).toThrow('missing path parameter "id"');
  });
});

describe('checking answers (tests throw)', () => {
  it('accepts an answer that matches, with extra fields the app does not read', () => {
    expect(() => checkResponse('get', '/users/profile', 200, { success: true, data: { ...user, somethingNew: 1 }, message: 'ok' })).not.toThrow();
  });

  it('names each field that does not match', () => {
    expectMismatch(
      () => checkResponse('get', '/users/profile', 200, { success: true, data: { ...user, isOnboarded: 'yes', city: undefined } }),
      /^GET \/users\/profile answered 200(?=[\s\S]*data\.isOnboarded)(?=[\s\S]*data\.city)/
    );
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('[api contract]'));
  });

  it('holds log days to midnight UTC, so a time-zone shift cannot move a log to another day', () => {
    const log = { id: 'd1', dhikrTypeId: 't1', count: 33, date: '2026-12-18T00:00:00.000Z', notes: null };
    expect(() => checkResponse('post', '/tracking/dhikr', 201, { success: true, data: log })).not.toThrow();
    expectMismatch(() => checkResponse('post', '/tracking/dhikr', 201, { success: true, data: { ...log, date: '2026-12-17T18:30:00.000Z' } }), /date/);
  });

  it('holds prayer times to HH:MM', () => {
    const today = { date: '2026-12-18', fajr: '05:33', zuhr: '12:20', asr: '15:35', maghrib: '17:48', isha: '19:05' };
    const rest = { sunrise: null, tomorrowFajr: null, jumuah: null, timezone: null, stale: false, source: 'MANUAL' };
    expect(() => checkResponse('get', '/prayer-times/today', 200, { success: true, data: { ...today, ...rest } })).not.toThrow();
    expectMismatch(() => checkResponse('get', '/prayer-times/today', 200, { success: true, data: { ...today, ...rest, fajr: '5:33 AM' } }), /fajr/);
  });

  it('wants a 204 with no body for a deleted log', () => {
    expect(() => checkResponse('delete', '/tracking/quran/q1', 204, '')).not.toThrow();
    expect(() => checkResponse('delete', '/tracking/quran/q1', 204, null)).not.toThrow();
    expectMismatch(() => checkResponse('delete', '/tracking/quran/q1', 200, { success: true, data: null }), /expected 204/);
  });

  it('checks the error envelope, and a 422 VALIDATION_ERROR’s field list', () => {
    const fields = [{ location: 'body', path: 'count', message: 'Too small' }];
    expect(() => checkResponse('post', '/tracking/dhikr', 422, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: fields } })).not.toThrow();
    expect(() =>
      checkResponse('delete', '/customization/skills/s1', 409, { success: false, error: { code: 'ITEM_IN_USE', message: 'In use', details: { usageCount: 3, canArchive: true } } })
    ).not.toThrow();
    expectMismatch(() => checkResponse('post', '/tracking/dhikr', 422, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid' } }), /error envelope/);
    expectMismatch(() => checkResponse('get', '/users/profile', 500, '<html>oops</html>'), /error envelope/);
  });

  it('refuses a route the app calls that has no contract', () => {
    expectMismatch(() => checkResponse('get', '/tracking/tasks/t1', 200, { success: true, data: {} }), /^GET \/tracking\/tasks\/t1[\s\S]*no response contract/);
  });

  it('records each mismatch, so a test fails even if the code under test swallowed it', () => {
    expect(() => checkResponse('get', '/auth/sessions', 200, { success: true, data: [{ id: 's1' }] })).toThrow(ContractError);
    expect(__takeContractViolationsForTests()).toHaveLength(1);
    expect(__takeContractViolationsForTests()).toHaveLength(0);
  });
});

describe('modes', () => {
  it('development logs a mismatch and lets the answer through; release builds check nothing', () => {
    __setValidationModeForTests('warn');
    expect(() => checkResponse('get', '/auth/sessions', 200, { success: true, data: [{}] })).not.toThrow();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    __setValidationModeForTests('off');
    expect(() => checkResponse('get', '/auth/sessions', 200, { nonsense: true })).not.toThrow();
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});

describe('through the client', () => {
  const answer = (status: number, data: unknown): AxiosAdapter => async (config) => {
    const response = { status, statusText: '', data, headers: { 'content-type': 'application/json' }, config };
    if (status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
    return response;
  };

  it('returns a matching answer, typed by its route', async () => {
    __setAdapterForTests(answer(200, { success: true, data: { isOnboarded: true } }));
    const status = await request('GET /users/onboarding/status');
    expect(status.isOnboarded).toBe(true);
  });

  it('fails the call with a ContractError when the answer does not match', async () => {
    __setAdapterForTests(answer(200, { success: true, data: { onboarded: true } }));
    await expect(request('GET /users/onboarding/status')).rejects.toMatchObject({ code: 'CONTRACT_MISMATCH', route: 'GET /users/onboarding/status' });
    expect(__takeContractViolationsForTests()).toHaveLength(1);
  });

  it('gives a 204 as undefined (whether the body reads as null or empty) and a raw route’s body as it is', async () => {
    for (const empty of [null, '']) {
      __setAdapterForTests(answer(204, empty));
      await expect(request('DELETE /tracking/quran/{id}', { path: { id: 'q1' } })).resolves.toBeUndefined();
    }
    __setAdapterForTests(answer(200, { status: 'ok', timestamp: '2026-12-18T10:00:00.000Z', uptime: 12 }));
    await expect(request('GET /health')).resolves.toMatchObject({ status: 'ok' });
  });

  it('keeps a well-formed API error as the ApiError the screens handle, with its fields', async () => {
    const fields = [{ location: 'body', path: 'displayName', message: 'Too short' }];
    __setAdapterForTests(answer(422, { success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid', details: fields } }));
    await expect(request('POST /users/onboarding', { body: { displayName: 'A', city: 'Pune', country: 'India' } })).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      fieldErrors: fields,
      details: null,
    });
  });
});

describe('while the server wakes (production: Render)', () => {
  type Reply = { status: number; data: unknown; html?: boolean };
  /** Answers each request with the next reply queued for its path. */
  function replies(byPath: Record<string, Reply[]>): AxiosAdapter {
    return async (config) => {
      const next = byPath[config.url!]!.shift()!;
      const response = { status: next.status, statusText: '', data: next.data, headers: { 'content-type': next.html ? 'text/html' : 'application/json' }, config };
      if (next.status >= 400) throw new AxiosError('fail', undefined, config, undefined, response);
      return response;
    };
  }
  const page = '<!DOCTYPE html><html><body>Service waking up</body></html>';

  afterEach(() => __resetWakeForTests({ answeredAt: Date.now() }));

  it('the proxy’s answers (no envelope, or an HTML page) and the /health pings that wait them out are never contract failures', async () => {
    __resetWakeForTests(); // asleep
    __setAdapterForTests(
      replies({
        '/users/profile': [{ status: 502, data: { message: 'Bad gateway' } }, { status: 200, data: { success: true, data: user } }],
        // Up, though its answer isn't /health's usual shape: a ping only asks whether it is up
        '/health': [{ status: 200, data: { up: true } }],
      })
    );
    await expect(request('GET /users/profile')).resolves.toMatchObject({ email: user.email });

    // An HTML page with a 200, from a server that answered a moment ago: a failed call, not a broken contract
    __setAdapterForTests(replies({ '/users/profile': [{ status: 200, data: page, html: true }] }));
    await expect(request('GET /users/profile')).rejects.toMatchObject({ code: 'SERVER_WAKING' });
    __setAdapterForTests(replies({ '/users/profile': [{ status: 503, data: '' }] }));
    await expect(request('GET /users/profile')).rejects.toMatchObject({ status: 503 });
  });

  it('a /health ping answered by a starting server (a bare 500) is not checked', async () => {
    __resetWakeForTests(); // asleep
    __setAdapterForTests(replies({ '/health': [{ status: 500, data: { message: 'starting' } }] }));
    warmUp();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it('our own 503 (a provider down) is still checked: it carries the error envelope', async () => {
    __setAdapterForTests(replies({ '/prayer-times/today': [{ status: 503, data: { success: false, error: { code: 'PRAYER_TIMES_UNAVAILABLE', message: 'Down' } } }] }));
    await expect(request('GET /prayer-times/today')).rejects.toMatchObject({ status: 503, code: 'PRAYER_TIMES_UNAVAILABLE' });
  });
});
