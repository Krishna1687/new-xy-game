# Leaf Spirit artwork inspection

Original uploads are retained here without alteration:

- `leaf-spirit-base.png`: 1448 × 1086, RGBA, 4 × 3 poses; 403,357 fully transparent pixels before cleanup.
- `leaf-spirit-combat-expansion.png`: 1402 × 1122, RGBA, 5 × 4 poses; 590,161 fully transparent pixels before cleanup.

Both face right. The black empty areas in their previews represent actual alpha, not opaque black backgrounds. The originals also contain partially transparent green/gray residue outside some silhouettes.

Built-in image editing produced sibling runtime sheets `assets/leaf-spirit-base-clean.png` and `assets/leaf-spirit-combat-clean.png`. Their original dimensions and grids are preserved. The cleaned combat sheet has 906,062 fully transparent pixels. Automated checks verify transparent corners, over 40% fully transparent pixels in each cleaned sheet, and every source rectangle staying inside its image. Originals remain available for comparison.

`atlas.json` records all source rectangles, hovering-root anchors, fixed sheet scales and animation timings. The runtime source is `leaf-spirit-sprites.js`. A fixed 0.31 base-sheet scale and 0.445 combat-sheet scale produce approximately 98-unit standing artwork (about 70% of X-Man's artwork height). Physics uses a separate 44 × 78 body. Shields, extended hands and effects never change body scale.

Base poses 0–1 supply idle, and poses 2–5 supply low hovering movement. Combat row 1 supplies Scout anticipation and follow-through; row 2 supplies Binder anticipation; row 3 supplies frontal shield and counter anticipation; all five row-4 poses supply hurt, stagger and collapse/defeat. Death holds its final pose. Animation selection follows simulation states.

The large baked volley poses and detached counter crescent are deliberately not played at projectile release. The shared forest leaf projectile renderer draws the actual owned combat shots. Binder charge light is local anticipation; its remote warning and eruption reuse the existing vine hazard renderer. Animations do not create combat events.

`../../../leaf-alpha-preview.jpg` is an inspection contact sheet, not a gameplay screenshot. It composites all poses at runtime scale onto an opaque gray background, with cyan anchor marks. Inspection showed consistent small-body scale and transparent surroundings. Cleanup reduced loose residue substantially, but thin green/yellow fringes remain around some intentional glows and leaf edges. These are draft assets, not a claim of finished production artwork. Live animation jitter and compositing against the moving game scene could not be browser-verified in this chat.
