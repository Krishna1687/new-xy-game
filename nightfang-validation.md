# Moonlit Hunt implementation and validation

This records the initial player-sized implementation. The targeted size/movement revision is documented in nightfang-update-validation.md.

Main game: http://127.0.0.1:3000/

The existing HTTP server remains running. Restart it with:

```powershell
Set-Location 'C:\Users\chowd\Documents\ChatGPT\xy game\repository'
npm run dev -- --port 3000
```

## Implementation

`nightfang.js` implements a separate broad, 3,600-unit forest arena with an entrance checkpoint, contiguous main floor, optional balconies, nighttime palette and final exit. The real cleared Canopy exit transitions here while preserving travel health, energy, cooldowns and Overdrive reserve. Vine Titan remains the unique Canopy finale; Leaf Spirits and older stage populations are retained. Walking left returns to the forest. There are no internal combat barriers or encounter camera clamps.

Nightfang is sized against X-Man's standing body, excluding oversized shoulder weapons. Fixed sprite scales are 0.72 for Nightfang and 0.43 for wolves; physics bodies remain independent. Three atlases and explicit source/anchor metadata are included in source and production output.

Phase one cycles three separately bounded claw strikes and an owned travelling tier-II Sonic Howl. A single transition at half health unlocks Nightfall Hunt, the tier-III charged beam and finite pack calls. Death is checked first and never heals or resurrects the boss. Beam direction is locked at commitment; one 0.3-second volume handles damage and shared clashes, with separate start/body/tip visuals.

Nightfall lasts approximately four seconds. It dims scenery while retaining readable platform tops, player and HUD. Nightfang stalks without teleporting, shows directional eyes/claws with a procedural sound cue, commits a tier-II lunge and reveals himself during recovery. Hidden appearance adds no immunity. Parrying the lunge opens a punish window and uses existing Counter Charge rules. Stronger attack cancellation also restores lighting. Wolf attacks are suspended during boss commitments and darkness; otherwise only one wolf commits at a time.

Pack release prepares and publishes actual registered wolf actors together. At most two wolves may be alive, and only two successful calls may occur. Full-capacity attempts spend no call budget. A committed-ID set contains only released wolves, so unused calls cannot block completion. Wolves navigate, telegraph pounces, emit one bite volume, recover, take damage and die. Boss death cancels unreleased summons, boss attacks and darkness while leaving living wolves clearable. The exit opens exactly once after the boss and every released wolf are genuinely defeated; culling is not defeat.

Campaign completion saves `moonlitComplete` and the `moonlit-hunt` historical clear once. The checkpoint is `moonlit-entrance`. Already-cleared loads keep the exit active. Retry starts a fresh fight and pack budget while preserving earlier progress. Nightfang Practice and Replay are isolated from campaign completion and rewards. No browser storage is deleted. The next destination is unavailable, so entering the cleared exit shows **Moonlit Hunt Complete**.

An existing incorrect comma-expression lookup in three Overdrive render paths was corrected to load `assets['crimson-overdrive-effects']`. A renderer regression test verifies use of that exact image. Overdrive damage, reserve costs, controls and Counter Charge balance are unchanged; Nightfang receives the existing boss stagger treatment and resists Rift gathering through its boss role.

## Automated validation

npm test passed: 328 tests, 0 failures. npm run build passed. JavaScript syntax checks and git diff --check passed (LF-to-CRLF notices only). Final HTTP checks returned 20 HTTP 200 responses across source and production entries, including the final Nightfang modules and all three PNGs; PNG signatures and updated entry/module contents were checked. The server remains running. `tests/nightfang.test.mjs` adds 23 focused tests covering campaign transition, isolated practice, all attacks, independent claw windows, step-independent emission, phase/death priority, locked beam direction, bounded damage, stalking, darkness cancellation, parry/Counter Charge, summon caps and budgets, death before release, surviving wolves, culling, wolf coordination, defense/clashes/Flash Step, normal and transformed area combat, pause/retry cleanup, completion/save/replay, alpha/rectangles and renderer paths.

Existing Canopy terminal-exit tests now assert the campaign transition to Moonlit Hunt. The isolated Titan Practice test still asserts its standalone ending. All earlier suites remain in the test command. Internal clocks continue driving physics, AI, animation, cooldowns and statuses; no match clock or timeout outcome is added.

## Unperformed browser checks and limitations

The browser tool returned **“Local browser access is unavailable for this chat.”** Actual browser gameplay, browser-console cleanliness, live campaign/menu interaction, audio audibility, darkness readability, animation smoothness and screenshots could not be verified. Tests exercise actual game/AI/combat classes with memory storage and renderer API stubs. HTTP checks verify serving and assets; neither is described as verified browser gameplay.

The scale and alpha contact sheets are asset inspection artifacts only. Some thin colored fringes remain. Howls use procedural first-pass tones because no sample exists. See `assets/source/nightfang/README.md` for cleanup details and atlas selection.

## Changed files

New: `nightfang.js`, `nightfang-sprites.js`, `tests/nightfang.test.mjs`, three runtime PNGs, source PNGs, `assets/source/nightfang/atlas.json`, asset inspection documentation and inspection composites.

Updated: `game.js`, `canopy.js`, `nest.js`, `overdrive-combat.js`, `app.js`, `index.html`, `package.json`, `scripts/build.mjs`, `tests/canopy.test.mjs` and `README.md`. Prior unrelated uncommitted work was preserved.
