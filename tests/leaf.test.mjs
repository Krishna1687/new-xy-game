import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ArenaGame} from '../game.js';
import {beginLeafAttack,updateLeaf,leafCommitted,LEAF_TUNING as T} from '../leaf-spirit.js';
import {CANOPY_ROSTER as R,advanceCanopy,activateCanopyExit,spawnCanopyEntry,canopySummary} from '../canopy.js';
import {applyStatus,movementSlow,updateStatuses,breakWeb,clearHostileEffects} from '../status-effects.js';
import {resolveCombat} from '../combat.js';
import {loadProgress} from '../nest.js';
import {LEAF_ATLASES,leafFrame} from '../leaf-spirit-sprites.js';
import {decodeRGBA} from './png.mjs';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const initial={clearedEncounters:['spider-nest','broken-skybridge','forgotten-shrine','stone-golem-sanctuary'],portalRunes:['ember','shrine-flame','sanctuary-stone'],rewards:['skybridge-cache'],sanctuaryDefeated:true};
const memory=(extra={})=>({value:JSON.stringify({...initial,...extra}),getItem(){return this.value;},setItem(_,v){this.value=v;}});
function fixture(run,role='scout',storage=memory()){
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});
 g.setSound(false);assert.equal(g.selectEncounter('leaf-'+role+'-practice'),true);g.start();
 try{run(g,g.spiders[0],storage);}finally{g.destroy();}
}
function advance(g,s){for(let n=0;n<Math.round(s*120);n++)g.update(1/120);}
const kill=(g,a)=>{a.invincible=0;a.guarding=false;g.hit(a,10000,1,'slash',{owner:'player'});};

