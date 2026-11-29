import { LEVEL_ROSTER } from '../level-roster.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaGame } from '../game.js';
import { createSpider, platformRoute } from '../spider.js';
import { spiderAtlas, spiderFrame, spiderFrames } from '../spider-sprites.js';
import { resolveCombat } from '../combat.js';
import { advanceNest, completeNestWave, claimNestRune, loadProgress } from '../nest.js';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

function fixture(run, encounter = 'spider', options = {}) {
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, options);
  game.setSound(false); game.selectEncounter(encounter); game.start();
  try { run(game); } finally { game.destroy(); }
}
function advance(game, seconds) { for (let n = 0; n < Math.round(seconds * 120); n++) game.update(1 / 120); }

test('single spider detects and chases, telegraphs a bite, contacts once and recovers', () => fixture(game => {
  const spider = game.spiders[0];
  const originalX = spider.x;
  advance(game, .5);
  assert.ok(spider.x < originalX && originalX - spider.x < 110, 'movement follows velocity without teleporting');
  spider.x = game.player.x + 70; spider.vx = 0; spider.cooldown = 0;
  advance(game, .1);
  assert.equal(spider.state, 'bite-windup');
  assert.equal(game.player.hp, 100);
  advance(game, .4); assert.equal(game.player.hp, 100);
  advance(game, .2); assert.equal(game.player.hp, 90);
  game.player.invincible = 0;
  advance(game, .1); assert.equal(game.player.hp, 90);
  assert.equal(spider.state, 'recover');
  assert.equal(game.enemy.hp, 100, 'Y-Man is inactive');
}));

test('leap has a harmless telegraph and takeoff, then a bounded ballistic contact window', () => fixture(game => {
  const spider = game.spiders[0];
  spider.role = 'leaper'; spider.x = game.player.x + 260; spider.cooldown = 0;
  advance(game, .1); assert.equal(spider.state, 'leap-windup');
  const x = spider.x;
  advance(game, .5); assert.ok(Math.abs(spider.x - x) < 2); assert.equal(game.player.hp, 100);
  advance(game, .4); assert.equal(spider.state, 'leap'); assert.ok(spider.y < 660);
  assert.ok(Math.abs(spider.x - x) < 150);
  advance(game, .7);
  assert.ok(['recover', 'idle'].includes(spider.state));
  assert.equal(game.player.hp, 86, 'the descending bite reaches the grounded target once');
  game.player.invincible = 0;
  advance(game, .3);
  assert.equal(game.player.hp, 86, 'recovery has no lingering contact damage');
}));

test('spider hurt/death cancels attack sources and killing one actor does not immediately end the encounter', () => fixture(game => {
  const spider = game.spiders[0];
  game.spiders.push(createSpider('survivor', 'chaser', 2300));
  spider.x = game.player.x + 70; spider.cooldown = 0;
  advance(game, .62);
  const attack = game.attackVolumes.find(attack => attack.sourceId === spider.id);
  assert.ok(attack);
  game.hit(spider, 100, 1, 'slash', { owner: 'player' });
  assert.equal(spider.hp, 0); assert.equal(attack.cancelled, true);
  assert.equal(game.mode, 'playing');
  const hp = game.player.hp;
  advance(game, .4); assert.equal(game.player.hp, hp);
  assert.equal(spiderFrame(spider), 11);
}));

test('guard uses the actual spider side, with parry and Flash Step invulnerability', () => fixture(game => {
  const spider = game.spiders[0], player = game.player;
  const attack = { owner: 'enemy', source: spider, sourceId: spider.id };
  player.dir = 1; player.guarding = true; player.guardTime = 1;
  spider.x = player.x + 60;
  assert.equal(game.hit(player, 10, -1, 'spider-bite', attack).outcome, 'blocked');
  player.invincible = 0; player.guardTime = 0;
  assert.equal(game.hit(player, 10, -1, 'spider-bite', attack).outcome, 'parried');
  player.invincible = 0; spider.x = player.x - 60;
  assert.equal(game.hit(player, 10, 1, 'spider-bite', attack).outcome, 'hit');
  player.invincible = 0; game.dash();
  assert.equal(game.hit(player, 10, 1, 'spider-bite', attack).outcome, 'evaded');
}));

