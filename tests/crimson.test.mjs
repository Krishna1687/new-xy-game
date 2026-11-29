import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ArenaGame} from '../game.js';
import {resolveCombat} from '../combat.js';
import {OVERDRIVE_TUNING as T,interruptFinalX} from '../overdrive-combat.js';
import {CRIMSON_ATLAS,drawOverdriveAttack} from '../overdrive-effects.js';
import {decodeRGBA} from './png.mjs';
globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
function fixture(run,options={}){
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},options);
 g.setSound(false);g.start();g.updateAI=dt=>g.physics(g.enemy,dt);g.player.x=500;g.enemy.x=2400;g.energy=100;g.transform();g.player.formPhase=null;
 try{run(g);}finally{g.destroy();}
}
function advance(g,s){for(let i=0;i<Math.round(s*120);i++)g.update(1/120);}
function fresh(g){g.player.actionTime=0;g.player.action='idle';g.laser=null;for(const k in g.cooldowns)g.cooldowns[k]=0;}
function parry(g,attack={owner:'enemy',projectile:true,kind:'blast',dir:-1}){
 Object.assign(g.player,{guarding:true,guardTime:.05,dir:1,invincible:0,stamina:100});
 const result=g.hit(g.player,10,-1,'blast',attack);g.guard(false);return {attack,result};
}
test('D is captured at activation; normal energy is not the transformed-special budget',()=>fixture(g=>{
 assert.equal(g.overdriveDuration,20);assert.equal(g.energy,0);assert.equal(g.attack('cross'),true);assert.equal(g.overdriveRemaining,18.4);
 assert.equal(g.cooldowns.cross,1.25);assert.equal(g.projectiles[0].strength,3);assert.equal(g.projectiles[0].damage,13*1.25);
},{overdriveTuning:{duration:20}}));
for(const [type,fraction] of [['cross',.08],['orbit',.12],['nova',.17]])test(`${type} charges duration once and failed retries spend nothing`,()=>fixture(g=>{
 const before=g.overdriveRemaining;assert.equal(g.attack(type),true);assert.ok(Math.abs(g.overdriveRemaining-(before-12*fraction))<1e-8);
 g.counterCharge=2;const after=g.overdriveRemaining,cd=g.cooldowns[type];assert.equal(g.attack(type),false);assert.equal(g.overdriveRemaining,after);assert.equal(g.counterCharge,2);assert.equal(g.cooldowns[type],cd);
 advance(g,.2);assert.ok(Math.abs(g.overdriveRemaining-(after-.2))<1e-6);
}));
test('affordability and action failures do not consume Counter Charge/cooldown or create base attacks',()=>fixture(g=>{
 for(const type of ['cross','orbit','nova','burst']){
  fresh(g);g.overdriveRemaining=.2;g.counterCharge=2;const sizes=[g.attackVolumes.length,g.projectiles.length,g.specials.length];
  assert.equal(g.attack(type),false);assert.equal(g.overdriveRemaining,.2);assert.equal(g.counterCharge,2);assert.equal(g.cooldowns[type],0);assert.deepEqual([g.attackVolumes.length,g.projectiles.length,g.specials.length],sizes);
 }
 fresh(g);g.overdriveRemaining=12;g.player.actionTime=.3;g.counterCharge=2;
 assert.equal(g.attack('laser'),false);assert.equal(g.counterCharge,2);assert.equal(g.cooldowns.laser,0);
}));
test('Chain Rend remains physical three-strike melee, each with one independent active window',()=>fixture(g=>{
 g.encounter='spider';
 const a=g.spawnSpider('chaser',580,660,true);a.cooldown=100;
 for(let i=0;i<3;i++){
  Object.assign(a,{hp:100,invincible:0,x:580});g.player.x=500;g.player.dir=1;
  assert.equal(g.attack('slash'),true);const v=g.attackVolumes.at(-1);assert.equal(v.combo,i);assert.equal(v.phase,'charging');
  advance(g,.06);assert.equal(a.hp,100);advance(g,.04);assert.equal(a.hp,100-17*1.25);a.invincible=0;resolveCombat(g);assert.equal(a.hp,100-17*1.25);advance(g,.3);
 }
 assert.equal(g.projectiles.length,0);
}));
test('Scarlet Lance pierces multiple actors once, supports up aim, and retains snapshot after reversion',()=>fixture(g=>{
 const actors=[g.spawnSpider('chaser',620,660),g.spawnSpider('chaser',750,660)];g.encounter='spider';for(const a of actors)a.cooldown=100;
 assert.equal(g.attack('cross'),true);const lance=g.projectiles[0];g.overdriveRemaining=.001;advance(g,.3);
 assert.equal(lance.damage,13*1.25);assert.ok(lance.hitTargets.has(actors[0].id)&&lance.hitTargets.has(actors[1].id));assert.equal(lance.cancelled,undefined);
 for(const a of actors){assert.equal(a.hp,55-13*1.25);a.invincible=0;}resolveCombat(g);assert.equal(actors[0].hp,55-13*1.25);
 fresh(g);g.overdriveRemaining=5;g.player.overdrive=true;assert.equal(g.attack('cross',true),true);const up=g.projectiles.at(-1);assert.equal(up.vx,0);assert.equal(up.vy,-950);
}));
test('Cyclone hits multiple targets once; animation frames never create additional volumes',()=>fixture(g=>{
 g.encounter='spider';const actors=[g.spawnSpider('chaser',600,660),g.spawnSpider('chaser',400,660)];for(const a of actors){a.hp=100;a.cooldown=100;}
 assert.equal(g.attack('orbit'),true);const v=g.attackVolumes[0];assert.equal(v.strength,3);advance(g,.14);assert.ok(actors.every(a=>a.hp===100-26*1.25));
 for(const a of actors)a.invincible=0;advance(g,.3);assert.ok(actors.every(a=>a.hp===100-26*1.25));assert.equal(g.attackVolumes.filter(a=>a.type==='crimson-cyclone').length,1);
}));
test('Rift gathering is bounded, never moves giant bosses, and releases exactly one burst',()=>fixture(g=>{
 g.encounter='spider';const small=g.spawnSpider('chaser',770,660);small.cooldown=100;
 const golem=g.spawnGolem('test-golem',750,660),titan=g.spawnTitan('test-titan',750,660);golem.cooldown=titan.cooldown=100;for(const a of [golem,titan]){a.state='recover';a.recovery=100;}const gx=golem.x,tx=titan.x;
 assert.equal(g.attack('nova'),true);const start=small.x;advance(g,.25);assert.equal(small.hp,55);assert.ok(Math.abs(small.x-start)<T.riftPull*.26+50);
 assert.equal(golem.x,gx);assert.equal(titan.x,tx);advance(g,.16);assert.equal(small.hp,55-32*1.25);
 small.invincible=0;advance(g,.1);assert.equal(small.hp,55-32*1.25);
}));
test('Final X reserves remaining duration, spends at release, stays frontal and empowered after reversion',()=>fixture(g=>{
 g.encounter='spider';const front=g.spawnSpider('chaser',740,660),behind=g.spawnSpider('chaser',350,660);front.hp=behind.hp=200;front.cooldown=behind.cooldown=100;g.player.dir=1;
 g.overdriveRemaining=5;assert.equal(g.attack('burst'),true);assert.equal(g.finalXCast.reserve,5);assert.equal(g.overdriveRemaining,5);advance(g,.25);assert.equal(front.hp,200);assert.ok(g.overdriveRemaining>4.7);
 advance(g,.12);assert.equal(g.finalXCast,null);assert.equal(g.overdriveRemaining,0);assert.equal(g.player.overdrive,false);assert.equal(front.hp,200-38*1.25);assert.equal(behind.hp,200);
 const v=g.attackVolumes.find(a=>a.type==='final-x');assert.equal(v.strength,4);assert.equal(v.damage,38*1.25);front.invincible=0;resolveCombat(g);assert.equal(front.hp,200-38*1.25);
}));
test('Final X interruption preserves elapsed reserve but committed Counter/cooldown stay spent',()=>fixture(g=>{
 g.counterCharge=2;g.overdriveRemaining=5;g.attack('burst');advance(g,.1);g.player.invincible=0;
 g.hit(g.player,5,-1,'blast',{owner:'enemy',projectile:true});assert.equal(g.finalXCast,null);assert.ok(Math.abs(g.overdriveRemaining-4.9)<1e-5);assert.equal(g.counterCharge,0);assert.ok(g.cooldowns.burst>7.8);
 advance(g,.4);assert.equal(g.attackVolumes.some(a=>a.type==='final-x'),false);
}));
test('Final X survives natural form expiry during a valid commitment and cannot re-transform midcast',()=>fixture(g=>{
 g.attack('burst');g.energy=100;g.overdriveRemaining=.05;assert.equal(g.transform(),false);advance(g,.4);
 const v=g.attackVolumes.find(a=>a.type==='final-x');assert.ok(v);assert.equal(v.damage,38*1.25);assert.equal(g.player.overdrive,false);
}));
test('ordinary committed Rift retains modifiers when reserve expires before its burst',()=>fixture(g=>{
 g.overdriveRemaining=12*.17;assert.equal(g.attack('nova'),true);assert.equal(g.player.overdrive,false);const v=g.attackVolumes[0];advance(g,.4);assert.equal(v.phase,'active');assert.equal(v.damage,32*1.25);
}));
test('only genuine player parries award one charge; repeated same attack cannot award again',()=>fixture(g=>{
 g.holdGuard(true);assert.equal(g.counterCharge,0);g.holdGuard(false);const {attack,result}=parry(g);assert.equal(result.outcome,'parried');assert.equal(g.counterCharge,2);
 g.counterCharge=0;parry(g,attack);assert.equal(g.counterCharge,0);parry(g);assert.equal(g.counterCharge,2);
 g.counterCharge=.3;parry(g);assert.equal(g.counterCharge,2,'new genuine parry refreshes, never stacks');
}));
test('charge expiry uses simulation time; guard blocks, evades, enemy parries and normal form grant none',()=>fixture(g=>{
 parry(g);advance(g,2.01);assert.equal(g.counterCharge,0);
 Object.assign(g.player,{guarding:true,guardTime:1,invincible:0});g.hit(g.player,10,-1,'blast',{owner:'enemy',projectile:true});assert.equal(g.counterCharge,0);
 Object.assign(g.player,{invincible:1,guarding:true,guardTime:.05});g.hit(g.player,10,-1,'blast',{owner:'enemy',projectile:true});assert.equal(g.counterCharge,0);
 Object.assign(g.enemy,{guarding:true,guardTime:.05,invincible:0,dir:-1});g.hit(g.enemy,10,1,'cross',{owner:'player',projectile:true});assert.equal(g.counterCharge,0);
 g.overdriveRemaining=0;parry(g);assert.equal(g.counterCharge,0);
}));
for(const type of ['cross','orbit','nova','laser','burst'])test(`Counter Charge is consumed exactly once by successful ${type}`,()=>fixture(g=>{
 parry(g);fresh(g);g.overdriveRemaining=12;assert.equal(g.attack(type),true);assert.equal(g.counterCharge,0);
 const a=type==='laser'?g.laser:type==='cross'?g.projectiles[0]:type==='burst'?g.finalXCast:g.attackVolumes[0];
 const base=type==='cross'?13:type==='orbit'?26:type==='nova'?32:type==='laser'?29:38;assert.equal(a.damage,base*1.25*1.25);assert.equal(a.counterBoost,true);
}));
test('J, defense and movement do not consume Counter Charge',()=>fixture(g=>{
 parry(g);g.attack('slash');assert.equal(g.counterCharge,2);g.dash();assert.equal(g.counterCharge,2);g.holdGuard(true);assert.equal(g.counterCharge,2);
}));
test('High Laser keeps existing timing/cooldown and costs no extra duration, while snapshotting Counter',()=>fixture(g=>{
 parry(g);g.attack('laser');assert.equal(g.cooldowns.laser,4);assert.equal(g.overdriveRemaining,12);const beam=g.laser;
 advance(g,.31);assert.equal(beam.phase,'charging');advance(g,.03);assert.equal(beam.phase,'firing');g.overdriveRemaining=.001;advance(g,.01);assert.equal(beam.damage,29*1.25*1.25);
}));
test('equal/stronger clashes cancel or break through Lance and Final X without reappearing hitboxes',()=>fixture(g=>{
 g.attack('cross');const v=g.projectiles[0];Object.assign(v,{x:1100,y:500,previousX:1100,previousY:500});const foe={owner:'enemy',x:1100,y:500,previousX:1100,previousY:500,radius:25,strength:3,damage:5,life:1,projectile:true};g.projectiles.push(foe);resolveCombat(g);assert.equal(v.cancelled,true);assert.equal(foe.cancelled,true);
 fresh(g);g.overdriveRemaining=12;g.attack('burst');advance(g,.36);const x=g.attackVolumes.find(a=>a.type==='final-x');
 g.projectiles.push({...foe,x:x.x,y:x.y,previousX:x.x,previousY:x.y,strength:3,cancelled:false,life:1});resolveCombat(g);assert.equal(x.cancelled,undefined);assert.ok(g.clashCounts.breakthrough>0);
}));
test('normal attacks launched before transformation never acquire retroactive bonuses',()=>fixture(g=>{
 g.overdriveRemaining=0;g.player.overdrive=false;fresh(g);g.attack('cross');const old=g.projectiles[0];g.energy=100;g.transform();assert.equal(old.damage,13);assert.equal(old.strength,1);assert.equal(old.piercing,undefined);
}));
test('weak-point, form and Counter bonuses compose once and boss stagger remains bounded',()=>fixture(g=>{
 g.encounter='spider';const a=g.spawnGolem('core',725,660);a.phase=2;a.coreExposed=true;a.state='recover';a.recovery=1.3;a.cooldown=100;
 parry(g);fresh(g);g.attack('cross');const v=g.projectiles[0];Object.assign(v,{x:a.x,y:a.y-65,previousX:a.x,previousY:a.y-65,vx:0,vy:0});resolveCombat(g);
 assert.equal(a.hp,720-13*1.25*1.25*1.5);assert.ok(a.recovery<=1.7);a.invincible=0;resolveCombat(g);assert.equal(a.hp,720-13*1.25*1.25*1.5);
}));
test('pause freezes charge, reserve, cast timing and cooldown; reset/death clear transient Overdrive state',()=>fixture(g=>{
 parry(g);g.attack('burst');g.pause();const before=JSON.stringify([g.overdriveRemaining,g.counterCharge,g.finalXCast.elapsed,g.cooldowns]);advance(g,2);assert.equal(JSON.stringify([g.overdriveRemaining,g.counterCharge,g.finalXCast.elapsed,g.cooldowns]),before);
 g.resume();g.finish('enemy');assert.equal(g.counterCharge,0);assert.equal(g.finalXCast,null);g.restart();assert.equal(g.overdriveDuration,0);assert.equal(g.overdriveRemaining,0);
}));
test('S+J transformed attack suppresses guard, then held S resumes after recovery',()=>fixture(g=>{
 g.keys.add('KeyS');g.syncGuard();assert.equal(g.player.guarding,true);assert.equal(g.useAbility('orbit'),true);assert.equal(g.player.guarding,false);advance(g,.85);assert.equal(g.player.guarding,true);
}));
test('atlas has 25 explicit nonuniform rectangles, open chain/vortex alpha, and no detached weapon duplicates',()=>{
 const{width,height,data}=decodeRGBA(readFileSync(new URL('../assets/crimson-overdrive-effects.png',import.meta.url)));assert.equal(width,1254);assert.equal(height,1254);assert.equal(CRIMSON_ATLAS.frames.length,25);
 for(const f of CRIMSON_ATLAS.frames){assert.ok(f.x+f.w<=width&&f.y+f.h<=height);assert.ok(f.visible>1000);assert.ok(f.duration>0);}
 assert.equal(data[(130*width+171)*4+3],0);assert.equal(data[(850*width+140)*4+3],0);
 const calls=[],c=new Proxy({drawImage(...args){calls.push(args);}},{get:(t,k)=>t[k]||(()=>{})});drawOverdriveAttack(c,{}, {odEffect:'chain',combo:2,phase:'active',x:0,y:0,dir:1,life:.1,max:.22});assert.equal(calls.length,1);assert.equal(calls[0][1],CRIMSON_ATLAS.frames[4].x);
});
test('unused Counter Charge freezes while paused and expires after two active simulation seconds',()=>fixture(g=>{
 parry(g);g.pause();advance(g,3);assert.equal(g.counterCharge,2);assert.equal(g.overdriveRemaining,12);g.resume();advance(g,2.01);assert.equal(g.counterCharge,0);
}));
test('world reset clears charge and reserved Final X without modifying saved progress',()=>fixture(g=>{
 const before=JSON.stringify(g.progress);parry(g);g.attack('burst');g.selectEncounter('spider');assert.equal(g.finalXCast,null);assert.equal(g.counterCharge,0);assert.equal(g.overdriveRemaining,0);assert.equal(JSON.stringify(g.progress),before);
}));
test('successful Flash Step interrupts a reservation, while a failed step leaves it untouched',()=>fixture(g=>{
 g.attack('burst');const cast=g.finalXCast;g.cooldowns.dash=1;assert.equal(g.dash(),false);assert.equal(g.finalXCast,cast);
 g.cooldowns.dash=0;assert.equal(g.dash(),true);assert.equal(g.finalXCast,null);assert.equal(g.overdriveRemaining,12);assert.equal(g.cooldowns.burst,8);
}));
test('Final X at exactly its threshold snapshots Counter and may be cancelled by equal power',()=>fixture(g=>{
 parry(g);g.overdriveRemaining=3;g.attack('burst');advance(g,.36);const v=g.attackVolumes.find(a=>a.type==='final-x');assert.equal(v.damage,38*1.25*1.25);
 const enemy={owner:'enemy',shape:'beam',x:v.x-200,y:v.y,dir:1,length:400,damage:20,strength:4,life:1};g.projectiles.push(enemy);resolveCombat(g);assert.equal(v.cancelled,true);assert.equal(enemy.cancelled,true);
}));
test('Titan root contact applies form, Counter and target bonus once; body contact does not gain root bonus',()=>fixture(g=>{
 g.encounter='spider';const a=g.spawnTitan('roots',750,660);a.phase=2;a.rootsExposed=true;a.state='recover';a.recovery=2;
 parry(g);g.player.dir=1;g.attack('cross');const shot=g.projectiles[0];Object.assign(shot,{x:645,y:620,previousX:645,previousY:620,vx:0,vy:0});resolveCombat(g);
 assert.equal(a.hp,1100-13*1.25*1.25*1.5);assert.equal(a.state,'stagger');assert.ok(a.recovery<=2);assert.equal(a.vx,0);
 a.invincible=0;resolveCombat(g);assert.equal(a.hp,1100-13*1.25*1.25*1.5);
}));
test('Counter stagger on small foes is finite and cannot create duplicate target contacts',()=>fixture(g=>{
 g.encounter='spider';const a=g.spawnSpider('chaser',650,660);a.hp=100;a.cooldown=100;parry(g);g.attack('cross');const shot=g.projectiles[0];Object.assign(shot,{x:650,y:595,previousX:650,previousY:595,vx:0,vy:0});resolveCombat(g);
 assert.equal(a.counterStaggerUntil,g.time+T.stagger);assert.equal(a.hp,100-13*1.25*1.25);advance(g,.2);assert.ok(a.counterStaggerUntil<g.time);
}));
