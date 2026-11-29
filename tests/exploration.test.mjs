import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArenaGame } from '../game.js';
import { LEVEL_ROSTER, spawnRosterEntry, levelSummary, updatePortal } from '../level-roster.js';
import { loadProgress, advanceNest, completeNestWave } from '../nest.js';
import { advanceBridge, createBridgePlatforms, claimBridgeReward } from '../bridge.js';
import { updateSpider } from '../spider.js';
import { updateBat } from '../bat.js';
globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
const memory = value => ({ value: value ? JSON.stringify(value) : null, getItem() { return this.value; }, setItem(_, v) { this.value = v; } });
function fixture(run, area = 'bridge', storage = memory()) {
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, { progressStorage: storage });
  game.setSound(false); game.selectEncounter(area); game.start();
  try { run(game, storage); } finally { game.destroy(); }
}
function advance(game, seconds) { for (let i = 0; i < Math.round(seconds * 120); i++) game.update(1 / 120); }
function kill(game, actor) { actor.invincible = 0; game.hit(actor, 1000, 1, 'slash', { owner: 'player' }); }
function clearLevel(game) {
  game.selectEncounter('nest'); game.start();
  for (let i = 0; i < 15 && !game.nest.cleared; i++) {
    advanceNest(game, 2.5); for (const actor of game.enemyActors()) kill(game, actor); completeNestWave(game);
  }
  game.selectEncounter('bridge'); game.start();
  for (const x of [850,1600,3000]) {
    game.player.x = x;
    for (let i = 0; i < 4; i++) { advanceBridge(game, 2.5); for (const actor of game.enemyActors()) kill(game, actor); }
  }
}

test('finite roster includes all waves, unvisited bridge areas and the upper route, with unique stable IDs', () => fixture(game => {
  assert.equal(LEVEL_ROSTER.length, 12); assert.equal(new Set(LEVEL_ROSTER.map(e => e.id)).size, 12);
  assert.equal(levelSummary(game).remaining, 12); assert.equal(game.enemyActors().length, 0);
  assert.ok(LEVEL_ROSTER.some(e => e.optionalRoute)); assert.ok(LEVEL_ROSTER.every(e => ['bridge','nest'].includes(e.area)));
}));

test('walking out of an unfinished nest and back through the bridge entrance is unrestricted', () => fixture(game => {
  advanceNest(game, .01); const id = game.spiders[0].id;
  Object.assign(game.player, { x: 2980, y: 660, grounded: true, invincible: 100 }); game.update(1/120);
  assert.equal(game.encounter, 'bridge'); assert.equal(levelSummary(game).remaining, 12);
  Object.assign(game.player, { x: 140, y: 720, grounded: true }); game.update(1/120);
  assert.equal(game.encounter, 'nest'); assert.equal(game.player.x, 2810);
  advanceNest(game, .01); assert.equal(game.spiders[0].id, id); assert.equal(levelSummary(game).remaining, 12);
}, 'nest'));

test('former room boundaries do not clamp movement, jumping, Flash Step or mode selection', () => fixture(game => {
  Object.assign(game.player, { x: 1200, y: 350, vx: 10000, grounded: false }); game.physics(game.player, .1);
  assert.ok(game.player.x > 2100); game.jump(); game.dash(); game.move(1, true); advance(game, .1);
  assert.ok(game.player.x > 2200); assert.equal(game.selectEncounter('nest'), true);
  assert.equal(game.selectEncounter('bridge'), true);
}));

test('walking between sections carries health, Overdrive, cooldowns and active statuses', () => fixture(game => {
  game.energy=100; game.transform(); game.player.hp=67;
  game.statuses.web={remaining:1.5,encounterId:game.encounterId}; game.cooldowns.laser=2;
  Object.assign(game.player,{x:2980,y:660,grounded:true});
  assert.equal(game.transitionArea(),true); assert.equal(game.encounter,'bridge');
  assert.equal(game.player.hp,67); assert.equal(game.player.overdrive,true); assert.equal(game.overdriveRemaining,12);
  assert.equal(game.cooldowns.laser,2); assert.equal(game.statuses.web.remaining,1.5);
}, 'nest'));

test('player camera crosses former boundaries at wider zoom without framing distant enemies', () => fixture(game => {
  Object.assign(game.player, { x: 2300, y: 640 });
  game.camera.reset(game.player, []); const before = game.camera.getState();
  game.spawnBat(100, 200, false); game.spawnBat(4700, 800, false);
  game.camera.reset(game.player, game.cameraTargets()); assert.deepEqual(game.camera.getState(), before);
  assert.equal(before.zoom, .95); assert.ok(before.x > 2300);
  assert.ok(before.x - 1440 / (2 * before.zoom) >= 0);
  game.selectEncounter('nest'); assert.equal(game.camera.followPlayer, true); assert.deepEqual(game.cameraTargets(), []);
}));

