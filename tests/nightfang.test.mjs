import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ArenaGame} from '../game.js';
import {HUNT_TUNING as T,beginNightfangAttack,updateNightfang,releasePack,advanceHunt,updateHuntWolf,huntCommitted} from '../nightfang.js';
import {NIGHTFANG_ATLASES,nightfangFrame,drawNightfang,drawHuntAttack,drawHuntWorld} from '../nightfang-sprites.js';
import {resolveCombat} from '../combat.js';
import {loadProgress} from '../nest.js';
import {CANOPY_ROSTER,advanceCanopy} from '../canopy.js';
import {HERO_BODY_HEIGHT,NIGHTFANG_SCALE} from '../nightfang-geometry.js';
import {decodeRGBA} from './png.mjs';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const seed={clearedEncounters:['spider-nest','broken-skybridge','forgotten-shrine','stone-golem-sanctuary','whispering-canopy'],portalRunes:['ember','shrine-flame','sanctuary-stone'],forestRosterVersion:2,forestDefeated:CANOPY_ROSTER.map(a=>a.id),forestComplete:true};
const memory=(extra={})=>({value:JSON.stringify({...seed,...extra}),getItem(){return this.value;},setItem(_,v){this.value=v;}});
function fixture(run,mode='nightfang-practice',storage=memory()){
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});g.setSound(false);
 assert.equal(g.selectEncounter(mode),true);g.start();g.player.x=1100;
 try{run(g,g.spiders.find(a=>a.kind==='nightfang'),storage);}finally{g.destroy();}
}
function advance(g,time,each=()=>{}){for(let n=0;n<Math.round(time*120);n++){g.update(1/120);each();}}
const kill=(g,a)=>{a.invincible=0;a.guarding=false;g.hit(a,100000,1,'slash',{owner:'player',source:g.player});};

