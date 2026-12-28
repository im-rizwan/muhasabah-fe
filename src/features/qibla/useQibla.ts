import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { cancelAnimation, Easing, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { COMPASS_NEEDS_PERMISSION, HAS_COMPASS, startCompass, type Reading } from '@/services/compass';
import { accessNow, askAccess, whereAmI, type Access, type Here } from '@/services/here';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { between, CITY_M, leftToTurn, qiblaFrom, tooNear, turnNow, type Turn } from './direction';

/** starting: just begun. quiet: it says nothing. weak: it speaks, and doubts itself. none: there isn't one to use. */
export type CompassState = 'none' | 'starting' | 'quiet' | 'weak' | 'on';

export interface QiblaNow {
  /** Null until the app knows whether it may ask. */
  access: Access | null;
  /** Reading the phone's place. */
  looking: boolean;
  /** Nothing to show yet: the phone's place is still coming, and there is no saved city or it may come any moment. */
  waiting: boolean;
  /** It was allowed, and couldn't say. */
  missed: boolean;
  /** Where the direction is from. */
  from: 'here' | 'saved' | null;
  city: string | null;
  /** From true north; null without a place, or when the place is too near the Kaaba to say. */
  bearing: number | null;
  near: boolean;
  compass: CompassState;
  /** The compass alone, unwrapped (it may pass 360), for the dial to follow. */
  heading: SharedValue<number>;
  /** What to do, while the compass is on. */
  turn: Turn | null;
  /** Degrees still to turn. */
  left: number;
  useMyLocation: () => void;
}

// A compass that hasn't said anything by now may have nothing to say: the words are shown, and it goes on listening
const QUIET_MS = 6000;
// Passing a chair leg isn't a weak compass, and one good second doesn't mend one
const SETTLE_MS = 1000;
/** With a saved city there is something to show: someone waits for the phone's place no longer than this. */
const PATIENT_MS = 2000;
/** About the time between two readings, so the dial glides from one to the next. */
const GLIDE_MS = 90;

/** While the screen is in front: not under another one, and not while the app is away. */
function useInFront(): boolean {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  useEffect(() => {
    // "inactive" is an iPhone's permission question or a call coming in: still in front
    const sub = AppState.addEventListener('change', (s) => setActive(s !== 'background'));
    return () => sub.remove();
  }, []);
  return focused && active;
}

/**
 * Everything the Qibla screen shows. The place comes from the phone when it may, else from the saved city. Neither
 * the exact place nor anything the compass says is kept or sent.
 */
export function useQibla(): QiblaNow {
  const theme = useTheme();
  const inFront = useInFront();
  const user = useAuthStore((s) => s.user);
  const [access, setAccess] = useState<Access | null>(null);
  const [here, setHere] = useState<Here | null>(null);
  const [looking, setLooking] = useState(false);
  const [missed, setMissed] = useState(false);
  const [patient, setPatient] = useState(true);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const look = useCallback(async () => {
    setLooking(true);
    setMissed(false);
    // Networks around tell it sooner; where there are none, the satellites do
    let place = (await whereAmI()) ?? (await whereAmI(true));
    // Beside Makkah a street makes a difference
    if (place && tooNear(place, place.metres)) place = (await whereAmI(true)) ?? place;
    if (!alive.current) return;
    // A computer may know only the country it is in. That is no place, and says nothing about being near the Kaaba
    if (place && place.metres > CITY_M && tooNear(place, place.metres)) place = null;
    if (place) setHere(place);
    else setMissed(true);
    setLooking(false);
  }, []);

  // Each time it comes to the front: someone may have been to the phone's settings, or travelled
  useEffect(() => {
    if (!inFront) return undefined;
    let current = true;
    void accessNow().then((a) => {
      if (!current) return;
      if (a === 'granted') void look();
      setAccess(a);
    });
    return () => {
      current = false;
    };
  }, [inFront, look]);

  const useMyLocation = useCallback(() => {
    if (access === 'settings') {
      if (Platform.OS !== 'web') void Linking.openSettings();
      return;
    }
    void askAccess().then((a) => {
      if (!alive.current) return;
      if (a === 'granted') void look();
      setAccess(a);
    });
  }, [access, look]);

  const saved = user?.latitude != null && user.longitude != null ? { latitude: user.latitude, longitude: user.longitude, metres: CITY_M } : null;
  const place = here ?? saved;
  const near = !!place && tooNear(place, place.metres);
  useEffect(() => {
    if (!looking) return undefined;
    const timer = setTimeout(() => setPatient(false), PATIENT_MS);
    return () => {
      clearTimeout(timer);
      setPatient(true);
    };
  }, [looking]);
  const waiting = access === null || (looking && !here && (patient || !saved));
  const bearing = place && !near ? qiblaFrom(place) : null;

  // ---- The compass
  const allowed = HAS_COMPASS && (!COMPASS_NEEDS_PERMISSION || access === 'granted');
  const listen = inFront && allowed && bearing !== null && !waiting;
  const [compass, setCompass] = useState<CompassState>('starting');
  const [aim, setAim] = useState<{ turn: Turn; left: number } | null>(null);
  const heading = useSharedValue(0);
  const smooth = !theme.reduceMotion;
  const latitude = place?.latitude ?? 0;
  const longitude = place?.longitude ?? 0;

  useEffect(() => {
    if (!listen || bearing === null) return undefined;
    setCompass('starting');
    setAim(null);
    let now: CompassState = 'starting';
    let turn: Turn | null = null;
    let shown: number | null = null;
    let settling: ReturnType<typeof setTimeout> | null = null;
    const become = (next: CompassState) => {
      now = next;
      setCompass(next);
    };
    const quiet = setTimeout(() => now === 'starting' && become('quiet'), QUIET_MS);

    const read = ({ heading: at, weak }: Reading) => {
      // The dial goes the short way round, past north too
      if (shown === null) heading.value = shown = at;
      else {
        shown += between(shown, at);
        heading.value = smooth ? withTiming(shown, { duration: GLIDE_MS, easing: Easing.linear }) : shown;
      }
      const wanted: CompassState = weak ? 'weak' : 'on';
      if (now === 'starting' || now === 'quiet') become(wanted);
      else if (now === wanted) {
        if (settling) clearTimeout(settling);
        settling = null;
      } else if (!settling) {
        settling = setTimeout(() => {
          settling = null;
          turn = null;
          setAim(null);
          become(wanted);
        }, SETTLE_MS);
      }
      // A compass that doubts itself gives no direction, and no tick in the hand
      if (now !== 'on' || weak) return;
      const toGo = between(at, bearing);
      const before = turn;
      turn = turnNow(toGo, before);
      if (turn === 'facing' && before !== 'facing') haptics.facing();
      const next = { turn, left: leftToTurn(toGo, turn) };
      setAim((was) => (was && was.turn === next.turn && was.left === next.left ? was : next));
    };
    const stop = startCompass({ latitude, longitude }, { onReading: read, onNone: () => become('none') });
    return () => {
      clearTimeout(quiet);
      if (settling) clearTimeout(settling);
      cancelAnimation(heading);
      stop();
    };
  }, [listen, bearing, latitude, longitude, smooth, heading]);

  return {
    access,
    looking,
    waiting,
    missed,
    from: here ? 'here' : saved ? 'saved' : null,
    city: user?.city ?? null,
    bearing,
    near,
    compass: allowed && bearing !== null ? compass : 'none',
    heading,
    turn: compass === 'on' ? (aim?.turn ?? null) : null,
    left: aim?.left ?? 0,
    useMyLocation,
  };
}
