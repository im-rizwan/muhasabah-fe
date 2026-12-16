# Switch

An on/off setting that takes effect immediately. Rendered as the platform's own switch shape, tinted with `accent`.

**Provide:** `label`, optional `description`, `checked` + `onChange` or `defaultChecked`, `disabled`, and `platform` (`ios` default · `android`; web uses `ios`).

**Do**
- Label the setting, not the state: "Prayer time reminders", not "Turn on reminders".
- Default anything that shares data or sends notifications to off, and say plainly what it does in `description`.

**Don't**
- Don't use a switch for an action that needs saving or confirmation.

**Platforms:** iOS 51×31 track with a white thumb. Android M3 shape: outlined track off, filled `accent` track and check thumb on. Both announce as a switch with on/off state.