test('leaving and returning restores a skipped actor with the same ID and health, without duplication', () => fixture(game => {
  game.player.x = 850; advanceBridge(game, .01); const actor = game.spiders[0];
  game.hit(actor, 10, 1, 'cross', { owner: 'player' }); const hp = actor.hp;
  for (let i = 0; i < 3; i++) {
    game.selectEncounter('nest'); game.start(); game.selectEncounter('bridge'); game.start();
    game.player.x = 850; advanceBridge(game, .01);
    assert.equal(game.spiders.length, 1); assert.equal(game.spiders[0].id, actor.id); assert.equal(game.spiders[0].hp, hp);
  }
  assert.equal(levelSummary(game).remaining, 12);
}));

test('unvisited and pending enemies keep the final portal dormant even after reaching it', () => fixture(game => {
  Object.assign(game.player, { x: 4500, y: 700, grounded: true }); advanceBridge(game, .01);
  assert.equal(game.mode, 'playing'); assert.equal(game.progress.portalActivated, false);
  assert.equal(levelSummary(game).remaining, 12); assert.ok(game.bridge.pending.length > 0);
}));

test('culling or removing a live actor does not count as defeat and safely recreates its identity', () => fixture(game => {
  game.player.x = 850; advanceBridge(game, .01); const id = game.spiders[0].id;
  game.spiders = []; advanceBridge(game, .01);
  assert.equal(levelSummary(game).remaining, 12); assert.deepEqual(game.progress.defeatedEnemies, []);
  assert.equal(game.spiders.length, 1); assert.equal(game.spiders[0].id, id);
}));

test('legacy clear flags migrate only their authored enemy groups, retaining rune/cache/checkpoint', () => {
  const progress = loadProgress(memory({ version: 1, clearedEncounters: ['spider-nest','skybridge-combat-2'], portalRunes: ['ember'], rewards: ['skybridge-cache'], checkpoint: 'bridge-entrance' }));
  assert.equal(progress.defeatedEnemies.length, 8); assert.equal(progress.levelRosterVersion, 1);
  assert.deepEqual(progress.portalRunes, ['ember']); assert.deepEqual(progress.rewards, ['skybridge-cache']); assert.equal(progress.checkpoint, 'bridge-entrance');
  const whole = loadProgress(memory({ clearedEncounters: ['spider-nest','broken-skybridge'] }));
  assert.equal(whole.defeatedEnemies.length, 12); assert.deepEqual(whole.portalRunes, ['ember']);
  const current = loadProgress(memory({ ...progress, defeatedEnemies: ['sky-bridge-1-1','future-boss','y-man'] }));
  assert.deepEqual(current.defeatedEnemies, ['sky-bridge-1-1']);
});

test('full roster clear activates the portal exactly once, including across retries and reloads', () => {
  const storage = memory();
  fixture(game => {
    const events = []; game.options.onPortalActivated = event => events.push(event);
    clearLevel(game);
    assert.equal(levelSummary(game).remaining, 0); assert.equal(game.progress.portalActivated, true); assert.equal(events.length, 1);
    for (let i = 0; i < 4; i++) { updatePortal(game); advanceBridge(game, .01); }
    game.selectEncounter('bridge',{travel:true});game.start(); advanceBridge(game, .01); assert.equal(events.length, 1); assert.equal(game.enemyActors().length, 0);
    Object.assign(game.player, { x: 4500, y: 700, grounded: true }); advanceBridge(game, .01);
    assert.equal(game.mode, 'playing'); assert.equal(game.encounter, 'shrine'); assert.ok(game.progress.clearedEncounters.includes('broken-skybridge'));
    assert.deepEqual(game.progress.portalRunes, ['ember']);
  }, 'bridge', storage);
  fixture(game => { let events=0; game.options.onPortalActivated=()=>events++; advance(game,.1); assert.equal(levelSummary(game).remaining,0); assert.equal(events,0); }, 'bridge', storage);
});

test('partial kills persist immediately through death, checkpoint retry and reload without respawning', () => {
  const storage = memory();
  fixture(game => {
    game.player.x=850; advanceBridge(game,.01); kill(game,game.spiders[0]);
    assert.equal(levelSummary(game).remaining,11); claimBridgeReward(game);
    game.finish('enemy'); game.restart(); assert.equal(game.player.hp,100); assert.equal(game.player.x,360);
    game.player.x=850; advanceBridge(game,.01); assert.equal(game.enemyActors().length,0);
    assert.equal(levelSummary(game).remaining,11); assert.equal(claimBridgeReward(game),false);
  }, 'bridge', storage);
  fixture(game => { assert.equal(levelSummary(game).remaining,11); game.player.x=850; advanceBridge(game,.01); assert.equal(game.enemyActors().length,0); }, 'bridge', storage);
});

