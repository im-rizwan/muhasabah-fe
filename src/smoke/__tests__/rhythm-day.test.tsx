import '../__testutils__/mocks';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AxiosResponse } from 'axios';
import { router } from 'expo-router';
import { __setAdapterForTests } from '@/api/client';
import { useAuthStore } from '@/store/auth';
import { outbox } from '@/sync';
import { openApp, pathname, press, settle, setUp, tearDown, useSmokeClock } from '../__testutils__/app';
import { smokeAdapter } from '../__testutils__/server';

beforeEach(useSmokeClock);
afterEach(async () => {
  await tearDown();
  jest.useRealTimers();
});

describe('a past day', () => {
  it('shows that day’s prayers and takes a log for that day, not for today', async () => {
    await setUp();
    await openApp('/rhythm/day/2026-12-10');
    expect(await screen.findByText('Thursday 10 December')).toBeTruthy();
    await press(await screen.findByRole('checkbox', { name: /^Fajr: / }));
    await waitFor(() => expect(outbox.entries.at(-1)).toMatchObject({ body: { prayerName: 'FAJR', date: '2026-12-10' } }));
    expect(screen.getByText('Add to this day')).toBeTruthy();
  });

  it('opens every form it offers on that day, sleep too', async () => {
    await setUp();
    await openApp('/rhythm/day/2026-12-10');
    await press(await screen.findByRole('button', { name: 'Sleep' }));
    await press(await screen.findByRole('button', { name: 'Save' }));
    await waitFor(() => expect(outbox.entries.at(-1)).toMatchObject({ path: '/tracking/sleep', body: { date: '2026-12-10' } }));
  });

  it('forgets a form that was left before it could open', async () => {
    await setUp();
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    __setAdapterForTests(async (config) => {
      if (String(config.url).includes('quran-activity-types')) await held;
      return (smokeAdapter as (c: typeof config) => Promise<AxiosResponse>)(config);
    });
    await openApp('/rhythm/day/2026-12-10');
    await press(await screen.findByRole('button', { name: 'Quran' }));
    await waitFor(() => expect(pathname()).toBe('/worship'));
    await act(async () => router.navigate('/today'));
    await waitFor(() => expect(pathname()).toBe('/today'));
    await act(async () => answer());
    await settle(100);
    expect(screen.queryByText('Save', { includeHiddenElements: true })).toBeNull();
  });

  it('names an intention that was held that day, with its dates', async () => {
    // Two days on, looking back at the day the smoke account logged everything on
    jest.setSystemTime(new Date('2026-12-16T09:00:00Z'));
    await setUp();
    await openApp('/rhythm/day/2026-12-14');
    expect(await screen.findByText('Intentions you held')).toBeTruthy();
    expect(screen.getAllByText('Be gentle at home').length).toBeGreaterThan(0);
    expect(screen.getByText('From Monday 14 December')).toBeTruthy();
    expect(screen.getByText('Also that day')).toBeTruthy();
  });

  it('leads back to Rhythm for a day before day one, once that is certain', async () => {
    await setUp();
    __setAdapterForTests(async (config) => {
      const answer = await (smokeAdapter as (c: typeof config) => Promise<AxiosResponse>)(config);
      return String(config.url).includes('first-day') ? { ...answer, data: { ...answer.data, data: { date: '2026-12-10' } } } : answer;
    });
    await act(async () => useAuthStore.getState().setUser({ ...useAuthStore.getState().user!, createdAt: '2026-12-10T09:00:00.000Z' }));
    await openApp('/rhythm/day/2026-12-08');
    await waitFor(() => expect(pathname()).toBe('/rhythm'));
  });

  it('steps to the day after, and today is Today’s own page', async () => {
    await setUp();
    await openApp('/rhythm/day/2026-12-13');
    await press(await screen.findByRole('button', { name: 'Later' }));
    await waitFor(() => expect(pathname()).toBe('/today'));
  });
});