test('area melee uses per-target tracking while a projectile is consumed by its first target', () => fixture(game => {
  const first = game.spiders[0]; first.x = game.player.x + 55;
  first.previousX = first.x;
  const second = game.spawnSpider('flanker', game.player.x + 85);
  game.attack('slash'); resolveCombat(game);
  assert.equal(first.hp, 38); assert.equal(second.hp, 38);
  first.invincible = 0; second.invincible = 0; resolveCombat(game);
  assert.equal(first.hp, 38); assert.equal(second.hp, 38);
  game.attackVolumes = []; first.invincible = 0; second.invincible = 0;
  game.projectiles.push({ owner: 'player', kind: 'cross', x: first.x, previousX: first.x - 100, y: 620, previousY: 620, vx: 950, vy: 0, radius: 26, damage: 13, strength: 1, life: 2, projectile: true });
  resolveCombat(game);
  assert.equal(first.hp, 25); assert.equal(second.hp, 38);
}));

test('spiders traverse raised platforms through jumps and return no route for unreachable islands', () => fixture(game => {
  const spider = game.spiders[0];
  Object.assign(game.player, { x: 1300, y: 330, grounded: true });
  Object.assign(spider, { x: 850, y: 510, grounded: true, cooldown: 10 });
  advance(game, 3);
  assert.ok(spider.y <= 510, `spider reached y=${spider.y}`);
  assert.ok(spider.x > 1100, `spider reached x=${spider.x}`);
  const a = { x: 0, y: 660, w: 100 }, b = { x: 2000, y: 10, w: 100 };
  assert.equal(platformRoute([a, b], a, b), null);
}));

test('sprite mapping retains the source geometry and correct left-facing registration', () => {
  assert.equal(spiderAtlas.width, 1448); assert.equal(spiderAtlas.height, 1086);
  assert.equal(spiderAtlas.naturalFacing, -1); assert.equal(spiderFrames.length, 12);
  const actor = createSpider('spider-test', 'chaser', 1100);
  assert.equal(spiderFrame(actor), 0);
  actor.state = 'bite-windup'; assert.equal(spiderFrame(actor), 5);
  actor.state = 'bite'; assert.equal(spiderFrame(actor), 8);
  actor.hp = 0; actor.stateTime = .4; assert.equal(spiderFrame(actor), 11);
  for (const f of spiderFrames) assert.ok(f.x + f.w <= spiderAtlas.width && f.y + f.h <= spiderAtlas.height);
});

test('the single Ember Spider can naturally choose its leap as well as its close bite', () => fixture(game => {
  game.spiders[0].cooldown = 0;
  advance(game, 1);
  assert.equal(game.spiders[0].state, 'leap-windup');
}));

test('piercing laser hits every creature once, while a later blocker preserves an earlier body hit', () => fixture(game => {
  const first = game.spiders[0]; first.x = first.previousX = 1250;
  const second = game.spawnSpider('chaser', 1400);
  const third = game.spawnSpider('leaper', 1550);
  game.attack('laser'); game.laser.phase = 'firing';
  resolveCombat(game);
  assert.deepEqual([first.hp, second.hp, third.hp], [26, 26, 26]);
  for (const actor of game.spiders) actor.invincible = 0;
  resolveCombat(game); assert.deepEqual([first.hp, second.hp, third.hp], [26, 26, 26]);
  game.cooldowns.laser = 0; game.laser = null;
  second.hp = 0;
  for (const actor of [first, third]) { actor.hp = 55; actor.invincible = 0; }
  game.attack('laser'); game.laser.phase = 'firing';
  game.projectiles.push({ owner: 'enemy', source: third, sourceId: third.id, x: 1400, y: game.laser.y, vx: 0, vy: 0, radius: 10, strength: 3, damage: 10, life: 2 });
  resolveCombat(game);
  assert.equal(first.hp, 26); assert.equal(third.hp, 55);
  assert.equal(game.laser, null); assert.equal(game.clashCounts.cancel, 1);
}));

for (const type of ['orbit', 'burst']) {
  test(`${type} damages multiple creatures with per-target consumption`, () => fixture(game => {
    game.spiders[0].x = game.spiders[0].previousX = 1155;
    game.spawnSpider('flanker', 1180); game.spawnSpider('leaper', 1210);
    game.energy = 100; game.attack(type);
    if (type === 'orbit') game.specials[0].phase = 'active';
    resolveCombat(game);
    const expected = 55 - (type === 'orbit' ? 26 : 38);
    assert.deepEqual(game.spiders.map(actor => actor.hp), [expected, expected, expected]);
    for (const actor of game.spiders) actor.invincible = 0;
    resolveCombat(game);
    assert.deepEqual(game.spiders.map(actor => actor.hp), [expected, expected, expected]);
  }));
}

