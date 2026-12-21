import '../__testutils__/web-mocks';
import { walkWebRoutes } from '../__testutils__/walk-web';
import { WIDTHS } from '../__testutils__/web';

/** Every route on the web when the server fails, is unreachable or is waking, and signed out, at tablet width. */
walkWebRoutes(['error', 'offline', 'waking', 'signedOut'], [WIDTHS.tablet]);
