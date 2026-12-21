import '../__testutils__/web-mocks';
import { walkWebRoutes } from '../__testutils__/walk-web';
import { WIDTHS } from '../__testutils__/web';

/** Every route on the web, signed in with a typical and an empty account, at phone and desktop widths. */
walkWebRoutes(['typical', 'empty'], [WIDTHS.phone, WIDTHS.desktop]);