test('transformed chain contact damages multiple creatures once and keeps the 25% bonus', () => fixture(game => {
  game.spiders[0].x = game.spiders[0].previousX = 1155;
  game.spawnSpider('flanker', 1180);
  game.energy = 100; game.transform(); game.attack('slash');
  advance(game, .05); assert.ok(game.spiders.every(actor => actor.hp === 55));
  advance(game, .05); assert.ok(game.spiders.every(actor => actor.hp === 33.75));
  for (const actor of game.spiders) actor.invincible = 0;
  advance(game, .08); assert.ok(game.spiders.every(actor => actor.hp === 33.75));
}));

test('same-faction creatures neither damage nor clash with each other', () => fixture(game => {
  const first = game.spiders[0], second = game.spawnSpider('flanker', 1600);
  game.attackVolumes.push({ owner: 'enemy', source: first, sourceId: first.id, x: 1600, y: 620, radius: 40, life: 1, damage: 10, strength: 1 });
  game.projectiles.push({ owner: 'enemy', source: second, sourceId: second.id, x: 1600, y: 620, vx: 0, vy: 0, radius: 20, life: 1, damage: 10, strength: 1 });
  resolveCombat(game);
  assert.equal(first.hp, 55); assert.equal(second.hp, 55); assert.equal(game.player.hp, 100);
  assert.equal(game.clashCounts.cancel, 0);
}));

test('nest waves require both dead creatures and an empty pending queue', () => fixture(game => {
  advance(game, .01);
  assert.equal(game.nest.waveIndex, 0); assert.equal(game.enemyActors().length, 1);
  game.hit(game.spiders[0], 1000, 1, 'slash', { owner: 'player' });
  assert.equal(game.mode, 'playing');
  completeNestWave(game);
  assert.equal(game.nest.waveIndex, 1); assert.equal(game.nest.pending.length, 2);
  advance(game, 1.2);
  assert.equal(game.enemyActors().length, 1); assert.equal(game.nest.pending.length, 1);
  game.hit(game.enemyActors()[0], 1000, 1, 'slash', { owner: 'player' });
  completeNestWave(game);
  assert.equal(game.nest.waveIndex, 1, 'a delayed spawn still belongs to this wave');
  advance(game, 1.1);
  assert.equal(game.enemyActors().length, 1);
  game.hit(game.enemyActors()[0], 1000, 1, 'slash', { owner: 'player' });
  completeNestWave(game);
  assert.equal(game.nest.waveIndex, 2); assert.equal(game.nest.pending.length, 3);
}, 'nest'));

test('nest caps living creatures at three and committed attacks at one', () => fixture(game => {
  game.nest.pending = LEVEL_ROSTER.filter(entry => entry.area === 'nest').slice(0,5).map(entry => ({ ...entry, role: 'chaser', x: 1170, delay: 0 }));
  advanceNest(game, .1);
  assert.equal(game.enemyActors().length, 3); assert.equal(game.nest.pending.length, 2);
  for (const actor of game.spiders) { actor.role = 'chaser'; actor.cooldown = 0; }
  advance(game, .1);
  assert.equal(game.spiders.filter(actor => actor.state.endsWith('windup')).length, 1);
}, 'nest'));

function clearNest(game) {
  for (let step = 0; step < 100 && game.mode === 'playing'; step++) {
    advanceNest(game, 1);
    for (const actor of game.enemyActors()) { actor.invincible = 0; game.hit(actor, 1000, 1, 'slash', { owner: 'player' }); }
    completeNestWave(game);
  }
}

test('final clear grants exactly one persisted portal rune, including retries and reloads', () => {
  const storage = { value: null, getItem() { return this.value; }, setItem(_, value) { this.value = value; } };
  fixture(game => {
    const results = []; game.options.onEnd = result => results.push(result);
    clearNest(game);
    assert.equal(game.mode, 'ended'); assert.equal(game.nest.cleared, true);
    assert.deepEqual(game.progress.portalRunes, ['ember']);
    assert.deepEqual(game.progress.clearedEncounters, ['spider-nest']);
    assert.equal(results.length, 1); assert.equal(results[0].rewardEarned, true);
    completeNestWave(game); assert.equal(results.length, 1);
    game.restart(); clearNest(game);
    assert.equal(results.length, 2); assert.equal(results[1].rewardEarned,false); assert.equal(game.enemyActors().length, 0); assert.deepEqual(game.progress.portalRunes, ['ember']);
  }, 'nest', { progressStorage: storage });
  fixture(game => { assert.deepEqual(game.progress.portalRunes, ['ember']); clearNest(game); assert.equal(game.nest.rewardEarned, false); }, 'nest', { progressStorage: storage });
});

