import * as Location from 'expo-location';
import * as ios from '../compass';

const mockNative = { start: jest.fn(() => true), stop: jest.fn(), remove: jest.fn(), heard: null as ((e: object) => void) | null, addListener: (_: string, l: (e: object) => void) => ((mockNative.heard = l), { remove: mockNative.remove }) };
jest.mock('expo', () => ({ requireOptionalNativeModule: () => mockNative }));
jest.mock('expo-location', () => ({ watchHeadingAsync: jest.fn() }));
const watch = Location.watchHeadingAsync as jest.Mock;
// Jest runs as an iPhone, so Android's file is asked for by its whole name
const android = jest.requireActual<typeof import('../compass.android')>('../compass.android.ts');

const PUNE = { latitude: 18.52, longitude: 73.86 };
const settle = () => new Promise((r) => setTimeout(r, 0));
beforeEach(() => {
  jest.clearAllMocks();
  mockNative.start.mockReturnValue(true);
});

describe('an iPhone', () => {
  it('has no true north until it knows its place, and says so with exactly -1', () => {
    expect(ios.toReading({ trueHeading: -1, accuracy: 3 })).toBeNull();
    // Not every number below 0: a little west of north is a direction
    expect(ios.toReading({ trueHeading: -0.6, accuracy: 3 })).toEqual({ heading: 359.4, weak: false });
    expect(ios.toReading({ trueHeading: 360, accuracy: 2 })).toEqual({ heading: 0, weak: false });
    expect(ios.toReading({ trueHeading: Number.NaN, accuracy: 3 })).toBeNull();
  });

  it('doubts itself at the two lowest grades', () => expect([-1, 0, 1, 2, 3].map((grade) => ios.toReading({ trueHeading: 20, accuracy: grade })!.weak)).toEqual([true, true, true, false, false]));

  it('refused, or without a compass, it says there is none', async () => {
    watch.mockRejectedValue(new Error('Location permission is required'));
    const [onReading, onNone] = [jest.fn(), jest.fn()];
    ios.startCompass(PUNE, { onReading, onNone });
    await settle();
    expect([onReading.mock.calls.length, onNone.mock.calls.length]).toEqual([0, 1]);
  });

  it('stopped before it had started, it is still let go of, and says no more', async () => {
    const remove = jest.fn();
    let hear: (h: object) => void = () => undefined;
    watch.mockImplementation(async (l) => ((hear = l), { remove }));
    const [onReading, onNone] = [jest.fn(), jest.fn()];
    ios.startCompass(PUNE, { onReading, onNone })();
    hear({ trueHeading: 20, accuracy: 3 });
    await settle();
    expect([remove.mock.calls.length, onReading.mock.calls.length, onNone.mock.calls.length]).toEqual([1, 0, 0]);
  });
});

describe('Android', () => {
  const event = { heading: 281, grade: 3, field: 43, earthField: 43 };

  it('needs a place and no permission', () => {
    expect(android.COMPASS_NEEDS_PERMISSION).toBe(false);
    const [onReading, onNone] = [jest.fn(), jest.fn()];
    const stop = android.startCompass(PUNE, { onReading, onNone });
    expect(mockNative.start).toHaveBeenCalledWith(18.52, 73.86);
    mockNative.heard!(event);
    expect(onReading).toHaveBeenCalledWith({ heading: 281, weak: false });
    stop();
    expect([mockNative.remove.mock.calls.length, mockNative.stop.mock.calls.length, onNone.mock.calls.length]).toEqual([1, 1, 0]);
  });

  it('a phone without the sensor says so', () => {
    mockNative.start.mockReturnValue(false);
    const onNone = jest.fn();
    android.startCompass(PUNE, { onReading: jest.fn(), onNone });
    expect(onNone).toHaveBeenCalledTimes(1);
  });

  it('is weak by the sensor’s own grade, and beside a magnet even when the grade is good', () => {
    const weak = (e: Partial<typeof event>) => android.toReading({ ...event, ...e })!.weak;
    expect([weak({}), weak({ grade: 2 }), weak({ grade: 1 }), weak({ grade: 0 }), weak({ grade: -1 })]).toEqual([false, false, true, true, true]);
    expect([weak({ field: 120 }), weak({ field: 15 }), weak({ field: 55 }), weak({ field: 0 })]).toEqual([true, true, false, false]);
  });
});
