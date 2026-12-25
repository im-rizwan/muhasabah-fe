import { between, CITY_M, howToTurn, inDegrees, inWords, KAABA, leftToTurn, metresToKaaba, qiblaFrom, tooNear, turnNow, turnOf, type Turn } from '../direction';

const PLACES = {
  Pune: { latitude: 18.52, longitude: 73.86 },
  London: { latitude: 51.51, longitude: -0.13 },
  'New York': { latitude: 40.71, longitude: -74.01 },
  Jakarta: { latitude: -6.21, longitude: 106.85 },
  Karachi: { latitude: 24.86, longitude: 67.01 },
  'Cape Town': { latitude: -33.92, longitude: 18.42 },
  Suva: { latitude: -18.14, longitude: 178.44 },
  Apia: { latitude: -13.83, longitude: -171.77 },
  Jeddah: { latitude: 21.54, longitude: 39.17 },
  Madinah: { latitude: 24.47, longitude: 39.61 },
};

/** The same angle worked out another way: the great circle's first direction, from vectors instead of the usual formula. */
function byVectors({ latitude, longitude }: { latitude: number; longitude: number }): number {
  const rad = Math.PI / 180;
  const point = (lat: number, lon: number) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)] as const;
  const to = point(KAABA.latitude, KAABA.longitude);
  const east = [-Math.sin(longitude * rad), Math.cos(longitude * rad), 0] as const;
  const north = [-Math.sin(latitude * rad) * Math.cos(longitude * rad), -Math.sin(latitude * rad) * Math.sin(longitude * rad), Math.cos(latitude * rad)] as const;
  const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);
  return turnOf(Math.atan2(dot(to, east), dot(to, north)) / rad);
}

describe('which way', () => {
  it.each([
    ['Pune', 281], ['London', 119], ['New York', 58], ['Jakarta', 295], ['Karachi', 268], ['Cape Town', 23],
  ] as const)('%s: %i degrees', (city, degrees) => expect(Math.abs(qiblaFrom(PLACES[city]) - degrees)).toBeLessThan(0.7));

  it('is the same worked out another way, on both sides of the equator and of the date line', () => {
    for (const place of Object.values(PLACES)) expect(Math.abs(between(qiblaFrom(place), byVectors(place)))).toBeLessThan(0.001);
  });

  it('is far enough from the Kaaba for a saved city, or not', () => {
    expect(metresToKaaba(PLACES.Madinah) / 1000).toBeCloseTo(339.6, 0);
    const near = Object.entries(PLACES).filter(([, p]) => tooNear(p, CITY_M)).map(([name]) => name);
    expect(near).toEqual(['Jeddah']);
    // The phone's own place, known to 20 m: good to a few hundred metres from it, and not beside it
    const metresNorth = (m: number) => ({ latitude: KAABA.latitude + m / 111_195, longitude: KAABA.longitude });
    expect([tooNear(PLACES.Jeddah, 100), tooNear(metresNorth(400), 20), tooNear(metresNorth(100), 20), tooNear(KAABA, 20), tooNear(KAABA, 0)]).toEqual([false, false, true, true, true]);
  });
});

describe('in words', () => {
  it.each([
    [0, '0°', 'north', 'Face north.'],
    [359.7, '0°', 'north', 'Face north.'],
    [10, '10°', 'a little east of north', 'Face north, then turn right, only a little.'],
    [23.4, '23°', 'between north and northeast', 'Face north, then turn right, a little less than halfway to east.'],
    [45, '45°', 'northeast', 'Face north, then turn right until you’re halfway to east.'],
    [58.5, '59°', 'between east and northeast', 'Face north, then turn right, a little more than halfway to east.'],
    [90, '90°', 'east', 'Face east.'],
    [119, '119°', 'between east and southeast', 'Face south, then turn left, a little more than halfway to east.'],
    [180, '180°', 'south', 'Face south.'],
    [190, '190°', 'a little west of south', 'Face south, then turn right, only a little.'],
    [267.7, '268°', 'west', 'Face west.'],
    [281, '281°', 'a little north of west', 'Face north, then turn left until you’re almost facing west. Stop a little before it.'],
    [295.2, '295°', 'between west and northwest', 'Face north, then turn left, a little more than halfway to west.'],
    [350, '350°', 'a little west of north', 'Face north, then turn left, only a little.'],
  ])('%d', (bearing, degrees, words, how) => expect([inDegrees(bearing), inWords(bearing), howToTurn(bearing)]).toEqual([degrees, words, how]));

  it('never jumps: the words name the right side all the way round', () => {
    const at: Record<string, number> = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
    for (let b = 0; b < 360; b += 0.5) {
      const words = inWords(b);
      const little = /^a little (\w+) of (\w+)$/.exec(words);
      const two = /^between (\w+) and (\w+)$/.exec(words);
      const middle = little ? at[little[2]!]! + Math.sign(between(at[little[2]!]!, at[little[1]!]!)) * 10 : two ? at[two[1]!]! + between(at[two[1]!]!, at[two[2]!]!) / 2 : at[words]!;
      expect(Math.abs(between(middle, b))).toBeLessThan(13);
    }
  });
});

describe('turning', () => {
  const walk = (...toGo: number[]) => toGo.reduce<Turn[]>((said, d) => [...said, turnNow(d, said[said.length - 1] ?? null)], []);

  it('says right or left by the shorter way, across north too', () => {
    expect([between(236, 281), between(350, 10), between(10, 350), between(281, 101)]).toEqual([45, 20, -20, 180]);
    expect(walk(45, 20, 6, -20)).toEqual(['right', 'right', 'right', 'left']);
  });

  it('a trembling hand neither starts nor ends it', () => expect(walk(6, 5, 6, 7.9, -7.9, 8.1, 6, 4)).toEqual(['right', 'facing', 'facing', 'facing', 'facing', 'right', 'right', 'facing']));

  it('straight behind it keeps the way it said, and counts on', () => {
    const toGo = [160, 178, -179, -170, -160];
    const said = walk(...toGo);
    expect(said).toEqual(['right', 'right', 'right', 'right', 'left']);
    expect(toGo.map((d, i) => leftToTurn(d, said[i]!))).toEqual([160, 178, 181, 190, 160]);
  });
});