test('retry restores the encounter-start checkpoint and clears actors, attacks, queued spawns and inputs', () => fixture(game => {
  advance(game, .01); const oldId = game.spiders[0].id, oldPending = game.nest.pending;
  game.player.x = 2500; game.player.hp = 7; game.energy = 99;
  game.keys.add('KeyJ'); game.input.pending.set('KeyI', 0); game.holdGuard(true);
  game.attackVolumes.push({ owner: 'enemy', sourceId: oldId, life: 1 });
  game.projectiles.push({ owner: 'enemy', life: 1 });
  game.restart();
  assert.equal(game.player.x, 1100); assert.equal(game.player.hp, 100); assert.equal(game.energy, 40);
  assert.equal(game.spiders.length, 0); assert.equal(game.attackVolumes.length, 0); assert.equal(game.projectiles.length, 0);
  assert.equal(game.nest.waveIndex, 0); assert.notEqual(game.nest.pending, oldPending);
  assert.equal(game.keys.size, 0); assert.equal(game.input.pending.size, 0); assert.equal(game.player.guarding, false);
  advance(game, .01); assert.equal(game.spiders.length, 1); assert.equal(game.spiders[0].id, oldId);
  advance(game, .01); assert.equal(game.spiders.length, 1);
  assert.equal(game.selectEncounter('duel'), true, 'unfinished fights can be left');
  game.finish('enemy'); game.selectEncounter('duel'); assert.equal(game.spiders.length, 0); assert.equal(game.nest, null); assert.equal(game.enemyActors()[0].id, 'y-man');
}, 'nest'));

test('pause freezes wave scheduling and AI; player defeat cancels pending spawns', () => fixture(game => {
  const delay = game.nest.pending[0].delay;
  game.pause(); advance(game, 3);
  assert.equal(game.nest.pending[0].delay, delay); assert.equal(game.spiders.length, 0);
  game.resume(); advance(game, .01); assert.equal(game.spiders.length, 1);
  game.finish('enemy'); advance(game, 5);
  assert.equal(game.nest.pending.length, 0); assert.equal(game.spiders.length, 1);
  assert.equal(game.progress.portalRunes.length, 0);
}, 'nest'));

test('malformed or unavailable storage keeps a usable idempotent progress object', () => {
  const storage = { getItem() { return '{broken'; }, setItem() { throw Error('unavailable'); } };
  const progress = loadProgress(storage);
  assert.equal(claimNestRune(progress, storage), true);
  assert.equal(claimNestRune(progress, storage), false);
  assert.deepEqual(progress.portalRunes, ['ember']);
});

test('uploaded transparent source is retained byte-for-byte with explicit RGBA dimensions', async () => {
  const source = await readFile(new URL('../assets/ember-spider.png', import.meta.url));
  assert.equal(createHash('sha256').update(source).digest('hex'), spiderAtlas.sourceSha256);
  assert.equal(source.readUInt32BE(16), 1448); assert.equal(source.readUInt32BE(20), 1086);
  assert.equal(source[25], 6, 'source uses an RGBA alpha channel');
});

test('creatures respect the main-floor edge when the target is over the void', () => fixture(game => {
  Object.assign(game.player, { x: 25, y: 660 });
  const spider = game.spiders[0]; Object.assign(spider, { x: 150, cooldown: 20 });
  // Isolate navigation from the player's ordinary fall/respawn behavior.
  for (let step = 0; step < 240; step++) {
    game.player.x = 25; game.player.y = 660;
    game.update(1 / 120);
  }
  assert.ok(spider.x >= 110); assert.equal(spider.hp, 55);
}));

test('the actual game entry parses and every HUD element referenced by app.js exists', async () => {
  const appPath = fileURLToPath(new URL('../app.js', import.meta.url));
  const parsed = spawnSync(process.execPath, ['--check', appPath], { encoding: 'utf8' });
  assert.equal(parsed.status, 0, parsed.stderr);
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const app = await readFile(appPath, 'utf8');
  for (const match of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes(`id="${match[1]}"`), `missing HUD element ${match[1]}`);
});
