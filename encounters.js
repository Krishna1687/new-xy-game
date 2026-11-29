import {currentRunSource} from './attempt-state.js';
import { recordCanopyDefeat } from './canopy.js';
import { recordSanctuaryDefeat } from './golem.js';
import { recordShrineDefeat } from './shrine.js';
import { recordLevelDefeat } from './level-roster.js';
import { clearHostileEffects } from './status-effects.js';
export function createGate(id, left, right) {
  return { id, left, right, cleared: false, clearCount: 0, requiredIds: new Set(), defeatedIds: new Set(), pending: 0, wavesRemaining: 0 };
}
export function registerEnemy(game, actor, required = true) {
  actor.runId=game.runId;
  actor.encounterId = game.gate?.id || game.encounterId;
  actor.required = required;
  if (required && game.gate) game.gate.requiredIds.add(actor.id);
  return actor;
}
export function remainingRequired(gate) { return gate ? [...gate.requiredIds].filter(id => !gate.defeatedIds.has(id)).length : 0; }
export function recordDefeat(game, actor, reason = 'combat') {
  if(!currentRunSource(game,actor))return;
  if (actor.defeatRecorded) return;
  actor.defeatRecorded = true;
  recordLevelDefeat(game, actor);
  recordShrineDefeat(game, actor);
  recordSanctuaryDefeat(game,actor);
  recordCanopyDefeat(game,actor);
  if (game.gate?.id === actor.encounterId && actor.required) game.gate.defeatedIds.add(actor.id);
  game.options.onEnemyDefeated?.({ actorId: actor.id, encounterId: actor.encounterId, reason });
}
export function clearGate(game, onClear = () => {}) {
  const gate = game.gate;
  if (!gate || gate.cleared || gate.pending > 0 || gate.wavesRemaining > 0 || remainingRequired(gate)) return false;
  gate.cleared = true; gate.clearCount++;
  clearHostileEffects(game, gate.id);
  onClear();
  game.options.onEncounterClear?.({ encounterId: gate.id });
  return true;
}
