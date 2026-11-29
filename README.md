# Alphabet War — The Shattered Sky

Replay fix: **[Open the HTTP game](http://127.0.0.1:3000/)**. Completed attempts show **PLAY AGAIN** and **CONTINUE**. Play Again saves a fresh combat run before loading it; refreshing restores that replay at its checkpoint. Continue restores the original campaign destination. Permanent runes, upgrades, unlocks and completion records are retained. See [replay validation](replay-validation.md).

Crimson combat update: Overdrive now uses Chain Rend, Scarlet Lance, Crimson Cyclone, Crimson Rift and Final X. A genuine parry grants one short-lived Counter Charge. Normal-form attacks and campaign progression are retained; see the configurable costs and validation below.

Whispering Canopy update: [open the local game](http://127.0.0.1:3000/) and select **Practice · Vine Titan**, or enter **Whispering Canopy** through the cleared Golem Sky Gate. Run from the `repository` folder with `npm run dev -- --port 3000`.

**[Play the current local build](http://127.0.0.1:3000/)**

[![X-Man and Y-Man battling in the floating crystal arena](gameplay.jpg)](https://krishna1687.github.io/new-xy-game/)

A dependency-free browser platform fighter. Control X-Man against Y-Man’s pursuing, energy-blasting AI across a floating crystal-rock arena. X-Man uses detailed, reference-guided raster artwork with eight separate combat and movement poses. The arena and Y-Man use original SVG artwork.

## Run

Requires Node.js 20 or newer. No package installation or credentials are needed.

The project root contains this README, `package.json`, and `index.html`. In this Windows workspace, start it with PowerShell using

```powershell
Set-Location 'C:\Users\chowd\Documents\ChatGPT\xy game\repository'
npm run dev -- --port 3000
```

Open [the local HTTP game preview](http://127.0.0.1:3000/) after the server starts. Keep the server process running while playing. The main entry is `/`, served from `index.html`. Open the game through HTTP so JavaScript modules and sprite assets load correctly.

The outer `xy game` folder is the workspace container. Run npm commands from its `repository` subfolder. Preview cards and browser bookmarks should point to `http://127.0.0.1:3000/`. Temporary animation-inspection pages are excluded from the normal launch workflow.

The server listens on port 3000 on all interfaces. To use another port, run `npm run dev -- --port 8080` and open `http://127.0.0.1:8080/`.

## Play

- A / D moves left / right.
- W aims upward and modifies combinations. It never jumps.
- Hold S to guard / block. A timed raise can parry.
- K jumps. Press again airborne to double jump. Hold / release K for variable height.
- S+K drops through raised platforms, with the main floor always solid.
- L uses Flash Step.
- Hold J for successive Blade Slashes at the existing cooldown. During Crimson Overdrive, these cycle through three physical chain-blade strikes. Airborne slashes use the supplied aerial poses.
- U uses Cross Strike. W+U aims it upward.
- I uses Nova Breaker.
- S+J uses Inferno Orbit.
- S+I uses High Laser.
- W+I uses X-Burst, requiring 100% energy.
- Fresh J+K presses within 70 ms use Crimson Overdrive, requiring and consuming 100% energy. It lasts 12 seconds of active simulation and boosts attack damage by 25%, with a crimson aura and status indicator.
- O is reserved and unassigned.
- Pause and help are available through on-screen buttons. Esc / P pause while arena controls have focus. H / ? opens help.

Combination actions resolve before base actions in either key order with a 70 ms input buffer. Holding J and then jumping, or holding K and then slashing, retains the individual actions. A recognized transformation combination consumes both presses even when energy is insufficient. Special attacks activate once per fresh press. Guard releases for S+J and S+I, then resumes after recovery while S remains held. Pause, lost focus, and restart clear held and buffered inputs.

Matches end through victory or defeat. Internal simulation time continues to drive physics, AI, cooldowns, animations, and Crimson Overdrive. Pause freezes the transformation duration. Defeat and restart clear it.

Click the ability bar or use the touch controls on smaller screens. Dedicated touch buttons cover every combination action, including upward Cross Strike, drop, and Crimson Overdrive. Hold the touch Slash button for repeated attacks. Use the field manual to select Normal or Relentless AI. Sound starts muted; enable it with the speaker button. Leaving the browser window pauses the game.

Movement uses a 120 Hz fixed simulation, smooth acceleration and braking, coyote time, and buffered jumps. Airborne afterimages freeze the exact movement pose and fade over 0.32 seconds. The laser fires in the direction you were facing when charging began and can cut through hostile blasts; opponents on other platforms can evade it.

## Ember Spider and Spider Nest

Choose **Ember Spider · Single** to practice against one creature that bites and leaps. Choose **Spider Nest · 3 Waves** for a separate encounter; Y-Man is inactive there. The original duel remains available from **Duel · Y-Man**.

The nest introduces one chaser, then a chaser and flanker, then a flanker, chaser and leaper. Chasers approach for a bite, flankers seek a side position, and leapers retreat before committing to a ballistic jump. Ground rings announce staggered arrivals. At most three spiders live at once, with one committed attack at a time. BITE! and LEAP! telegraphs precede active contact windows and recovery. Body overlap alone causes no damage. Creatures use platform routes, real jumps and gravity; unreachable targets do not trigger teleportation.

Every creature has a stable actor ID and attack source. Persistent melee, beams and area attacks track hits per target; ordinary projectiles stop at their first body. Dead or interrupted creatures cancel pending attacks. Directional blocking uses the attacking creature’s position, and creatures share a faction so they cannot damage or clash with each other. Existing normal-form damage, Overdrive duration/bonus, input combinations, parry, stamina, Flash Step and attack-power rules remain in use.

A wave clears only after all living enemies and scheduled arrivals are gone. **Retry Nest** returns to the encounter-start checkpoint with full health and 40% energy, clearing creatures, attacks and pending spawns. Clearing the third wave automatically awards the Ember rune once, displays **Portal runes: 1/3**, and marks the nest cleared. Versioned progress exposes `portalRunes` and `clearedEncounters` for future portal objectives and persists in browser local storage. Saves belong to the browser and HTTP origin; if storage is unavailable, progress lasts for the session. Encounter progression has no match clock or timeout.

The unmodified uploaded transparent sheet is retained as `assets/ember-spider.png` (1448 × 1086 RGBA, 4 × 3 cells). `spider-sprites.js` records its SHA-256, explicit 362-pixel source rectangles, frame durations, fixed .44 rendering scale, individual foot anchors and natural left-facing orientation. Inspection found 1,035,805 fully transparent pixels; the opaque-background alternate was not imported. Dark legs and thin edges were preserved without color-key removal. Physics uses an independent 72 × 85 body. This remains draft artwork with occasional fine orange edge fringe and a three-quarter perspective; horizontal reflection supplies right-facing poses.

`spider.js` owns creature AI and contact attacks, `nest.js` owns waves/checkpoints/progress, and `tests/spider.test.mjs` covers multi-target damage, attack cancellation, navigation, guard direction, wave scheduling, retry and duplicate reward prevention. The production build includes these modules and the original sprite PNG.

## Expanded arena and defenses

The battlefield spans 3,200 world units, with a continuous 3,040-unit main island and seven raised islands. A tracking camera smoothly pulls back when fighters separate and moves closer as they meet, keeping both fighters visible. The HUD remains fixed, and the small arena map shows each fighter’s position.

Both fighters have stamina-based guarding. X-Man uses Flash Step and Y-Man retains evasive steps. Guarding reduces frontal damage by 80%; raising guard just before contact allows a perfect parry. Back attacks bypass guard. Holding guard and blocking consume stamina, while releasing guard allows it to regenerate. Exhaustion breaks guard briefly. Y-Man’s evasive step costs 20 stamina and grants a short window of invulnerability. The AI guards and dodges when threatened rather than keeping its shield up permanently.

Y-Man also uses Verdant Crescent, a curved green projectile; Thorn Volley, a fan of three darts; and Spirit Flame, a ground eruption with a visible warning before it becomes active. These attacks follow the same power and clash rules as X-Man’s moves.

## Attack clashes

Opposing attacks collide before they can damage a fighter. Equal power cancels both attacks; neither canceled attack can cause damage. Higher power destroys the weaker attack and continues with its original power and damage. Attacks from the same fighter do not clash. Crossings between frames are checked, and a later clash cannot undo a hit that already reached a fighter.

| Power | X-Man | Y-Man |
| --- | --- | --- |
| I | Blade Slash, Cross Strike | Normal blast, branch slash, Thorn Volley |
| II | Inferno Orbit | Charged heavy blast, Verdant Crescent, Spirit Flame |
| III | High Laser, Nova Breaker | — |
| IV | Fully charged X-Burst | — |

Power determines clashes; damage is a separate value. For example, Cross Strike and a normal blast cancel because both are power I. A Nova Breaker breaks through that blast and can continue to hit Y-Man. Canceled persistent attacks, including a laser or orbit, stay canceled for their remaining duration. Watch for the `CANCELLED` or `BREAKTHROUGH` arena banner and the bright collision effects.

The two new specials use animated, procedural effects inspired by the supplied examples: an elliptical gold/white-hot spinning blade ribbon and a red/black slash that explodes into a sharp orange impact flare.

## Build

```sh
npm run build
```

Serve the generated `dist/` folder with any static HTTP server. No build dependencies, CDN, API keys, or backend services are required.

Run `npm test` for the combat and physics tests. Browser validation also covers keyboard controls, actual AI damage, modal pause/resume, restart, and the mobile layout.

## Structure

- `game.js`: canvas renderer, fixed world coordinates, platform physics, combat, AI, particles, synthesized audio
- `combat.js`: attack strengths, swept collision geometry, clash and hit ordering
- `combat-effects.js`: animated fiery specials, heavy projectiles, cancellation and breakthrough effects
- `enemy-effects.js`: jade flames, green crescents, guarding, parries, and evasion effects
- `world.js` / `camera.js`: expanded platform layout and dynamic camera framing
- `input.js`: buffered keyboard combinations, fresh presses, and shortcut filtering
- `app.js`: HUD, menus, accessibility, touch controls
- `overdrive-sprites.js` / `overdrive-frames.js`: state-driven Overdrive clips, per-frame durations, source rectangles, scale, and body/foot registration
- `fighter-sprites.js`: registered atlas frames, running/jump/attack animation, and pose transitions
- `assets/`: reference-guided X-Man sprite atlas, vector arena and Y-Man, and bundled font
- `scripts/`: small Node.js development server and static build

The X-Man atlas was generated from the supplied character reference, with individual idle, running, rising, falling, slash, and laser poses. It is bundled locally and requires no image service at runtime. The earlier vector X-Man remains as a loading fallback.

## Crimson Overdrive artwork

The supplied draft sheets were inspected at their actual dimensions. The transformation and both combat versions were 1448 × 1086, with 4 × 3 and 4 × 4 layouts respectively. The movement sheet was 1536 × 1024 with 6 × 4 poses. The sparser combat version was selected because its extended weapons have more clearance. Transformation and movement backgrounds were cleaned with the built-in image editor using a background-extraction prompt that preserved black armor, red capes, fine chains, blade edges, pose order, and intentional translucent energy. No color-key removal was used.

The exported transparent PNGs are bundled in `assets/xman-transform.png` (2048 × 1536), `assets/xman-overdrive-combat.png` (1536 × 1536), and `assets/xman-overdrive-movement.png` (2304 × 1536). Transformation poses occupy padded 512-pixel cells. Combat and movement use 384-pixel cells. Every cell border has verified zero alpha. Dark armor and partial-alpha details are tested. Source crop coordinates and individually inspected body/foot anchors are recorded in `overdrive-frames.js`. Combat and locomotion use a fixed body scale. Reversion poses have individual body-size corrections to compensate for the progressively smaller figures in the draft. Larger transformation references use a separate fixed scale, independent of extended weapons. Physics bodies do not use image dimensions.

The first eight transformation poses play over 0.96 seconds while the existing 12-second form duration runs. Gameplay actions can interrupt this visual sequence. Successive ground slashes cycle the first two combat rows, with one damage application per strike during the 0.08–0.22-second contact window. Damage, reach, cooldown, clash strength, guard, parry, stamina, and invulnerability values are retained. The third combat row drives Orbit, and the last row drives aerial slashes and guard. Movement, double jump, landing, Flash Step, hurt, defeat, and the six reversion stages use the movement sheet. Flash Step uses its baked trail, while other airborne afterimages snapshot their selected sprite and remain visual-only.

The source art remains a draft. Generated cleanup can leave faint edge fringe and small silhouette differences between sheets. The reversion poses retain crimson armor, so the last 0.15 seconds blend into the established normal-form sprite. A neighboring cape fragment in the transformation jump reference was excluded spatially. This reference is retained in the atlas, while gameplay jumping uses the movement sheet. Missing or failed image loads fall back to the existing normal artwork. Original normal assets are retained. No runtime image service is required.

Run `npm test` for combat, input, lifecycle, frame selection, contact-window, ghost, fallback, and exported-alpha checks. Run `npm run build` for the production static bundle.


## Broken Skybridge

Choose **Explore · Broken Skybridge** at any time, or walk right out of Spider Nest. Walk left at the bridge entrance to return. The 4,800-unit authored section has seven main islands, four optional upper islands, a safe entrance checkpoint and an exit at Forgotten Shrine. Entering the final portal after the full Sky Ruins roster is defeated loads Forgotten Shrine; the active Bridge exit now loads the playable Forgotten Shrine. Main crossings use ordinary jumps with broad landing margins. The upper entrance uses double jump, and its one-way islands support S+K drop-through. Main stone islands remain solid. Physics tests land all eleven authored route connections in both normal and Overdrive forms without Flash Step.

The bridge camera follows X-Man with forward look-ahead and bounded zoom; distant creatures do not affect framing. The minimap marks main and upper surfaces. Bats arrive gradually, followed by mixed bat/spider groups. At most four creatures are active near X-Man and one attack commits at once. Detection and pursuit are local. Skipped creatures return toward their authored home positions through navigation and remain on the level roster. Each bat has hover/approach, a harmless SWOOP! wind-up, a locked ballistic dive with a .45-second contact window, recovery, hurt and defeat. Its actual source position supplies directional guard and parry. Defeat interrupts pending attacks, and the existing per-target melee/beam/area tracking applies to both creature types. Zombie frames are retained in the original sheet but unused.

Bridge entry saves the versioned localStorage checkpoint alongside the existing Ember rune and cleared-nest flag. Falling costs 12 health and resets to the safe bridge entrance, clearing old enemies, attacks, pending arrivals, held input and transformation state. Death offers **Retry Bridge** with full health. Neither recovery repeats Spider Nest. The optional upper-route sky cache grants 40 energy once, persists its collected flag across retry/reload, and does not grant another portal rune. The optional cache never gates exploration. Only the final portal requires the complete Sky Ruins enemy roster, including all queued nest waves and the bridge upper-route bat. Saves remain local to the browser and HTTP origin.

Original uploaded files are retained byte-for-byte: sky-ruins-background.png (2172 × 724 RGB), sky-ruins-platforms.png (1086 × 1448 RGBA, two columns/four rows) and bat-zombie-sheet.png (1774 × 887 RGBA, four columns/two rows). Inspection verified 409,159 fully transparent platform-sheet pixels and 1,121,749 fully transparent creature-sheet pixels. sky-sprites.js defines individual stone-top anchors, surface widths and source rectangles, plus separately registered left-facing bat bodies. Extended wings do not change the physics body. The original draft platform cutouts retain some fine blue/gray edge fringe; bounded rock crops exclude the large upper wisps. The panorama is proportionally rendered with restrained parallax and foreground mist so its baked characters/scenery remain decorative. It is not a second collision map. Bat hurt/defeat reuse the four flight poses with tint/fade/rotation; no dedicated hurt/death artwork was supplied.

New modules: bridge.js (layout, arrivals, cache, exit), bat.js (flight AI/contact), sky-sprites.js (atlas registration/rendering) and tests/bridge.test.mjs. The development server serves the original assets and the production build copies all three modules and PNG files. Launch remains npm run dev -- --port 3000 from the repository directory, then open http://127.0.0.1:3000/.


## Webs, poison, and free exploration

Creature tuning lives together in CREATURE_TUNING in status-effects.js. Spiders retain bite/leap and now telegraph WEB! for .45 seconds before launching a power-I web. Its separate cooldown is four seconds. Webbed reduces horizontal movement speed by 40% for two seconds without restricting jump, guard, attacks or Flash Step. Applications refresh the duration rather than stacking. A successful Flash Step breaks the web using its unchanged cooldown/cost, and expiry or escape grants one second of web resistance.

Bats retain swoops and now telegraph VENOM! for .45 seconds before spitting a power-I glob along a fixed ballistic arc. Its separate cooldown is five seconds. A ground impact makes a small, platform-bound green puddle lasting 2.5 seconds. Direct hits or puddle contact refresh one three-second poison instance: two damage each second, with a shared frame-independent cadence. Refreshing does not create additional tick streams or postpone the next tick. Puddles add no direct contact damage. Guard/parry and invulnerability prevent projectile statuses; puddle contact ignores guard but respects invulnerability. Poison ticks respect invulnerability without granting new hit-stun or immunity themselves.

Launched globs/webs retain their source actor reference, immutable origin snapshot, faction and runtime encounter ID even if the source dies or is pruned. Death cancels unfinished casts and melee; already launched projectiles and puddles remain valid until their encounter clears. Pause freezes statuses, ticks, hazards, casts and reinforcement scheduling. Death, restart and retry clear them. Encounter completion and final portal activation remove hostile effects before their completion flows.

Combat-room barriers, their collision checks, encounter camera clamps and menu locks have been removed. Players can leave unfinished fights, explore, and backtrack. Creature modes use smooth player-following camera framing at level boundaries; the separate duel retains its established two-fighter camera. Normal platform collisions, world bounds, fall recovery and controls remain.

Required spiders use real jump/drop navigation to raised islands and across gaps. Bats steer back into reachable bounds and attack range; being stranded does not count as defeat. Legitimate fall deaths pass through the same defeat ledger as combat kills. The three bridge combat-clear flags, Ember rune, optional cache and entrance checkpoint use the existing versioned save. The game remains untimed; simulation time continues to drive statuses, attacks, AI and animation.

New focused coverage is in tests/status-encounters.test.mjs. The build includes encounters.js and status-effects.js. Status effects use local canvas drawing; no additional artwork or service is required.


## Sky Ruins roster and final portal

level-roster.js defines twelve fixed enemy identities: six Spider Nest creatures across three waves, and six bridge creatures including the bat near the upper route. Unvisited locations and queued reinforcements are counted from the start. Duel/practice opponents, decorative creatures and future levels are excluded. Defeat is recorded only through combat or legitimate fall deaths. Removing a live actor from the render list, leaving an area or culling never marks it defeated. Missing live identities are reconciled without duplicating actors.

Defeated IDs persist immediately in the existing localStorage save (version 2, under the existing key), together with the Ember rune, cache reward and bridge checkpoint. Retries restore X-Man's checkpoint health/energy and clear transient attacks/statuses while keeping defeated enemies credited. Living enemies retain their last position/health in memory when switching areas; after a page reload, surviving enemies return to their authored spawn positions with full health. Counts and defeated identities remain consistent. Walking across the nest/bridge connection carries X-Man's health, Overdrive duration, cooldowns and active statuses, so moving between sections does not grant a free heal or remove poison.

Legacy spider-nest clears credit the six nest IDs. Legacy skybridge-combat-1/2/3 flags credit only the matching bridge group, and a legacy broken-skybridge completion credits all six bridge IDs. These migrations run once per roster schema, validate saved IDs, preserve existing rewards and repair a missing Ember rune after a complete nest clear. Portal activation is saved and emitted once, without duplicate rewards on retry or reload.

The final portal stays visibly dormant until every roster identity is defeated and no roster reinforcement remains pending. The objective shows the exact remaining total and nest/bridge subtotals. The 8,000-unit combined minimap includes unvisited enemies in both sections and highlights the last three. Once activated, the existing portal at the Forgotten Shrine entrance loads Forgotten Shrine when entered. There is no kill requirement on internal traversal, optional route access, backtracking or area selection.

Focused tests/exploration.test.mjs covers walking past fights, area return, stable IDs, culling recovery, local pursuit, legacy saves, pending/unvisited enemies, once-only activation, retries/reloads, and all eleven reverse route connections in normal and Overdrive form. Existing web, poison, controls and combat tests remain enabled. The production build includes level-roster.js.


## Completed Continue saves and Replay Level

An empty completed Bridge is a saved-run state, not a missing population: legacy broken-skybridge completion credits the six authored bridge IDs, while spider-nest credits only the six nest IDs. Already-defeated identities are excluded from later spawns. The HUD now explicitly says Saved level cleared and offers Replay Level. Nearby enemies still counts live actors; the level-wide remaining count includes every unvisited and planned identity.

Replay Level preserves runes, collected cache rewards, checkpoint and historical clear flags. It archives the previous defeat ledger in previousLevelRun, increments levelRun, resets this level's twelve current-run enemy credits and portal state, and clears transient creatures, attacks, statuses and snapshots. It starts at the Bridge entrance with all authored populations available again. The roster schema marker prevents historical flags from immediately re-crediting the replay on reload. Existing saves are never erased, and permanent rewards remain idempotent.

The runtime roster is initialized and validated before spawning or checking completion. An absent, empty or incomplete roster cannot activate or enter the final portal, even if a stale portal flag is present. Only legitimate combat/fall defeats credit IDs. tests/bridge-regression.test.mjs separately reproduces fresh, nest-only and completed Continue states, checks all six live Bridge actors, real AI/web/poison emission, sprite render dispatch, safe terrain, backtracking, Replay persistence and once-only activation through an actual final melee contact. These tests complement visual browser checks; they do not substitute for screenshots of gameplay.


## Forgotten Shrine · hostile Flame Sprites

The active Broken Skybridge exit now loads Forgotten Shrine through the existing area transition. It preserves health, energy, Overdrive duration and cooldowns. The Shrine menu entry unlocks after Bridge completion; existing completed saves retain access. Moving left at the Shrine entrance returns to the Bridge without resetting campaign progress. The Shrine uses its own 4,200-unit stage bounds, safe entrance checkpoint and player-following camera. It has a continuous main combat route, six elevated balconies, ruined pillars, orange braziers, violet crystals and a central rune altar. Exploration remains free, with no room barriers or screen locks.

Eight hostile Flame Sprites have fixed IDs shrine-flame-1 through shrine-flame-8 and an independent saved shrineDefeated ledger. Populations arrive as one introductory enemy, two pairs and three altar guards. Local detection and home pursuit limits avoid global alerts. Arrivals are staggered, up to four nearby enemies are allowed, and only one nearby attack commits at once. Unvisited and queued enemies remain outstanding; disappearing from rendering does not count as defeat. Shrine enemies never join the earlier twelve-ID Sky Ruins ledger or block its Bridge exit.

flame-sprite.js centralizes hp, movement, damage and cooldowns in FLAME_TUNING. Flame Spin has a .45-second wind-up, .35-second power-II contact window, 14 damage once per activation and .65-second recovery. Ember Volley has a .45-second wind-up, three real power-I fan projectiles dealing 7 damage each, and .65-second recovery. Flame Charge has a .6-second wind-up, locked direction, .42-second power-II rush, 18 damage and .85-second recovery. It brakes at unsupported platform edges. Creatures use existing platform navigation, actual attack-source ownership, collision ordering, clashes, directional guard/parry and Flash Step invulnerability. Hurt/defeat cancel pending actions; death cancels their outstanding attacks. Normal-form and Overdrive damage remain unchanged.

The original sparse 20-pose upload is retained byte-for-byte as assets/flame-sprite-enemy.png (1402 × 1122 RGBA, 5 × 4). The other, tightly packed draft was inspected but not selected. Inspection found 1,207,169 fully transparent pixels and natural right-facing orientation. flame-sprites.js records all twenty individually inspected rectangles, frame durations, foot/body anchors, source hash and a fixed .66 body scale. Physics uses an independent 50 × 75 body. The spin uses its baked ribbon without a second runtime ribbon. Volley release references contain baked embers, so gameplay uses its registered recovery body while rendering exactly three real projectiles separately. The unused release references remain explicitly identified in the metadata. Thin red/orange fringe and minor pose variation remain in the draft; no broad color key was applied. Failed image loading has a procedural fallback. This artwork still needs browser visual review before it can be called fully polished.

Defeating all eight Shrine IDs with no pending arrivals activates the altar, adds the unique shrine-flame portal rune once (Rune 2/3), persists forgotten-shrine completion and unlocks the stage exit. Entering the exit loads the playable Stone Golem Sanctuary, preserving health, energy, form duration and cooldowns. Falling costs 12 health and resets to the Shrine entrance; death/retry restores full health and clears transient attacks, input, statuses and form state while keeping legitimate enemy defeats and prior-stage progress. Replay Level inside the Shrine restarts only its eight enemy credits, preserving all permanent rune/cache rewards and older campaign clears. Saves extend the existing localStorage record with shrineRosterVersion, shrineRun, shrineDefeated and shrineAltarActive. They are not reset.

Tests in tests/flame.test.mjs verify the enemy alone before stage population, all three attacks against normal and transformed X-Man through the fixed-step engine, defenses/clashes, death cancellation and unchanged player damage. tests/shrine.test.mjs covers transition, the independent roster, altar/rune idempotency, pending arrivals, actual final melee contact, save/reload/replay, checkpoints, backtracking, render dispatch and balcony physics. All existing combat, input, web, poison and roster tests remain enabled. Production bundles shrine.js, flame-sprite.js, flame-sprites.js and the original PNG. Gameplay stays untimed.


## Stone Golem Sanctuary and boss practice

The cleared Forgotten Shrine exit now loads Sanctuary through the existing travel flow. Its safe entrance, five contiguous main-floor slabs, two raised platforms and final Sky Gate reuse the Sky Ruins assets. Explore and return left freely; no internal barriers or encounter camera clamps were added. The stable sanctuary-stone-golem actor spawns on the main floor as the player approaches. It never joins the Nest/Bridge or Shrine rosters.

Choose Practice · Stone Golem for an isolated fight with no campaign checkpoint, clear or reward changes. The boss has 720 HP, an independent 116-by-176 hurtbox, local pursuit and telegraphed attacks. Phase one uses tier-II two-strike punches, overhead slams and arcing rocks. At half health, one cracked-armor transition cancels obsolete attacks. Lethal damage wins over the transition. Phase two adds tier-III double slams, cracked rocks and jumpable shockwaves. Waves follow connected coplanar terrain and stop at gaps or ends. Heavy recovery exposes the core for 1.5× incoming damage, composed once with the unchanged 1.25× Overdrive bonus. Damage, cooldowns and timing are centralized in GOLEM_TUNING in golem.js.

Every strike activation owns a separate per-target hit set. Rocks and waves use the shared chronological collision/clash resolver, actor/faction/encounter attribution, directional blocks, parries and Flash Step invulnerability. Cosmetic effects never add damage. Pause freezes state, animation, attacks and effects. Death/retry/reset clear transient attacks and statuses. An unfinished boss fight restarts at full health from its entrance checkpoint; permanent previous-stage progress remains saved.

A genuine campaign defeat adds the unique sanctuary-stone rune and stone-golem-sanctuary clear once. The gate requires that current-run defeat plus the specific Ember, Shrine Flame and Sanctuary Stone runes. Entering it now loads Whispering Canopy through the stage transition. Saved clears show a cleared Sanctuary; Replay Level restores the boss and locks the gate without removing runes or older clears. The explicit current-run sanctuaryDefeated boolean takes priority over historical clear flags during reload, preventing a replay from being auto-cleared.

Prepared artwork and all originals are under assets. See [asset provenance, extraction prompts and limitations](assets/source/golem/README.md). The uploaded original 12-pose base sheet was missing; idle/movement/hurt/defeat use documented visible combat-pose fallbacks. Walking and rubble animations are not finished artwork. No existing controls, normal-form balance, web/poison abilities or Overdrive requirements/duration changed. Gameplay remains untimed.

Validation: npm test includes tests/golem.test.mjs covering both phases, actual normal/Overdrive player contacts, one-hit tracking, clash ordering, defenses, lethal phase crossing, core damage, terrain gaps/seams, pause/retry, campaign reward/save/replay isolation, and all 48 prepared atlas cells. npm run build includes both modules and PNG atlases. Browser visual/combat playtesting could not be completed: in-app browser access was unavailable, and native Edge Computer Use stopped because it could not establish the browser URL confidently enough to enforce policy. HTTP availability and module/asset serving are checked separately and do not imply a completed visual playtest.


## Whispering Canopy · World II

Enter the cleared Stone Golem Sky Gate to load the forest, preserving health, energy, cooldowns and Overdrive duration. The Canopy menu unlocks after the historical Sanctuary clear. Practice · Vine Titan is always available and does not change campaign saves. No new combat keys are used: existing movement, K double jump, L Flash Step, hold-S guard, J attacks and fresh J+K transformation remain unchanged.

The 7,000-unit route has a safe entrance, mossy ground, two small required gaps, root platforms, a hollow-tree passage, an upper route, a Root Glade checkpoint and a broad final arena. The background is scenery. Platforms have explicit grass/deck collision surfaces; hollow openings remain passable. Exploration and backtracking are free. Only the forest exit requires clearing combat. Distant enemies do not affect the camera. Near the Titan, framing pulls back smoothly to fit its approximately 560-unit body, X-Man and nearby escape space. X-Man retains the existing scale.

The finite forest-specific roster contains six Leaf Spirits (two Scouts, two Binders and two Guards), five existing sticky-web spiders, three poison bats and exactly one final Vine Titan. Authored stable IDs include unspawned and pending arrivals in the remaining count. Local groups arrive as the player explores. Skipping, leaving the screen or removing an actor never records a defeat. Minions use the existing navigation, webs, poison and defenses. The Titan is not reused as an ordinary forest creature. Future forest IDs do not enter any earlier roster or block the Golem gate.

Titan phase one uses five-shot tier-I Bullet Seed bursts with 0.22-second gaps, tier-II whips, warned wild-vine eruptions and normal arcing pods. Phase two activates once at half health, cancels obsolete attacks and adds tier-III charged pods and Leaf Storm Tornado. Lethal damage takes priority over phase transition. Tornado has 0.9 seconds of harmless formation, 2.8 seconds of active predictable movement and 0.7 seconds of harmless dissipation, with at most one instance and per-target contacts at least 0.65 seconds apart. No suction or control lock is applied. Configurable timings, damage, tiers and cooldowns are in TITAN_TUNING in titan.js.

Heavy recovery exposes ground-level root hurtboxes for 1.5× damage. Body and roots belong to one actor ID and share per-attack hit tracking; overlapping body/root contact never causes duplicate damage. The root multiplier composes once with the unchanged Overdrive damage bonus. Seed pods detonate once. Directly hit targets are excluded from a second blast hit, and parried/clashed pods cannot detonate. Shared chronological collision/clash resolution, directional guarding, parrying and Flash Step invulnerability remain in use.

The forest has independent forestDefeated, forestRosterVersion, forestRun, forestCheckpoint and forestComplete save fields. Earlier clears, the three Sky Ruins runes, collected rewards and abilities are retained. Entrance and Root Glade retries clear transient projectiles, hazards, inputs and statuses. Legitimate forest defeats remain saved; an undefeated Titan fight restarts at full health. Replay restores only the forest roster/current clear and keeps older progress. Practice changes none of these campaign fields. No storage is cleared.

The final exit requires all fifteen IDs genuinely defeated and no pending required arrivals, regardless of whether the Titan or skipped minions are defeated first. Completion is saved once per run, without awarding or renumbering Sky Ruins runes. Entering the active campaign forest exit now transitions to Moonlit Hunt; isolated forest Practice retains its own completion screen. Gameplay remains untimed; cooldowns, hazards, status ticks, animation and AI use simulation time.

See [asset inspection](assets/source/canopy/README.md) for actual layouts, transparency and remaining art limitations, and [Canopy validation](canopy-validation.md) for tests, HTTP checks and browser checks that could not be performed.


## Crimson Overdrive variations and Counter Charge

Transformation still consumes 100% normal energy, lasts 12 seconds by default and grants the existing 25% damage bonus once. The configured duration is captured as D when the form activates. Transformed specials spend a fraction of D from remaining form reserve; no second full normal-energy bar is required. Tuning is centralized in OVERDRIVE_TUNING in overdrive-combat.js and can be supplied as ArenaGame's overdriveTuning option.

| Binding | Overdrive move | Starting reserve cost | Power |
| --- | --- | --- | --- |
| Hold J | Chain Rend: three physical strikes, claw finish | Existing J cost | I |
| U / W+U | Scarlet Lance: piercing horizontal/upward spear | 8% of D (0.96 seconds at D=12) | III |
| S+J | Crimson Cyclone: surrounding arcs, once per target | 12% of D (1.44 seconds) | III |
| I | Crimson Rift: bounded gather of small foes, one burst | 17% of D (2.04 seconds) | III |
| W+I | Final X: frontal finisher with 0.35-second wind-up | Requires 25% of D; consumes remaining reserve on release | IV |
| S+I | High Laser | Existing behavior, timing, cooldown and cost | III |

J retains 0.38-second successive attacks and the existing physical contact window. Lance hits each enemy once and continues through bodies; equal-power clashes and parries still cancel it. Cyclone and Rift have one attack volume per activation, independently of animation loops. Rift starts ahead of the player with a 160-unit radius, gathers at no more than 190 units/second for 0.38 seconds, and leaves Stone Golem and Vine Titan planted. Final X uses one 440-by-220 frontal volume. Normal Cross Strike, Inferno Orbit, Nova Breaker and X-Burst remain unchanged outside Overdrive.

A successful player parry during Overdrive grants one Counter Charge for two seconds of simulation time. New genuine parries refresh it; holding guard does not grant one, and the same resolved attack cannot award it repeatedly. The next successful U, S+J, I, S+I or W+I consumes it for 25% extra damage and a bounded stagger bonus. J/movement/defense leave it untouched. Small foes receive 0.15 seconds of additional stagger; bosses retain armor/phase resistance and receive at most a 0.08-second recovery/stagger extension.

Affordability, cooldown and action state are validated before reserve, Counter Charge or cooldown is committed. A failed transformed input never falls back to its normal special. Damage snapshots form and Counter modifiers at commitment. Golem core/Titan root bonuses are still evaluated at contact through the existing single-target boss actor; each multiplier applies once. Attacks fired before transformation do not gain retroactive bonuses.

Final X reserves the remaining duration and snapshots damage when casting begins. Release spends the remainder and reverts X-Man without deleting the released finisher. Unblocked damage or a successful Flash Step before release cancels the reservation while retaining naturally elapsed time; already committed Counter Charge/cooldown stay spent. Natural form expiry does not delete a valid committed cast or Rift. Death, restart and world reset clear transient casts/charges. Pause freezes reserve drain, Counter expiry, cast timing and cooldowns.

The existing burst-charge bar displays form reserve during Overdrive; the existing form status shows Counter Ready. No duplicate meter or match clock was added. Ability names, power labels, keycap descriptions, mobile ARIA labels, canvas description and help adapt to the transformed moves. Guard suppresses during S+attack and resumes after recovery when S remains held. Existing movement, fresh J+K, K double jump, S+K platform drop, L Flash Step, W aiming and unassigned O are preserved.

See [Crimson validation](crimson-validation.md) for actual checks and [asset notes](assets/source/crimson/README.md) for the rejected imagegen cleanup candidate and remaining red glow/residue. Browser gameplay is not represented as verified; local browser access was unavailable.


Leaf Spirit family: open **Practice** for a single Scout, Binder, Guard, or an isolated **Updated Canopy · Replay 15 enemies**. The campaign contains 15 authored actors, including one unique Titan. Scout volleys use three real power-I leaf projectiles after a 0.45-second wind-up. Binder warnings fix their ground target before shared vine effects erupt; a hit deals 10 damage and slows movement by 35% for 1.25 seconds. Web/root slows use the strongest multiplier, refresh without stacking, and Flash Step breaks either with one second of resistance. Guard shields last at most 0.85 seconds, use ordinary directional stamina defense, and lead into one power-II counter with a recovery opening. Tuning lives in leaf-spirit.js and status-effects.js.

Forest roster v2 preserves completed v1 forest saves by crediting newly added IDs. Unfinished saves retain legitimate defeats and gain six outstanding enemies. Practice replay uses a transient defeat ledger and never writes campaign clears, checkpoints or rewards. Existing campaign Replay Level behavior remains available. No browser storage is deleted. New practice entries are inside the Practice dialog. Controls, Counter Charge and Overdrive tuning are unchanged.

Open the normal HTTP game at [http://127.0.0.1:3000/](http://127.0.0.1:3000/). Restart from this repository with `npm run dev -- --port 3000`. See [Leaf validation](leaf-validation.md) and [asset inspection](assets/source/leaf/README.md).


## Nightfang · Moonlit Hunt

Clear the complete Whispering Canopy roster, then enter its right-hand exit to reach the separate Moonlit Hunt stage. Vine Titan remains the forest finale. The Moonlit Hunt menu unlocks after the forest clear; Nightfang is also available inside Practice. The broad nighttime arena has a safe entrance checkpoint and optional balconies with no internal barriers. Walking left returns to the Canopy.

Phase one uses three separately timed claw strikes and a travelling Sonic Howl. At half health, a one-time transition unlocks four-second Nightfall Hunt ambushes, a locked-direction charged beam, and pack calls. Watch directional eyes and claws and the beam warning. Parrying a lunge creates a punish opening; Counter Charge follows its existing Overdrive rules. Mute does not remove visual warnings. Audio is a procedural first pass, with no recorded howl sample.

At most two wolves may be alive, with at most two successful calls. Calls at capacity spend no budget. Only released wolves join the required encounter set. Boss death cancels unreleased casts and darkness; surviving wolves remain clearable. The final exit opens after Nightfang and every released wolf are defeated. Unused summon opportunities never block progress. The next destination is unavailable, so the exit ends with Moonlit Hunt Complete.

Campaign completion is saved once without changing earlier clears or runes. Retry resets transient attacks, wolves, darkness and call budgets at the entrance. Replay launches isolated Nightfang Practice and preserves campaign saves and rewards. Existing controls, combat rules, upgraded Overdrive and untimed gameplay remain. See [Nightfang validation](nightfang-validation.md) and [asset inspection](assets/source/nightfang/README.md) for actual checks and limitations.


## Nightfang targeted size and movement update

Nightfang now measures twice normal X-Man’s standing body height: annotated source spans give 110.08 and 220.16 world units. Padding, tails, ears/spikes and X-Man’s shoulder weapons are excluded. The fixed boss scale is 1.411282051; wolves remain unchanged. The enlarged 116 × 220.16 body uses validated headroom and supported ballistic landings, and nearby camera framing follows both fighters without showing the whole level.

Pursuit is 295 units/s, with 440-unit/s bursts. Local observations have a 140 ms reaction delay. Weighted flank, over-player, retreat and diagonal-pounce leaps use 240 ms cues, 450–650 ms flights and 400 ms landing recovery. Plans lock at takeoff and do not home or teleport. Claws use visible hand anchors. A warned Fang Strike uses a lowered open-jaw pounce and mouth contact volume. Existing health, baseline damage, defenses, Counter Charge, darkness and finite pack calls remain unchanged.

The normal blue/violet howl locks a torso-aimed trajectory from the enlarged mouth. Its single collision front grows to 1.7 hero body heights, matching the concentric pressure visual. Air ribbons, dust, leaves and bouncing pebbles are cosmetic; platforms are not destroyed. Brief runtime afterimages are capped and suppressed during Nightfall. Sound uses stronger procedural tones with mute preserved.

The bite still lacks dedicated jaw-close/contact and bite-recoil artwork, and the draft movement sheet retains fine edge residue. Live browser checks were unavailable. See [targeted-update validation and complete tuning values](nightfang-update-validation.md).
