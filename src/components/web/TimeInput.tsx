/**
 * The web's time field (TimeInput.web.tsx). Nothing on the phone, where each
 * screen uses the platform's own picker.
 */
export interface TimeInputProps {
  label: string;
  /** "HH:MM", 24-hour. */
  value: string;
  onChange: (hhmm: string) => void;
  helper?: string;
  error?: string;
  autoFocus?: boolean;
}

export function TimeInput(_props: TimeInputProps): null {
  return null;
}