test('campaign entry follows the actual cleared forest exit and retains prior progress',()=>fixture(g=>{
 g.selectEncounter('canopy',{travel:true});g.start();Object.assign(g.player,{x:6800,y:900,grounded:true,hp:77});g.energy=100;g.transform();
 advanceCanopy(g,.01);assert.equal(g.encounter,'moonlit');assert.equal(g.mode,'playing');assert.equal(g.player.hp,77);assert.equal(g.overdriveRemaining,12);
 assert.equal(g.progress.checkpoint,'moonlit-entrance');assert.equal(g.spiders.filter(a=>a.kind==='nightfang').length,1);assert.equal(g.progress.portalRunes.length,3);assert.equal(g.gate,null);
}));
test('practice always available but campaign remains locked before forest completion',()=>{
 const storage=memory({clearedEncounters:[],forestComplete:false,forestDefeated:[]});fixture((g)=>{assert.equal(g.selectEncounter('moonlit'),false);},'nightfang-practice',storage);
});
test('three claw strikes have separate finite contact windows and distinct hit tracking',()=>fixture((g,a)=>{
 g.player.invincible=100;beginNightfangAttack(g,a,'claw');advance(g,.43);assert.equal(g.attackVolumes.length,0);
 const strikes=new Set();advance(g,.9,()=>{for(const v of g.attackVolumes)if(v.type==='nightfang-claw')strikes.add(v);});
 assert.equal(strikes.size,3);assert.deepEqual([...strikes].map(v=>v.strength),[1,1,2]);assert.equal(a.state,'recover');
 assert.ok([...strikes].every(v=>v.source===a&&v.sourceId===a.id&&v.max===T.clawWindow));
}));
test('claw event counts are independent of simulation step',()=>{
 for(const dt of [1/30,1/60,1/120])fixture((g,a)=>{g.player.invincible=100;beginNightfangAttack(g,a,'claw');for(let t=0;t<1.4;t+=dt)updateNightfang(g,a,dt);assert.equal(g.attackVolumes.filter(v=>v.type==='nightfang-claw').length,3);});
});
test('Sonic Howl anticipates, releases one owned tier-II travelling projectile and recovers',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'howl');g.player.invincible=100;advance(g,.62);assert.equal(g.projectiles.length,0);advance(g,.08);
 assert.equal(g.projectiles.length,1);const p=g.projectiles[0];assert.equal(p.strength,2);assert.equal(p.source,a);const x=p.x;advance(g,.1);assert.ok(p.x<x);
}));
test('half-health phase transition runs once without healing; lethal damage takes priority',()=>fixture((g,a)=>{
 g.hit(a,a.maxHp*.5+1,1,'slash',{owner:'player'});const hp=a.hp;assert.equal(a.phase,2);assert.equal(a.transitionCount,1);assert.equal(a.state,'transition');
 g.player.invincible=100;advance(g,1);assert.equal(a.hp,hp);a.invincible=0;g.hit(a,1,1,'slash',{owner:'player'});assert.equal(a.transitionCount,1);
 kill(g,a);assert.equal(a.hp,0);assert.equal(a.state,'defeated');assert.equal(g.hunt.darkness,0);
}));
test('a lethal phase-one hit cannot resurrect or start transition',()=>fixture((g,a)=>{
 kill(g,a);advance(g,.3);assert.equal(a.hp,0);assert.equal(a.transitionCount,0);assert.equal(g.hunt.bossDead,true);
}));
test('charged beam locks direction, has one tier-III activation, then a punishable recovery',()=>fixture((g,a)=>{
 g.player.invincible=100;beginNightfangAttack(g,a,'beam');const dir=a.commitDir;g.player.x=a.x+300;advance(g,.96);assert.equal(g.attackVolumes.length,0);advance(g,.08);
 const v=g.attackVolumes.find(v=>v.type==='nightfang-beam');assert.ok(v);assert.equal(v.dir,dir);assert.equal(v.strength,3);assert.equal(v.max,T.beamDuration);
 g.player.x=a.x-200;g.player.invincible=0;resolveCombat(g);const hp=g.player.hp;assert.ok(hp<100);g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,hp);
 advance(g,.35);assert.equal(a.state,'recover');
}));
test('nightfall stalks without teleporting, shows an ambush wind-up and freezes wolves',()=>fixture((g,a)=>{
 const wolves=releasePack(g,a);g.player.invincible=100;const warnings=[];g.tone=(...args)=>warnings.push(args);
 beginNightfangAttack(g,a,'nightfall');const x=a.x;advance(g,.85);assert.equal(a.attackKind,'lunge');assert.equal(a.state,'windup');assert.ok(Math.abs(a.x-x)<100);assert.ok(warnings.length>=2);
 assert.ok(wolves.every(w=>!['wolf-windup','pounce'].includes(w.state)));assert.ok(g.hunt.darkness>0);
 advance(g,3.3);assert.equal(g.hunt.darkness,0);assert.equal(huntCommitted(a),false);
}));
test('hidden boss still takes damage and parried lunge grants Counter Charge plus recovery',()=>fixture((g,a)=>{
 g.energy=100;g.transform();g.player.formPhase=null;
 beginNightfangAttack(g,a,'nightfall');g.player.invincible=100;advance(g,1.5);assert.equal(a.attackKind,'lunge');assert.equal(a.state,'active');
 const hp=a.hp;a.invincible=0;g.hit(a,10,1,'slash',{owner:'player'});assert.equal(a.hp,hp-10);
 const v=g.attackVolumes.find(v=>v.type==='nightfang-lunge');Object.assign(g.player,{x:a.x-50,dir:1,guarding:true,guardTime:.05,invincible:0});
 const result=g.hit(g.player,v.damage,-1,v.type,v);assert.equal(result.outcome,'parried');assert.equal(g.counterCharge,2);assert.equal(a.state,'stagger');assert.equal(g.hunt.darkness,0);assert.ok(a.recovery>=.8);assert.equal(v.life,0);
}));
test('successful stronger clash cancels the ambush and restores lighting',()=>fixture((g,a)=>{
 g.player.invincible=100;beginNightfangAttack(g,a,'nightfall');advance(g,1.5);const v=g.attackVolumes.find(v=>v.type==='nightfang-lunge');
 g.attackVolumes.push({owner:'player',x:v.x,y:v.y,radius:50,strength:3,damage:0,life:.2});resolveCombat(g);assert.equal(v.cancelled,true);advance(g,.02);assert.equal(g.hunt.darkness,0);assert.equal(a.state,'recover');
}));
test('pack releases atomically with stable IDs, two-wolf cap and only two successful calls',()=>fixture((g,a)=>{
 const first=releasePack(g,a);assert.equal(first.length,2);assert.equal(a.packCalls,1);assert.equal(g.hunt.committedWolves.size,2);
 assert.equal(releasePack(g,a).length,0);assert.equal(a.packCalls,1);
 kill(g,first[0]);const second=releasePack(g,a);assert.equal(second.length,1);assert.equal(a.packCalls,2);assert.equal(g.spiders.filter(w=>w.kind==='hunt-wolf'&&w.hp>0).length,2);
 for(const w of g.spiders.filter(w=>w.kind==='hunt-wolf'))kill(g,w);assert.equal(releasePack(g,a).length,0);assert.equal(new Set(g.spiders.map(w=>w.id)).size,g.spiders.length);
}));
test('boss death cancels unreleased summon without consuming call budget',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'pack');advance(g,.4);kill(g,a);advance(g,1);assert.equal(a.packCalls,0);assert.equal(g.spiders.filter(w=>w.kind==='hunt-wolf').length,0);assert.equal(g.hunt.exitActive,true);
}));
test('boss death leaves committed wolves clearable; final genuine defeat opens exit exactly once',()=>fixture((g,a)=>{
 const wolves=releasePack(g,a);beginNightfangAttack(g,a,'nightfall');kill(g,a);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,false);assert.equal(g.hunt.darkness,0);
 kill(g,wolves[0]);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,false);kill(g,wolves[1]);advanceHunt(g,.01);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,true);assert.equal(g.hunt.clearCount,1);
}));
test('culling a committed wolf is not defeat, and unused summon budget never blocks completion',()=>fixture((g,a)=>{
 const wolves=releasePack(g,a);kill(g,a);kill(g,wolves[0]);g.spiders=g.spiders.filter(w=>w!==wolves[1]);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,false);
 g.spiders.push(wolves[1]);kill(g,wolves[1]);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,true);assert.equal(a.packCalls,1);
}));
test('wolves telegraph, pounce, emit one bounded bite and share attack commitments',()=>fixture((g,a)=>{
 const wolves=releasePack(g,a);a.cooldown=100;a.state='idle';g.player.x=wolves[0].x-160;g.player.invincible=100;
 wolves.forEach(w=>w.cooldown=0);advance(g,.05);assert.equal(wolves.filter(huntCommitted).length,1);
 const bite=new Set();advance(g,1.1,()=>{for(const v of g.attackVolumes)if(v.type==='wolf-bite')bite.add(v);});assert.equal(bite.size,1);assert.equal([...bite][0].max,.16);
 const w=wolves[0];kill(g,w);const count=g.attackVolumes.length;updateHuntWolf(g,w,1);assert.equal(g.attackVolumes.length,count);
}));
test('Sonic Howl obeys guard, parry, Flash Step and equal-power clashes',()=>{
 for(const defense of ['guard','parry','dash','clash'])fixture((g,a)=>{
  beginNightfangAttack(g,a,'howl');updateNightfang(g,a,.66);const p=g.projectiles[0];Object.assign(p,{x:g.player.x+10,previousX:g.player.x+10,y:835,previousY:835});
  g.player.dir=1;if(defense==='guard'||defense==='parry')Object.assign(g.player,{guarding:true,guardTime:defense==='parry'?.05:1});
  if(defense==='dash')g.dash();if(defense==='clash')g.projectiles.push({owner:'player',x:p.x,y:p.y,radius:30,strength:2,damage:1,life:1});
  resolveCombat(g);assert.equal(g.player.hp,defense==='guard'?97:100);
 });
});
for(const transformed of [false,true])test(`${transformed?'Overdrive':'normal'} attacks hit boss and wolves through shared combat`,()=>fixture((g,a)=>{
 const wolves=releasePack(g,a);g.player.x=1400;g.player.dir=1;
 for(const [i,w] of wolves.entries()){w.x=w.homeX=1450+i*50;w.cooldown=100;}a.cooldown=100;
 if(transformed){g.energy=100;g.transform();g.player.formPhase=null;g.player.actionTime=0;}
 assert.equal(g.attack('orbit'),true);advance(g,.3);assert.ok(a.hp<a.maxHp);assert.ok(wolves.every(w=>w.hp<w.maxHp));
}));
test('pause freezes darkness and pending summons; retry clears pack, cast, attacks and budgets',()=>fixture((g,a)=>{
 releasePack(g,a);beginNightfangAttack(g,a,'nightfall');const dark=g.hunt.darkness;g.pause();g.update(2);assert.equal(g.hunt.darkness,dark);assert.equal(a.stateTime,0);
 g.resume();g.restart();assert.equal(g.hunt.darkness,0);assert.equal(g.spiders.length,1);assert.equal(g.spiders[0].packCalls,0);assert.equal(g.hunt.committedWolves.size,0);assert.equal(g.attackVolumes.length,0);
}));
test('campaign completion persists once; reload keeps exit open and replay changes no permanent progress',()=>fixture((g,a,storage)=>{
 let clears=0;g.options.onMoonlitClear=()=>clears++;kill(g,a);advanceHunt(g,.01);advanceHunt(g,.01);assert.equal(clears,1);assert.equal(loadProgress(storage).moonlitComplete,true);
 const permanent=JSON.parse(storage.value).permanent;g.replayLevel();assert.equal(g.encounter,'moonlit');assert.equal(g.spiders.length,1);assert.equal(loadProgress(storage).moonlitComplete,false);kill(g,g.spiders[0]);advanceHunt(g,.01);assert.deepEqual(JSON.parse(storage.value).permanent,permanent);
 g.selectEncounter('moonlit');g.start();assert.equal(g.hunt.exitActive,true);assert.equal(g.spiders.length,0);
},'moonlit'));
test('all three atlases preserve dimensions, source bounds and transparent openings',()=>{
 for(const [name,atlas] of Object.entries(NIGHTFANG_ATLASES)){
  const p=decodeRGBA(readFileSync(new URL('../assets/'+name+'.png',import.meta.url)));assert.equal(p.width,atlas.width);assert.equal(p.height,atlas.height);assert.equal(p.data[3],0);
  for(const f of atlas.frames){assert.ok(f.x+f.w<=p.width&&f.y+f.h<=p.height);assert.ok(f.foot.x<f.w&&f.foot.y<f.h);}
 }
 const fx=decodeRGBA(readFileSync(new URL('../assets/nightfang-effects.png',import.meta.url)));assert.ok(fx.data[(355*fx.width+367)*4+3]<8);
 assert.equal(T.height/HERO_BODY_HEIGHT,2);assert.equal(T.wolfHeight,55);assert.equal(NIGHTFANG_ATLASES['nightfang-boss-combat'].scale,NIGHTFANG_SCALE);
});
test('render paths execute every boss/wolf phase, beam, darkness and corrected Overdrive asset lookup',()=>fixture((g,a)=>{
 const calls=[];const c=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:10}):(...args)=>calls.push([key,...args]),set:()=>true});
 for(const name of Object.keys(NIGHTFANG_ATLASES))g.assets[name]={name};
 for(const state of ['idle','move','windup','active','stalk','recover','stagger','transition'])for(const type of ['claw','howl','beam','lunge','pack']){
  Object.assign(a,{state,attackKind:type,clawIndex:1,commitDir:-1});g.hunt.darkness=4;drawNightfang(c,g,a);
 }
 drawHuntWorld(c,g);drawHuntAttack(c,g.assets,{type:'nightfang-beam',x:500,y:800,length:1000,dir:-1,life:.2});
 const image={name:'correct-overdrive'};g.assets['crimson-overdrive-effects']=image;g.drawProjectile(c,{odEffect:'lance',x:100,y:100,dir:1,life:1,max:1});
 assert.ok(calls.some(call=>call[0]==='drawImage'&&call[1]===image));
 const wolf=releasePack(g,a)[0];drawNightfang(c,g,wolf);assert.ok(nightfangFrame(wolf)>=0);
}));
