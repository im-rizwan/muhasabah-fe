import * as phone from '../location';
import { formatCoordinates, geocode, locate } from '../location.web';

/** Places on the web (web-build/PLAN.md, A6). */
const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  (globalThis as { fetch: unknown }).fetch = fetchMock;
});

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });

it('exports what the phone version exports', () => {
  const web = jest.requireActual('../location.web') as Record<string, unknown>;
  const native = jest.requireActual('../location.ts') as Record<string, unknown>;
  expect(Object.keys(web).sort()).toEqual(Object.keys(native).sort());
  expect(formatCoordinates(18.5204, -73.8567)).toBe(phone.formatCoordinates(18.5204, -73.8567));
});

describe('geocode', () => {
  it('keeps the match in the chosen country, not the biggest place of that name', async () => {
    fetchMock.mockResolvedValue(
      ok({ results: [
        { name: 'Hyderabad', latitude: 17.38, longitude: 78.46, country: 'India', country_code: 'IN' },
        { name: 'Hyderabad', latitude: 25.39, longitude: 68.37, country: 'Pakistan', country_code: 'PK' },
      ] })
    );
    await expect(geocode('Hyderabad', 'Pakistan')).resolves.toEqual({ latitude: 25.39, longitude: 68.37 });
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://geocoding-api.open-meteo.com/v1/search?name=Hyderabad&count=10&language=en&format=json');
  });

  it('sends only the typed city, encoded, and no credentials', async () => {
    fetchMock.mockResolvedValue(ok({ results: [] }));
    await geocode('São Paulo', 'Brazil');
    expect(String(fetchMock.mock.calls[0][0])).toContain('name=S%C3%A3o%20Paulo');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
  });

  it('answers null when nothing matches, the service fails or the name is blank', async () => {
    fetchMock.mockResolvedValue(ok({ results: [{ latitude: 1, longitude: 2, country: 'France' }] }));
    await expect(geocode('Paris', 'India')).resolves.toBeNull();
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(geocode('Paris', 'France')).resolves.toBeNull();
    await expect(geocode('  ', 'France')).resolves.toBeNull();
  });
});

describe('locate', () => {
  const setGeo = (impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) => {
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: impl } });
  };

  it('uses the browser position and names the city', async () => {
    setGeo((done) => done({ coords: { latitude: 18.52, longitude: 73.86 } } as GeolocationPosition));
    fetchMock.mockResolvedValue(ok({ city: 'Pune', countryName: 'India', countryCode: 'IN' }));
    await expect(locate()).resolves.toEqual({ ok: true, place: { latitude: 18.52, longitude: 73.86, city: 'Pune', country: 'India', countryCode: 'IN' } });
  });

  it('keeps the position when the city lookup fails', async () => {
    setGeo((done) => done({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition));
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(locate()).resolves.toEqual({ ok: true, place: { latitude: 1, longitude: 2, city: null, country: null, countryCode: null } });
  });

  it('says denied when the person says no, and unavailable otherwise', async () => {
    setGeo((_done, fail) => fail({ code: 1 } as GeolocationPositionError));
    await expect(locate()).resolves.toEqual({ ok: false, reason: 'denied' });
    setGeo((_done, fail) => fail({ code: 3 } as GeolocationPositionError));
    await expect(locate()).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});
