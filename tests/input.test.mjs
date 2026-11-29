import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArenaGame } from '../game.js';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};

function fixture(run) {
  let now = 0;
  const notices = [];
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, {
    inputNow: () => now, onNotice: message => notices.push(message),
  });
  game.setSound(false);
  game.start();
  game.updateAI = () => {};
  const event = (code, extra = {}) => ({ code, target: { closest: () => null }, preventDefault() { this.defaultPrevented = true; }, ...extra });
  const down = (code, extra) => { const e = event(code, extra); game.handleKeyDown(e); return e; };
  const up = code => game.handleKeyUp(event(code));
  const advance = ms => {
    const steps = Math.ceil(ms / 5);
    for (let i = 0; i < steps; i++) { now += ms / steps; game.update(ms / steps / 1000); }
  };
  try { run({ game, down, up, advance, notices }); } finally { game.destroy(); }
}

test('final movement and single-action bindings work, W and obsolete keys never jump or attack', () => fixture(({ game, down, up, advance }) => {
  for (const code of ['KeyW', 'Space', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'KeyF', 'KeyE', 'KeyO']) {
    down(code); advance(80); up(code);
    assert.equal(game.player.jumps, 0, code);
    assert.equal(game.player.guarding, false);
    assert.equal(game.projectiles.length + game.specials.length + game.attackVolumes.length, 0);
    assert.equal(game.cooldowns.dash, 0);
  }
  down('KeyA'); advance(100); up('KeyA'); assert.ok(game.player.vx < 0);
  down('KeyD'); advance(200); up('KeyD'); assert.ok(game.player.vx > 0);
  down('KeyU'); assert.equal(game.projectiles.length, 0); advance(75);
  assert.equal(game.projectiles[0].kind, 'cross'); assert.equal(game.projectiles[0].vy, 0); up('KeyU');
  down('KeyI'); advance(75); assert.equal(game.specials[0].type, 'nova-charge'); up('KeyI');
  down('KeyL'); assert.ok(game.player.dashTime > 0); up('KeyL');
}));

test('K has buffered variable-height jumps and allows exactly two airborne presses', () => fixture(({ game, down, up, advance }) => {
  down('KeyK'); advance(60); assert.equal(game.player.jumps, 0);
  advance(15); assert.equal(game.player.jumps, 1); assert.ok(game.player.vy < -600);
  up('KeyK'); assert.equal(game.player.jumpHeld, false); assert.ok(game.player.vy >= -285);
  down('KeyK'); advance(75); assert.equal(game.player.jumps, 2); assert.ok(game.player.vy < -600);
  up('KeyK'); down('KeyK'); advance(75); assert.equal(game.player.jumps, 2);
}));

test('a quick K tap released inside the buffer still creates a short hop', () => fixture(({ game, down, up, advance }) => {
  down('KeyK'); advance(20); up('KeyK'); advance(55);
  assert.equal(game.player.jumps, 1); assert.equal(game.player.jumpHeld, false);
  assert.ok(game.player.vy > -300 && game.player.vy < 0);
}));

