import {runStamp} from './attempt-state.js';
import {expandAttemptSave,attachAttempts,packAttemptSave} from './attempt-state.js';
import { migrateCanopy } from './canopy.js';
import { migrateSanctuary } from './golem.js';
import { migrateShrine } from './shrine.js';
import { clearGate, remainingRequired } from './encounters.js';
import { PLAYER_SPAWN } from './world.js';

import { NEST_WAVES, LEVEL_ROSTER, migrateLevelProgress, spawnRosterEntry } from './level-roster.js';
export { NEST_WAVES } from './level-roster.js';
const PROGRESS_KEY = 'alphabet-war-progress-v1';
const uniqueStrings = value => Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : [];

export function loadProgress(storage) {
  try {
    const raw=JSON.parse(storage?.getItem(PROGRESS_KEY)||'{}');
    const saved=expandAttemptSave(raw);
    const progress=migrateCanopy(migrateSanctuary(migrateShrine(migrateLevelProgress({ ...saved,moonlitComplete:typeof saved.moonlitComplete==='boolean'?saved.moonlitComplete:uniqueStrings(saved.clearedEncounters).includes('moonlit-hunt'),version: 2, portalRunes: uniqueStrings(saved.portalRunes), clearedEncounters: uniqueStrings(saved.clearedEncounters), rewards: uniqueStrings(saved.rewards), checkpoint: ['nest-entrance','bridge-entrance','shrine-entrance','sanctuary-entrance','canopy-entrance','canopy-boss','moonlit-entrance'].includes(saved.checkpoint) ? saved.checkpoint : null }, saved), saved),saved),saved);
    return attachAttempts(progress,raw);
  } catch {
    return attachAttempts(migrateCanopy(migrateSanctuary(migrateShrine(migrateLevelProgress({ moonlitComplete:false,version: 2, portalRunes: [], clearedEncounters: [], rewards: [], checkpoint: null })))));
  }
}

export function saveProgress(progress,storage,options={}){
  try{
    const existing=JSON.parse(storage?.getItem(PROGRESS_KEY)||'{}');
    const expected=options.expectedEpoch??progress.saveEpoch??0;
    if(existing.attemptSchema===1&&existing.saveEpoch!==expected)return false;
    storage?.setItem(PROGRESS_KEY,JSON.stringify(packAttemptSave(progress)));return true;
  }catch{return false;}
}

export function claimNestRune(progress, storage) {
  const earned = !progress.portalRunes.includes('ember');
  if (earned) progress.portalRunes.push('ember');
  for (const entry of LEVEL_ROSTER.filter(entry => entry.area === 'nest')) if (!progress.defeatedEnemies.includes(entry.id)) progress.defeatedEnemies.push(entry.id);
  if (!progress.clearedEncounters.includes('spider-nest')) progress.clearedEncounters.push('spider-nest');
  saveProgress(progress, storage);
  return earned;
}

function queueWave(index, progress) {
  return LEVEL_ROSTER.filter(entry => entry.area === 'nest' && entry.group === index && !progress.defeatedEnemies.includes(entry.id)).map(entry => ({ ...entry }));
}
export function createNest(progress) {
  const first = NEST_WAVES.findIndex((_, index) => queueWave(index, progress).length);
  const waveIndex = first < 0 ? NEST_WAVES.length - 1 : first;
  return { waveIndex, pending: queueWave(waveIndex, progress), cleared: first < 0 && progress.clearedEncounters.includes('spider-nest'), rewardEarned: false, checkpoint: { ...PLAYER_SPAWN, hp: 100, energy: 40 } };
}

export function advanceNest(game, dt) {
  const nest = game.nest;
  if (!nest || nest.cleared || game.mode !== 'playing') return;
  for (const entry of queueWave(nest.waveIndex, game.progress)) {
    if (!game.spiders.some(actor => actor.id === entry.id) && !nest.pending.some(spawn => spawn.id === entry.id)) nest.pending.push({ ...entry, delay: 0,...runStamp(game) });
  }
  let living = game.enemyActors().filter(actor => actor.encounterId === game.gate.id).length;
  const spawned = new Set();
  for (const spawn of nest.pending) {
    spawn.delay = Math.max(0, spawn.delay - dt);
    if (spawn.delay > 0 || living >= 3) continue;
    spawnRosterEntry(game, spawn);
    living++;
    spawned.add(spawn);
  }
  nest.pending = nest.pending.filter(spawn => !spawned.has(spawn));
  game.gate.pending = nest.pending.length;
  game.gate.wavesRemaining = NEST_WAVES.length - nest.waveIndex - 1;
  game.spiders = game.spiders.filter(actor => actor.hp > 0 || actor.stateTime < 3);
}

export function completeNestWave(game) {
  const nest = game.nest;
  if (!nest || nest.cleared || game.mode !== 'playing' || nest.pending.length || remainingRequired(game.gate)) return;
  if (nest.waveIndex + 1 < NEST_WAVES.length) {
    nest.waveIndex++;
    nest.pending = queueWave(nest.waveIndex, game.progress).map(e=>({...e,...runStamp(game)}));
    game.gate.pending = nest.pending.length; game.gate.wavesRemaining = NEST_WAVES.length - nest.waveIndex - 1;
    game.options.onNotice?.(`SPIDER NEST · WAVE ${nest.waveIndex + 1}`);
    return;
  }
  game.gate.pending = 0; game.gate.wavesRemaining = 0;
  clearGate(game, () => {
    nest.cleared = true; nest.rewardEarned = claimNestRune(game.progress, game.progressStorage);
    game.finish('player');
  });
}

export function drawPendingSpawns(context, nest) {
  if (!nest || nest.cleared) return;
  context.save();
  context.strokeStyle = '#ffb66d'; context.fillStyle = '#ffcb96';
  context.lineWidth = 2; context.textAlign = 'center'; context.font = '700 11px Arial';
  for (const spawn of nest.pending) {
    if (spawn.delay > 1.2) continue;
    context.beginPath(); context.ellipse(spawn.x, spawn.y, 48, 12, 0, 0, Math.PI * 2); context.stroke();
    context.fillText(`INCOMING ${spawn.role.toUpperCase()}`, spawn.x, spawn.y - 24);
  }
  context.restore();
}
