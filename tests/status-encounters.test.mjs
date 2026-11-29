import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaGame } from '../game.js';
import { CREATURE_TUNING as T, attackOwnership, applyStatus, updateStatuses, updateHazards, castCreatureProjectile, poisonGroundContact, createPoisonPuddle } from '../status-effects.js';
import { resolveCombat } from '../combat.js';
import { clearGate, remainingRequired, recordDefeat } from '../encounters.js';
import { activateBridgeCombat, advanceBridge } from '../bridge.js';
import { claimNestRune, advanceNest, completeNestWave } from '../nest.js';
import { updateSpider } from '../spider.js';
import { updateBat } from '../bat.js';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
function fixture(run, mode = 'spider', options = {}) {
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, options);
  game.setSound(false); if (mode === 'bridge') claimNestRune(game.progress, game.progressStorage);
  game.selectEncounter(mode); game.start();
  try { run(game); } finally { game.destroy(); }
}
function advance(game, seconds) { for (let n = 0; n < Math.round(seconds * 120); n++) game.update(1 / 120); }
function projectile(game, kind = 'web', actor = game.spiders[0]) {
  actor.castX = game.player.x; actor.castY = game.player.y - 60;
  castCreatureProjectile(game, actor, kind); return game.projectiles.at(-1);
}
function hitStatus(game, shot) { return game.hit(game.player, 0, -1, shot.kind, shot); }

test('web is a single refreshable 40% slow, leaves actions usable and grants resistance on expiry', () => fixture(game => {
  const shot = projectile(game), p = game.player; p.vx = 100;
  assert.equal(hitStatus(game, shot).outcome, 'hit'); assert.equal(p.hp, 100); assert.equal(p.vx, 60);
  updateStatuses(game, 1.2); applyStatus(game, 'web', shot);
  assert.equal(p.vx, 60); assert.equal(game.statuses.web.remaining, 2);
  game.move(1, true); advance(game, .3); assert.ok(p.vx > 215 && p.vx < 232);
  assert.equal(game.jump(), true); assert.equal(game.attack('cross'), true);
  updateStatuses(game, game.statuses.web.remaining); assert.equal(game.statuses.web, null); assert.ok(game.statuses.webResistance > .9);
  assert.equal(applyStatus(game, 'web', shot), false);
  updateStatuses(game, 1); assert.equal(applyStatus(game, 'web', shot), true);
}));

test('only a successful Flash Step breaks web and preserves existing cooldown/cost rules', () => fixture(game => {
  const shot = projectile(game); applyStatus(game, 'web', shot);
  game.cooldowns.dash = 1; assert.equal(game.dash(), false); assert.ok(game.statuses.web);
  game.cooldowns.dash = 0; const energy = game.energy;
  assert.equal(game.dash(), true); assert.equal(game.energy, energy); assert.equal(game.cooldowns.dash, 1.45);
  assert.equal(game.statuses.web, null); assert.equal(game.statuses.webResistance, 1);
}));

for (const kind of ['web', 'poison']) {
  test(`${kind} respects frontal block, parry, back hits and invulnerability`, () => fixture(game => {
    const shot = projectile(game, kind), p = game.player;
    p.guarding = true; p.dir = 1; p.guardTime = 1;
    assert.equal(hitStatus(game, shot).outcome, 'blocked'); assert.equal(game.statuses[kind], null); assert.equal(p.hp, 100);
    p.guardTime = 0; assert.equal(hitStatus(game, shot).outcome, 'parried'); assert.equal(game.statuses[kind], null);
    p.guarding = false; p.invincible = .2;
    assert.equal(hitStatus(game, shot).outcome, 'evaded'); assert.equal(game.statuses[kind], null);
    p.invincible = 0; p.guarding = true; p.dir = -1; p.guardTime = 1;
    assert.equal(hitStatus(game, shot).outcome, 'hit'); assert.ok(game.statuses[kind]);
  }));
  test(`${kind} projectile cancels through the existing power resolver without applying status`, () => fixture(game => {
    const shot = projectile(game, kind);
    Object.assign(shot, { x: 1400, previousX: 1400, y: 600, previousY: 600, vx: 0, vy: 0 });
    game.projectiles.push({ owner: 'player', x: 1400, previousX: 1400, y: 600, previousY: 600, radius: 25, strength: 1, damage: 13, life: 1, projectile: true });
    resolveCombat(game); assert.equal(shot.cancelled, true); assert.equal(game.statuses[kind], null); assert.equal(game.clashCounts.cancel, 1);
  }));
}

test('overlapping poison applications refresh duration without extra ticks or immediate contact damage', () => fixture(game => {
  const shot = projectile(game, 'poison');
  applyStatus(game, 'poison', shot); updateStatuses(game, .75);
  for (let n = 0; n < 20; n++) applyStatus(game, 'poison', shot);
  assert.equal(game.player.hp, 100); assert.equal(game.statuses.poison.remaining, 3);
  updateStatuses(game, .25); assert.equal(game.player.hp, 98);
  updateStatuses(game, 2.75); assert.equal(game.player.hp, 94); assert.equal(game.statuses.poison, null);
}));

