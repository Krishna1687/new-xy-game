# Stone Golem delivery

HTTP preview: http://127.0.0.1:3000/ (existing server left running). Select **Practice · Stone Golem** for immediate isolated combat. Campaign Sanctuary unlocks through the cleared Shrine exit.

Restart from PowerShell:

```powershell
Set-Location 'C:\Users\chowd\Documents\ChatGPT\xy game\repository'
npm run dev -- --port 3000
```

Validation performed:

- Full `npm test`: **209 passed, zero failed** (182 existing plus 27 Golem tests).
- After the final practice-label adjustment, all 27 Golem tests passed again.
- `npm run build`: passed, including the final adjustment.
- `node --check app.js`: passed. `git diff --check`: passed (only Git's existing LF/CRLF notices).
- HTTP 200 with correct content types: `/`, `/golem.js`, `/golem-sprites.js`, both prepared PNGs, `/overdrive-sprites.js`, `/dist/index.html`, both built Golem modules and both built PNGs.
- Actual game simulation tests exercise normal and transformed player attacks, both boss phases, all attack actions, contact tracking, block/parry/dash, equal/stronger clashes, lethal transition handling, core multipliers, pause/retry, terrain gaps and seams, practice isolation, Shrine transition, unique rewards, save/reload/replay and the final gate.
- Main render dispatch test checks finite draw coordinates and the Sanctuary background, seven floor/platform draws, boss sprite and real rock effect. All 48 atlas cells have visible content and alpha checks. The combat atlas was visually composited over blue to inspect extraction.

**Not browser-playtested:** the in-app browser reported that local browser access was unavailable. Native Edge was then found, but Computer Use stopped navigation because it could not determine the browser URL confidently enough to enforce policy. No actual gameplay screenshots or console checks were obtained. Animation polish, full campaign traversal and combat feel require a browser playtest; simulation/render-dispatch tests are not represented as that playtest.

**Asset limitation:** the four uploads contained two combat sheets and two effects sheets, not the requested original twelve-pose base sheet. Visible combat-pose fallbacks cover movement/reactions/defeat. Walking, collapse and rubble animations are unfinished. Prepared files are `assets/stone-golem-boss-combat.png` and `assets/stone-golem-effects.png`; all original uploads, final built-in imagegen prompts and alpha limitations are documented in [asset notes](assets/source/golem/README.md).

Files introduced for this task: `golem.js`, `golem-sprites.js`, `tests/golem.test.mjs`, two prepared atlases and their inspected bounds metadata, four originals plus asset notes under `assets/source/golem/`, this validation report, and `golem-alpha-preview.jpg` (asset inspection only).

Existing files updated for this task: `game.js`, `combat.js`, `encounters.js`, `nest.js`, `shrine.js`, `app.js`, `index.html`, `package.json`, `scripts/build.mjs`, `tests/shrine.test.mjs`, `README.md`. Earlier uncommitted work was retained. No storage was cleared, and controls, transformation balance, webs/poison and the camera implementation were preserved.
