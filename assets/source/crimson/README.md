# Crimson Overdrive effects: provenance and limits

Original upload: `crimson-overdrive-effects-original.png` (1254 × 1254, 8-bit RGBA). Runtime asset: `../../crimson-overdrive-effects.png`. The source is preserved separately. It already contains 1,109,162 fully transparent pixels; sampled chain openings and vortex centers have alpha zero. Dark metal, white cores, red edges and translucent energy were retained.

This is a five-column, five-row design with **uneven vertical spacing**. `../../../crimson-atlas.js` defines 25 explicit source rectangles, alpha bounds, anchors and nominal frame durations. Row bands are 60–300, 330–500, 510–750, 755–980 and 985–1210; blindly slicing 250-pixel cells would cut chains and effect edges. Runtime effect families use fixed destination dimensions. The loose metal blade cutouts are metadata only and are not drawn over blades baked into the transformed body sprites.

A cleanup edit was attempted with the built-in imagegen tool. It removed some visible wisps but spread low-alpha pixels across previously empty areas: fully transparent pixels dropped from 1,109,162 to 34,979 and sampled openings changed from alpha zero to alpha three. The candidate was **rejected**, kept here as `rejected-cleanup-candidate.png`, and never loaded by the game. A blue-background composite (`../../../crimson-cleanup-preview.jpg`) was inspected only as an asset check, not gameplay.

**Remaining limitation:** the runtime uses the original, better alpha mask and inspected frame regions. Soft red glow/residue remains around some energy effects. Complete residue cleanup has not been achieved; the artwork is not represented as fully cleaned or visually game-ready. It needs another careful editing pass that preserves truly transparent gutters and openings. No broad red/black color key was applied, and no chains or dark metal were erased.

The built-in edit prompt was:

> Use case: background-extraction. Clean this existing 1254x1254, 5-by-5 Crimson Overdrive effects atlas. Preserve original canvas size and ALL exact effect positions, scale, outlines, white energy cores, red edges, chain links, blade details, and intentional translucent glows. Remove stray isolated glow residue and unwanted background pixels from gutters and empty chain openings/vortex centers. Empty areas must have genuinely transparent alpha, not black. Do not redraw, move or add any effect. Do not crop chains that extend below a nominal grid row. Preserve localized energy halos connected to the effects; remove only stray remote residue. No text.
