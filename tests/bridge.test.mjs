import { LEVEL_ROSTER, updatePortal } from '../level-roster.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArenaGame } from '../game.js';
import { createBat, updateBat, batCommitted } from '../bat.js';
import { advanceBridge, claimBridgeReward, createBridgePlatforms, BRIDGE_CHECKPOINT } from '../bridge.js';
import { claimNestRune, loadProgress } from '../nest.js';
import { resolveCombat } from '../combat.js';
import { platformFrames, batFrames } from '../sky-sprites.js';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
function fixture(run, options = {}) {
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, options);
  game.setSound(false); claimNestRune(game.progress, game.progressStorage);
  game.selectEncounter('bridge'); game.start();
  try { run(game); } finally { game.destroy(); }
}
function advance(game, seconds) { for (let step = 0; step < Math.round(seconds * 120); step++) game.update(1 / 120); }

test('bridge is freely accessible, preserves rune and saves an entrance checkpoint', () => {
  const storage = { value: null, getItem() { return this.value; }, setItem(_, value) { this.value = value; } };
  fixture(game => {
    assert.deepEqual(game.progress.portalRunes, ['ember']);
    assert.equal(game.progress.checkpoint, 'bridge-entrance');
    assert.equal(loadProgress(storage).checkpoint, 'bridge-entrance');
    assert.equal(game.player.x, BRIDGE_CHECKPOINT.x);
    game.selectEncounter('duel'); game.progress.clearedEncounters = [];
    assert.equal(game.selectEncounter('bridge'), true); assert.equal(game.encounter, 'bridge');
  }, { progressStorage: storage });
});

for (const transformed of [false, true]) {
  test(`every main and upper-route jump lands using real physics (${transformed ? 'Overdrive' : 'normal'})`, () => fixture(game => {
    const platforms = createBridgePlatforms();
    const edges = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[1,7],[7,8],[8,9],[9,10],[10,4]];
    for (const [fromIndex, toIndex] of edges) {
      game.restart(); game.bridge.triggered = [0,1,2];
      if (transformed) { game.energy = 100; game.transform(); }
      const from = platforms[fromIndex], to = platforms[toIndex], direction = Math.sign(to.x + to.w / 2 - from.x - from.w / 2);
      const p = game.player;
      Object.assign(p, { x: direction > 0 ? Math.min(from.x + from.w - 60, to.x - 55) : from.x + 65, y: from.y, grounded: true, vx: direction * 385, vy: 0 });
      game.move(direction, true); game.jump();
      let landed = false;
      for (let step = 0; step < 210; step++) {
        if (step === 30 && from.y - to.y > 120) game.jump();
        // Brake well inside the landing zone; no Flash Step is required.
        if ((p.x - (to.x + to.w / 2)) * direction >= -35) game.move(direction, false);
        game.update(1 / 120);
        if (p.grounded && Math.abs(p.y - to.y) < 1 && p.x > to.x + 15 && p.x < to.x + to.w - 15) { landed = true; break; }
      }
      assert.ok(landed, `route ${fromIndex}→${toIndex}: x=${p.x.toFixed(1)} y=${p.y.toFixed(1)}`);
      assert.equal(p.hp, 100);
    }
  }));
}

test('upper route supports drop-through while main stone islands remain solid', () => fixture(game => {
  Object.assign(game.player, { x: 1250, y: 490, grounded: true });
  assert.equal(game.dropThrough(), true); advance(game, .15); assert.ok(game.player.y > 490);
  Object.assign(game.player, { x: 1100, y: 690, grounded: true });
  assert.equal(game.dropThrough(), false);
}));

test('fall recovery and death retry clear actors, attacks and schedules while preserving rewards', () => fixture(game => {
  claimBridgeReward(game); game.spawnBat(800, 500);
  game.attackVolumes.push({ owner: 'enemy', life: 1 }); game.bridge.pending.push({ kind: 'bat', x: 1200, y: 500, delay: 3 });
  Object.assign(game.player, { x: 800, y: 1400, hp: 80 });
  game.update(1 / 120);
  assert.equal(game.player.x, 360); assert.equal(game.player.y, 720); assert.equal(game.player.hp, 68);
  assert.equal(game.spiders.length, 0); assert.equal(game.attackVolumes.length, 0); assert.equal(game.bridge.pending.length, 0);
  assert.ok(game.progress.rewards.includes('skybridge-cache')); assert.deepEqual(game.progress.portalRunes, ['ember']);
  game.finish('enemy'); game.restart();
  assert.equal(game.player.hp, 100); assert.equal(game.player.x, 360); assert.equal(game.encounter, 'bridge');
  assert.equal(game.spiders.length, 0); assert.equal(game.overdriveRemaining, 0);
}));

test('optional cache persists once across retry and reload without adding a portal rune', () => {
  const storage = { value: null, getItem() { return this.value; }, setItem(_, value) { this.value = value; } };
  fixture(game => {
    game.energy = 20; assert.equal(claimBridgeReward(game), true); assert.equal(game.energy, 60);
    game.restart(); game.energy = 20;
    assert.equal(claimBridgeReward(game), false); assert.equal(game.energy, 20);
    assert.equal(loadProgress(storage).rewards.length, 1);
    assert.deepEqual(game.progress.portalRunes, ['ember']);
  }, { progressStorage: storage });
});

