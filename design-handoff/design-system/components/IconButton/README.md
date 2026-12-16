# IconButton

An action shown as an icon alone, for compact toolbars, card headers and sheet close buttons.

**Provide:** `icon`, `label` (required: it becomes the accessible name and tooltip), `variant` (`quiet` default · `soft` · `accent`) and native button props.

**Do**
- Keep the 48px touch target (`target-min`) even when the visual is smaller.
- Use only for actions whose icon is unambiguous: close, more, edit, add.

**Don't**
- Don't use an icon-only button for the main action of a screen; use a Button with a label.
- Don't use `accent` more than once per view.