for (const reverse of [false, true]) {
  for (const [modifier, key, ability] of [['KeyS', 'KeyJ', 'orbit'], ['KeyS', 'KeyI', 'laser'], ['KeyW', 'KeyI', 'burst'], ['KeyW', 'KeyU', 'cross']]) {
    test(`${modifier}+${key} resolves ${ability} with ${reverse ? 'action' : 'modifier'} first and consumes base action`, () => fixture(({ game, down, advance }) => {
      game.energy = 100;
      down(reverse ? key : modifier); advance(35); down(reverse ? modifier : key);
      assert.ok(game.cooldowns[ability] > 0);
      assert.equal(game.input.pending.size, 0);
      assert.equal(game.cooldowns.slash, 0);
      assert.equal(game.cooldowns.nova, 0);
      if (ability === 'cross') { assert.equal(game.projectiles[0].vx, 0); assert.equal(game.projectiles[0].vy, -950); }
      if (modifier === 'KeyS') assert.equal(game.player.guarding, false);
      advance(100);
      assert.equal(game.cooldowns.slash, 0);
      assert.equal(game.cooldowns.nova, 0);
    }));
  }
  test(`S+K drops only raised platforms, ${reverse ? 'K' : 'S'} first`, () => fixture(({ game, down, up, advance }) => {
    down(reverse ? 'KeyK' : 'KeyS'); advance(35); down(reverse ? 'KeyS' : 'KeyK'); advance(75);
    assert.equal(game.player.y, game.platforms[0].y); assert.equal(game.player.jumps, 0);
    up('KeyS'); up('KeyK');
    Object.assign(game.player, { x: 850, y: 510, vy: 0, grounded: true });
    down(reverse ? 'KeyK' : 'KeyS'); advance(35); down(reverse ? 'KeyS' : 'KeyK'); advance(75);
    assert.ok(game.player.y > 516); assert.equal(game.player.jumps, 0);
    advance(500); assert.equal(game.player.y, game.platforms[0].y);
  }));
  test(`fresh J+K transforms once with ${reverse ? 'K' : 'J'} first, without jumping or slashing`, () => fixture(({ game, down, advance }) => {
    game.energy = 100;
    down(reverse ? 'KeyK' : 'KeyJ'); advance(35); down(reverse ? 'KeyJ' : 'KeyK');
    assert.equal(game.energy, 0); assert.equal(game.overdriveRemaining, 12);
    advance(500);
    assert.equal(game.player.jumps, 0); assert.equal(game.cooldowns.slash, 0);
    assert.equal(game.attackVolumes.length, 0);
    assert.ok(game.overdriveRemaining < 12 && game.overdriveRemaining > 11);
    down('KeyJ', { repeat: true }); down('KeyK', { repeat: true });
    assert.equal(game.input.pending.size, 0);
  }));
}

test('insufficient transformation energy consumes the chord and announces its requirement', () => fixture(({ game, down, advance, notices }) => {
  down('KeyJ'); advance(30); down('KeyK'); advance(500);
  assert.equal(game.overdriveRemaining, 0); assert.equal(game.player.jumps, 0);
  assert.equal(game.cooldowns.slash, 0); assert.match(notices[0], /100% ENERGY/);
}));

test('holding J then pressing K jumps, holding K then pressing J slashes in the air', () => fixture(({ game, down, up, advance }) => {
  game.energy = 100;
  down('KeyJ'); advance(100); assert.ok(game.cooldowns.slash > 0);
  down('KeyK'); advance(75); assert.equal(game.player.jumps, 1); assert.equal(game.overdriveRemaining, 0);
  advance(500); assert.ok(game.cooldowns.slash > 0, 'held J repeats through the normal cooldown');
  up('KeyJ'); advance(450);
  Object.assign(game.player, { x: 1100, y: 250, grounded: false, jumps: 1, vy: -200 });
  down('KeyJ'); advance(75);
  assert.ok(game.cooldowns.slash > 0); assert.equal(game.overdriveRemaining, 0);
}));

test('S guard resumes after Orbit and Laser recovery while held', () => fixture(({ game, down, up, advance }) => {
  for (const key of ['KeyJ', 'KeyI']) {
    down('KeyS'); advance(300); assert.equal(game.player.guarding, true);
    down(key); assert.equal(game.player.guarding, false);
    advance(150); assert.equal(game.player.guarding, false);
    game.player.actionTime = 0; // A hit/landing can replace the animation before recovery ends.
    advance(100); assert.equal(game.player.guarding, false);
    advance(900); assert.equal(game.player.guarding, true);
    up(key); up('KeyS'); assert.equal(game.player.guarding, false);
  }
}));

test('touch guard resumes after dedicated combination attacks and releases cleanly', () => fixture(({ game, advance }) => {
  game.holdGuard(true); assert.equal(game.player.guarding, true);
  assert.equal(game.useAbility('laser'), true); assert.equal(game.player.guarding, false);
  advance(1100); assert.equal(game.player.guarding, true);
  game.holdGuard(false); assert.equal(game.player.guarding, false);
}));

