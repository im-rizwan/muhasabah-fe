import { skyTimes, zoneOf } from '../world';

/** Towns with their real zones, checked against the server's own map (geo-tz) on 23 December 2026: the clock is the same in winter and summer. */
const TOWNS: [name: string, lat: number, lon: number, country: string, zone: string][] = [
  ['Mumbai', 19.08, 72.88, 'India', 'Asia/Kolkata'],
  ['Karachi', 24.86, 67, 'Pakistan', 'Asia/Karachi'],
  ['Jakarta', -6.2, 106.8, 'Indonesia', 'Asia/Jakarta'],
  ['Medan', 3.6, 98.7, 'Indonesia', 'Asia/Jakarta'],
  ['Makassar', -5.1, 119.4, 'Indonesia', 'Asia/Makassar'],
  ['Jayapura', -2.5, 140.7, 'Indonesia', 'Asia/Tokyo'],
  ['Denpasar', -8.65, 115.2, 'Indonesia', 'Asia/Makassar'],
  ['Kota Kinabalu', 5.98, 116.07, 'Malaysia', 'Asia/Makassar'],
  ['Istanbul', 41, 29, 'Turkey', 'Europe/Istanbul'],
  ['Cairo', 30, 31.2, 'Egypt', 'Africa/Cairo'],
  ['London', 51.5, -0.1, 'United Kingdom', 'Europe/London'],
  ['Belfast', 54.6, -5.9, 'United Kingdom', 'Europe/London'],
  ['Houston', 29.76, -95.37, 'United States', 'America/Chicago'],
  ['Dallas', 32.8, -96.8, 'United States', 'America/Chicago'],
  ['Atlanta', 33.75, -84.4, 'United States', 'America/New_York'],
  ['Miami', 25.76, -80.2, 'United States', 'America/New_York'],
  ['Phoenix', 33.45, -112.07, 'United States', 'America/Phoenix'],
  ['Salt Lake City', 40.76, -111.9, 'United States', 'America/Denver'],
  ['El Paso', 31.76, -106.5, 'United States', 'America/Denver'],
  ['Nashville', 36.16, -86.78, 'United States', 'America/Chicago'],
  ['Louisville', 38.25, -85.76, 'United States', 'America/Kentucky/Louisville'],
  ['St Louis', 38.6, -90.2, 'United States', 'America/Chicago'],
  ['Minneapolis', 44.98, -93.27, 'United States', 'America/Chicago'],
  ['Kansas City', 39.1, -94.6, 'United States', 'America/Chicago'],
  ['Seattle', 47.6, -122.3, 'United States', 'America/Los_Angeles'],
  ['Las Vegas', 36.17, -115.14, 'United States', 'America/Los_Angeles'],
  ['Pittsburgh', 40.44, -80, 'United States', 'America/New_York'],
  ['Cleveland', 41.5, -81.7, 'United States', 'America/New_York'],
  ['Columbus', 39.96, -83, 'United States', 'America/New_York'],
  ['Memphis', 35.15, -90.05, 'United States', 'America/Chicago'],
  ['Birmingham AL', 33.52, -86.8, 'United States', 'America/Chicago'],
  ['Pensacola', 30.42, -87.2, 'United States', 'America/Chicago'],
  ['Knoxville', 35.96, -83.9, 'United States', 'America/New_York'],
  ['Chattanooga', 35.05, -85.3, 'United States', 'America/New_York'],
  ['Omaha', 41.26, -95.9, 'United States', 'America/Chicago'],
  ['Rapid City', 44.08, -103.2, 'United States', 'America/Denver'],
  ['Amarillo', 35.2, -101.8, 'United States', 'America/Chicago'],
  ['New Orleans', 29.95, -90.07, 'United States', 'America/Chicago'],
  ['Albuquerque', 35.08, -106.65, 'United States', 'America/Denver'],
  ['Tucson', 32.2, -110.9, 'United States', 'America/Phoenix'],
  ['Spokane', 47.66, -117.4, 'United States', 'America/Los_Angeles'],
  ['Billings', 45.78, -108.5, 'United States', 'America/Denver'],
  ['Toronto', 43.65, -79.38, 'Canada', 'America/Toronto'],
  ['Calgary', 51.05, -114.07, 'Canada', 'America/Edmonton'],
  ['Vancouver', 49.28, -123.1, 'Canada', 'America/Vancouver'],
  ['Ottawa', 45.42, -75.7, 'Canada', 'America/Toronto'],
  ['Montreal', 45.5, -73.57, 'Canada', 'America/Toronto'],
  ['Winnipeg', 49.9, -97.14, 'Canada', 'America/Winnipeg'],
  ['Regina', 50.45, -104.6, 'Canada', 'America/Regina'],
  ['Saskatoon', 52.13, -106.67, 'Canada', 'America/Regina'],
  ['Halifax', 44.65, -63.57, 'Canada', 'America/Halifax'],
  ['Thunder Bay', 48.38, -89.25, 'Canada', 'America/Toronto'],
  ['Quebec', 46.8, -71.2, 'Canada', 'America/Toronto'],
  ['Sydney', -33.87, 151.2, 'Australia', 'Australia/Sydney'],
  ['Perth', -31.95, 115.86, 'Australia', 'Australia/Perth'],
  ['Adelaide', -34.93, 138.6, 'Australia', 'Australia/Adelaide'],
  ['Brisbane', -27.47, 153.03, 'Australia', 'Australia/Brisbane'],
  ['Gold Coast', -28, 153.4, 'Australia', 'Australia/Brisbane'],
  ['Canberra', -35.28, 149.13, 'Australia', 'Australia/Sydney'],
  ['Cairns', -16.92, 145.77, 'Australia', 'Australia/Brisbane'],
  ['Kazan', 55.8, 49.1, 'Russia', 'Europe/Moscow'],
  ['Moscow', 55.75, 37.6, 'Russia', 'Europe/Moscow'],
  ['Ufa', 54.73, 55.97, 'Russia', 'Asia/Yekaterinburg'],
  ['Grozny', 43.3, 45.7, 'Russia', 'Europe/Moscow'],
  ['Makhachkala', 42.98, 47.5, 'Russia', 'Europe/Moscow'],
  ['Novosibirsk', 55, 82.9, 'Russia', 'Asia/Novosibirsk'],
  ['Chelyabinsk', 55.16, 61.4, 'Russia', 'Asia/Yekaterinburg'],
  ['Perm', 58, 56.25, 'Russia', 'Asia/Yekaterinburg'],
  ['Almaty', 43.25, 76.9, 'Kazakhstan', 'Asia/Almaty'],
  ['Astana', 51.17, 71.4, 'Kazakhstan', 'Asia/Almaty'],
  ['Sao Paulo', -23.55, -46.6, 'Brazil', 'America/Sao_Paulo'],
  ['Brasilia', -15.8, -47.9, 'Brazil', 'America/Sao_Paulo'],
  ['Manaus', -3.1, -60, 'Brazil', 'America/Manaus'],
  ['Recife', -8.05, -34.9, 'Brazil', 'America/Recife'],
  ['Mexico City', 19.4, -99.1, 'Mexico', 'America/Mexico_City'],
  ['Tijuana', 32.5, -117, 'Mexico', 'America/Tijuana'],
  ['Monterrey', 25.7, -100.3, 'Mexico', 'America/Monterrey'],
  ['Madrid', 40.4, -3.7, 'Spain', 'Europe/Madrid'],
  ['Las Palmas', 28.1, -15.4, 'Spain', 'Atlantic/Canary'],
  ['Lisbon', 38.7, -9.1, 'Portugal', 'Europe/Lisbon'],
  ['Kashgar', 39.47, 75.99, 'China', 'Asia/Urumqi'],
  ['Urumqi', 43.8, 87.6, 'China', 'Asia/Urumqi'],
  ['Beijing', 39.9, 116.4, 'China', 'Asia/Shanghai'],
  ['Chengdu', 30.6, 104, 'China', 'Asia/Shanghai'],
  ['Lagos', 6.5, 3.4, 'Nigeria', 'Africa/Lagos'],
  ['Kinshasa', -4.3, 15.3, 'Democratic Republic of the Congo', 'Africa/Lagos'],
  ['Lubumbashi', -11.66, 27.5, 'Democratic Republic of the Congo', 'Africa/Johannesburg'],
  ['Khartoum', 15.5, 32.5, 'Sudan', 'Africa/Khartoum'],
  ['Dhaka', 23.8, 90.4, 'Bangladesh', 'Asia/Dhaka'],
  ['Kabul', 34.5, 69.2, 'Afghanistan', 'Asia/Kabul'],
  ['Tehran', 35.7, 51.4, 'Iran', 'Asia/Tehran'],
  ['Gaza', 31.5, 34.46, 'Palestine', 'Asia/Gaza'],
  ['Jerusalem', 31.77, 35.2, 'Palestine', 'Asia/Jerusalem'],
  ['Cape Town', -33.9, 18.4, 'South Africa', 'Africa/Johannesburg'],
  ['Auckland', -36.85, 174.76, 'New Zealand', 'Pacific/Auckland'],
  ['Berlin', 52.5, 13.4, 'Germany', 'Europe/Berlin'],
  ['Paris', 48.85, 2.35, 'France', 'Europe/Paris'],
  ['Malmo', 55.6, 13, 'Sweden', 'Europe/Berlin'],
  ['Tromso', 69.65, 18.96, 'Norway', 'Europe/Berlin'],
  ['Ulaanbaatar', 47.9, 106.9, 'Mongolia', 'Asia/Ulaanbaatar'],
  ['Osh', 40.5, 72.8, 'Kyrgyzstan', 'Asia/Bishkek'],
  ['Samarkand', 39.65, 66.96, 'Uzbekistan', 'Asia/Samarkand'],
];

