import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { ArenaGame } from '../game.js';
import { overdriveFrame, drawOverdrive } from '../overdrive-sprites.js';
import { overdriveFrames } from '../overdrive-frames.js';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

function withGame(run) {
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) });
  game.setSound(false);
  game.start();
  game.updateAI = dt => game.physics(game.enemy, dt);
  game.player.x = 360;
  game.enemy.x = 430;
  game.energy = 100;
  game.transform();
  try { run(game); } finally { game.destroy(); }
}
function advance(game, seconds) {
  for (let i = 0; i < Math.round(seconds * 120); i++) game.update(1 / 120);
}

test('transformation uses eight timed poses, then expires through reversion to normal without a damage bonus', () => withGame(game => {
  for (let index = 0; index < 8; index++) {
    assert.equal(overdriveFrame(game.player).index, index);
    assert.equal(overdriveFrame(game.player).sheet, 'xman-transform');
    advance(game, .125);
  }
  assert.equal(game.player.formPhase, null);
  assert.equal(overdriveFrame(game.player).sheet, 'xman-overdrive-movement');
  game.overdriveRemaining = .001;
  advance(game, 1 / 120);
  assert.equal(game.player.formPhase, 'revert');
  assert.equal(game.player.overdrive, false);
  assert.equal(overdriveFrame(game.player).index, 18);
  game.attack('cross');
  assert.equal(game.projectiles.at(-1).damage, 13);
  assert.equal(overdriveFrame(game.player), null, 'normal combat can interrupt visual reversion');
  advance(game, .65);
  assert.equal(game.player.formPhase, null);
  assert.equal(overdriveFrame(game.player), null);
}));

test('three chained Blade Slashes each contact once after windup with the original damage and cooldown', () => withGame(game => {
  game.player.formPhase = null;
  for (let strike = 0; strike < 3; strike++) {
    Object.assign(game.player, { x: 360, y: 660, dir: 1, grounded: true });
    Object.assign(game.enemy, { x: 430, y: 660, hp: 100, invincible: 0 });
    assert.equal(game.attack('slash'), true);
    assert.equal(game.player.slashCombo, strike);
    assert.equal(game.cooldowns.slash, .38);
    assert.equal(game.attack('slash'), false);
    advance(game, .05);
    assert.equal(game.enemy.hp, 100, 'anticipation is harmless');
    advance(game, .05);
    assert.equal(game.enemy.hp, 100 - 17 * 1.25);
    game.enemy.invincible = 0;
    advance(game, .1);
    assert.equal(game.enemy.hp, 100 - 17 * 1.25, 'one enemy cannot be damaged twice by one strike');
    advance(game, .2);
  }
  assert.equal(game.projectiles.length, 0, 'J remains physical melee');
}));

test('chain contact can clash and a canceled strike never reappears later in its animation', () => withGame(game => {
  game.enemy.x = 1000;
  game.attack('slash');
  game.projectiles.push({ kind: 'blast', owner: 'enemy', x: 425, y: 595, vx: 0, vy: 0, radius: 17, strength: 1, damage: 10, life: 2, rotation: 0 });
  advance(game, .05);
  assert.equal(game.clashCounts.cancel, 0);
  advance(game, .05);
  assert.equal(game.clashCounts.cancel, 1);
  assert.equal(game.attackVolumes.length, 0);
  advance(game, .25);
  assert.equal(game.attackVolumes.length, 0);
}));

test('gameplay permanently interrupts form-entry and reversion poses instead of resuming them after recovery', () => withGame(game => {
  assert.equal(game.player.formPhase, 'transform');
  game.attack('slash');
  assert.equal(game.player.formPhase, null);
  advance(game, .4);
  assert.equal(overdriveFrame(game.player).sheet, 'xman-overdrive-movement');
  game.player.formPhase = 'revert';
  game.jump();
  assert.equal(game.player.formPhase, null);
}));

test('chain strikes retain frontal guard, perfect parry and evasion rules', () => withGame(game => {
  for (const outcome of ['block', 'parry', 'evade']) {
    game.cooldowns.slash = 0;
    Object.assign(game.enemy, { x: 430, y: 660, hp: 100, dir: -1, stamina: 100, invincible: 0, guarding: outcome !== 'evade', guardTime: outcome === 'parry' ? 0 : 1, evadeTime: outcome === 'evade' ? .3 : 0 });
    game.attack('slash');
    advance(game, .1);
    if (outcome === 'block') assert.equal(game.enemy.hp, 95);
    else assert.equal(game.enemy.hp, 100);
    game.attackVolumes = [];
  }
}));

