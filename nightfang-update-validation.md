# Nightfang targeted movement and pressure-wave update

Main entry: http://127.0.0.1:3000/

This updates the existing encounter. Campaign transitions, completion flags, checkpoints, Practice isolation, controls, Overdrive costs/upgrades, Counter Charge, darkness and finite wolf summons remain in place. No storage is cleared. No match clock or timeout outcome is introduced.

## Measured size and anchors

`nightfang-geometry.js` records these annotated skull-to-planted-foot source spans. They exclude atlas padding, shoulder weapons, ears/spikes, tails and effects:

| Reference | Source span | Fixed scale | Body height |
| --- | --- | --- | --- |
| Normal X-Man | y=134–390, 256 pixels | 0.43 | 110.08 world units |
| Nightfang standing reference | y=62–218, 156 pixels | 1.411282051… | 220.16 world units |

The metadata ratio is **2.00:1**. The 229-pixel padded cell is not the measurement. Nightfang uses the same fixed scale for the original combat and supplemental movement sheets. Crouching and airborne poses retain their authored height changes. Wolves retain their existing 0.43 artwork scale and 50 × 55 physics body.

Nightfang's physical body changes from 60 × 110 to **116 × 220.16**. Foot, mouth, eye, claw and offhand source anchors are shared by rendering and contact placement. Nearby camera framing uses his actual enlarged height, not the giant Titan's 600-unit framing assumption. It does not frame distant enemies or the entire level. The two optional Hunt balconies move from y=700 to y=620 so standing clearance above the main floor is 280 units. Their upper route remains reachable with current double-jump physics; no internal barrier is added.

`nightfang-body-ratio-preview.jpg` and `nightfang-fang-anchor-preview.jpg` are offline asset inspection composites, **not gameplay screenshots**. The cyan lines mark body reference heights and ground; the orange marker shows the chosen mouth anchor.

## Behavior and tuning

Health stays **680**. Existing claw damage **8/8/14**, normal howl **14**, charged beam **24**, Nightfall lunge **18**, wolf damage **9**, and clash tiers remain unchanged. The new Fang Strike uses the existing lunge's 18-damage/tier-II baseline.

| Tuning | Previous | Current |
| --- | --- | --- |
| Pursuit speed | 170 | 295 units/s |
| Short pursuit burst | None | 440 units/s for 0.18 s; 1.2 s gap |
| Reaction delay | Direct current-player reads | 0.14 s delayed visible observations |
| Detection / observation memory | 1000 horizontal units | 1250-unit local radius / 1 s memory |
| Leap cue | None | 0.24 s |
| Flight | None | Flank 0.50 s, over-player 0.65 s, retreat 0.50 s, pounce 0.45 s |
| Landing recovery | None | 0.40 s |
| Leap / individual-pattern cooldown | None | 2.15 s / 3.2 s |
| Leap gravity / speed limits | Normal creature gravity | 2800 units/s²; horizontal 1150, initial vertical 1600 units/s |
| Fang | None | 0.28 s warning, 0.23 s contact, 560 units/s lunge, 2.2 s cooldown, normal 0.95 s recovery |
| Normal pressure-wave radius | Fixed 26 | 22 → 93.568 over 0.42 s |
| Developed pressure height | 52 | 187.136 units, **1.7 hero body heights** |
| Runtime afterimages | None | Max 6; 0.18 s lifetime; 0.045 s emission interval above 420 units/s |

All values live together in `HUNT_TUNING`. The normal howl retains its 0.65-second wind-up and 500 units/s travel speed. Existing claw contact windows remain 0.12 seconds at 0, 0.24 and 0.54 seconds after anticipation; explicit contact/follow-through/recovery phases are exposed internally.

Observations include distance, elevation, velocity and visible attack poses. The AI prefers an aimed howl or a supported leap against elevated/airborne targets, rather than throwing low claws or horizontal beams into empty space. Invalid/unavailable choices fall back to another attack or repositioning. Pursuit no longer uses a stop radius against an intermediate floor-tile waypoint, which could previously stop the boss before reaching the next tile.

Four weighted leap patterns use per-pattern cooldowns and recent history. Landing candidates validate full-width support, enlarged headroom, body clearance and a sampled ballistic arc. At takeoff a plan is frozen; it never homes or teleports. Physics uses small swept substeps and platform-side/ceiling clearance. Retreats can lead into a howl; diagonal pounces can lead into a warned Fang Strike. Landing recovery and attack anticipation remain punishable.

