import axios, { AxiosError, type AxiosAdapter } from 'axios';
import { onlineManager } from '@tanstack/react-query';
import {
  __resetConnectionForTests,
  installConnectionObserver,
  isReachable,
  onReconnect,
  useSyncStatus,
} from '../connection';

let up = true;
const adapter: AxiosAdapter = async (config) => {
  if (!up) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
  return { status: 200, statusText: 'OK', data: { success: true, data: {} }, headers: {}, config };
};

function client() {
  const http = axios.create({ baseURL: 'https://api.test/v1' });
  http.defaults.adapter = adapter;
  return http;
}

beforeEach(() => {
  jest.useFakeTimers();
  __resetConnectionForTests();
  up = true;
});
afterEach(() => jest.useRealTimers());

it('goes offline when a request gets no answer, and back when a /health ping does', async () => {
  const http = client();
  const stop = installConnectionObserver(http);
  const regained = jest.fn();
  onReconnect(regained);

  up = false;
  await expect(http.get('/tracking/summary')).rejects.toBeTruthy();
  expect(isReachable()).toBe(false);
  expect(useSyncStatus.getState().state).toBe('offline');
  expect(onlineManager.isOnline()).toBe(false);

  // First ping after 3 s still fails; the next one gets through
  await jest.advanceTimersByTimeAsync(3_000);
  expect(isReachable()).toBe(false);
  up = true;
  await jest.advanceTimersByTimeAsync(5_000);
  expect(isReachable()).toBe(true);
  expect(useSyncStatus.getState().state).toBe('online');
  expect(onlineManager.isOnline()).toBe(true);
  expect(regained).toHaveBeenCalledTimes(1);
  stop();
});

it('treats any HTTP answer, even an error, as reachable', async () => {
  const http = client();
  const stop = installConnectionObserver(http);
  http.defaults.adapter = async (config) => {
    throw new AxiosError('fail', 'ERR_BAD_RESPONSE', config, undefined, {
      status: 503,
      statusText: '',
      data: {},
      headers: {},
      config,
    });
  };
  await expect(http.get('/x')).rejects.toBeTruthy();
  expect(isReachable()).toBe(true);
  stop();
});

it('ignores requests the caller cancelled', async () => {
  const http = client();
  const stop = installConnectionObserver(http);
  const controller = new AbortController();
  controller.abort();
  await expect(http.get('/x', { signal: controller.signal })).rejects.toBeTruthy();
  expect(isReachable()).toBe(true);
  stop();
});
