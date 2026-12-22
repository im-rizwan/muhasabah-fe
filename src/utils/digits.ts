/**
 * The Arabic-Indic (٠ to ٩) and Persian or Urdu (۰ to ۹) digits a number pad can
 * send, as the 0 to 9 the app counts with.
 */
export function plainDigits(text: string): string {
  return text.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}
