# Nightfang artwork inspection

Original sheets are retained here unchanged. Only these three atlases are used; the red slash and blue ground-impact reference pictures are not imported as game sprites.

| Sheet | Actual size | Layout | Original fully transparent pixels |
| --- | --- | --- | --- |
| Boss combat | 1374 × 1145 | 6 × 5 | 596,450 |
| Effects | 1374 × 1145 | 6 × 5 | 373,575 |
| Wolf minions | 1402 × 1122 | 5 × 4 | 1,162,233 |

All three are RGBA with transparent corners and face right where directional. The black preview background is alpha, not a black rectangle.

Built-in image editing cleaned the boss and effects into the corresponding PNG names in `assets/`. The selected boss cleanup has 1,011,792 fully transparent pixels. The selected second effects cleanup has 792,400 fully transparent pixels and a fully transparent charge-ring center at (367,355). The first effects candidate was rejected: it increased haze in ring openings. The wolf source already has clear gutters and no broad background; it is reused without color-keying its dark fur. Thin blue/violet edge fringes and low-alpha speckles remain, particularly near large effects. Some empty gutter pixels still have alpha 1/255. These are draft sheets, not a claim of finished production artwork.

`atlas.json` exports the runtime rectangles and anchors from `nightfang-sprites.js`. The targeted update now uses a fixed 1.411282051 boss scale across original and supplemental sheets; wolves remain 0.43. Annotated reference spans exclude ears/spikes, tails, transparent padding and X-Man’s shoulder weapons: (390−134) × 0.43 = 110.08 for X-Man and (218−62) × 1.411282051 = 220.16 for Nightfang, a 2:1 body ratio. Physics uses separate 116 × 220.16 and 50 × 55 bodies. Extended claws, tails, poses and effects never resize the body.

The boss uses all five mapped rows: idle/run/leap, three-part claws, normal/charged howls, nightfall/stalking/lunge/pack, and reactions/defeat. The wolf rows supply idle/prowl, running, telegraphed pounce/bite, and reactions/defeat. Foot anchors are adjusted for airborne, crouching and collapsed references. Body, mouth, eyes and claws have source-space anchors. The darkness poses have additional measured head/hand anchors and an offhand anchor so eyes do not float at standing-head height while crouching or leaping.

Idle loops use 0.3-second poses; movement follows stride; attack poses follow their simulation wind-up, active and recovery states. Three claw windows occur at 0, 0.24 and 0.54 seconds after the wind-up, each lasting 0.12 seconds. The first two use their baked slash art; no second runtime slash effect is layered over them. Normal and charged howl release use recovery bodies, avoiding the baked wave/beam poses, while real attacks draw the sonic or separate beam-start/body/tip effects. During stalking, existing baked claw lights are revealed in place instead of adding another glow shape. Eye warnings use the effects atlas. Death holds the final pose. Timings are configured in `HUNT_TUNING`; animation frames never emit damage or summons.

`../../../nightfang-alpha-preview.jpg` and `../../../nightfang-scale-preview.jpg` are inspection composites, not gameplay screenshots. Live animation alignment, visibility in the moving scene and perceived scale still require a browser playtest. No howl sample was provided; sound cues use the existing procedural tone system and respect mute.


The supplemental nightfang-movement-expansion.png is 1536 × 1024 RGBA, 6 × 4, with 671,739 fully transparent pixels. Its original upload is retained here; the runtime copy uses the first three rows. A generated cleanup added background haze and was not selected. The baked ghost row is intentionally unused; bounded runtime pose snapshots provide visual-only blue/violet trails, suppressed during darkness. Fine edge residue and differences in draft fur/tail shape remain.

Shared source anchors in nightfang-geometry.js drive both renderer and hand/jaw hit origins. The current Fang mouth is source (222,154), relative to pounce foot anchor (155,196). It reaches approximately 840.7 world y at ground level instead of firing overhead. There is no dedicated jaw-closing contact pose or bite recoil sequence. Existing preparation, open-jaw pounce and crouched recovery are reused. The source frame duration is nominal; actual clips follow simulation timers and the exported movement animation metadata. See nightfang-update-validation.md for current checks and tuning; the original validation report describes the earlier player-sized implementation.
