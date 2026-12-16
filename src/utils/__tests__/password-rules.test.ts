import {
  isPasswordTooLong,
  meetsPasswordRules,
  passwordRequirements,
  utf8ByteLength,
} from '../password-rules';

const met = (value: string) => passwordRequirements(value).map((r) => r.met);

describe('password rules (mirror backend passwordSchema)', () => {
  it('starts with nothing met', () => {
    expect(met('')).toEqual([false, false, false, false]);
  });

  it('ticks each rule independently, in design order', () => {
    expect(met('abcdefgh')).toEqual([true, false, false, false]);
    expect(met('aB')).toEqual([false, true, false, false]);
    expect(met('1')).toEqual([false, false, true, false]);
    expect(met('!')).toEqual([false, false, false, true]);
  });

  it('uses the designed labels', () => {
    expect(passwordRequirements('').map((r) => r.label)).toEqual([
      '8 or more characters',
      'Upper and lower case',
      'A number',
      'A symbol, like ! or #',
    ]);
  });

  it('accepts the design example and treats a space as a symbol', () => {
    expect(meetsPasswordRules('Quiet-dawn24')).toBe(true);
    expect(meetsPasswordRules('Quiet dawn24')).toBe(true);
    expect(meetsPasswordRules('Evening-light')).toBe(false); // no number (screen 44)
  });

  it('counts UTF-8 bytes like bcrypt does', () => {
    expect(utf8ByteLength('a')).toBe(1);
    expect(utf8ByteLength('é')).toBe(2);
    expect(utf8ByteLength('م')).toBe(2);
    expect(utf8ByteLength('€')).toBe(3);
    expect(utf8ByteLength('😀')).toBe(4);
  });

  it('rejects passwords over 72 bytes even when every rule is met', () => {
    const long = 'Aa1!' + 'a'.repeat(69); // 73 bytes
    expect(passwordRequirements(long).every((r) => r.met)).toBe(true);
    expect(isPasswordTooLong(long)).toBe(true);
    expect(meetsPasswordRules(long)).toBe(false);
    expect(meetsPasswordRules('Aa1!' + 'a'.repeat(68))).toBe(true); // exactly 72
  });
});
