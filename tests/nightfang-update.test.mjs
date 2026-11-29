import test from 'node:test';
import assert from 'node:assert/strict';
import {ArenaGame} from '../game.js';
import {HUNT_TUNING as T,beginNightfangAttack,updateNightfang,updateNightfangWave,releasePack} from '../nightfang.js';
import {HERO_BODY_HEIGHT,NIGHTFANG_BODY_HEIGHT,NIGHTFANG_SCALE,nightfangPose,nightfangSocket} from '../nightfang-geometry.js';
import {planNightfangLeap,chooseNightfangLeap,beginNightfangLeap,landingSupported,physicsNightfang,observePlayer} from '../nightfang-motion.js';
import {NIGHTFANG_ATLASES,drawNightfang,drawHuntAttack} from '../nightfang-sprites.js';
import {resolveCombat,bodyHit} from '../combat.js';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
function fixture(run,random=()=>.5){
 const storage={value:null,getItem(){return this.value;},setItem(_,v){this.value=v;}};
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage,nightfangRandom:random});
 g.setSound(false);g.selectEncounter('nightfang-practice');g.start();const a=g.spiders[0];a.x=1700;g.player.x=2000;
 try{run(g,a);}finally{g.destroy();}
}
const advance=(g,s,each=()=>{})=>{for(let n=0;n<Math.round(s*120);n++){g.update(1/120);each();}};
test('source body spans measure 2:1 independently of padded cells and keep wolf scale',()=>fixture((g,a)=>{
 assert.equal(HERO_BODY_HEIGHT,110.08);assert.equal(NIGHTFANG_BODY_HEIGHT,220.16);assert.equal((218-62)*NIGHTFANG_SCALE/HERO_BODY_HEIGHT,2);
 assert.equal(a.body.height,220.16);assert.equal(a.body.halfWidth,58);assert.equal(NIGHTFANG_ATLASES['nightfang-wolf-minions'].scale,.43);
 assert.equal(NIGHTFANG_ATLASES['nightfang-movement-expansion'].scale,NIGHTFANG_SCALE);assert.equal(T.hp,680);assert.deepEqual(T.clawDamage,[8,8,14]);assert.equal(T.howlDamage,14);
}));
test('senses wait for reaction delay and only react to visible recent attack poses',()=>fixture((g,a)=>{
 a.cooldown=100;a.leapCooldown=100;g.player.action='slash';g.player.actionTime=.5;g.player.vx=120;
 advance(g,.1);assert.equal(a.observed,undefined);advance(g,.08);assert.equal(a.observed.attacking,true);assert.ok(a.observed.vx>0&&a.observed.vx<=120);
 g.player.x=3500;advance(g,1.3);assert.equal(a.observed,null);
 a.x=900;a.y=900;a.sensorTime=0;a.observations=[];a.observed=null;
 Object.assign(g.player,{x:800,y:620,action:'slash',actionTime:.5});observePlayer(g,a,.15,T);observePlayer(g,a,.15,T);
 assert.equal(a.observed.y,620);assert.equal(a.observed.attacking,false,'the balcony hides the attack pose, while local movement can still be sensed');
}));
test('pursuit is faster, has short bursts, and an unavailable fang falls back without deadlock',()=>fixture((g,a)=>{
 g.player.x=2200;a.cooldown=100;a.leapCooldown=100;advance(g,.2);assert.ok(Math.abs(a.vx)>T.speed);assert.ok(g.hunt.trails.length>0);
 a.state='idle';a.attackIndex=2;a.fangCooldown=10;a.cooldown=0;a.leapCooldown=100;g.player.x=a.x+220;advance(g,.2);assert.equal(a.attackKind,'howl');assert.equal(a.state,'windup');
}));
test('airborne observations select aimed pressure or reachable movement instead of ground claws',()=>fixture((g,a)=>{
 Object.assign(g.player,{y:620,vy:0,grounded:false});a.leapCooldown=100;a.cooldown=0;advance(g,.2);assert.equal(a.attackKind,'howl');assert.equal(a.state,'windup');
}));
for(const pattern of ['flank','over','retreat','pounce'])test(`${pattern} leap has supported clearance and locks a real ballistic landing`,()=>fixture((g,a)=>{
 a.leapCooldown=0;a.cooldown=100;a.observed={...g.player};const plan=planNightfangLeap(g,a,pattern,a.observed,T);assert.ok(plan,pattern);assert.ok(landingSupported(g,a,plan.x,plan.y));
 assert.ok(plan.flight>=.35&&plan.flight<=.65);assert.equal(plan.flight,T.leapFlights[pattern]);assert.equal(beginNightfangLeap(g,a,pattern,a.observed,T),true);
 const start=a.x;advance(g,T.leapCue+.04);assert.equal(a.state,'jump-air');const lock=a.jumpPlan;assert.ok(lock);assert.ok(Math.abs(a.x-start)<80);
 g.player.x=3000;advance(g,.12);assert.equal(a.jumpPlan,lock);assert.ok(a.y<900);
 let landed=false;advance(g,.7,()=>{if(a.grounded)landed=true;});assert.ok(landed);assert.ok(Math.abs(a.x-lock.x)<35,JSON.stringify({actual:a.x,plan:lock}));
}));
test('weighted selection excludes the recent repeat and respects per-pattern cooldowns',()=>fixture((g,a)=>{
 a.leapCooldown=0;a.observed={...g.player};a.patternHistory=['over'];const chosen=chooseNightfangLeap(g,a,a.observed,T);assert.ok(chosen&&chosen!=='over');
 a.patternCooldowns={flank:1,over:1,retreat:1,pounce:1};assert.equal(chooseNightfangLeap(g,a,a.observed,T),null);
}));
test('landing validation rejects unsupported, narrow and low-ceiling destinations',()=>fixture((g,a)=>{
 assert.equal(landingSupported(g,a,25,900),false);g.platforms.push({x:1800,y:790,w:300});assert.equal(landingSupported(g,a,1900,900),false);
 const p=planNightfangLeap(g,a,'pounce',{...g.player,x:1900},T);assert.equal(p,null);
}));
test('swept enlarged-body motion cannot cross a raised platform side or ceiling at burst speed',()=>fixture((g,a)=>{
 g.platforms=[{x:80,y:900,w:3440,solid:true},{x:1800,y:740,w:200}];a.x=1700;a.y=900;a.vx=1500;a.vy=0;
 physicsNightfang(g,a,.2);assert.ok(a.x+a.body.halfWidth<=1800);assert.equal(a.vx,0);
 a.x=1900;a.y=1000;a.vx=0;a.vy=-1200;physicsNightfang(g,a,.2);assert.ok(a.y-a.body.height>=768-1);assert.ok(a.vy>=0);
}));
test('low claw contacts originate at the rendered hand and hit grounded X-Man once per strike',()=>fixture((g,a)=>{
 g.player.x=a.x+100;g.player.invincible=100;beginNightfangAttack(g,a,'claw');advance(g,.48);const v=g.attackVolumes.find(v=>v.type==='nightfang-claw');assert.ok(v);
 const hand=nightfangSocket(a,'claw');assert.ok(Math.abs(v.x-hand.x)<1);assert.ok(Math.abs(v.y-hand.y)<1);assert.equal(v.socket,'claw');
 g.player.invincible=0;resolveCombat(g);assert.ok(g.player.hp<100);const hp=g.player.hp;g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,hp);
}));
test('Fang Strike warns, lowers its jaws, lunges and deals a real bounded mouth contact',()=>fixture((g,a)=>{
 g.player.x=a.x+120;g.player.invincible=100;assert.equal(beginNightfangAttack(g,a,'fang'),true);advance(g,.25);assert.equal(g.attackVolumes.length,0);
 advance(g,.06);const v=g.attackVolumes.find(v=>v.type==='nightfang-fang');assert.ok(v);assert.equal(v.socket,'mouth');const mouth=nightfangSocket(a,'mouth');assert.ok(Math.abs(v.y-mouth.y)<1);
 assert.ok(v.y>790&&v.y<880);g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,82);g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,82);
 advance(g,.3);assert.equal(a.state,'recover');
}));
test('Fang parry remains directional, opens punishment and grants existing Overdrive Counter Charge',()=>fixture((g,a)=>{
 g.energy=100;g.transform();g.player.formPhase=null;g.player.x=a.x+120;beginNightfangAttack(g,a,'fang');g.player.invincible=100;advance(g,.3);
 const v=g.attackVolumes.find(v=>v.type==='nightfang-fang');Object.assign(g.player,{dir:-1,guarding:true,guardTime:.05,invincible:0});
 const result=g.hit(g.player,v.damage,1,v.type,v);assert.equal(result.outcome,'parried');assert.equal(g.counterCharge,2);assert.equal(a.state,'stagger');
}));
test('howl aims from the enlarged mouth toward the committed torso and never homes',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'howl');g.player.invincible=100;const target={...a.aimTarget};advance(g,.67);const shot=g.projectiles[0];assert.ok(shot);assert.ok(shot.vy>0);
 const vx=shot.vx,vy=shot.vy,dx=target.x-shot.x,dy=target.y-shot.y;assert.ok(Math.abs(vx*dy-vy*dx)<1e-6);
 g.player.x=500;g.player.y=500;advance(g,.1);assert.equal(shot.vx,vx);assert.equal(shot.vy,vy);
}));
test('howl pressure expands to 1.7 hero heights with one collision front and swept contact',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'howl');updateNightfang(g,a,.66);const p=g.projectiles[0];const radius=p.radius;updateNightfangWave(p,.2);assert.ok(p.radius>radius);updateNightfangWave(p,1);
 assert.ok(Math.abs(p.radius*2/HERO_BODY_HEIGHT-1.7)<1e-8);assert.equal(p.strength,2);assert.equal(p.damage,14);
 Object.assign(p,{previousX:1700,previousY:830,x:2300,y:830});assert.ok(bodyHit(p,{x:2000,y:900,previousX:2000,previousY:900,body:{halfWidth:23,height:110,footInset:20}}));
}));
test('howl spawn is cancelled inside terrain, leaving a normal recovery instead of a stuck cast',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'howl');const socket=nightfangSocket({...a,state:'active'},'mouth');g.platforms.push({x:socket.x-40,y:socket.y-10,w:100});
 updateNightfang(g,a,.66);assert.equal(g.projectiles.length,0);updateNightfang(g,a,.23);assert.equal(a.state,'recover');
}));
test('fully developed pressure fronts preserve block, parry, Flash Step and tier-II clashes without ring damage',()=>{
 for(const defense of ['guard','parry','dash','clash'])fixture((g,a)=>{
  beginNightfangAttack(g,a,'howl');updateNightfang(g,a,.66);const p=g.projectiles[0];updateNightfangWave(p,.5);
  Object.assign(p,{x:g.player.x-10,previousX:g.player.x-10,y:835,previousY:835});g.player.dir=-1;
  if(defense==='guard'||defense==='parry')Object.assign(g.player,{guarding:true,guardTime:defense==='parry'?.05:1});
  if(defense==='dash')g.dash();
  if(defense==='clash')g.projectiles.push({owner:'player',x:p.x,y:p.y,radius:30,strength:2,damage:1,life:1});
  resolveCombat(g);assert.equal(g.player.hp,defense==='guard'?97:100);const hp=g.player.hp;
  g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,hp);
 });
});
test('air, dust and bouncing debris are bounded cosmetics and retain zero enemy/hitbox counts',()=>fixture((g,a)=>{
 beginNightfangAttack(g,a,'howl');g.player.invincible=100;advance(g,.7);assert.ok(g.hunt.debris.length>0);assert.ok(g.hunt.debris.length<=36);assert.equal(g.spiders.length,1);
 const stone=g.hunt.debris.find(p=>p.kind==='stone');advance(g,.52);assert.ok(stone.bounces>0);assert.equal(g.attackVolumes.length,0);
}));
test('trails cap at six, freeze on pause and never reveal full bodies during Nightfall',()=>fixture((g,a)=>{
 g.player.invincible=100;g.player.x=2300;a.cooldown=100;a.leapCooldown=100;advance(g,.3);assert.ok(g.hunt.trails.length>0&&g.hunt.trails.length<=6);
 const lives=g.hunt.trails.map(f=>f.life);g.pause();g.update(1);assert.deepEqual(g.hunt.trails.map(f=>f.life),lives);g.resume();
 beginNightfangAttack(g,a,'nightfall');assert.equal(g.hunt.trails.length,0);advance(g,.3);assert.equal(g.hunt.trails.length,0);
}));
test('death and checkpoint retry clear owned trails, debris, leaps and attacks without changing pack limits',()=>fixture((g,a)=>{
 releasePack(g,a);beginNightfangAttack(g,a,'howl');g.player.invincible=100;advance(g,.7);a.invincible=0;g.hit(a,100000,1,'slash',{owner:'player'});
 assert.equal(g.hunt.trails.length,0);assert.equal(g.hunt.debris.length,0);assert.equal(g.hunt.darkness,0);g.restart();assert.equal(g.spiders.length,1);assert.equal(g.spiders[0].packCalls,0);
 assert.equal(T.maxWolves,2);assert.equal(T.maxCalls,2);
}));
test('nearby camera contains enlarged body and player through a high leap without framing the full level',()=>fixture((g,a)=>{
 g.player.x=1900;a.x=1700;a.y=570;g.camera.bossFocus=a;g.camera.reset(g.player,[]);
 const head=g.camera.worldToScreen(a.x,a.y-a.cameraHeight),feet=g.camera.worldToScreen(g.player.x,g.player.y+25);
 assert.ok(head.y>=90);assert.ok(feet.y<=745);assert.ok(g.camera.zoom>=.75);assert.ok(g.camera.viewWidth/g.camera.zoom<2200);
}));
test('new poses, pressure rings and trails render without adding attack events',()=>fixture((g,a)=>{
 const calls=[];const c=new Proxy({},{get:(_,key)=>(...args)=>calls.push([key,...args]),set:()=>true});for(const name of Object.keys(NIGHTFANG_ATLASES))g.assets[name]={name};
 for(const state of ['jump-cue','jump-air','windup','active']){Object.assign(a,{state,attackKind:'fang',stateTime:.15,clawIndex:1});drawNightfang(c,g,a);}
 drawHuntAttack(c,g.assets,{kind:'nightfang-sonic',x:0,y:0,vx:1,vy:1,radius:T.howlRadius});assert.ok(calls.some(v=>v[0]==='arc'&&v[3]===T.howlRadius));assert.equal(g.attackVolumes.length,0);
}));