test('future nest waves remain in the roster while an earlier wave is dead and reinforcements are pending', () => fixture(game => {
  advanceNest(game,.01); kill(game,game.spiders[0]); completeNestWave(game);
  assert.equal(game.nest.pending.length,2); assert.equal(levelSummary(game).remaining,11);
  assert.equal(updatePortal(game),false); assert.equal(game.selectEncounter('bridge'),true);
  assert.equal(levelSummary(game).nestRemaining,5);
}, 'nest'));

test('duplicate queued entries cannot create duplicate enemy actors or roster entries', () => fixture(game => {
  game.player.x=850; advanceBridge(game,.01);
  const entry=LEVEL_ROSTER.find(e=>e.area==='bridge');
  game.bridge.pending.push({...entry},{...entry}); advanceBridge(game,1);
  assert.equal(game.spiders.filter(a=>a.id===entry.id).length,1); assert.equal(levelSummary(game).remaining,12);
}));

test('separate duel/practice and decorative creatures are excluded from the level roster', () => fixture(game => {
  const decorative=game.spawnBat(700,400,false); kill(game,decorative);
  assert.equal(levelSummary(game).remaining,12);
  game.selectEncounter('duel'); game.start(); kill(game,game.enemy);
  assert.equal(game.progress.defeatedEnemies.length,0);
  game.selectEncounter('spider'); game.start(); kill(game,game.spiders[0]);
  assert.equal(game.progress.defeatedEnemies.length,0);
}));

test('the minimap includes unvisited and upper-route enemies and highlights the last roster identities', () => fixture(game => {
  game.progress.defeatedEnemies=LEVEL_ROSTER.slice(0,9).map(e=>e.id);
  const summary=levelSummary(game);
  assert.equal(summary.remaining,3); assert.equal(summary.markers.length,3);
  assert.ok(summary.markers.every(marker=>marker.x>=3200 && marker.x<=8000));
  assert.equal(summary.mapWidth,8000);
}));

test('detection is local and a skipped bat returns home rather than globally alerting the level', () => fixture(game => {
  const far=game.spawnBat(1000,450,false), near=game.spawnBat(4000,450,false);
  Object.assign(game.player,{x:4200,y:660});
  for(let i=0;i<120;i++){updateBat(game,far,1/120);updateBat(game,near,1/120);}
  assert.ok(['hover','recover'].includes(far.state)); assert.ok(Math.abs(far.x-far.homeX)<200);
  assert.notEqual(near.state,'hover');
}));

test('a skipped spider returns across a raised gap through navigation without disappearing', () => fixture(game => {
  const actor=spawnRosterEntry(game,LEVEL_ROSTER.find(e=>e.id==='sky-bridge-3-2'));
  Object.assign(actor,{x:3510,y:660,grounded:true}); Object.assign(game.player,{x:4700,y:700});
  let maxStep=0,previous=actor.x;
  for(let i=0;i<1000;i++){updateSpider(game,actor,1/120,false);maxStep=Math.max(maxStep,Math.abs(actor.x-previous));previous=actor.x;}
  assert.equal(actor.hp,55); assert.ok(actor.x<3160,`x=${actor.x} y=${actor.y}`); assert.ok(maxStep<5);
  assert.equal(game.progress.defeatedEnemies.length,0);
}));

for(const transformed of [false,true]) test(`all main and upper-route connections support backtracking (${transformed?'Overdrive':'normal'})`,()=>fixture(game=>{
  const platforms=createBridgePlatforms(), edges=[[1,0],[2,1],[3,2],[4,3],[5,4],[6,5],[7,1],[8,7],[9,8],[10,9],[4,10]];
  for(const [fromIndex,toIndex] of edges){
    game.restart(); game.progress.defeatedEnemies=LEVEL_ROSTER.filter(e=>e.area==='bridge').map(e=>e.id);
    if(transformed){game.energy=100;game.transform();}
    const from=platforms[fromIndex],to=platforms[toIndex],dir=Math.sign(to.x+to.w/2-from.x-from.w/2),p=game.player;
    Object.assign(p,{x:dir<0?from.x+60:from.x+from.w-60,y:from.y,vx:dir*385,vy:0,grounded:true});
    game.move(dir,true);game.jump();let landed=false;
    for(let step=0;step<260;step++){
      if(step===30 && from.y-to.y>120)game.jump();
      if((p.x-(to.x+to.w/2))*dir>=-35)game.move(dir,false);
      game.update(1/120);
      if(p.grounded && p.y===to.y && p.x>to.x+15 && p.x<to.x+to.w-15){landed=true;break;}
    }
    assert.ok(landed,`${fromIndex}→${toIndex} x=${p.x} y=${p.y}`);
  }
}));

test('confinement code is removed while web and poison modules remain in the game and build',async()=>{
  const code=(await Promise.all(['game.js','camera.js','bridge.js','bat.js','encounters.js'].map(file=>readFile(new URL('../'+file,import.meta.url),'utf8')))).join('\n');
  assert.doesNotMatch(code,/constrainToGate|drawGate|encounterBounds/);
  const build=await readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8');
  assert.match(build,/level-roster.js/);assert.match(build,/status-effects.js/);
});
