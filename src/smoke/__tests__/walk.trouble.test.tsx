import '../__testutils__/mocks';
import { walkRoutes } from '../__testutils__/walk';

/** Every route while the server fails (500), can't be reached, or is waking (Render's 502 page) (walk.tsx). */
walkRoutes(['error', 'offline', 'waking']);
