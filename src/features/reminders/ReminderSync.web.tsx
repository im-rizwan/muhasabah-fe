/** A web page can't set a reminder by itself (docs/REMINDERS.md): they come from the phone app. */
export function ReminderSync(): null {
  return null;
}

export function useNoRemindersSignedOut(): void {}
