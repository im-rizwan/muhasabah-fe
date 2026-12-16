# Motif

Abstract art built only from the brand's own shapes: the arch (Salah), the sun or crescent (the time of day), the rhythm squares (presence) and a dotted orbit. It gives a screen life without pictures of people, stock illustration or gradients.

**Provide:** `variant` (`dawn` · `day` · `dusk` · `night` · `return`), optional `height` (px, default 160; width follows its container), `align` (`end` default anchors the art to the right edge, `center` for hero use), `ground` (`canvas` default · `surface` · `raised`: the colour it sits on, used to cut the crescent) and `animated={false}` to hold it still.

**Variants:** pick by the hour, not by mood. `dawn` from Fajr to sunrise, `day` until Asr, `dusk` from Asr to Maghrib, `night` after Isha. `return` (a doorway with steps of presence leading in) is reserved for welcoming someone back after a gap.

**Motion:** the arch breathes (1.8% scale over `duration-ambient`), the sun or moon drifts 5px, the squares and stars twinkle on staggered delays. All of it stops under reduced motion and when `animated={false}`.

**Do**
- Use one Motif per screen, as a header band (120–180px) or a hero (240–320px) on opening and empty states.
- Let it sit on `canvas` with space around it; it is decoration, hidden from assistive tech.

**Don't**
- Don't put text on top of it, recolour it per screen, or stack two.
- Don't use it inside lists, sheets or anything a person is actively working in.
