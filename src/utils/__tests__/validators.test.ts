import { AGE_MAX, AGE_MIN, aboutSchema, changePasswordSchema, messages, registerSchema, signInSchema, whereSchema } from '../validators';

const firstError = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }, field: string) =>
  r.error?.issues.find((i) => i.path[0] === field)?.message;

describe('register', () => {
  it('normalises email and accepts the design example', () => {
    const r = registerSchema.safeParse({ email: '  Aisha.Rahman@Gmail.com ', password: 'Quiet-dawn24' });
    expect(r.success && r.data.email).toBe('aisha.rahman@gmail.com');
  });
  it('uses the designed messages (screen 08)', () => {
    const r = registerSchema.safeParse({ email: 'aisha.rahman@gmail', password: 'quiet' });
    expect(firstError(r, 'email')).toBe(messages.emailIncomplete);
    expect(firstError(r, 'password')).toBe(messages.passwordRules);
  });
  it('separates an empty email from an incomplete one', () => {
    expect(firstError(registerSchema.safeParse({ email: ' ', password: '' }), 'email')).toBe(messages.emailEmpty);
  });
});

describe('sign in', () => {
  it('never hints at password rules', () => {
    expect(signInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(firstError(signInSchema.safeParse({ email: 'a@b.co', password: '' }), 'password')).toBe(messages.passwordEmpty);
  });
});

describe('about you (backend DISPLAY_NAME_PATTERN)', () => {
  it.each(['Āʼishah', 'Aisha Rahman', 'عائشة', 'O’Brien', 'Jean-Luc', 'زہرا‌بی', 'आयशा'])('accepts %s', (name) => {
    expect(aboutSchema.safeParse({ displayName: name, age: '' }).success).toBe(true);
  });
  it('rejects digits and symbols with the designed message (screen 20)', () => {
    expect(firstError(aboutSchema.safeParse({ displayName: 'Aisha2', age: '' }), 'displayName')).toBe(messages.nameCharacters);
    expect(firstError(aboutSchema.safeParse({ displayName: 'Ai$ha', age: '' }), 'displayName')).toBe(messages.nameCharacters);
  });
  it('collapses spaces and checks length', () => {
    const r = aboutSchema.safeParse({ displayName: '  Aisha   Rahman ', age: '' });
    expect(r.success && r.data.displayName).toBe('Aisha Rahman');
    expect(firstError(aboutSchema.safeParse({ displayName: 'A', age: '' }), 'displayName')).toBe(messages.nameLength);
  });
  it('age is optional, whole, 18–120 (minimum 18, owner decision 24 Dec)', () => {
    expect(aboutSchema.safeParse({ displayName: 'Aisha', age: '' }).data?.age).toBeUndefined();
    expect(aboutSchema.safeParse({ displayName: 'Aisha', age: '29' }).data?.age).toBe(29);
    expect(aboutSchema.safeParse({ displayName: 'Aisha', age: '18' }).data?.age).toBe(18);
    expect(aboutSchema.safeParse({ displayName: 'Aisha', age: ' 18 ' }).data?.age).toBe(18);
    expect(aboutSchema.safeParse({ displayName: 'Aisha', age: '120' }).data?.age).toBe(120);
    expect(messages.age).toBe('Enter an age between 18 and 120, or leave it blank.');
    expect([AGE_MIN, AGE_MAX]).toEqual([18, 120]);
    for (const bad of ['17', '13', '6', '0', '5', '121', '2.5', 'ten', '-7']) {
      expect(firstError(aboutSchema.safeParse({ displayName: 'Aisha', age: bad }), 'age')).toBe(messages.age);
    }
  });
});

describe('where and change password', () => {
  it('requires city and country', () => {
    const r = whereSchema.safeParse({ city: ' ', country: '' });
    expect(firstError(r, 'city')).toBe(messages.cityEmpty);
    expect(firstError(r, 'country')).toBe(messages.countryEmpty);
  });
  it('flags a new password equal to the current one on the new field (screen 46)', () => {
    const r = changePasswordSchema.safeParse({ currentPassword: 'Quiet-dawn24', newPassword: 'Quiet-dawn24' });
    expect(firstError(r, 'newPassword')).toBe(messages.passwordSame);
  });
});