## Contacts and howl effects

Low claw volumes now originate at the visible hand; elevated variants use the appropriate higher poses. Each strike has its own hit-tracking object and finite contact window. Fang Strike uses the supplied open-jaw pounce pose with a lowered mouth-centered 30-unit hit radius. Body overlap does not inflict bite damage. Guarding, parrying, Flash Step, clashes and existing Overdrive Counter Charge still pass through the common resolver.

Normal howls originate at the scaled mouth, aim at the committed observed torso position and lock their velocity. Spawn clearance checks the initial pressure radius against platform geometry. The single swept projectile grows its actual collision radius and matching visible envelope together. Concentric blue/violet arcs, air ribbons and trailing energy are visual layers of that one projectile, not additional damage channels. The charged howl retains separate anticipation, tier-III beam/start/body/tip and recovery, using a low crouched mouth origin so the taller boss does not fire overhead at grounded players.

Howls emit cosmetic dust, displaced leaves and bouncing stones, capped at 36 live debris objects. They have no actor IDs, hitboxes, damage or platform-destruction behavior. Camera vibration is restrained to 2.5 for the howl. Two resonant procedural tones reuse the existing audio path and respect mute. There is still no recorded howl sample.

Afterimages are bounded runtime pose snapshots. The uploaded baked ghost row is excluded to avoid doubling. Nightfall immediately clears full-body trails and retains its eye/claw presentation. Death, defeat, retry and stage reset clear obsolete attacks, trails and owned debris. Pause freezes observation, movement, attack and cosmetic timing. Existing two-live-wolf/two-successful-call limits are unchanged.

## Actual validation

- `npm test`: **351 tests passed, 0 failures**, including 23 new targeted-update tests and all prior suites.
- `npm run build`: passed; source and production include both new helper modules and the supplemental PNG.
- JavaScript syntax and `git diff --check`: passed; Git only prints LF-to-CRLF notices.
- Tests exercise all four actual ballistic patterns, support/headroom/ceiling clearance, delayed reactions, pursuit/burst behavior and fallback, hand/jaw contact, bounded hits, aimed expanding pressure, developed-wave defenses, cosmetic lifetimes, darkness, pause/retry, pack limits, camera framing and render paths. Earlier save/progression and combat suites remain passing.
- Final HTTP verification returned **24 HTTP 200 responses** across the normal source entry and `dist/index.html`, including geometry/movement helpers, all four PNGs and the updated atlas metadata. PNG signatures and current tuning/help contents were checked. The server remains running; these checks are not browser gameplay validation.

## Unverified checks and artwork gaps

The browser tool again returned **“Local browser access is unavailable for this chat.”** No actual browser gameplay, console inspection, gameplay screenshots or audio listening check was possible. The live perceived 2:1 ratio, jump readability, difficulty, controller/touch feel, sonic-wave counterplay, darkness readability and animation smoothness therefore remain **browser-unverified**. Timing is an initial simulation-tested pass, not a claim of live gameplay tuning.

The uploaded movement atlas is 1536 × 1024, 6 × 4, RGBA with 671,739 fully transparent pixels and transparent corners. Its original source is retained. A generated cleanup candidate introduced background haze, so it was rejected; the genuine-alpha source's first three rows are used. Some fine blue/gray edge residue remains. Ghosts use runtime snapshots instead of the noisy baked last row.

**Exact Fang animation gap:** there is no dedicated jaw-closing/snap-at-contact pose or bite-specific recoil sequence. Current behavior reuses the open-jaw preparation/pounce and crouched recovery references. Contact is functional and mouth-aligned, but those transitions still need a polished expansion. The movement sheet and original armored sheet also have draft differences in fur/tail silhouettes. Neither is described as final game-ready artwork.

## Changed files for this targeted update

New: `nightfang-geometry.js`, `nightfang-motion.js`, `tests/nightfang-update.test.mjs`, movement PNG/source and this report.

Updated: `nightfang.js`, `nightfang-sprites.js`, `game.js`, `camera.js`, `scripts/build.mjs`, `package.json`, `tests/nightfang.test.mjs`, `index.html`, `README.md`, source atlas metadata and asset documentation. Prior unrelated work was preserved.
