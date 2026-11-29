import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ArenaGame } from '../game.js';
import { LEVEL_ROSTER,levelSummary,updatePortal } from '../level-roster.js';
import { SHRINE_ROSTER,advanceShrine,activateAltar,shrineSummary,createShrinePlatforms } from '../shrine.js';
import { advanceBridge } from '../bridge.js';
import { loadProgress } from '../nest.js';
import { flameFrames,flameAtlas,flameFrame } from '../flame-sprites.js';
import { flameCommitted } from '../flame-sprite.js';
globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const memory=()=>({value:JSON.stringify({clearedEncounters:['spider-nest','broken-skybridge'],portalRunes:['ember'],rewards:['skybridge-cache']}),getItem(){return this.value;},setItem(_,value){this.value=value;}});
function fixture(run,storage=memory()){const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});g.setSound(false);assert.equal(g.selectEncounter('shrine'),true);g.start();try{run(g,storage);}finally{g.destroy();}}
function advance(g,seconds){for(let i=0;i<Math.round(seconds*120);i++)g.update(1/120);}
function kill(g,a){a.invincible=0;g.hit(a,1000,1,'slash',{owner:'player'});}
function clear(g){for(const x of [600,1300,2100,2900]){g.player.x=x;for(let i=0;i<6;i++){advanceShrine(g,2.2);for(const a of g.enemyActors())kill(g,a);}}}