describe('the time ahead', () => {
  const fill = async (day: string, month: string, year: string) => {
    await fireEvent.changeText(screen.getByLabelText('Day'), day);
    await fireEvent.changeText(screen.getByLabelText('Month'), month);
    await fireEvent.changeText(screen.getByLabelText('Year'), year);
    await press(screen.getByRole('button', { name: 'Show me' }));
  };

  it('is off until asked for, then counts the days, and one press removes it and the date', async () => {
    await setUp();
    await openApp('/rhythm/ahead');
    expect(await screen.findByText('When were you born?')).toBeTruthy();
    await fill('2', '5', '1990');
    expect(await screen.findByText('8,950')).toBeTruthy();
    expect(useAuthStore.getState().user).toMatchObject({ birthDate: '1990-05-02T00:00:00.000Z', timeAhead: true });
    await press(screen.getByRole('button', { name: 'Hide this and remove my date of birth' }));
    expect(await screen.findByText('When were you born?')).toBeTruthy();
    expect(useAuthStore.getState().user).toMatchObject({ birthDate: null, timeAhead: false });
  });

  it('shows the true number to every age, with words for it, and opens each day up close', async () => {
    await setUp();
    await openApp('/rhythm/ahead');
    await screen.findByText('When were you born?');
    await fill('2', '5', '1950');
    expect(await screen.findByText('You’ve been given more')).toBeTruthy();
    expect(screen.getByText(/given to you beyond 63 lunar years/)).toBeTruthy();
    await press(screen.getByRole('link', { name: 'See every day up close' }));
    await act(async () => void fireEvent(await screen.findByTestId('life-days'), 'layout', { nativeEvent: { layout: { width: 350, height: 700, x: 0, y: 0 } } }));
    expect(await screen.findByLabelText(/^Lunar year 79 of your life.*days gone by, today, and/)).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Back to The time ahead' }));
    // Rhythm leads with it
    await act(async () => router.replace('/rhythm'));
    expect(await screen.findByRole('button', { name: /^The time ahead: / })).toBeTruthy();
  });

  it('keeps nothing for someone younger than an account can be', async () => {
    await setUp();
    await openApp('/rhythm/ahead');
    await screen.findByText('When were you born?');
    await fill('2', '5', '2015');
    expect(screen.getByText('Muhasabah is for 13 and over. Your date wasn’t saved.')).toBeTruthy();
    expect(useAuthStore.getState().user?.birthDate ?? null).toBeNull();
  });

  it('is offered while getting started, and skipping it goes on to the routine', async () => {
    await setUp({ server: 'empty' });
    await openApp('/onboarding/ahead');
    await press(await screen.findByRole('button', { name: 'Skip for now' }));
    expect(await screen.findByText('What would you like to begin with?')).toBeTruthy();
  });

  it('lets a slip in the date be put right while getting started', async () => {
    await setUp({ server: 'empty' });
    await openApp('/onboarding/ahead');
    await screen.findByText('When were you born?');
    await fill('2', '5', '1929');
    expect(await screen.findByText('You’ve been given more')).toBeTruthy();
    await press(screen.getByRole('button', { name: 'Change the date' }));
    await fill('2', '5', '1992');
    expect(await screen.findByText('Your days')).toBeTruthy();
    expect(useAuthStore.getState().user).toMatchObject({ birthDate: '1992-05-02T00:00:00.000Z' });
    await press(screen.getByRole('button', { name: 'Choose what to do with them' }));
    expect(await screen.findByText('What would you like to begin with?')).toBeTruthy();
  });

  it('has a line on Today only once it is on', async () => {
    await setUp();
    await openApp('/today');
    await screen.findByRole('checkbox', { name: /^Quran/ });
    expect(screen.queryByText(/if you’re given 63 lunar years/)).toBeNull();
    await act(async () => useAuthStore.getState().setUser({ ...useAuthStore.getState().user!, birthDate: '1990-05-02T00:00:00.000Z', timeAhead: true }));
    expect(await screen.findByText(/^Today is one of 8,9\d\d days ahead, if you’re given 63 lunar years$/)).toBeTruthy();
  });
});
