import {currentRunSource} from './attempt-state.js';
import { canopyEntry } from './canopy.js';
import { clearHostileEffects } from './status-effects.js';

export const NEST_WAVES = Object.freeze([
  Object.freeze(['chaser']), Object.freeze(['chaser', 'flanker']), Object.freeze(['flanker', 'chaser', 'leaper']),
]);
export const BRIDGE_GROUPS = Object.freeze([
  { trigger: 680, members: [{ kind: 'bat', x: 1170, y: 495 }] },
  { trigger: 1450, members: [{ kind: 'spider', x: 1700, y: 640 }, { kind: 'bat', x: 1860, y: 470, delay: 1.1, optionalRoute: true }] },
  { trigger: 2750, members: [{ kind: 'bat', x: 3010, y: 430 }, { kind: 'spider', x: 3020, y: 620, delay: .9 }, { kind: 'bat', x: 3460, y: 470, delay: 1.8 }] },
]);
export const LEVEL_ROSTER = Object.freeze([
  ...NEST_WAVES.flatMap((wave, group) => wave.map((role, slot) => Object.freeze({
    id: `sky-nest-${group + 1}-${slot + 1}`, area: 'nest', group, role, kind: 'spider',
    x: [1600, 750, 1950][slot], y: 660, delay: (group ? 1.1 : 0) + slot * 1.1,
  }))),
  ...BRIDGE_GROUPS.flatMap((group, index) => group.members.map((member, slot) => Object.freeze({
    ...member, id: `sky-bridge-${index + 1}-${slot + 1}`, area: 'bridge', group: index, role: member.kind === 'bat' ? 'bat' : 'chaser', delay: member.delay || 0,
  }))),
]);
const ids = new Set(LEVEL_ROSTER.map(entry => entry.id));
export const isSkyArea = area => area === 'nest' || area === 'bridge';
export const rosterEntry = id => LEVEL_ROSTER.find(entry => entry.id === id);
export function initializeLevelRoster(game) {
  const entries = [...LEVEL_ROSTER];
  game.levelRoster = new Map(entries.map(entry => [entry.id, entry]));
  game.levelRosterReady = entries.length === 12 && game.levelRoster.size === entries.length &&
    entries.every(entry => entry.id && isSkyArea(entry.area) && Number.isFinite(entry.x) && Number.isFinite(entry.y));
}
export function rosterReady(game) {
  return game.levelRosterReady === true && LEVEL_ROSTER.length === 12 &&
    game.levelRoster instanceof Map && game.levelRoster.size === LEVEL_ROSTER.length && LEVEL_ROSTER.every(entry => game.levelRoster.has(entry.id));
}
export function replayLevelProgress(progress) {
  // Preserve historical completion and permanent rewards. Only this level's
  // current-run defeat ledger is restarted; migration must not re-credit it.
  progress.previousLevelRun = { run: progress.levelRun || 1, defeatedEnemies: [...progress.defeatedEnemies], portalActivated: progress.portalActivated };
  progress.levelRun = (progress.levelRun || 1) + 1;
  progress.levelRosterVersion = 1;
  progress.defeatedEnemies = [];
  progress.portalActivated = false;
}

export function migrateLevelProgress(progress, saved = {}) {
  const defeated = new Set(Array.isArray(saved.defeatedEnemies) ? saved.defeatedEnemies.filter(id => ids.has(id)) : []);
  if (saved.levelRosterVersion !== 1) {
    for (const entry of LEVEL_ROSTER) {
      const cleared = entry.area === 'nest' ? progress.clearedEncounters.includes('spider-nest') :
        progress.clearedEncounters.includes('broken-skybridge') || progress.clearedEncounters.includes(`skybridge-combat-${entry.group + 1}`);
      if (cleared) defeated.add(entry.id);
    }
  }
  progress.levelRosterVersion = 1;
  progress.levelRun = Number.isSafeInteger(saved.levelRun) && saved.levelRun > 0 ? saved.levelRun : 1;
  if (saved.previousLevelRun && Array.isArray(saved.previousLevelRun.defeatedEnemies)) {
    progress.previousLevelRun = { run: Number.isSafeInteger(saved.previousLevelRun.run) ? saved.previousLevelRun.run : 1,
      defeatedEnemies: [...new Set(saved.previousLevelRun.defeatedEnemies.filter(id => ids.has(id)))], portalActivated: saved.previousLevelRun.portalActivated === true };
  }
  progress.defeatedEnemies = [...defeated];
  progress.portalActivated = defeated.size === LEVEL_ROSTER.length && saved.portalActivated === true;
  // Repair a save made immediately after the last nest kill but before its
  // reward callback. The same identities prevent a second rune on reload.
  if (LEVEL_ROSTER.filter(e => e.area === 'nest').every(e => defeated.has(e.id))) {
    if (!progress.clearedEncounters.includes('spider-nest')) progress.clearedEncounters.push('spider-nest');
    if (!progress.portalRunes.includes('ember')) progress.portalRunes.push('ember');
  }
  return progress;
}

