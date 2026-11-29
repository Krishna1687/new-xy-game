# Crimson Overdrive combat delivery

Preview: **http://127.0.0.1:3000/**. Refresh the main game to load the updated modules. Existing worlds/practice entries remain available. Land attacks to fill normal energy, then use fresh **J+K** (or the existing transformation button).

Restart command, from `C:\Users\chowd\Documents\ChatGPT\xy game\repository`:

```powershell
npm run dev -- --port 3000
```

## Implemented moves

| Binding | During Overdrive | Reserve cost, captured duration D | Power |
| --- | --- | --- | --- |
| Hold J | Chain Rend, three physical strikes and claw finisher | Existing J cost | I |
| U / W+U | Piercing Scarlet Lance, once per target | 8% D | III |
| S+J | Surrounding Crimson Cyclone, once per activation/target | 12% D | III |
| I | Crimson Rift, bounded gather then one burst | 17% D | III |
| W+I | Frontal Final X with 0.35-second wind-up | At least 25% D; remainder spent on release | IV |
| S+I | Existing High Laser | Existing costs/timing | III |

The existing transformation cost (100% energy), default duration (12 seconds) and damage bonus (25%) are preserved. Costs and tuning live in `overdrive-combat.js`; D is captured at activation. Normal moves are retained outside the actual active form. Failed affordability/cooldown/action checks spend no reserve, Counter Charge or cooldown and do not fall back to base specials.

Genuine player parries grant one Counter Charge lasting two simulation seconds. It refreshes without stacking and cannot be repeatedly awarded by the same resolved attack. The next successful eligible special consumes it for 25% additional damage and finite stagger; bosses retain stronger resistance. J, movement and defense do not consume it. The existing HUD bar displays form reserve, with Counter Ready beside the existing Overdrive cue. Ability names, power text, mobile ARIA labels, canvas description and help are updated without adding combat keys or a resource meter.

Attack damage is snapshotted at commitment. Released Lance/Cyclone/Rift/Final X and High Laser retain modifiers after reversion. Boss weak-point bonuses remain contact-based and use one actor/hit set for body and roots. Final X reserves the remainder; unblocked damage or successful Flash Step before release cancels that reservation while retaining naturally elapsed time and the spent charge/cooldown. Death/restart/world reset clear transient casts and charges. Pause freezes timers and casts.

## Actual checks

- **284 tests passed, zero failed**: 250 existing tests plus 34 focused Crimson tests. The existing input test was updated to inspect the new transformed attack objects rather than the replaced normal specials.
- `npm run build`, JavaScript syntax checks and `git diff --check` passed (only existing Git LF/CRLF notices).
- **80 HTTP requests succeeded**, covering both main/build entries, every root game module and build copy, the new atlas, transformed character sheets, Spider, Golem and Titan artwork. No missing or empty response was found; content types were correct. The existing server remains running.
- Focused tests cover duration capture and one-time charges; failed inputs; independent Chain Rend contacts; Lance piercing/up aim; one-hit Cyclone; bounded Rift gathering and giant immunity; Final X reservation/interruption/release/expiry; genuine parry acquisition/refresh/expiry; repeat-parry prevention; Counter consumption on all five eligible specials; High Laser timing; normal pre-transform snapshots; equal/stronger clashes; Golem/Titan weak-point composition; bounded stagger; pause, death, restart, world reset and guard resumption.
- Actual PNG decoding checks 1254 × 1254 RGBA dimensions, all 25 explicit source rectangles, visible frames, alpha-zero chain/vortex openings and the claw-finisher frame dispatch.

## Checks not performed / remaining artwork work

The browser tool reported **“Local browser access is unavailable for this chat.”** No actual-game browser playtest against ordinary enemies, Stone Golem or Vine Titan was completed, and no gameplay screenshots or browser-console checks were obtained. Automated simulation tests and HTTP/build success are not represented as verified browser gameplay. Effect alignment, visual reach, readability and combat feel still need browser inspection.

A built-in imagegen cleanup candidate was inspected and rejected because it spread low-alpha haze into transparent gutters/openings. The runtime keeps the original better mask and explicit frame regions. **Soft glow/residue remains; complete cleanup was not achieved.** See [asset provenance, tool prompt and limits](assets/source/crimson/README.md). The artwork is not claimed as fully cleaned or visually game-ready.

## Changed files

New runtime modules: `overdrive-combat.js`, `overdrive-effects.js`, `crimson-atlas.js`. New test: `tests/crimson.test.mjs`. Runtime image: `assets/crimson-overdrive-effects.png`; original/rejected candidate/notes under `assets/source/crimson/`. The cleanup composite is inspection-only.

Extended: `game.js`, `combat.js`, `app.js`, `index.html`, `scripts/build.mjs`, `package.json`, `tests/input.test.mjs`, `README.md`. Campaign stage modules, progression/save schemas and the input binding map were not changed. Earlier uncommitted work was retained; no localStorage was cleared.
