import { asrOptions, calculateTimes, formatPreviewTime, manualFromCalculated, methodOptions, suggestedAsr, suggestedMethod } from '../prayer-methods';

it('suggests the method whose region the country is in', () => {
  expect(suggestedMethod('IN')).toBe('KARACHI');
  expect(suggestedMethod('us')).toBe('ISNA');
  expect(suggestedMethod('NG')).toBe('EGYPT');
  expect(suggestedMethod('MY')).toBe('EGYPT');
  expect(suggestedMethod('SA')).toBe('MAKKAH');
  expect(suggestedMethod('IR')).toBe('TEHRAN');
  expect(suggestedMethod('GB')).toBe('MWL');
  expect(suggestedMethod(undefined)).toBe('MWL');
});

it('lists the suggestion first, marked "Suggested", with all six methods', () => {
  const options = methodOptions('ISNA');
  expect(options.map((o) => o.value)).toEqual(['ISNA', 'KARACHI', 'MWL', 'EGYPT', 'MAKKAH', 'TEHRAN']);
  expect(options[0]?.meta).toBe('Suggested');
  expect(options.filter((o) => o.meta)).toHaveLength(1);
});

it('calculates five ordered times for Pune and formats them as designed', () => {
  const times = calculateTimes(18.52, 73.86, { apiMethod: 'KARACHI', asrMethod: null }, new Date('2026-03-01T12:00:00+05:30'));
  const order = [times.fajr, times.zuhr, times.asr, times.maghrib, times.isha].map((d) => d.getTime());
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(formatPreviewTime(new Date(2026, 0, 1, 5, 6))).toBe('5:06\u00a0AM');
  expect(formatPreviewTime(new Date(2026, 0, 1, 15, 42))).toBe('3:42\u00a0PM');
  expect(Object.values(manualFromCalculated(times)).every((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v))).toBe(true);
});

it('suggests the Hanafi Asr where most timetables give it, first and with both times, and the other everywhere else', () => {
  expect(['IN', 'pk', 'BD', 'AF'].map(suggestedAsr)).toEqual(['HANAFI', 'HANAFI', 'HANAFI', 'HANAFI']);
  expect(['ID', 'EG', 'GB', undefined].map(suggestedAsr)).toEqual(['STANDARD', 'STANDARD', 'STANDARD', 'STANDARD']);
  expect(asrOptions('HANAFI', { STANDARD: '3:42\u00a0PM', HANAFI: '4:28\u00a0PM' })).toEqual([
    { value: 'HANAFI', label: 'Hanafi', description: 'The later time, 4:28\u00a0PM today', meta: 'Suggested' },
    { value: 'STANDARD', label: 'Shafi’i, Maliki, Hanbali', description: 'The earlier time, 3:42\u00a0PM today' },
  ]);
  expect(asrOptions('STANDARD', null).map((o) => o.description)).toEqual(['The earlier time', 'The later time']);
});