test('main exit ignores unrelated optional survivors after all required skirmishes clear', () => fixture(game => {
  game.bridge.triggered = [0,1,2]; game.bridge.clearedGroups = [0,1,2];
  game.progress.defeatedEnemies = LEVEL_ROSTER.map(entry => entry.id); updatePortal(game);
  game.spawnBat(800, 350, false); game.bridge.pending.push({ kind: 'bat', x: 1000, y: 300, delay: 10 });
  Object.assign(game.player, { x: 4500, y: 700, grounded: true }); advanceBridge(game, .01);
  assert.equal(game.mode, 'playing'); assert.equal(game.encounter, 'shrine'); assert.ok(game.shrine);
  assert.ok(game.progress.clearedEncounters.includes('broken-skybridge')); assert.equal(game.progress.rewards.length, 0);
}));

test('bridge camera follows X-Man, ignores distant creatures and restores duel framing', () => fixture(game => {
  const before = game.camera.targetFor(game.player, []);
  const after = game.camera.targetFor(game.player, [createBat('far', 4700, 200)]);
  assert.deepEqual(before, after); assert.equal(game.camera.worldWidth, 4800);
  game.selectEncounter('duel'); assert.equal(game.camera.followPlayer, false); assert.equal(game.camera.worldWidth, 3200);
}));

test('bat windup is harmless, committed dive locks direction, damages once and recovers', () => fixture(game => {
  const bat = game.spawnBat(game.player.x + 150, game.player.y - 135); bat.cooldown = 0;
  advance(game, .1); assert.equal(bat.state, 'windup'); assert.equal(game.player.hp, 100);
  advance(game, .4); assert.equal(game.player.hp, 100);
  advance(game, .13); assert.equal(bat.state, 'dive');
  const locked = { vx: bat.vx, vy: bat.vy };
  const originalPlayerX = game.player.x;
  game.player.x += 300; updateBat(game, bat, .01);
  assert.equal(bat.vx, locked.vx); assert.equal(bat.vy, locked.vy);
  game.player.x = originalPlayerX;
  advance(game, .32); assert.equal(game.player.hp, 88);
  game.player.invincible = 0; advance(game, .3); assert.equal(game.player.hp, 88);
  assert.equal(bat.state, 'recover');
}));

test('bat death cancels its source, and guard/parry/Flash Step use the real bat position', () => fixture(game => {
  const bat = game.spawnBat(game.player.x + 150, game.player.y - 135); bat.cooldown = 0;
  advance(game, .72); const volume = game.attackVolumes.find(a => a.sourceId === bat.id); assert.ok(volume);
  const p = game.player; p.dir = 1; p.guarding = true; p.guardTime = 1; p.invincible = 0;
  assert.equal(game.hit(p, 12, -1, 'bat-swoop', volume).outcome, 'blocked');
  p.invincible = 0; p.guardTime = 0;
  assert.equal(game.hit(p, 12, -1, 'bat-swoop', volume).outcome, 'parried');
  p.invincible = 0; p.guarding = false; game.dash();
  assert.equal(game.hit(p, 12, -1, 'bat-swoop', volume).outcome, 'evaded');
  game.hit(bat, 1000, 1, 'slash', { owner: 'player' });
  assert.equal(bat.state, 'defeated'); assert.equal(volume.cancelled, true); assert.equal(game.mode, 'playing');
}));

test('mixed bat/spider laser and area hits remain per-target without friendly fire', () => fixture(game => {
  const bat = game.spawnBat(500, 650), spider = game.spawnSpider('chaser', 540, 720);
  game.attack('laser'); game.laser.phase = 'firing'; resolveCombat(game);
  assert.equal(bat.hp, 9); assert.equal(spider.hp, 26);
  bat.invincible = 0; spider.invincible = 0; resolveCombat(game);
  assert.equal(bat.hp, 9); assert.equal(spider.hp, 26);
}));

test('staged arrivals cap nearby actors at four and committed attacks at one', () => fixture(game => {
  game.bridge.triggered = [0,1,2]; game.bridge.clearedGroups = [0,1];
  Object.assign(game.player, { x: 2800, y: 620 });
  for (const entry of LEVEL_ROSTER.filter(entry => entry.area === 'bridge')) game.bridge.pending.push({ ...entry, kind: 'bat', x: 2870, y: 500, delay: 0 });
  advanceBridge(game, .01);
  assert.equal(game.enemyActors().filter(a => Math.abs(a.x - game.player.x) < 1000).length, 4);
  for (const actor of game.spiders) actor.cooldown = 0;
  advance(game, .1);
  assert.equal(game.spiders.filter(batCommitted).length, 1);
  game.pause(); const before = JSON.stringify(game.bridge); advance(game, 2); assert.equal(JSON.stringify(game.bridge), before);
}));

test('imported rectangles stay in bounds and runtime uses no zombie poses', async () => {
  for (const f of platformFrames) { assert.ok(f.x + f.w <= 1086 && f.y + f.h <= 1448); assert.ok(f.left + f.surface <= f.w); }
  for (const f of batFrames) assert.ok(f.y + f.h <= 443 && f.x + f.w <= 1774);
  for (const [name, width, height] of [['sky-ruins-background',2172,724],['sky-ruins-platforms',1086,1448],['bat-zombie-sheet',1774,887]]) {
    const png = await readFile(new URL(`../assets/${name}.png`, import.meta.url));
    assert.equal(png.readUInt32BE(16), width); assert.equal(png.readUInt32BE(20), height);
    if (name !== 'sky-ruins-background') assert.equal(png[25], 6);
  }
});
