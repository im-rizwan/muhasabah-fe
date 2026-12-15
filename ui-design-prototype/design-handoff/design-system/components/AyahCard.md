# AyahCard

A verse or dua presented with reverence: Arabic first in Amiri (`arabic-verse`, right-aligned, `dir="rtl"`), translation in italic serif (`quote`), and the reference beneath.

**Provide:** `arabic`, `translation`, `reference` (surah name and number:verse), `translator` (always name the translation).

**Do**
- Take text only from a verified corpus (for example Tanzil's Uthmani text) and a licensed translation; store their identifiers with the content.
- Give it room: `radius-lg`, `space-8` top padding, nothing else in the card.
- Let people choose the translation language in Settings; the Arabic never changes.

**Don't**
- Never generate, paraphrase or machine-translate Quranic text or hadith.
- Never truncate the Arabic, set it in a button, overlay it on imagery, or place it where it could be stepped on visually (footers, behind content).