test('frame selection covers running, jumps, double jump, landing, Flash Step, Orbit, guard and hurt', () => {
  const base = { overdrive: true, formPhase: null, grounded: true, vx: 0, vy: 0, action: 'idle', actionTime: 0, idleTime: 0, jumps: 1 };
  const select = state => overdriveFrame({ ...base, ...state });
  assert.equal(select({}).index, 0);
  assert.equal(select({ idleTime: .5 }).index, 1);
  assert.equal(select({ vx: 300, poseTime: .25 }).index, 4);
  assert.equal(select({ grounded: false, jumpElapsed: .01 }).index, 6);
  assert.equal(select({ grounded: false, jumpElapsed: .05 }).index, 7);
  assert.equal(select({ grounded: false, jumpElapsed: .15, vy: -300 }).index, 8);
  assert.equal(select({ grounded: false, jumps: 2, jumpElapsed: .1, vy: -300 }).index, 9);
  assert.equal(select({ grounded: false, vy: 300 }).index, 10);
  assert.equal(select({ action: 'land', actionTime: .1 }).index, 11);
  assert.equal(select({ dashTime: .1 }).index, 13);
  assert.equal(select({ action: 'orbit', actionTime: .4 }).index, 10);
  assert.equal(select({ guarding: true, guardTime: .5 }).index, 15);
  assert.equal(select({ action: 'hurt' }).index, 15);
  assert.equal(select({ action: 'slash', slashAirborne: true, actionTime: .2 }).index, 13);
  assert.equal(select({ action: 'laser', actionTime: .5 }).sheet, 'xman-transform');
});

test('Flash Step uses baked ghosts once, airborne runtime ghosts freeze their selected sprite', () => withGame(game => {
  game.enemy.x = 1500;
  game.jump();
  advance(game, .1);
  const ghost = game.effects.find(effect => effect.type === 'ghost');
  assert.equal(ghost.spriteFrame.sheet, 'xman-overdrive-movement');
  const frozen = { ...ghost.spriteFrame };
  game.dash();
  advance(game, .1);
  assert.equal(game.effects.filter(effect => effect.type === 'ghost').length, 0);
  game.player.overdrive = false;
  assert.deepEqual(ghost.spriteFrame, frozen);
}));

test('pause and blur freeze form animations, death uses collapse/defeat and restart clears every form state', () => withGame(game => {
  advance(game, .15);
  const time = game.player.formTime;
  const remaining = game.overdriveRemaining;
  game.pause(); advance(game, .5);
  assert.equal(game.player.formTime, time);
  assert.equal(game.overdriveRemaining, remaining);
  game.resume(); game.blur(); advance(game, .5);
  assert.equal(game.player.formTime, time);
  game.resume(); game.finish('enemy');
  assert.equal(game.overdriveRemaining, 0);
  assert.equal(game.player.overdrive, false);
  assert.equal(overdriveFrame(game.player, game.clock).index, 16);
  advance(game, .4);
  assert.equal(overdriveFrame(game.player, game.clock).index, 17);
  game.restart();
  assert.equal(game.player.formPhase, null);
  assert.equal(game.player.overdrive, false);
  assert.equal(overdriveFrame(game.player), null);
  assert.equal(game.player.lastSlashTime, -Infinity);
}));

test('missing atlas frames fall back cleanly and drawing remains visual-only', () => {
  const selected = overdriveFrame({ overdrive: true, grounded: true, vx: 0, idleTime: 0 });
  assert.equal(drawOverdrive({}, {}, selected), false);
  const calls = [];
  const context = { globalAlpha: 1, save() {}, restore() {}, drawImage(...args) { calls.push(args); } };
  const image = {};
  assert.equal(drawOverdrive(context, { [selected.sheet]: image }, selected), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][5], -selected.ax * selected.scale);
  assert.equal(calls[0][6], -selected.ay * selected.scale);
});

// Decode the exported 8-bit RGBA PNGs with Node's built-in zlib. Asset checks
// run with npm test and require no image library in the game's dependency set.
function decodeRGBA(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.equal(png[24], 8); assert.equal(png[25], 6);
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') chunks.push(png.subarray(offset + 8, offset + 8 + length));
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4, data = Buffer.alloc(stride * height);
  const paeth = (a, b, c) => {
    const prediction = a + b - c;
    const da = Math.abs(prediction - a), db = Math.abs(prediction - b), dc = Math.abs(prediction - c);
    if (da <= db && da <= dc) return a;
    return db <= dc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const target = y * stride + x;
      const left = x >= 4 ? data[target - 4] : 0;
      const up = y ? data[target - stride] : 0;
      const upperLeft = y && x >= 4 ? data[target - stride - 4] : 0;
      const predictor = [0, left, up, Math.floor((left + up) / 2), paeth(left, up, upperLeft)][filter];
      assert.notEqual(predictor, undefined);
      data[target] = (raw[y * (stride + 1) + x + 1] + predictor) & 255;
    }
  }
  return { width, height, data };
}

for (const [sheet, frames] of Object.entries(overdriveFrames)) {
  test(`${sheet} has valid rectangles, true transparent gutters, dark armor and translucent pixels`, async () => {
    const { width, height, data } = decodeRGBA(await readFile(new URL(`../assets/${sheet}.png`, import.meta.url)));
    for (const f of frames) {
      assert.ok(f.x >= 0 && f.y >= 0 && f.x + f.w <= width && f.y + f.h <= height);
      assert.ok(f.duration > 0 && f.scale > 0);
      let visible = 0, dark = 0, translucent = 0;
      for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) {
        const i = (y * width + x) * 4, alpha = data[i + 3];
        if (x === f.x || y === f.y || x === f.x + f.w - 1 || y === f.y + f.h - 1) assert.equal(alpha, 0);
        if (alpha > 200) { visible++; if (Math.max(data[i], data[i + 1], data[i + 2]) < 70) dark++; }
        if (alpha > 2 && alpha < 200) translucent++;
      }
      assert.ok(visible > 100 && dark > 20 && translucent > 20, `frame ${f.x},${f.y} preserves its silhouette and alpha`);
    }
  });
}
