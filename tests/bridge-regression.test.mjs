import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArenaGame } from '../game.js';
import { LEVEL_ROSTER, levelSummary, updatePortal, initializeLevelRoster } from '../level-roster.js';
import { advanceBridge, createBridgePlatforms } from '../bridge.js';
import { loadProgress, claimNestRune } from '../nest.js';

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.Image = class { set src(_) {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
const memory = initial => ({ value: JSON.stringify(initial || {}), getItem() { return this.value; }, setItem(_, value) { this.value = value; } });
function fixture(run, saved = {}) {
  const storage = memory(saved);
  const game = new ArenaGame({ getContext: () => ({}), getBoundingClientRect: () => ({ width: 1440, height: 780 }) }, { progressStorage: storage });
  game.setSound(false); game.selectEncounter('bridge'); game.start();
  try { run(game, storage); } finally { game.destroy(); }
}
function advance(game, seconds) { for (let n = 0; n < Math.round(seconds * 120); n++) game.update(1 / 120); }
const completed = { clearedEncounters: ['spider-nest','broken-skybridge','other-level'], portalRunes: ['ember'], rewards: ['skybridge-cache','other-reward'], checkpoint: 'bridge-entrance' };

test('regression reproduction: fresh Bridge spawns real actors; legacy completed Continue intentionally spawns none', () => {
  fixture(game => {
    assert.equal(levelSummary(game).remaining, 12);
    for (const x of [850,1600,3000]) { game.player.x=x; advanceBridge(game,2); }
    assert.equal(game.spiders.length,6);
    assert.equal(game.spiders.filter(a=>a.kind==='vampire-bat').length,4);
    assert.equal(game.spiders.filter(a=>a.kind==='ember-spider').length,2);
    assert.equal(game.progress.portalActivated,false);
  });
  fixture(game => {
    for (const x of [850,1600,3000]) { game.player.x=x; advanceBridge(game,2); }
    assert.equal(game.spiders.length,0); assert.equal(levelSummary(game).savedClear,true);
    assert.equal(game.progress.portalActivated,true);
  },completed);
});

test('nest rewards never credit bridge IDs and a nest-only Continue still spawns six bridge creatures', () => {
  fixture(game => {
    claimNestRune(game.progress,game.progressStorage);
    assert.equal(game.progress.defeatedEnemies.filter(id=>id.startsWith('sky-bridge')).length,0);
    for(const x of [850,1600,3000]){game.player.x=x;advanceBridge(game,2);}
    assert.equal(game.spiders.length,6); assert.equal(levelSummary(game).remaining,6);
    assert.equal(game.progress.portalActivated,false);
  },{clearedEncounters:['spider-nest'],portalRunes:['ember']});
});

test('Replay Level restores all authored enemies and keeps permanent progress and the previous run', () => fixture((game,storage) => {
  game.replayLevel();
  assert.equal(levelSummary(game).remaining,12);assert.equal(game.progress.portalActivated,false);
  assert.deepEqual(game.progress.portalRunes,['ember']);assert.deepEqual(game.progress.rewards,completed.rewards);
  assert.ok(game.progress.clearedEncounters.includes('other-level'));assert.ok(game.progress.clearedEncounters.includes('broken-skybridge'));
  assert.equal(game.progress.replayReturn.attempts.sky.state.defeatedEnemies.length,12); assert.equal(game.progress.levelRun,2);
  const loaded=loadProgress(storage);
  assert.equal(loaded.defeatedEnemies.length,0,'historical flags must not re-credit a replay');
  assert.equal(loaded.replayReturn.attempts.sky.state.defeatedEnemies.length,12);assert.equal(loaded.levelRun,2);
  for(const x of [850,1600,3000]){game.player.x=x;advanceBridge(game,2);}
  assert.equal(game.spiders.length,6);assert.equal(new Set(game.spiders.map(a=>a.id)).size,6);
  assert.equal(claimNestRune(game.progress,storage),false,'permanent rune cannot be duplicated');
},completed));

test('empty or uninitialized runtime rosters never activate the portal', () => fixture(game => {
  game.progress.defeatedEnemies=LEVEL_ROSTER.map(e=>e.id);
  game.levelRosterReady=false;assert.equal(updatePortal(game),false);
  game.levelRosterReady=true;game.levelRoster=new Map();assert.equal(updatePortal(game),false);
  initializeLevelRoster(game);let events=0;game.options.onPortalActivated=()=>events++;
  assert.equal(updatePortal(game),true);assert.equal(updatePortal(game),false);assert.equal(events,1);
}));

test('Bridge trigger runs through actual fixed-step update, with movement, poison and safe spider terrain', () => fixture(game => {
  Object.assign(game.player,{x:1550,y:640,grounded:true,invincible:100});
  advance(game,.15);
  const spider=game.spiders.find(a=>a.kind==='ember-spider');assert.ok(spider);
  const platform=createBridgePlatforms().find(p=>spider.x>=p.x && spider.x<=p.x+p.w && Math.abs(spider.y-p.y)<5);
  assert.ok(platform,'ground spider is on real stone');
  const initialX=spider.x;advance(game,.5);assert.notEqual(spider.x,initialX);assert.ok(spider.hp>0);
  advance(game,1);
  const bat=game.spiders.find(a=>a.kind==='vampire-bat' && a.homeX===1860);assert.ok(bat);assert.ok(bat.y>=160 && bat.y<=840);
  Object.assign(game.player,{x:1800,y:640,grounded:true});bat.poisonCooldown=0;bat.cooldown=0;
  for(const actor of game.spiders) { actor.state=actor.kind==='vampire-bat'?'hover':'idle';actor.stateTime=0;if(actor!==bat) actor.cooldown=100; }
  advance(game,.52);
  assert.ok(game.projectiles.some(a=>a.kind==='poison-glob') || game.hazards.length>0,'real AI emitted poison');
}));

test('Bridge spider emits webs through normal AI; backtracking never duplicates actor IDs', () => fixture(game => {
  Object.assign(game.player,{x:1450,y:640,grounded:true,invincible:100});advance(game,.15);
  const spider=game.spiders.find(a=>a.kind==='ember-spider');
  spider.x=1780;spider.webCooldown=0;spider.cooldown=0;
  for(const a of game.spiders)if(a!==spider){a.cooldown=100;a.poisonCooldown=100;}
  advance(game,.6);assert.ok(game.projectiles.some(a=>a.kind==='sticky-web'));
  const id=spider.id;game.selectEncounter('nest');game.start();game.selectEncounter('bridge');game.start();
  game.player.x=1600;advanceBridge(game,2);advanceBridge(game,2);
  assert.equal(game.spiders.filter(a=>a.id===id).length,1);assert.equal(levelSummary(game).remaining,12);
}));

test('real combat contact on the last surviving bridge creature activates once, never before its defeat', () => fixture(game => {
  game.progress.defeatedEnemies=LEVEL_ROSTER.filter(e=>e.id!=='sky-bridge-2-1').map(e=>e.id);
  Object.assign(game.player,{x:1550,y:640,grounded:true,invincible:100});advanceBridge(game,2);
  const spider=game.spiders[0];assert.ok(spider && spider.kind==='ember-spider');
  let events=0;game.options.onPortalActivated=()=>events++;
  assert.equal(updatePortal(game),false);
  for(let strike=0;strike<5 && spider.hp>0;strike++){
    Object.assign(game.player,{x:1550,y:640,vx:0,vy:0,dir:1,grounded:true,invincible:100});
    Object.assign(spider,{x:1600,y:640,vx:0,vy:0,invincible:0,cooldown:100});
    game.cooldowns.slash=0;assert.equal(game.attack('slash'),true);advance(game,.15);
  }
  assert.equal(spider.hp,0);assert.equal(events,1);assert.equal(game.progress.portalActivated,true);
  advance(game,.4);updatePortal(game);assert.equal(events,1);
}));

test('actual render dispatches both live spider and bat artwork, independent of background silhouettes', () => fixture(game => {
  Object.assign(game.player,{x:1600,y:640});advanceBridge(game,2);
  const draws=[];const gradient={addColorStop(){}};
  const context=new Proxy({drawImage(image){draws.push(image);},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}},{get(target,key){return key in target?target[key]:()=>{};}});
  game.ctx=context;game.scale=1;game.offsetX=0;game.offsetY=0;game.canvas.width=1440;game.canvas.height=780;
  game.assets['ember-spider']={sprite:'spider'};game.assets['bat-zombie-sheet']={sprite:'bat'};
  game.render();assert.ok(draws.includes(game.assets['ember-spider']));assert.ok(draws.includes(game.assets['bat-zombie-sheet']));
}));

test('main entry offers Replay and separates saved-clear, nearby actor and level-total labels',async()=>{
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');const app=await readFile(new URL('../app.js',import.meta.url),'utf8');
  assert.match(html,/id="replay-level"/);assert.match(app,/Saved level cleared/);assert.match(app,/level.remaining/);assert.match(app,/' NEARBY'/);
});
