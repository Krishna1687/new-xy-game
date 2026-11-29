# Stone Golem artwork provenance and limitations

The four supplied PNGs were two versions of the 24-pose combat sheet and two versions of the 24-effect sheet. All four originals are preserved here. **The original twelve-pose movement/reaction sheet was not supplied.** There is no invented `stone-golem-base.png` source file.

Prepared runtime assets (both 1024 × 1536 RGBA, four columns × six rows):

- `../../stone-golem-boss-combat.png` uses `combat-original.png`.
- `../../stone-golem-effects.png` uses `effects-alternate.png`.

Prepared with the built-in imagegen tool, not the API/CLI. Empty cell corners have alpha zero. Combat cell borders have at most 1/255 alpha from antialiasing; effects borders have at most 8/255 alpha from soft gold glow. Stone silhouettes, moss and dark joint details remain visible. No broad color-key removal was used. A blue-background composite was visually inspected; no opaque rectangular backdrop remained. Browser animation quality remains unverified because browser access was blocked.

The runtime atlas, source rectangles, foot/body anchors, scales, nominal frame durations and state mappings are explicit in `../../../golem-sprites.js`. Scales are normalized from body height by authored row, independently of raised fists/rocks. Gameplay hurtboxes, contact windows and projectile bodies are separate in `../../../golem.js`. Release poses crop detached baked rocks; real rocks are spawned only at the release event. Gold impact and armor-break effects are cosmetic.

Missing-base fallbacks: idle uses combat pose 12 (15 in phase two); movement uses that body with a small stride bob; normal hurt uses pose 12 plus ordinary combat sparks, phase-two hurt uses recoil pose 23; defeat lowers/flattens recovery pose 22. These are functional visible fallbacks, **not finished walking, collapse or rubble animations**. Phase-two reused normal attack poses retain an anchored gold crack/core overlay. Importing the missing original base sheet is still needed for polished locomotion and defeat artwork.

Final combat extraction prompt:

> Extract all stone golem figures onto TRANSPARENT BACKGROUND, actual alpha channel. The olive-brown background MUST be completely absent, including inside gaps between limbs. This is background removal, not a reproduction of the sheet. Exactly 24 figures in original 4 columns x 6 rows at original positions on 1024x1536 canvas. Keep stone, moss, black joints and tiny gold sparks intact. Do not paint any background. Empty areas MUST have alpha=0. No redesign or text.

Final effects extraction prompt:

> Use case: background-extraction. Remove the entire olive/brown gradient backdrop from this 4 column x 6 row, 24 frame Stone Golem effects sheet. Actual transparent alpha=0 in all empty areas and gaps. Preserve narrow gold sparks, chips, moss, boulders, shockwaves, impacts and their intentionally translucent glow, excluding the broad background haze. Keep each effect in its exact original 256x256 grid cell, original 1024x1536 canvas, scale and position. No redesign, no new elements, no text.
