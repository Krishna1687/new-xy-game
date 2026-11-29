# Completed-level replay validation

Preview: http://127.0.0.1:3000/

Restart from `C:\Users\chowd\Documents\ChatGPT\xy game\repository` with `npm run dev -- --port 3000`.

## Reproduced cause

Before the fix, Moonlit Replay Level entered unsaved Nightfang Practice while storage retained the completed campaign attempt. Refresh therefore loaded zero actors and an active exit. The Moonlit loader also used a logical OR with historical completion, overriding an explicit current-attempt `false`. The result screen's Fight Again invoked checkpoint restart, retaining completed enemy ledgers.

## Save and replay behavior

- The existing storage key is migrated in place; browser storage is never cleared. Save version 3 stores permanent progress separately from authoritative per-scope attempt records. Compatibility fields remain for the existing engine. Unknown permanent fields such as upgrades are preserved.
- Play Again clones progress, allocates a unique run ID, resets the selected authored roster and persists it before level initialization. Nest and Bridge share a single replay roster. Whole-world replay is supported by `replayLevel({wholeWorld:true})`: Sky Ruins includes Nest/Bridge, Shrine and Sanctuary; the forest world includes Canopy and Moonlit. Area travel retains those attempts rather than allocating another run.
- Replay refresh follows existing checkpoint rules: legitimate normal-enemy defeats and the forest checkpoint survive; living enemies, boss phases, summon budget, attack state and spawn delays restart at the checkpoint. Pending authored enemies/waves are reconstructed from outstanding roster IDs. They never inherit permanent completion.
- The pre-replay campaign attempts and Continue checkpoint are retained separately. Consecutive replays retain the original return destination. Continue restores that campaign state without rolling back permanent rewards earned meanwhile.
- Generation/run ownership guards reject old actors, queued spawns, projectiles, statuses and summon calls. A save epoch rejects writes from old progress snapshots, including other old tabs. `guardRun` is available for delayed simulation callbacks. Combat uses synchronous simulation queues; the UI toast timeout has no save/spawn side effects.
- Completed loads show a completion screen, reusing the existing replay button as Play Again beside Continue. A validated fully defeated legacy roster repairs its completion/portal display without awarding a reward or emitting another clear.

## Automated checks

`npm test`: 358 tests, including seven focused actual-engine replay tests. They cover completed load, persistence before initialization, immediate refresh, mid-replay refresh, a second replay, living actor movement/attacks/damage, dormant rosters, shared area runs, checkpoint deaths, boss and summon resets, stale saves/callbacks/sources, genuine final defeats, one-time portal events, deduplicated rewards, whole-world reset and preserved campaign Continue/upgrades.

Existing combat, transformation, web/root/poison, guard/parry/clash, camera and progression suites remain included. Traversal tests now explicitly enter completed areas through the internal travel path; normal completed menu loads intentionally display the completion screen.

`npm run build` includes `attempt-state.js` in the production module set and preserves asset copying. Syntax and whitespace checks pass.

## Actual HTTP browser checks

The main HTTP entry loaded the existing completed Moonlit save with a completion screen and Continue. Play Again followed immediately by refresh restored a visible Nightfang, phase one, 680 HP, unused summon budget and a locked exit. A second replay plus refresh did the same. The boss moved, attacked and damaged X-Man; player melee/ability contact reduced its health from 680 to 646. Nest Play Again plus refresh restored a visible moving spider, wave one and 12 outstanding Sky Ruins enemies. Midway refresh restored its checkpoint. Continue returned to the original completed Moonlit campaign destination with 3/3 runes. Captured browser error logs were empty. No storage was deleted.

Full end-to-end clearing of every stage, summon release/defeat and final-portal activation were not replayed manually in the browser during this change; those paths are covered by the engine tests. Boss refresh deliberately restarts the checkpoint fight rather than persisting mid-animation combat snapshots.
