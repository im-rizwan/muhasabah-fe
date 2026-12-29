import { AxiosError, type AxiosAdapter } from 'axios';
import { authApi } from '../auth';
import { __setAdapterForTests } from '../client';
import { __setValidationModeForTests } from '../validation';

jest.mock('@/services/user-agent', () => ({ buildUserAgent: () => 'Muhasabah/1.0 (iPhone; iOS 18)' }));
beforeAll(() => __setValidationModeForTests('off'));
afterAll(() => __setValidationModeForTests('default'));

/** Answers every request with `answers[path]`, and gives what was sent. */
function server(answers: Record<string, { status: number; data: object }>) {
  const sent: [string, object][] = [];
  const adapter: AxiosAdapter = async (config) => {
    const path = config.url!;
    sent.push([path, JSON.parse(config.data as string) as object]);
    const response = { statusText: '', headers: {}, config, ...answers[path]! };
    if (response.status >= 400) throw new AxiosError('no', undefined, config, undefined, response);
    return response;
  };
  __setAdapterForTests(adapter);
  return sent;
}
const ok = (data: object) => ({ status: 200, data: { success: true, data } });

it('49: the code goes back with the number of that very sign-up', async () => {
  const sent = server({ '/auth/register': ok({ email: 'a@b.c', message: '', signUp: 'N1' }), '/auth/verify-email': ok({}), '/auth/resend-verification': ok({ message: '' }) });
  expect(authApi.signUpOf('a@b.c')).toBeNull();
  await authApi.verifyEmail('a@b.c', '123456');
  await authApi.register('A@b.c', 'Quiet-dawn24');
  expect(authApi.signUpOf('a@b.c')).toBe('N1');
  await authApi.verifyEmail('a@b.c', '123456');
  await authApi.resendVerification('a@b.c');
  await authApi.verifyEmail('someone@else.org', '123456');
  expect(sent.filter(([path]) => path !== '/auth/register').map(([, body]) => (body as { signUp?: string }).signUp)).toEqual([undefined, 'N1', 'N1', undefined]);
});

it('49: the right password gives the number again', async () => {
  const sent = server({
    '/auth/login': { status: 401, data: { success: false, error: { code: 'EMAIL_NOT_VERIFIED', message: '', details: { signUp: 'N2' } } } },
    '/auth/verify-email': ok({}),
  });
  await expect(authApi.login('d@e.f', 'Quiet-dawn24')).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  await authApi.verifyEmail('d@e.f', '123456');
  expect(sent.at(-1)).toEqual(['/auth/verify-email', { email: 'd@e.f', otp: '123456', sayIfTaken: true, signUp: 'N2' }]);
});

it('sends the version of the Terms they ticked, and no word of it without one', async () => {
  const sent = server({ '/auth/register': ok({ email: 'a@b.c', message: '', signUp: 'N3' }) });
  await authApi.register('a@b.c', 'Quiet-dawn24', '2027-01-15');
  await authApi.register('a@b.c', 'Quiet-dawn24');
  expect(sent.map(([, body]) => body)).toEqual([{ email: 'a@b.c', password: 'Quiet-dawn24', sayIfTaken: true, agreed: '2027-01-15' }, { email: 'a@b.c', password: 'Quiet-dawn24', sayIfTaken: true }]);
});
