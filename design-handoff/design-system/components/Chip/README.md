# Chip

A small toggle for choosing intentions, tags and filters. Selected chips gain a check, `accent-soft` fill and `accent` border, so selection never relies on colour alone.

**Provide:** `children` (one to four words), optional `icon`, `selected` + `onChange` (controlled) or `defaultSelected`, `disabled`.

**Do**
- Phrase intentions as gentle, first-person aims: "Read a page", "Walk after Asr".
- Let a long name wrap inside its chip; a chip is never wider than its container.
- Wrap chips onto as many lines as needed; never scroll them sideways on the Today screen.

**Don't**
- Don't use chips for navigation or single-choice settings (use SegmentedControl).
- Don't preselect intentions for someone. An intention is theirs to set.

**Gliding:** Where one of a row is chosen, a finger can glide over them (`GlideRow`). A chip that opens something says so (`opens`) and is never let go on.