test('Bridge exit loads Shrine through normal transition, preserving health/form and previous ledger',()=>fixture(g=>{
 g.selectEncounter('bridge',{travel:true});g.start();g.energy=100;g.transform();g.player.hp=73;
 Object.assign(g.player,{x:4500,y:700,grounded:true});advanceBridge(g,.01);
 assert.equal(g.encounter,'shrine');assert.equal(g.mode,'playing');assert.equal(g.player.x,300);assert.equal(g.player.hp,73);assert.equal(g.overdriveRemaining,12);
 assert.equal(g.progress.defeatedEnemies.length,12);assert.equal(g.progress.shrineDefeated.length,0);assert.equal(g.progress.checkpoint,'shrine-entrance');
}));
test('eight stage IDs are finite, independent of old twelve, and spawn 1 / 2 / 2 / 3',()=>fixture(g=>{
 assert.equal(new Set(SHRINE_ROSTER.map(e=>e.id)).size,8);assert.equal(shrineSummary(g).remaining,8);
 g.player.x=600;advanceShrine(g,.01);assert.equal(g.spiders.length,1);
 g.player.x=1300;advanceShrine(g,2);assert.equal(g.spiders.length,3);
 g.player.x=2100;advanceShrine(g,2);assert.equal(g.spiders.length,5);
 g.player.x=2900;advanceShrine(g,2);g.player.x=3200;advanceShrine(g,1);assert.equal(g.spiders.length,8);
 assert.ok(g.spiders.every(a=>a.kind==='flame-sprite'&&a.faction==='enemy'&&a.hp===62));assert.equal(LEVEL_ROSTER.length,12);
 assert.equal(g.progress.portalActivated,false,'old portal is activated separately on Bridge, not by shrine enemies');
}));
test('Shrine pending/unvisited enemies keep altar dormant; attacks are staggered',()=>fixture(g=>{
 Object.assign(g.player,{x:2900,y:700,invincible:100});advanceShrine(g,.01);
 assert.ok(g.shrine.pending.length>0);assert.equal(activateAltar(g),false);advance(g,2.5);
 assert.ok(g.spiders.filter(flameCommitted).length<=1);assert.equal(g.progress.shrineAltarActive,false);assert.equal(shrineSummary(g).remaining,8);
}));
test('final genuine strike activates altar, cleans effects, grants second rune once and saves completion',()=>fixture((g,storage)=>{
 clear(g);assert.equal(g.progress.shrineAltarActive,true);assert.deepEqual(g.progress.portalRunes,['ember','shrine-flame']);
 assert.equal(g.progress.portalRunes.length,2);assert.ok(g.progress.clearedEncounters.includes('forgotten-shrine'));
 assert.equal(activateAltar(g),false);const saved=loadProgress(storage);assert.equal(saved.shrineDefeated.length,8);assert.equal(saved.shrineAltarActive,true);
 Object.assign(g.player,{x:3980,y:700,grounded:true});advanceShrine(g,.01);assert.equal(g.mode,'playing');assert.equal(g.encounter,'sanctuary');assert.equal(g.player.x,300);
}));
test('altar activation callback and rune remain exactly once through retries, reload and Replay Shrine',()=>{
 const storage=memory();fixture(g=>{let events=0;g.options.onAltarActivated=()=>events++;clear(g);advanceShrine(g,.1);assert.equal(events,1);
   const previous=[...g.progress.defeatedEnemies];g.replayLevel();assert.equal(g.encounter,'shrine');assert.equal(shrineSummary(g).remaining,8);
   assert.deepEqual(g.progress.defeatedEnemies,previous);assert.deepEqual(g.progress.portalRunes,['ember','shrine-flame']);clear(g);assert.equal(events,2);assert.equal(g.progress.portalRunes.length,2);
 },storage);
 fixture(g=>{let events=0;g.options.onAltarActivated=()=>events++;advance(g,.1);assert.equal(g.progress.shrineAltarActive,true);assert.equal(events,0);assert.equal(g.spiders.length,0);},storage);
});
test('death, fall and restart use safe Shrine checkpoint, clear hazards/input/form and retain previous defeats',()=>fixture(g=>{
 g.player.x=600;advanceShrine(g,.01);kill(g,g.spiders[0]);g.keys.add('KeyJ');g.energy=100;g.transform();g.hazards.push({life:1});
 Object.assign(g.player,{x:1000,y:1400,hp:80});g.update(1/120);
 assert.equal(g.player.x,300);assert.equal(g.player.y,700);assert.equal(g.player.hp,68);assert.equal(g.overdriveRemaining,0);assert.equal(g.keys.size,0);assert.equal(g.hazards.length,0);
 assert.equal(g.progress.shrineDefeated.length,1);assert.equal(g.progress.defeatedEnemies.length,12);
 g.finish('enemy');g.restart();assert.equal(g.player.hp,100);assert.equal(g.player.x,300);assert.equal(g.progress.shrineDefeated.length,1);
}));
test('Shrine backtracking returns to cleared Bridge without re-entering immediately or blocking old portal',()=>fixture(g=>{
 Object.assign(g.player,{x:140,y:700,grounded:true});g.update(1/120);assert.equal(g.encounter,'bridge');assert.equal(g.player.x,4300);
 assert.equal(levelSummary(g).remaining,0);updatePortal(g);assert.equal(g.progress.portalActivated,true);
 g.player.x=4500;advanceBridge(g,.01);assert.equal(g.encounter,'shrine');assert.equal(shrineSummary(g).remaining,8);
}));
test('pause freezes Shrine spawns, creature animation, cooldowns and form duration',()=>fixture(g=>{
 g.player.x=1200;advanceShrine(g,.01);const before=JSON.stringify(g.shrine);g.energy=100;g.transform();g.pause();advance(g,4);
 assert.equal(JSON.stringify(g.shrine),before);assert.equal(g.overdriveRemaining,12);g.resume();advance(g,.2);assert.ok(g.overdriveRemaining<12);
}));
test('continuous Shrine floor has no collision holes at visual tile seams; balconies allow S+K return',()=>fixture(g=>{
 for(const x of [720,1360,2000,2640,3280]){Object.assign(g.player,{x,y:700,vx:0,vy:0,grounded:true});for(let i=0;i<180;i++)g.physics(g.player,1/120);assert.equal(g.player.y,700);assert.equal(g.player.grounded,true);}
 for(const platform of createShrinePlatforms().filter(p=>!p.solid)){
  Object.assign(g.player,{x:platform.x+platform.w/2,y:platform.y,vx:0,vy:0,grounded:true});assert.equal(g.dropThrough(),true);
  for(let i=0;i<150;i++)g.physics(g.player,1/120);assert.equal(g.player.y,700);assert.equal(g.player.hp,100);
 }
}));
for(const transformed of [false,true])test(`Shrine balcony jumps and return traversal use current ${transformed?'transformed':'normal'} physics`,()=>fixture(g=>{
 const pfs=createShrinePlatforms();
 for(const [from,to] of [[0,6],[6,7],[7,8],[3,9],[9,10],[10,11]]){
   g.restart();g.shrine.triggered=[0,1,2,3];g.progress.shrineDefeated=SHRINE_ROSTER.map(e=>e.id);
   if(transformed){g.energy=100;g.transform();}
   const a=pfs[from],b=pfs[to],p=g.player;let x=Math.max(a.x+70,Math.min(a.x+a.w-70,b.x-70));
   Object.assign(p,{x,y:a.y,vx:385,vy:0,grounded:true});g.move(1,true);g.jump();let landed=false;
   for(let n=0;n<250;n++){if(n===30)g.jump();if(p.x>b.x+b.w/2-35)g.move(1,false);g.update(1/120);if(p.grounded&&p.y===b.y&&p.x>b.x+15&&p.x<b.x+b.w-15){landed=true;break;}}
   assert.ok(landed,`${from}->${to} x=${p.x} y=${p.y}`);
 }
}));
test('actual render dispatches Flame atlas and stage decorations without using baked volley release embers',()=>fixture(g=>{
 g.player.x=600;advanceShrine(g,.01);const image={sprite:'flame'};g.assets['flame-sprite-enemy']=image;let calls=0;
 const gradient={addColorStop(){}};g.ctx=new Proxy({drawImage(img){if(img===image)calls++;},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}},{get(t,k){return k in t?t[k]:()=>{};}});
 g.scale=1;g.offsetX=0;g.offsetY=0;g.render();assert.equal(calls,1);g.spiders[0].state='volley';assert.equal(flameFrame(g.spiders[0]),14);
}));
test('actual final Blade Slash contact activates altar once and removes hostile attacks',()=>fixture(g=>{
 g.progress.shrineDefeated=SHRINE_ROSTER.slice(0,7).map(e=>e.id);
 g.player.x=3400;advanceShrine(g,3);const enemy=g.enemyActors()[0];assert.equal(enemy.id,'shrine-flame-8');
 enemy.hp=10;enemy.cooldown=100;g.player.invincible=100;g.player.dir=1;
 let events=0;g.options.onAltarActivated=()=>events++;
 g.projectiles.push({owner:'enemy',source:enemy,sourceId:enemy.id,kind:'ember-volley',x:3800,y:650,vx:0,vy:0,life:3,radius:10,damage:7,strength:1});
 g.attack('slash');advance(g,.1);assert.equal(enemy.hp,0);assert.equal(g.progress.shrineAltarActive,true);assert.equal(events,1);
 assert.equal(g.projectiles.length,0);advanceShrine(g,.1);assert.equal(events,1);assert.equal(g.progress.portalRunes.filter(r=>r==='shrine-flame').length,1);
}));
test('Flame atlas retains actual RGBA source, twenty bounds, fixed body scale and transparent empty areas',async()=>{
 const source=await readFile(new URL('../assets/flame-sprite-enemy.png',import.meta.url));
 assert.equal(source.readUInt32BE(16),1402);assert.equal(source.readUInt32BE(20),1122);assert.equal(source[25],6);
 assert.equal(flameFrames.length,20);assert.equal(flameAtlas.naturalFacing,1);assert.ok(flameAtlas.transparentPixels>1000000);
 for(const f of flameFrames)assert.ok(f.x>=0&&f.y>=0&&f.x+f.w<=1402&&f.y+f.h<=1122);
 const original=await readFile('C:/Users/chowd/AppData/Local/Temp/codex-clipboard-c34572ea-29c6-4e61-9aea-fa4a3d1a1b84.png');
 assert.equal(createHash('sha256').update(source).digest('hex'),createHash('sha256').update(original).digest('hex'));
});