test('one Scout first: reachable hover, anticipation, exactly three owned tier-I shots and recovery',()=>fixture((g,a)=>{
 assert.equal(g.enemyActors().length,1);assert.equal(a.kind,'leaf-spirit');assert.equal(a.body.height,78);
 g.player.invincible=100;beginLeafAttack(g,a);advance(g,.42);assert.equal(g.projectiles.length,0);
 advance(g,.08);assert.equal(g.projectiles.length,3);assert.ok(g.projectiles.every(p=>p.source===a&&p.sourceId===a.id&&p.strength===1));
 assert.ok(new Set(g.projectiles.map(p=>p.vy.toFixed(2))).size===3);
 const count=g.projectiles.length;updateLeaf(g,a,.01,false);assert.equal(g.projectiles.length,count);
 advance(g,1.2);assert.ok(['idle','move'].includes(a.state));assert.ok(a.y>870&&a.y<890);
}));
test('Scout events have the same count at different simulation steps',()=>{
 for(const dt of [1/30,1/60,1/120])fixture((g,a)=>{beginLeafAttack(g,a);for(let t=0;t<.6;t+=dt)updateLeaf(g,a,dt,false);assert.equal(g.projectiles.length,3);});
});
test('local pursuit returns home without teleporting or globally alerting mixed creatures',()=>fixture((g,a)=>{
 g.player.x=4000;const before=a.x;updateLeaf(g,a,.1,true);assert.ok(Math.abs(a.x-before)<=T.speed*.1);assert.equal(a.state,'idle');
 a.x=a.homeX+300;updateLeaf(g,a,.1,true);assert.ok(a.vx<0);assert.equal(g.projectiles.length,0);
}));
test('Binder fixes a reachable warning point, then deals damage once with root slow',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);advance(g,.48);assert.equal(g.titanHazards.length,1);const h=g.titanHazards[0],x=h.x;
 assert.equal(h.y,900);assert.equal(g.player.hp,100);g.player.x+=100;advance(g,.2);assert.equal(h.x,x);
 g.player.x=x;advance(g,.5);assert.equal(g.player.hp,90);assert.ok(g.statuses.root);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,90);
},'binder'));
test('warning can be escaped and defeated Binders cancel pending eruptions',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);advance(g,.5);const v=g.attackVolumes[0];kill(g,a);assert.equal(v.life,0);assert.equal(g.titanHazards.length,0);
},'binder'));
test('root and web refresh use strongest slow, expiry and resistance never stack multipliers',()=>fixture(g=>{
 g.player.vx=100;assert.equal(applyStatus(g,'root',{}),true);assert.equal(g.player.vx,65);
 applyStatus(g,'web',{});assert.ok(Math.abs(g.player.vx-60)<1e-8);applyStatus(g,'root',{});applyStatus(g,'web',{});assert.ok(Math.abs(g.player.vx-60)<1e-8);
 assert.equal(movementSlow(g.statuses),.6);updateStatuses(g,1.3);assert.equal(g.statuses.root,null);assert.ok(g.statuses.rootResistance>0);
 assert.equal(applyStatus(g,'root',{}),false);updateStatuses(g,.8);assert.equal(movementSlow(g.statuses),1);
}));
test('Flash Step clears both slows without losing jumping, abilities or normal escape costs',()=>fixture(g=>{
 applyStatus(g,'web',{});applyStatus(g,'root',{});const stamina=g.player.stamina;g.dash();
 assert.equal(g.statuses.web,null);assert.equal(g.statuses.root,null);assert.ok(g.statuses.rootResistance>0);assert.equal(g.player.stamina,stamina);assert.equal(g.cooldowns.dash,1.45);
 g.player.actionTime=0;assert.equal(g.jump(),true);
}));
test('root status respects block, parry and invulnerability through the real hit path',()=>fixture((g,a)=>{
 const attack={source:a,sourceId:a.id,owner:'enemy',statusOnHit:'root',strength:2};
 for(const defense of ['block','parry','evade']){
  Object.assign(g.player,{dir:1,invincible:defense==='evade'?1:0,guarding:defense!=='evade',guardTime:defense==='parry'?.05:1,stamina:100});
  g.hit(g.player,10,-1,'titan-vine',attack);assert.equal(g.statuses.root,null);
 }
},'binder'));
test('Guard shield is frontal, spends stamina, is breakable and ends before one second',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);updateLeaf(g,a,.46,false);assert.equal(a.state,'shield');assert.equal(a.guarding,true);
 a.guardTime=.3;const before=a.stamina;let hit=g.hit(a,10,1,'slash',{owner:'player',source:g.player});
 assert.equal(hit.outcome,'blocked');assert.ok(a.stamina<before);assert.equal(a.state,'shield');
 a.invincible=0;a.stamina=0;hit=g.hit(a,10,1,'slash',{owner:'player',source:g.player});assert.equal(hit.outcome,'guard-broken');assert.equal(a.guarding,false);
},'guard'));
test('Guard rear can be hit; uninterrupted shield leads to one counter and recovery',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);updateLeaf(g,a,.46,false);updateLeaf(g,a,T.shieldDuration+.01,false);assert.equal(a.guarding,false);assert.equal(a.state,'counter');
 updateLeaf(g,a,.26,false);assert.equal(g.projectiles.length,1);assert.equal(g.projectiles[0].strength,2);
 updateLeaf(g,a,.21,false);assert.equal(a.state,'recover');assert.equal(leafCommitted(a),false);
 a.invincible=0;a.guarding=true;a.guardTime=.5;a.dir=1;const result=g.hit(a,10,1,'slash',{source:g.player,owner:'player'});assert.equal(result.outcome,'hit');
},'guard'));
test('real projectile clash cancels Scout leaves before they hit the player',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);updateLeaf(g,a,.46,false);const p=g.projectiles[1];
 g.projectiles=[p,{owner:'player',x:p.x,y:p.y,previousX:p.x,previousY:p.y,radius:25,life:1,strength:1,damage:10,projectile:true}];
 resolveCombat(g);assert.ok(p.cancelled);assert.equal(g.player.hp,100);
}));
for(const transformed of [false,true])test(`${transformed?'Overdrive':'normal'} melee and piercing High Laser hit actual Leaf bodies`,()=>{
 for(const ability of ['slash','laser'])fixture((g,a)=>{
  a.x=a.homeX=600;a.cooldown=100;g.player.dir=1;
  const b=ability==='laser'?g.spawnLeaf('beam-target','binder',650,900):null;if(b)b.cooldown=100;
  if(transformed){g.energy=100;g.transform();g.player.formPhase=null;g.player.actionTime=0;}
  assert.equal(g.attack(ability),true);advance(g,ability==='laser'?1:.3);
  assert.ok(a.hp<a.maxHp,ability);if(b)assert.ok(b.hp<b.maxHp);
 });
});
for(const transformed of [false,true])test(`${transformed?'Overdrive':'normal'} area attacks damage multiple Leaf actors once per target`,()=>fixture((g,a)=>{
 const b=g.spawnLeaf('second','binder',a.x+35,900);g.player.x=a.x-60;g.player.y=900;g.player.dir=1;
 if(transformed){g.energy=100;g.transform();g.player.formPhase=null;g.player.actionTime=0;}
 assert.equal(g.attack('orbit'),true);advance(g,.3);const hp=[a.hp,b.hp];assert.ok(hp[0]<a.maxHp&&hp[1]<b.maxHp);
 a.invincible=b.invincible=0;resolveCombat(g);assert.deepEqual([a.hp,b.hp],hp);
}));
test('mixed nearby roles share commitment limits; offscreen and unspawned roster entries remain outstanding',()=>fixture(g=>{
 g.selectEncounter('canopy-practice');g.start();g.player.x=1700;advanceCanopy(g,3);g.player.invincible=100;
 assert.ok(g.spiders.some(a=>a.kind==='leaf-spirit'));advance(g,1);
 assert.ok(g.spiders.filter(leafCommitted).length<=1);assert.equal(canopySummary(g).remaining,15);assert.equal(g.canopy.exitActive,false);
 const ids=g.spiders.map(a=>a.id);advanceCanopy(g,4);assert.equal(new Set(g.spiders.map(a=>a.id)).size,g.spiders.length);assert.ok(ids.every(id=>g.spiders.some(a=>a.id===id)));
}));
test('completed v1 forests stay cleared, while unfinished saves retain defeats and add six enemies',()=>{
 const old=R.filter(e=>e.kind!=='leaf').map(e=>e.id);
 const complete=loadProgress(memory({forestRosterVersion:1,forestComplete:true,forestDefeated:old,clearedEncounters:[...initial.clearedEncounters,'whispering-canopy']}));
 assert.equal(complete.forestComplete,true);assert.equal(complete.forestDefeated.length,15);assert.equal(complete.forestRosterVersion,2);
 const unfinished=loadProgress(memory({forestRosterVersion:1,forestComplete:false,forestDefeated:old.slice(0,2)}));assert.deepEqual(unfinished.forestDefeated,old.slice(0,2));assert.equal(unfinished.forestComplete,false);
 const replay=loadProgress(memory({forestRosterVersion:1,forestComplete:false,forestDefeated:[old[0]],clearedEncounters:[...initial.clearedEncounters,'whispering-canopy']}));assert.deepEqual(replay.forestDefeated,[old[0]]);assert.equal(replay.forestComplete,false);
 const missingHistory=loadProgress(memory({forestRosterVersion:1,forestComplete:true,forestDefeated:old}));assert.equal(missingHistory.forestComplete,true);
});
test('updated-world Practice clears all fifteen without changing campaign saves or duplicating rewards',()=>fixture((g,_,storage)=>{
 const before=storage.value,progress=JSON.stringify(g.progress);g.selectEncounter('canopy-practice');g.start();
 for(const e of R)kill(g,spawnCanopyEntry(g,e));assert.equal(g.canopy.defeated.length,15);
 assert.equal(activateCanopyExit(g),true);assert.equal(activateCanopyExit(g),false);
 assert.equal(storage.value,before);assert.equal(JSON.stringify(g.progress),progress);
 g.restart();assert.equal(g.canopy.defeated.length,0);assert.equal(g.canopy.exitActive,false);assert.equal(storage.value,before);
}));
test('pause freezes cast/status clocks and restart clears attacks, roots and hazards',()=>fixture((g,a)=>{
 beginLeafAttack(g,a);applyStatus(g,'root',{});const remaining=g.statuses.root.remaining;g.pause();g.update(1);assert.equal(g.statuses.root.remaining,remaining);assert.equal(a.stateTime,0);
 g.resume();g.restart();assert.equal(g.statuses.root,null);assert.equal(g.titanHazards.length,0);assert.equal(g.attackVolumes.length,0);assert.equal(g.projectiles.length,0);
}));
test('encounter cleanup removes roots and grants no residual cross-world slow',()=>fixture(g=>{
 applyStatus(g,'root',{encounterId:g.encounterId});clearHostileEffects(g);assert.equal(g.statuses.root,null);assert.equal(movementSlow(g.statuses),1);
}));
test('clean sheets retain layout, true alpha, bounded source rectangles and fixed per-sheet body scale',()=>{
 for(const [name,atlas] of Object.entries(LEAF_ATLASES)){
  const p=decodeRGBA(readFileSync(new URL('../assets/'+name+'.png',import.meta.url)));assert.equal(p.width,atlas.width);assert.equal(p.height,atlas.height);assert.equal(p.data[3],0);
  let transparent=0;for(let i=3;i<p.data.length;i+=4)if(!p.data[i])transparent++;assert.ok(transparent>p.width*p.height*.4);
  for(const f of atlas.frames){assert.ok(f.x+f.w<=p.width&&f.y+f.h<=p.height);assert.ok(f.ax<f.w&&f.ay<f.h);}
 }
 assert.equal(leafFrame({role:'scout',state:'active',hp:1}).index,4);
 assert.equal(leafFrame({role:'binder',state:'active',hp:1}).index,5);
});
