# Muhasabah (mobile)

The Muhasabah app: Expo 54, React Native 0.81, expo-router.

- Run it in development: `npm ci`, then `npx expo start` (or `npx expo run:android --device`). To use a backend on your Mac instead of the live API, see `.env.example`.
- Build a release APK and install it on an Android phone over USB: [docs/RELEASE_ANDROID.md](docs/RELEASE_ANDROID.md).
- How the app is put together (routes, reads, offline saving, the server waking up): [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Checks: `npm run typecheck`, `npm run lint`, `npm test`.
