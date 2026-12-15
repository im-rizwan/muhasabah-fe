# Skeleton

Quiet placeholder blocks in `surface-sunken` that hush in and out (opacity only) while content loads, laid out like the content they stand in for.

**Provide:** `width` (px or %, default 100%), `height` (px, default 16), `radius` (px, default 8), `delay` (seconds, to stagger neighbours by 0.1s).

**Do**
- Match the real layout: a 12px line for an overline, 28px for a title, `radius-md` blocks for cards.
- Replace skeletons with content using `mh-enter` (fade up 8px, 70ms stagger).

**Don't**
- No shimmer sweeps; under reduced motion the blocks hold still.
