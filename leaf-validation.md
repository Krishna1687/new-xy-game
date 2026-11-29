# Leaf Spirit integration validation

Tested normal game entry: http://127.0.0.1:3000/

Production entry: http://127.0.0.1:3000/dist/index.html

The existing development server remains running. Restart in PowerShell:

```powershell
Set-Location 'C:\Users\chowd\Documents\ChatGPT\xy game\repository'
npm run dev -- --port 3000
```

## Implemented

Whispering Canopy has 15 authored, stable roster IDs: two Leaf Scouts, two Root Binders, two Thorn Guards, five web spiders, three poison bats and one unique Vine Titan. Groups activate locally during free exploration. Unvisited and pending actors remain outstanding. Existing local attack commitment limits include Leaf roles.

Scouts anticipate for 0.45 seconds before one three-leaf fan. Binders lock a reachable ground warning, then use a single-hit vine volume with damage and a 1.25-second movement slow. Web/root modifiers use the strongest slow, refresh rather than multiply, and Flash Step clears either using the unchanged dash cooldown. Expiry/break grants brief resistance. Guards use frontal guard, parry and stamina rules for a maximum 0.85-second shield, followed by one counter and an exposed recovery.

Attack ownership, shared clash resolution, per-target damage, normal/Overdrive attacks and Counter Charge remain in the existing combat path. Hurt/death cancels Leaf pending casts; death cancels its attack volumes and shots. Pause freezes simulation. Reset clears hazards and statuses. No match timer was introduced.

Roster v2 credits new IDs for legitimately completed old forests so they remain cleared. Unfinished saves retain existing defeats and gain six outstanding actors. An explicitly unfinished old replay is not mistaken for a historical clear. No storage is erased. Practice contains individual role fights, existing isolated fights, and an updated Canopy replay with its own transient ledger. Practice completion/retry does not write campaign clears, checkpoints or permanent rewards.

## Actual checks

- `npm test`: **305 passed, 0 failed** across all existing suites and 21 focused Leaf tests.
- `npm run build`: passed; both new JavaScript modules and assets are included in `dist`.
- `node --check app.js` and `node --check leaf-spirit-sprites.js`: passed. Main game/module imports also execute through the test suite.
- `git diff --check`: passed; Git printed only existing LF-to-CRLF notices.
- HTTP verification: **20 successful HTTP 200 responses**, checking index, app, game, Leaf modules, status/roster/Overdrive modules and both PNG images in source and production output. PNG signatures were validated. The server maps `/` to the normal game; its built directory entry is `/dist/index.html`, not `/dist/`.
- Alpha/source rectangles validated from decoded PNG data. A contact sheet was visually inspected for body scale, anchors, transparency and leftover fringes.

Focused tests cover the introductory Scout; simulation-step independence; local pursuit; fixed Binder warnings, active damage and cancellation; strongest web/root slow and refresh; Flash Step escape; block/parry/invulnerability; directional Guard stamina/break/recovery; projectile clashes; normal and transformed melee, piercing High Laser and multi-target area attacks; mixed commitments; complete/incomplete save migration; isolated replay and duplicate completion protection; pause/reset cleanup; and asset metadata.

## Unverified browser checks

The browser tool returned **“Local browser access is unavailable for this chat.”** No real browser playtest or gameplay screenshot was produced. Visible live role spawning, moving-sprite alignment, animation smoothness, rendered guard/counter telegraphs, keyboard/touch interaction with Practice, mixed-encounter feel, and campaign reload/replay through actual browser storage remain visually unverified. Simulation tests use the actual game/AI/combat classes and isolated memory storage; HTTP checks confirm serving, not browser execution or console cleanliness.

Cleanup limits are documented in `assets/source/leaf/README.md`: some thin colored fringes remain around intentional glows. The artwork is still draft material.

## Files changed for this integration

`leaf-spirit.js`, `leaf-spirit-sprites.js`, `canopy.js`, `canopy-sprites.js`, `status-effects.js`, `game.js`, `app.js`, `index.html`, `scripts/build.mjs`, `package.json`, `README.md`, `tests/canopy.test.mjs`, `tests/leaf.test.mjs`, the Leaf PNG/source/atlas files, this report and `leaf-alpha-preview.jpg`. Existing unrelated uncommitted work was retained. Nightfang attachments were not integrated.
