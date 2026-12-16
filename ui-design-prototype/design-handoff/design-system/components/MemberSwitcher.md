# MemberSwitcher

Switches between the spaces a parent or guardian looks after in a family plan. Each person's space is separate.

**Provide:** `members` (`[{ id, name, role?, tone? }]`, `tone` one of `teal` · `dawn` · `neutral`), `value` + `onChange` or `defaultValue`, `label`.

**Do**
- Show the active person with a ring and a raised surface, and repeat their name in the screen title.
- Switch the whole app into Child mode when a child's space is open (see Patterns).

**Don't**
- Never show a combined family score, compare members, or rank siblings.
- Never show an adult's reflections to anyone else. Children's logs are visible to their guardian; a teenager (13+) can make their reflections private.
- No photos by default: initials on a soft tint.