test('poison ticks are frame independent and respect invulnerability without accumulating blocked ticks', () => {
  const results = [];
  for (const dt of [.008333333333333333, .1, .5, 3]) fixture(game => {
    applyStatus(game, 'poison', projectile(game, 'poison'));
    for (let n = 0; n < Math.round(3 / dt); n++) updateStatuses(game, dt);
    results.push(game.player.hp);
  });
  assert.deepEqual(results, [94,94,94,94]);
  fixture(game => {
    applyStatus(game, 'poison', projectile(game, 'poison')); game.player.invincible = 1;
    updateStatuses(game, 1); assert.equal(game.player.hp, 100);
    game.player.invincible = 0; updateStatuses(game, 2); assert.equal(game.player.hp, 96);
  });
});

test('arcing ground impact creates a short puddle, guard does not protect ground contact, and clashes prevent puddles', () => fixture(game => {
  const shot = projectile(game, 'poison');
  Object.assign(shot, { previousX: 1200, x: 1200, previousY: 650, y: 670, vy: 200 });
  resolveCombat(game); assert.equal(game.hazards.length, 1); assert.equal(shot.cancelled, true);
  assert.equal(game.hazards[0].life, 2.5);
  game.player.x = 1200; game.player.guarding = true; updateHazards(game, .5); assert.ok(game.statuses.poison); assert.equal(game.player.hp, 100);
  updateHazards(game, 2); assert.equal(game.hazards.length, 0);
  game.statuses.poison = null;
  const canceled = projectile(game, 'poison');
  Object.assign(canceled, { previousX: 1300, x: 1300, previousY: 650, y: 670 });
  game.projectiles.push({ owner: 'player', x: 1300, previousX: 1300, y: 650, previousY: 650, radius: 30, strength: 1, damage: 1, life: 1, projectile: true });
  resolveCombat(game); assert.equal(game.hazards.length, 0);
}));

test('launched ownership survives source death and pruning while pending casts are canceled', () => fixture(game => {
  const actor = game.spiders[0]; game.spawnSpider('chaser', 2300);
  const shot = projectile(game, 'poison', actor), originalId = actor.id;
  game.hit(actor, 1000, 1, 'slash', { owner: 'player' });
  assert.ok(shot.life > 0 && !shot.cancelled);
  game.spiders = game.spiders.filter(a => a !== actor);
  const ground = { x: 1100, y: 660, platform: game.platforms[0] };
  createPoisonPuddle(game, shot, ground);
  assert.equal(game.hazards[0].origin.id, originalId); assert.equal(game.hazards[0].encounterId, game.gate.id);
  updateHazards(game, .1); assert.equal(game.statuses.poison.origin.id, originalId);
  actor.state = 'web-windup'; actor.stateTime = 1; const count = game.projectiles.length;
  updateSpider(game, actor, .1); assert.equal(game.projectiles.length, count);
}));

test('pause freezes statuses, hazards, and casts; restart/death/clear remove hostile effects', () => fixture(game => {
  const shot = projectile(game, 'poison'); applyStatus(game, 'poison', shot); applyStatus(game, 'web', shot);
  createPoisonPuddle(game, shot, { x: 1100, y: 660, platform: game.platforms[0] });
  game.pause(); const before = JSON.stringify([game.statuses, game.hazards]); advance(game, 2);
  assert.equal(JSON.stringify([game.statuses, game.hazards]), before);
  game.resume(); game.finish('enemy'); assert.equal(game.hazards.length, 0); assert.equal(game.statuses.poison, null); assert.equal(game.statuses.web, null);
  game.restart(); assert.equal(game.projectiles.length, 0); assert.equal(game.hazards.length, 0);
  applyStatus(game, 'poison', projectile(game, 'poison'));
  game.hit(game.spiders[0], 1000, 1, 'slash', { owner: 'player' }); advance(game, .01);
  assert.equal(game.mode, 'ended'); assert.equal(game.statuses.poison, null);
}));

test('spider and bat ranged casts have harmless .45-second windups and separate cooldowns', () => fixture(game => {
  const actor = game.spiders[0]; Object.assign(actor, { x: 1450, cooldown: 0, webCooldown: 0 });
  updateSpider(game, actor, .01); assert.equal(actor.state, 'web-windup');
  updateSpider(game, actor, .43); assert.equal(game.projectiles.length, 0);
  updateSpider(game, actor, .03); assert.equal(game.projectiles[0].statusEffect, 'web'); assert.equal(actor.webCooldown, T.webCooldown);
  const bat = game.spawnBat(1400, 520); bat.cooldown = 0; bat.poisonCooldown = 0;
  updateBat(game, bat, .01); assert.equal(bat.state, 'spit-windup');
  updateBat(game, bat, .46); assert.equal(game.projectiles.at(-1).gravity, T.poisonGravity); assert.equal(bat.poisonCooldown, T.poisonCooldown);
}));

