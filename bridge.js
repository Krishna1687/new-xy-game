import {currentRunSource,runStamp} from './attempt-state.js';
import { BRIDGE_GROUPS, LEVEL_ROSTER, spawnRosterEntry, updatePortal, portalReady } from './level-roster.js';
import { saveProgress } from './nest.js';
export const BRIDGE_WIDTH = 4800;
export const BRIDGE_HEIGHT = 1150;
export const BRIDGE_CHECKPOINT = Object.freeze({ x: 360, y: 720 });
export function createBridgePlatforms() {
  return [
    { x: 80, y: 720, w: 640, art: 4, solid: true },
    { x: 850, y: 690, w: 400, art: 2, solid: true },
    { x: 1390, y: 640, w: 480, art: 4, solid: true },
    { x: 2020, y: 690, w: 520, art: 5, solid: true },
    { x: 2700, y: 620, w: 460, art: 3, solid: true },
    { x: 3330, y: 660, w: 500, art: 4, solid: true },
    { x: 3980, y: 700, w: 700, art: 5, solid: true },
    { x: 1100, y: 490, w: 300, art: 0 },
    { x: 1540, y: 390, w: 380, art: 1 },
    { x: 2050, y: 420, w: 350, art: 6 },
    { x: 2500, y: 490, w: 320, art: 7 },
  ];
}
const groups = BRIDGE_GROUPS;
export function createBridge() { return { triggered: [], clearedGroups: [], pending: [], cleared: false, rewardEarned: false }; }
export function claimBridgeReward(game) {
  if (game.progress.rewards.includes('skybridge-cache')) return false;
  game.progress.rewards.push('skybridge-cache');
  game.energy = Math.min(100, game.energy + 40);
  saveProgress(game.progress, game.progressStorage);
  game.options.onNotice?.('SKYBRIDGE CACHE · +40 ENERGY · COLLECTED');
  return true;
}
export function activateBridgeCombat(game, x) {
  const bridge = game.bridge;
  if (!bridge || game.mode !== 'playing') return;
  for (let index = 0; index < groups.length; index++) {
    if (bridge.triggered.includes(index) || x < groups[index].trigger) continue;
    bridge.triggered.push(index);
    bridge.pending.push(...LEVEL_ROSTER.filter(entry => entry.area === 'bridge' && entry.group === index && !game.progress.defeatedEnemies.includes(entry.id)).map(entry => ({ ...entry,...runStamp(game) })));
  }
}
export function advanceBridge(game, dt) {
  const bridge = game.bridge;
  if (!bridge || bridge.cleared || game.mode !== 'playing') return;
  activateBridgeCombat(game, game.player.x);
  for (const entry of LEVEL_ROSTER.filter(entry => entry.area === 'bridge' && bridge.triggered.includes(entry.group))) {
    if (!game.progress.defeatedEnemies.includes(entry.id) && !game.spiders.some(actor => actor.id === entry.id) && !bridge.pending.some(spawn => spawn.id === entry.id)) bridge.pending.push({ ...entry, delay: 0,...runStamp(game) });
  }
  for (const spawn of bridge.pending) {
    spawn.delay = Math.max(0, spawn.delay - dt);
    // Keep nearby fights readable while allowing skipped creatures elsewhere.
    if (spawn.delay > 0 || Math.abs(spawn.x - game.player.x) > 950 || game.enemyActors().filter(a => Math.abs(a.x - game.player.x) < 850).length >= 4) continue;
    spawnRosterEntry(game, spawn);
    spawn.done = true;
  }
  bridge.pending = bridge.pending.filter(spawn => !spawn.done);
  for (let index = 0; index < groups.length; index++) {
    if (LEVEL_ROSTER.filter(entry => entry.area === 'bridge' && entry.group === index).every(entry => game.progress.defeatedEnemies.includes(entry.id))) {
      if (!bridge.clearedGroups.includes(index)) bridge.clearedGroups.push(index);
      const flag = 'skybridge-combat-' + (index + 1);
      if (!game.progress.clearedEncounters.includes(flag)) { game.progress.clearedEncounters.push(flag); saveProgress(game.progress, game.progressStorage); }
    }
  }
  updatePortal(game);
  game.spiders = game.spiders.filter(actor => actor.hp > 0 || actor.stateTime < 3);
  if (Math.abs(game.player.x - 1740) < 75 && Math.abs(game.player.y - 390) < 65) bridge.rewardEarned = claimBridgeReward(game) || bridge.rewardEarned;
  // Only the complete Sky Ruins roster unlocks the final portal.
  if (portalReady(game) && game.player.x > 4460 && game.player.grounded && game.player.y === 700) {
    bridge.cleared = true; bridge.pending = [];
    if (!game.progress.clearedEncounters.includes('broken-skybridge')) game.progress.clearedEncounters.push('broken-skybridge');
    saveProgress(game.progress, game.progressStorage);
    game.transitionArea('shrine');
  }
}
export function drawBridgeObjectives(c, game) {
  c.save(); c.textAlign = 'center'; c.font = '700 16px Arial';
  c.fillStyle = '#e1e9ff'; c.fillText('BROKEN SKYBRIDGE', 365, 575);
  c.font = '700 12px Arial'; c.fillText('CHECKPOINT · CROSS THE RUINS →', 365, 598);
  c.fillStyle = '#d4b5ff'; c.fillText('OPTIONAL UPPER ROUTE ↗', 1135, 605);
  if (!game.progress.rewards.includes('skybridge-cache')) {
    const y = 330 + Math.sin(game.clock * 3) * 6;
    c.fillStyle = '#ffe5a1'; c.beginPath(); c.moveTo(1740, y - 18); c.lineTo(1754, y); c.lineTo(1740, y + 18); c.lineTo(1726, y); c.closePath(); c.fill();
    c.fillText('SKY CACHE · +40 ENERGY', 1740, 290);
  }
  c.strokeStyle = portalReady(game) ? '#b4ffa0' : '#77818d'; c.lineWidth = 8; c.beginPath(); c.ellipse(4510, 610, 55, 90, 0, Math.PI, Math.PI * 2); c.stroke();
  c.fillStyle = portalReady(game) ? '#d4ffcb' : '#b6c1d0'; c.fillText(portalReady(game) ? 'PORTAL ACTIVE · FORGOTTEN SHRINE →' : 'DORMANT PORTAL', 4480, 490);
  c.font = '11px Arial'; c.fillText(portalReady(game) ? 'ENTER FORGOTTEN SHRINE' : 'DEFEAT ALL ENEMIES TO ACTIVATE THE PORTAL', 4480, 510);
  c.fillText('← SPIDER NEST · RETURN FREELY', 365, 625);
  c.restore();
}