export function captureLevelActors(game) {
  if (!game.liveEnemySnapshots || (!isSkyArea(game.encounter)&&game.encounter!=='shrine'&&game.encounter!=='canopy')) return;
  for (const actor of game.spiders || []) if ((rosterEntry(actor.id)||actor.kind==='flame-sprite'||canopyEntry(actor.id)&&actor.kind!=='vine-titan') && actor.hp > 0) {
    game.liveEnemySnapshots.set(actor.id, { x: actor.x, y: actor.y, hp: actor.hp });
  }
}
export function spawnRosterEntry(game, entry) {
  if(!currentRunSource(game,entry))return null;
  if (!rosterReady(game) || !game.levelRoster.has(entry.id) || entry.area !== game.encounter || game.progress.defeatedEnemies.includes(entry.id)) return null;
  const existing = game.spiders.find(actor => actor.id === entry.id);
  if (existing) return existing;
  return entry.kind === 'bat' ? game.spawnBat(entry.x, entry.y, true, entry.id) : game.spawnSpider(entry.role, entry.x, entry.y, true, entry.id);
}
export function pendingLevelSpawns(game) {
  return [...(game.nest?.pending || []), ...(game.bridge?.pending || [])]
    .filter(entry => ids.has(entry.id) && !game.progress.defeatedEnemies.includes(entry.id)).length;
}
export function portalReady(game) {
  return rosterReady(game) && game.progress.portalActivated === true &&
    LEVEL_ROSTER.every(entry => game.progress.defeatedEnemies.includes(entry.id)) && !pendingLevelSpawns(game);
}
export function updatePortal(game) {
  if (!rosterReady(game) || !isSkyArea(game.encounter) || game.mode !== 'playing' || game.progress.portalActivated ||
      LEVEL_ROSTER.some(entry => !game.progress.defeatedEnemies.includes(entry.id)) || pendingLevelSpawns(game)) return false;
  game.progress.portalActivated = true;
  clearHostileEffects(game);
  game.persistProgress();
  game.options.onNotice?.('LEVEL CLEAR · FINAL PORTAL ACTIVE');
  game.options.onPortalActivated?.({ level: 'sky-ruins' });
  return true;
}
export function recordLevelDefeat(game, actor) {
  if(!currentRunSource(game,actor))return;
  const entry = rosterEntry(actor.id);
  if (!entry || actor.hp > 0 || entry.area !== game.encounter || game.progress.defeatedEnemies.includes(entry.id)) return;
  game.progress.defeatedEnemies.push(entry.id);
  game.liveEnemySnapshots.delete(entry.id);
  game.persistProgress();
  updatePortal(game);
}
export function levelSummary(game) {
  if (!isSkyArea(game.encounter)) return null;
  const remaining = LEVEL_ROSTER.filter(entry => !game.progress.defeatedEnemies.includes(entry.id));
  const markers = remaining.map(entry => {
    const actor = game.spiders.find(actor => actor.id === entry.id);
    const position = actor || game.liveEnemySnapshots.get(entry.id) || entry;
    return { id: entry.id, area: entry.area, kind: entry.kind, x: position.x + (entry.area === 'bridge' ? 3200 : 0), y: position.y };
  });
  return { initialized: rosterReady(game), run: game.progress.levelRun, savedClear: remaining.length === 0,
    total: LEVEL_ROSTER.length, remaining: remaining.length, pending: pendingLevelSpawns(game),
    nestRemaining: remaining.filter(e => e.area === 'nest').length, bridgeRemaining: remaining.filter(e => e.area === 'bridge').length,
    portalActive: portalReady(game), markers, mapWidth: 8000, offset: game.encounter === 'bridge' ? 3200 : 0 };
}