const clock = (zone: string, month: number) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'short', timeStyle: 'short' }).format(new Date(Date.UTC(2027, month, 1)));

it.each(TOWNS)('%s has its own time', (_name, lat, lon, country, real) => {
  const zone = zoneOf(lat, lon, country, null);
  expect([clock(zone, 0), clock(zone, 6)]).toEqual([clock(real, 0), clock(real, 6)]);
});

it("takes the phone's zone when the place is close to it, and not when it's far", () => {
  expect(zoneOf(41.6, -87.3, 'United States', 'America/Chicago')).toBe('America/Chicago');
  expect(zoneOf(40.7, -74, 'United States', 'America/Los_Angeles')).toBe('America/New_York');
  expect(zoneOf(19.1, 72.9, 'India', 'Europe/London')).toBe('Asia/Kolkata');
});

it('works out the five prayers on that place’s clock', () => {
  const pune = { latitude: 18.52, longitude: 73.86, timezone: 'Asia/Kolkata' };
  const times = skyTimes(pune, 'KARACHI', '2026-12-22');
  // Within a minute or two of any published table for Pune
  expect(times).toEqual({ fajr: expect.stringMatching(/^05:(3|4)\d$/), sunrise: expect.stringMatching(/^0(6:5|7:0)\d$/), zuhr: expect.stringMatching(/^12:(2|3)\d$/), asr: expect.stringMatching(/^15:(2|3|4)\d$/), maghrib: expect.stringMatching(/^1(7:5|8:0)\d$/), isha: expect.stringMatching(/^19:(1|2)\d$/) });
  // The day before and after a change of clocks
  const london = { latitude: 51.5, longitude: -0.1, timezone: 'Europe/London' };
  expect(skyTimes(london, 'MWL', '2027-03-27').zuhr.slice(0, 2)).toBe('12');
  expect(skyTimes(london, 'MWL', '2027-03-28').zuhr.slice(0, 2)).toBe('13');
  // Midsummer far north still has five times
  for (const time of Object.values(skyTimes({ latitude: 59.9, longitude: 10.7, timezone: 'Europe/Oslo' }, 'MWL', '2027-06-21'))) expect(time).toMatch(/^\d\d:\d\d$/);
});
