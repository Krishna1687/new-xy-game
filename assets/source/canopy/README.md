# Whispering Canopy asset inspection

The six named originals are kept here, byte-for-byte. Runtime copies with the same filenames are in `assets/`. The seventh supplied image, `tornado-reference.png`, is an opaque single reference image, not a sprite atlas; it is kept only as source material and is never rendered as a rectangular effect.

| Runtime file | Actual dimensions | Actual layout |
| --- | --- | --- |
| whispering-canopy-background.png | 2172 × 724 RGB | Opaque scenery, no collision |
| whispering-canopy-terrain.png | 1086 × 1448 RGBA | 3 × 4 |
| vine-creature-combat.png | 1024 × 1536 RGBA | **4 × 6**, 24 reading-order poses |
| vine-creature-effects.png | 1536 × 1024 RGBA | 6 × 4 |
| vine-titan-boss-attacks.png | 1402 × 1122 RGBA | 5 × 4, fractional nominal cell sizes |
| vine-titan-signature-effects.png | 1536 × 1024 RGBA | 6 × 4 |

The colored backdrop visible in the raw RGB channels is already masked by the supplied alpha. Decoding the actual PNGs found 801,273 fully transparent pixels in the base creature, 809,058 in existing effects, 897,955 in boss attacks, 1,027,123 in signature effects and 883,304 in terrain. The original masks were preserved instead of color-keying green leaves or destroying dark outlines. A purple-background composite was visually inspected: there are no opaque backdrop rectangles, and spaces between roots remain open. The root inspection region includes 619 pixels with alpha exactly zero. A few empty gutter corner samples retain 1/255 alpha; soft antialias/green-glow fringes remain around silhouettes and effects. This is documented rather than represented as a perfectly hard mask. Background remains opaque.

`inspection.json` records every cell's actual source rectangle, visible alpha bounds and visible-pixel count. `canopy-atlas.js` exports those explicit rectangles, per-frame duration and root anchors. The base sheet is deliberately interpreted as 4 × 6 while keeping the requested 1–24 reading-order groups. The 5-column boss atlas uses integer boundaries derived from the actual 1402 × 1122 dimensions, avoiding cumulative fractional slicing errors.

`canopy-sprites.js` uses fixed body scales per sheet (2.4 base / 2.16 boss), not fit-to-crop scaling. Standing body height is approximately 560 world units, about four times X-Man's existing standing artwork; X-Man is not rescaled. Each pose is rooted using its own inspected lower alpha boundary and a stable stem anchor. Physics and hurtboxes remain independent. Generated pose proportions and transition polish still require an in-browser visual check.

Detached baked pods are avoided by using follow-through bodies at release; actual pods are simulation projectiles. Wild-vine effects are drawn at their real warned collision locations instead of duplicating the body's baked local eruption. Bullet poses contain a palm flash, so the runtime does not draw a second muzzle flash. Warning/growth/sweep/retraction and tornado formation/active/dissipation use distinct frames. Particle and impact animations are cosmetic.

Terrain grass/deck anchors were checked against decoded opaque pixel coverage. The arch, hollow trunk, vine column, mushrooms and pedestal are scenery; only explicit painted platform surfaces collide. Intended openings have no rectangular wall collider. Surface anchors align the painted grass/deck with platform y, excluding tall crystals, bridge posts and hanging roots.

No AI image editing, broad color-key removal, or destructive source changes were needed. Asset compositing is an inspection aid, not a gameplay screenshot. Browser animation, halo appearance against the forest, and narrow-preview visual comfort remain unverified because browser automation was unavailable/blocked.
