/**
 * The email address on its way from one sign-in screen to the next. In memory
 * alone, and never in a page's address: a browser keeps those in its history,
 * and asks the web host for them again when the page is reloaded.
 */
let carried = '';
export const carriedEmail = (): string => carried;
/** Before going to the next screen: `carryEmail(email); router.push('/verify')`. */
export const carryEmail = (email: string): void => void (carried = email);