test('native repeat never reactivates specials or creates a transformation chord', () => fixture(({ game, down, advance }) => {
  down('KeyI'); advance(100);
  const cooldown = game.cooldowns.nova;
  down('KeyI', { repeat: true });
  assert.equal(game.cooldowns.nova, cooldown); assert.equal(game.input.pending.size, 0);
  advance(6000); down('KeyI', { repeat: true }); advance(100);
  assert.equal(game.cooldowns.nova, 0);
}));

test('pause, blur and restart clear held, touch, pending inputs, guard and jump buffering', () => fixture(({ game, down, advance }) => {
  for (const clear of [() => game.pause(), () => game.blur(), () => game.restart()]) {
    down('KeyS'); down('KeyK'); down('KeyU'); game.touchSlash = true; game.touchGuard = true;
    clear();
    assert.equal(game.keys.size, 0); assert.equal(game.input.pending.size, 0);
    assert.equal(game.player.guarding, false); assert.equal(game.player.jumpBuffer, 0);
    assert.equal(game.touchSlash, false); assert.equal(game.touchGuard, false);
    if (game.mode === 'paused') game.resume();
    advance(100); assert.equal(game.projectiles.length, 0);
  }
}));

test('browser shortcuts and interactive controls retain default keyboard behavior', () => fixture(({ game, down }) => {
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }, { defaultPrevented: true }, { target: { closest: () => ({}) } }]) {
    assert.equal(down('KeyK', extra).defaultPrevented, extra.defaultPrevented);
    assert.equal(game.keys.size, 0); assert.equal(game.input.pending.size, 0);
  }
}));

test('Crimson Overdrive boosts every player attack by exactly 25%, expires, freezes on pause and resets', () => fixture(({ game, advance }) => {
  game.energy = 100; assert.equal(game.transform(), true);
  for (const [type, damage] of [['slash', 17], ['cross', 13], ['laser', 29], ['orbit', 26], ['nova', 32], ['burst', 38]]) {
    game.laser = null; game.player.guarding = false; game.energy = 100;game.player.actionTime=0;
    assert.equal(game.attack(type), true);
    const attack = type === 'laser' ? game.laser : type === 'cross' ? game.projectiles.at(-1) : type==='burst'?game.finalXCast:game.attackVolumes.at(-1);
    assert.equal(attack.damage, damage * 1.25, type);
  }
  game.laser = null; game.specials = []; game.attackVolumes = []; game.projectiles = [];game.finalXCast=null;
  advance(2000); const remaining = game.overdriveRemaining;
  game.pause(); advance(3000); assert.equal(game.overdriveRemaining, remaining);
  game.resume(); advance(10050); assert.equal(game.overdriveRemaining, 0);
  game.cooldowns.slash = 0; game.attack('slash'); assert.equal(game.attackVolumes.at(-1).damage, 17);
  game.energy = 100; game.transform(); game.finish('enemy'); assert.equal(game.overdriveRemaining, 0);
  game.restart(); assert.equal(game.overdriveRemaining, 0); assert.equal(game.energy, 40);
}));

test('matches continue past any clock value and end only on defeat, without duration in results', () => fixture(({ game, advance }) => {
  let result; game.options.onEnd = value => { result = value; };
  game.time = 24 * 60 * 60; advance(100); assert.equal(game.mode, 'playing');
  game.finish('player'); assert.equal(result.victory, true); assert.equal('time' in result, false);
}));

test('production UI and help contain no match clock and provide dedicated mobile combination controls', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(html + app, /battle-time|timeLabel|BATTLE TIME|00:00/);
  for (const action of ['orbit', 'laser', 'burst', 'transform', 'drop', 'cross-up']) assert.ok(html.includes(`data-touch-attack="${action}"`), action);
  assert.match(html, /W aims upward and never jumps/);
});
