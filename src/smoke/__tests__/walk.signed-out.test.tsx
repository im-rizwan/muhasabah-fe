import '../__testutils__/mocks';
import { walkRoutes } from '../__testutils__/walk';

/** Every route behind sign-in sends a signed-out person to Sign in (walk.tsx). */
walkRoutes(['signedOut']);
