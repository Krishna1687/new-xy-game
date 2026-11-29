import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { decodeRGBA } from './png.mjs';
import { ArenaGame } from '../game.js';
import { loadProgress } from '../nest.js';
import { resolveCombat, bodyHit } from '../combat.js';
import { recordDefeat } from '../encounters.js';
import { advanceSanctuary } from '../golem.js';
import { CANOPY_ROSTER as R, TITAN_ID, createCanopyPlatforms, advanceCanopy, activateCanopyExit, spawnCanopyEntry, canopySummary } from '../canopy.js';
import { TITAN_HEIGHT, TITAN_TUNING as T, beginTitanAttack, updateTitan, updateTitanHazards, detonatePod } from '../titan.js';
import { CANOPY_ATLASES, TITAN_SCALES, titanFrame, terrainFrames } from '../canopy-sprites.js';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const memory=()=>({value:JSON.stringify({clearedEncounters:['spider-nest','broken-skybridge','forgotten-shrine','stone-golem-sanctuary'],portalRunes:['ember','shrine-flame','sanctuary-stone'],rewards:['skybridge-cache'],sanctuaryDefeated:true}),getItem(){return this.value;},setItem(_,v){this.value=v;}});
function fixture(run,practice=true,storage=memory()){
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});g.setSound(false);
 assert.equal(g.selectEncounter(practice?'titan-practice':'canopy'),true);g.start();
 try{run(g,g.spiders.find(a=>a.kind==='vine-titan'),storage);}finally{g.destroy();}
}
function advance(g,seconds,step=1/120){for(let i=0;i<Math.round(seconds/step);i++)g.update(step);}
function force(g,a,type,phase=1){a.state='idle';a.cooldown=100;a.phase=phase;a.rootsExposed=false;g.player.invincible=100;assert.equal(beginTitanAttack(g,a,type),true);}
function kill(g,a){a.invincible=0;g.hit(a,10000,1,'slash',{owner:'player'});}
function spawnAll(g){for(const e of R)spawnCanopyEntry(g,e);}

test('practice has one real giant boss and no ordinary vine copies',()=>fixture((g,a)=>{
 assert.equal(g.enemyActors().length,1);assert.equal(a.kind,'vine-titan');assert.equal(TITAN_HEIGHT,560);assert.ok(a.body.height>=4*110);
 assert.equal(a.hurtRegions.filter(r=>r.region==='root').length,2);assert.equal(TITAN_SCALES.base,2.4);
 assert.equal(CANOPY_ATLASES['vine-creature-combat'].columns,4);assert.equal(CANOPY_ATLASES['vine-creature-combat'].rows,6);
}));
test('Bullet Seed releases exactly five simulation shots with gaps, then recovers without loop duplicates',()=>fixture((g,a)=>{
 force(g,a,'bullet');advance(g,T.bulletWindup-.03);assert.equal(g.projectiles.length,0);advance(g,.06);assert.ok(a.shotsFired<=1);
 advance(g,.92);assert.equal(a.shotsFired,5);assert.ok(g.projectiles.length<=5);assert.ok(g.projectiles.every(p=>p.kind==='titan-seed'&&p.strength===1&&p.source===a));
 g.player.x=300;advance(g,2);assert.equal(a.shotsFired,5);assert.ok(['idle','move'].includes(a.state));
}));
test('bounded seed bursts have consistent event count across simulation step sizes',()=>{
 for(const step of [1/120,1/60,1/30])fixture((g,a)=>{force(g,a,'bullet');advance(g,1.75,step);assert.equal(a.shotsFired,5);});
});
test('whip anticipates, has one finite tier-II contact window and cannot damage every frame',()=>fixture((g,a)=>{
 g.player.x=a.x-290;force(g,a,'whip');g.player.invincible=0;advance(g,.62);assert.equal(g.player.hp,100);
 advance(g,.06);assert.equal(g.player.hp,80);const volume=g.attackVolumes.find(v=>v.type==='titan-whip');assert.equal(volume.strength,2);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,80);advance(g,.25);assert.equal(a.state,'recover');
}));
test('wild vines warn before active damage and use distinct one-hit volumes with no duplicate clamped positions',()=>fixture((g,a)=>{
 force(g,a,'vines');g.player.invincible=0;advance(g,.74);assert.ok(g.titanHazards.length>0);
 assert.equal(new Set(g.titanHazards.map(h=>h.x)).size,g.titanHazards.length);assert.ok(g.attackVolumes.every(v=>v.phase==='charging'));assert.equal(g.player.hp,100);
 advance(g,.5);assert.equal(g.player.hp,100);advance(g,.2);assert.equal(g.player.hp,82);g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,82);
}));
test('normal and charged pods are real owned tier-II/III arcing projectiles',()=>{
 for(const charged of [false,true])fixture((g,a)=>{
   force(g,a,charged?'charged':'pod',charged?2:1);advance(g,.77);assert.equal(g.projectiles.length,0);advance(g,.06);
   const p=g.projectiles[0];assert.equal(p.kind,'titan-pod');assert.equal(p.sourceId,a.id);assert.equal(p.gravity,T.podGravity);assert.equal(p.strength,charged?3:2);assert.equal(p.charged,charged);
 });
});
test('direct pod contact and explosion never damage a target twice',()=>fixture((g,a)=>{
 force(g,a,'pod');advance(g,.83);const p=g.projectiles[0];g.player.invincible=0;
 Object.assign(p,{x:g.player.x-30,previousX:g.player.x+50,y:835,previousY:835,vx:-100,vy:0,dir:-1});
 resolveCombat(g);assert.equal(g.player.hp,82);assert.equal(p.detonated,true);assert.equal(g.attackVolumes.filter(v=>v.type==='titan-pod-blast').length,1);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,82);assert.equal(detonatePod(g,p,{x:p.x,y:p.y}),false);
}));
test('ground pod impact detonates once through the collision timeline and cosmetic frames add no damage',()=>fixture((g,a)=>{
 force(g,a,'pod');advance(g,.83);const p=g.projectiles[0];g.player.invincible=0;
 Object.assign(p,{x:g.player.x,previousX:g.player.x,y:950,previousY:850,vy:200});g.player.x+=75;
 resolveCombat(g);assert.equal(p.detonated,true);assert.equal(p.life,0);resolveCombat(g);assert.equal(g.player.hp,82);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,82);assert.equal(g.effects.filter(e=>e.effect==='explosion').length,1);
}));
test('equal-power pod cancellation prevents detonation and stronger attacks break through seeds',()=>fixture((g,a)=>{
 force(g,a,'pod');advance(g,.83);const p=g.projectiles[0];Object.assign(p,{x:4200,y:500,previousX:4200,previousY:500});
 const counter={owner:'player',kind:'cross',x:4200,y:500,previousX:4200,previousY:500,radius:30,damage:13,strength:2,life:1,projectile:true};g.projectiles.push(counter);resolveCombat(g);
 assert.equal(p.cancelled,true);assert.equal(p.detonated,undefined);assert.equal(g.attackVolumes.length,0);assert.equal(g.clashCounts.cancel,1);
 force(g,a,'bullet');advance(g,.74);const s=g.projectiles[0];Object.assign(s,{x:4200,y:500,previousX:4200,previousY:500});g.projectiles.push({...counter,life:1,cancelled:false,strength:3});resolveCombat(g);assert.equal(g.clashCounts.breakthrough,1);
}));
test('half-health transition runs once, cancels pending bursts/hazards, and lethal crossing stays dead',()=>fixture((g,a)=>{
 force(g,a,'bullet');advance(g,.74);a.invincible=0;g.hit(a,T.hp/2,1,'slash',{owner:'player'});
 assert.equal(a.phase,2);assert.equal(a.transitionCount,1);assert.equal(a.state,'transition');assert.ok(g.projectiles.every(p=>p.life===0));advance(g,1.5);
 a.invincible=0;g.hit(a,1,1,'slash',{owner:'player'});assert.equal(a.transitionCount,1);
 a.invincible=0;g.hit(a,10000,1,'slash',{owner:'player'});assert.equal(a.hp,0);assert.equal(a.state,'defeated');assert.equal(g.titanHazards.length,0);
 updateTitan(g,a,5);assert.equal(a.hp,0);
}));
test('lethal first hit never starts the phase transition or restores health',()=>fixture((g,a)=>{
 kill(g,a);assert.equal(a.phase,1);assert.equal(a.transitionCount,0);assert.equal(a.state,'defeated');advance(g,2);assert.equal(a.hp,0);
}));
test('tornado has a harmless formation, one bounded active instance and harmless dissipation',()=>fixture((g,a)=>{
 force(g,a,'tornado',2);advance(g,1.1);assert.equal(g.titanHazards.length,1);const h=g.titanHazards[0];assert.equal(h.phase,'formation');assert.equal(g.attackVolumes.length,0);
 a.state='idle';assert.equal(beginTitanAttack(g,a,'tornado'),false);a.state='recover';a.recovery=100;
 advance(g,.8);assert.equal(h.phase,'formation');advance(g,.15);assert.equal(h.phase,'active');assert.equal(h.volume.strength,3);assert.equal(h.volume.repeatInterval,.65);
 const x=h.x;advance(g,.5);assert.ok(Math.abs(h.x-x- h.dir*T.tornadoSpeed*.5)<2);
 advance(g,2.4);assert.equal(h.phase,'dissipate');assert.ok(h.volume.life<=0);advance(g,.8);assert.equal(g.titanHazards.length,0);
}));
test('tornado damage ticks are per-target, at least half a second apart, and respect invulnerability',()=>fixture((g,a)=>{
 force(g,a,'tornado',2);advance(g,2.05);const h=g.titanHazards[0];g.player.x=h.x;g.player.invincible=0;a.state='recover';a.recovery=100;
 advance(g,.02);assert.equal(g.player.hp,88);g.player.invincible=0;g.player.x=h.x;advance(g,.3);assert.equal(g.player.hp,88);
 g.player.invincible=0;g.player.x=h.x;advance(g,.3);assert.equal(g.player.hp,88);g.player.x=h.x;advance(g,.08);assert.equal(g.player.hp,76);
 h.volume.cancelled=true;updateTitanHazards(g,.01);assert.equal(h.phase,'dissipate');g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,76);
}));
test('root hurtboxes are reachable from ground and a single volume hits body/roots only once',()=>fixture((g,a)=>{
 a.phase=2;a.rootsExposed=true;a.state='recover';a.recovery=3;g.player.x=a.x-210;g.player.dir=1;
 g.attack('slash');const v=g.attackVolumes[0];assert.equal(bodyHit(v,a).region,'root');resolveCombat(g);assert.equal(a.hp,T.hp-17*T.rootBonus);assert.equal(a.state,'stagger');
 a.invincible=0;resolveCombat(g);assert.equal(a.hp,T.hp-17*T.rootBonus);assert.equal(v.hitTargets.size,1);
}));
test('head/body hits do not receive root bonus; actual Overdrive root slash multiplies damage only once',()=>fixture((g,a)=>{
 a.phase=2;a.rootsExposed=true;const high={owner:'player',kind:'cross',x:a.x,y:a.y-400,previousX:a.x,previousY:a.y-400,radius:15,strength:1,damage:10,life:.2};g.attackVolumes.push(high);resolveCombat(g);assert.equal(a.hp,T.hp-10);
 g.attackVolumes=[];a.cooldown=100;a.state='idle';a.rootsExposed=false;g.energy=100;g.transform();advance(g,1.1);
 a.state='recover';a.recovery=3;a.stateTime=0;a.rootsExposed=true;a.invincible=0;g.player.x=a.x-210;g.player.dir=1;const before=a.hp;
 g.attack('slash');advance(g,.2);assert.equal(a.hp,before-17*1.25*T.rootBonus);
}));
test('guard, parry and Flash Step use real Titan seed contacts',()=>{
 for(const defense of ['guard','parry','dash'])fixture((g,a)=>{
   force(g,a,'bullet');advance(g,.74);const p=g.projectiles[0];g.player.invincible=0;g.player.dir=1;
   Object.assign(p,{x:g.player.x-20,previousX:g.player.x+50,y:835,previousY:835,dir:-1});
   if(defense==='dash')assert.equal(g.dash(),true);else{g.player.guarding=true;g.player.guardTime=defense==='parry'?.05:1;}
   resolveCombat(g);assert.equal(g.player.hp,defense==='guard'?98:100);if(defense==='parry')assert.equal(p.cancelled,true);
 });
});
test('pause freezes tornado formation, AI, projectile schedules and transformation',()=>fixture((g,a)=>{
 force(g,a,'tornado',2);advance(g,1.1);g.energy=100;g.transform();g.pause();const snapshot=JSON.stringify([a,g.titanHazards,g.projectiles,g.clock,g.overdriveRemaining]);
 advance(g,4);assert.equal(JSON.stringify([a,g.titanHazards,g.projectiles,g.clock,g.overdriveRemaining]),snapshot);g.resume();advance(g,.1);assert.ok(g.overdriveRemaining<12);
}));
test('death, blur pause, retry and restart clear hazards/pending attacks without touching campaign rewards',()=>fixture((g,a,storage)=>{
 force(g,a,'tornado',2);advance(g,2.05);assert.ok(g.attackVolumes.length);const before=storage.value;
 g.keys.add('KeyJ');g.blur();assert.equal(g.mode,'paused');assert.equal(g.keys.size,0);g.resume();g.finish('enemy');assert.equal(g.titanHazards.length,0);assert.equal(g.attackVolumes.length,0);
 g.restart();assert.equal(g.enemyActors().length,1);assert.equal(g.spiders[0].hp,T.hp);assert.equal(storage.value,before);
}));
test('practice defeat cannot award forest completion, alter checkpoint or change permanent runes',()=>fixture((g,a,storage)=>{
 const before=storage.value;kill(g,a);advanceCanopy(g,.01);assert.equal(g.mode,'ended');assert.equal(g.encounter,'titan-practice');assert.equal(storage.value,before);assert.equal(g.progress.forestDefeated.length,0);assert.equal(g.progress.portalRunes.length,3);
}));
test('Golem Sky Gate enters forest and preserves health, form, runes and all earlier clears',()=>fixture(g=>{
 g.selectEncounter('sanctuary',{travel:true});g.start();Object.assign(g.player,{x:3000,y:700,grounded:true,hp:74});g.energy=100;g.transform();advanceSanctuary(g);
 assert.equal(g.encounter,'canopy');assert.equal(g.mode,'playing');assert.equal(g.player.x,300);assert.equal(g.player.y,900);assert.equal(g.player.hp,74);assert.equal(g.overdriveRemaining,12);
 assert.equal(g.progress.portalRunes.length,3);assert.equal(g.progress.forestDefeated.length,0);assert.equal(g.progress.checkpoint,'canopy-entrance');
},false));
test('forest finite roster is five spiders, three bats and exactly one final Titan before any spawn',()=>fixture(g=>{
 assert.equal(R.length,15);assert.equal(new Set(R.map(e=>e.id)).size,15);assert.equal(R.filter(e=>e.kind==='spider').length,5);assert.equal(R.filter(e=>e.kind==='bat').length,3);assert.equal(R.filter(e=>e.kind==='titan').length,1);
 assert.equal(g.enemyActors().length,0);assert.equal(canopySummary(g).remaining,R.length);assert.equal(activateCanopyExit(g),false);assert.equal(g.progress.forestComplete,false);
},false));
test('local exploration spawns actual web/poison creatures on valid positions without duplicate arrivals',()=>fixture(g=>{
 g.player.x=650;advanceCanopy(g,.01);assert.equal(g.spiders.length,1);const spider=g.spiders[0];assert.equal(spider.kind,'ember-spider');assert.equal(spider.y,900);
 g.player.x=spider.x-300;spider.cooldown=spider.webCooldown=0;g.player.invincible=100;advance(g,.5);assert.ok(g.projectiles.some(p=>p.kind==='sticky-web'));
 g.player.x=1200;advanceCanopy(g,1);const bat=g.spiders.find(a=>a.kind==='vampire-bat');assert.ok(bat);assert.ok(bat.y<900);
 spider.cooldown=100;g.player.x=bat.x-100;bat.cooldown=bat.poisonCooldown=0;advance(g,.6);assert.ok(g.projectiles.some(p=>p.kind==='poison-glob'));
 const ids=g.spiders.map(a=>a.id);g.player.x=650;advanceCanopy(g,2);g.player.x=1200;advanceCanopy(g,2);assert.equal(new Set(g.spiders.map(a=>a.id)).size,g.spiders.length);assert.ok(ids.every(id=>g.spiders.some(a=>a.id===id)));
 kill(g,spider);assert.ok(g.progress.forestDefeated.includes(spider.id));assert.equal(spider.state,'defeated');
},false));
test('unvisited/pending enemies lock only forest exit while exploration and camera cross former room positions freely',()=>fixture(g=>{
 g.player.x=4300;advanceCanopy(g,.01);assert.ok(g.canopy.pending.length);assert.equal(g.gate,null);assert.equal(g.progress.forestComplete,false);assert.equal(canopySummary(g).remaining,R.length);
 assert.equal(g.spiders.filter(a=>a.kind==='vine-titan').length,1);g.player.x=6800;advanceCanopy(g,2);assert.equal(g.mode,'playing');assert.equal(g.progress.forestComplete,false);
 assert.equal(g.progress.defeatedEnemies.length,12);assert.equal(g.progress.shrineDefeated.length,8);assert.equal(g.progress.sanctuaryDefeated,true);
},false));
for(const bossFirst of [true,false])test(`${bossFirst?'boss-first':'minions-first'} defeat order activates exit once after all authored genuine defeats`,()=>fixture((g,_,storage)=>{
 spawnAll(g);let clears=0;g.options.onCanopyClear=()=>clears++;const boss=g.spiders.find(a=>a.id===TITAN_ID),minions=g.spiders.filter(a=>a!==boss);
 if(bossFirst){kill(g,boss);advanceCanopy(g,.01);assert.equal(g.progress.forestComplete,false);for(const a of minions)kill(g,a);}
 else{for(const a of minions)kill(g,a);advanceCanopy(g,.01);assert.equal(g.progress.forestComplete,false);kill(g,boss);}
 advanceCanopy(g,.01);assert.equal(g.progress.forestComplete,true);assert.equal(clears,1);advanceCanopy(g,.01);recordDefeat(g,boss);assert.equal(clears,1);
 assert.deepEqual(g.progress.portalRunes,['ember','shrine-flame','sanctuary-stone']);assert.equal(loadProgress(storage).forestDefeated.length,R.length);
 Object.assign(g.player,{x:6800,y:900,grounded:true});advanceCanopy(g,.01);assert.equal(g.mode,'playing');assert.equal(g.encounter,'moonlit');
},false));
test('pending required spawn is never mistaken for a clear and culling never credits defeat',()=>fixture(g=>{
 spawnAll(g);const a=g.spiders[0];g.spiders=g.spiders.filter(e=>e!==a);assert.equal(g.progress.forestDefeated.includes(a.id),false);
 for(const enemy of g.enemyActors())kill(g,enemy);g.canopy.pending=[{...R[0]}];assert.equal(activateCanopyExit(g),false);assert.equal(canopySummary(g).remaining,1);
},false));
test('checkpoint retry preserves legitimate defeats and older worlds, resets the undefeated boss fight and hazards',()=>fixture(g=>{
 spawnAll(g);kill(g,g.spiders[0]);g.player.x=4050;advanceCanopy(g,.01);assert.equal(g.progress.forestCheckpoint,'boss');
 const a=g.spiders.find(a=>a.kind==='vine-titan');a.hp=400;force(g,a,'tornado',2);advance(g,1.1);g.finish('enemy');g.restart();
 assert.equal(g.player.x,4050);assert.equal(g.player.y,900);assert.equal(g.player.hp,100);assert.equal(g.titanHazards.length,0);assert.equal(g.progress.forestDefeated.length,1);assert.equal(g.progress.portalRunes.length,3);
 g.player.x=4300;advanceCanopy(g,.01);assert.equal(g.spiders.find(a=>a.kind==='vine-titan').hp,T.hp);
},false));
test('save/reload and Replay Forest preserve earlier progress without re-crediting replay defeats',()=>fixture((g,_,storage)=>{
 spawnAll(g);for(const a of g.enemyActors())kill(g,a);advanceCanopy(g,.01);assert.equal(loadProgress(storage).forestComplete,true);
 const run=g.progress.forestRun;g.replayLevel();assert.equal(g.progress.forestRun,run+1);assert.equal(g.progress.forestDefeated.length,0);assert.equal(g.progress.forestComplete,false);
 const loaded=loadProgress(storage);assert.equal(loaded.forestComplete,false);assert.equal(loaded.forestDefeated.length,0);assert.equal(loaded.portalRunes.length,3);assert.ok(loaded.clearedEncounters.includes('stone-golem-sanctuary'));
},false));
test('backtracking to Sanctuary and returning does not duplicate minions or immediately loop the gate',()=>fixture(g=>{
 g.player.x=650;advanceCanopy(g,.01);kill(g,g.spiders[0]);g.player.x=140;g.update(1/120);
 assert.equal(g.encounter,'sanctuary');assert.equal(g.player.x,2750);assert.equal(g.progress.forestDefeated.length,1);
 g.player.x=3000;advanceSanctuary(g);assert.equal(g.encounter,'canopy');g.player.x=650;advanceCanopy(g,2);assert.equal(g.spiders.some(a=>a.id===R[0].id),false);assert.equal(canopySummary(g).remaining,R.length-1);
},false));
test('giant camera frames head, roots, player and nearby escape space without using distant minions',()=>fixture((g,a)=>{
 a.cooldown=100;g.player.invincible=100;g.player.x=a.x-450;advance(g,2);
 assert.ok(g.camera.zoom<.9&&g.camera.zoom>=.55);
 const head=g.camera.worldToScreen(a.x,a.y-TITAN_HEIGHT),roots=g.camera.worldToScreen(a.x,a.y+30),p=g.camera.worldToScreen(g.player.x,g.player.y);
 assert.ok(head.y>90,JSON.stringify(head));assert.ok(roots.y<740,JSON.stringify(roots));assert.ok(p.x>100&&p.x<1340);
 const before=g.camera.targetFor(g.player,[]);g.spawnBat(200,700,true,'distant-practice-bat');const after=g.camera.targetFor(g.player,g.enemyActors());assert.deepEqual(after,before);
}));
test('ordinary forest camera follows player near the floor instead of showing the whole level',()=>fixture(g=>{
 g.player.x=2100;g.camera.reset(g.player,[]);assert.equal(g.camera.zoom,.95);assert.ok(g.camera.x>2100&&g.camera.x<2500);assert.ok(g.camera.worldToScreen(g.player.x,900).y<650);
},false));
test('main render dispatch uses all real Canopy atlases with finite coordinates',()=>fixture((g,a)=>{
 const images=Object.fromEntries(Object.keys(CANOPY_ATLASES).map(k=>[k,{}]));images['whispering-canopy-background']={};Object.assign(g.assets,images);
 const calls=[],gradient={addColorStop(){}};g.ctx=new Proxy({drawImage(image,...args){assert.ok(args.every(Number.isFinite));calls.push(image);},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}},{get:(t,k)=>k in t?t[k]:()=>{}});
 g.scale=1;g.offsetX=g.offsetY=0;force(g,a,'bullet');advance(g,.75);g.render();assert.ok(calls.includes(images['vine-titan-boss-attacks']));assert.ok(calls.includes(images['vine-titan-signature-effects']));assert.ok(calls.includes(images['whispering-canopy-terrain']));assert.ok(calls.includes(images['whispering-canopy-background']));
}));
test('atlas mappings and anchors use actual layouts; body scale never depends on extended effects',()=>{
 assert.equal(CANOPY_ATLASES['vine-titan-boss-attacks'].frames.length,20);assert.equal(CANOPY_ATLASES['vine-titan-signature-effects'].frames.length,24);assert.equal(terrainFrames.length,12);
 const a={state:'active',attackKind:'pod',phase:1,stateTime:.1};assert.equal(titanFrame(a).index,11);a.attackKind='charged';assert.equal(titanFrame(a).index,19);
 for(const r of Object.values(CANOPY_ATLASES))for(const f of r.frames){assert.ok(f.x>=0&&f.y>=0&&f.x+f.w<=r.width&&f.y+f.h<=r.height);assert.ok(f.visible>200);assert.ok(Number.isFinite(f.anchorY));}
});

test('all six originals are retained; five runtime atlases preserve real alpha and transparent root gaps',()=>{
 for(const name of ['whispering-canopy-background',...Object.keys(CANOPY_ATLASES)]){
   const bytes=readFileSync(new URL('../assets/'+name+'.png',import.meta.url)),original=readFileSync(new URL('../assets/source/canopy/'+name+'.png',import.meta.url));
   assert.equal(createHash('sha256').update(bytes).digest('hex'),createHash('sha256').update(original).digest('hex'));
   if(name==='whispering-canopy-background'){assert.equal(bytes[25],2,'background stays opaque RGB');continue;}
   const {width,height,data}=decodeRGBA(bytes);let transparent=0,translucent=0,dark=0;
   for(let p=0;p<data.length;p+=4){const alpha=data[p+3];if(alpha===0)transparent++;if(alpha>0&&alpha<200)translucent++;if(alpha>100&&Math.max(data[p],data[p+1],data[p+2])<100)dark++;}
   assert.ok(transparent>width*height*.4);assert.ok(translucent>1000);assert.ok(dark>200);
   for(const f of CANOPY_ATLASES[name].frames)assert.ok(data[(f.y*width+f.x)*4+3]<=1,'empty gutter corners must have at most 1/255 antialias alpha');
   if(name==='vine-creature-combat'){
     let rootGaps=0;for(let y=170;y<245;y++)for(let x=55;x<200;x++)if(data[(y*width+x)*4+3]===0)rootGaps++;
     assert.ok(rootGaps>500,'measured open root gaps must retain fully transparent pixels');
   }
 }
});
test('painted terrain surface anchors map to collision y and hollow passages add no hidden walls',()=>fixture(g=>{
 const {width,data}=decodeRGBA(readFileSync(new URL('../assets/whispering-canopy-terrain.png',import.meta.url)));
 for(const p of createCanopyPlatforms()){
   const f=terrainFrames[p.art],sx=Math.round(f.x+f.surfaceLeft+f.surfaceWidth/2),sy=Math.round(f.y+f.surfaceTop);
   assert.ok(data[(sy*width+sx)*4+3]>100,'surface must cross opaque painted grass/deck');
 }
 for(const x of [1650,2750]){Object.assign(g.player,{x,y:900,vx:0,vy:0,grounded:true});g.physics(g.player,.03);assert.equal(g.player.y,900);assert.equal(g.player.x,x);}
},false));
for(const transformed of [false,true])test(`required forest gaps and return jumps work with ${transformed?'Overdrive':'normal'} movement`,()=>fixture(g=>{
 g.progress.forestDefeated=R.map(e=>e.id);
 for(const [x,direction,target] of [[1120,1,1380],[1380,-1,1120],[2520,1,2780],[2780,-1,2520]]){
   g.restart();if(transformed){g.energy=100;g.transform();}
   Object.assign(g.player,{x,y:900,vx:0,vy:0,grounded:true});g.move(direction,true);g.jump();let landed=false;
   for(let n=0;n<220;n++){if((g.player.x-target)*direction>0)g.move(direction,false);g.update(1/120);if(n>20&&g.player.grounded&&g.player.y===900&&(g.player.x-target)*direction>-50){landed=true;break;}}
   assert.ok(landed,`gap ${x}->${target} final ${g.player.x},${g.player.y}`);
 }
},false));
for(const transformed of [false,true])test(`upper canopy route is reachable using current ${transformed?'Overdrive':'normal'} double-jump physics`,()=>fixture(g=>{
 g.progress.forestDefeated=R.map(e=>e.id);const platforms=createCanopyPlatforms();
 for(const [from,to] of [[0,11],[11,12],[12,13],[13,14],[14,15],[15,16],[16,17]]){
   g.restart();if(transformed){g.energy=100;g.transform();}const a=platforms[from],b=platforms[to],p=g.player;
   const x=Math.max(a.x+70,Math.min(a.x+a.w-70,b.x-70));Object.assign(p,{x,y:a.y,vx:0,vy:0,grounded:true});g.move(1,true);g.jump();let landed=false;
   for(let n=0;n<280;n++){if(n===30)g.jump();if(p.x>b.x+b.w/2-35)g.move(1,false);g.update(1/120);if(n>15&&p.grounded&&p.y===b.y&&p.x>b.x+15&&p.x<b.x+b.w-15){landed=true;break;}}
   assert.ok(landed,`upper route ${from}->${to}: x=${p.x} y=${p.y}`);
 }
},false));
test('actual normal and transformed melee, beam and area abilities damage Titan without duplicate root/body hits',()=>{
 for(const transformed of [false,true])for(const type of ['slash','cross','nova','orbit','laser','burst'])fixture((g,a)=>{
   a.cooldown=100;g.player.invincible=100;g.player.x=a.x-210;g.player.dir=1;
   if(transformed){g.energy=100;g.transform();advance(g,1.1);}g.energy=100;
   assert.equal(g.attack(type),true);advance(g,type==='laser'?1.6:.6);assert.ok(a.hp<T.hp,(transformed?'Overdrive ':'normal ')+type);
 });
});
test('tier-III tornado is cancelled by equal-power beam and its visual dissipates without further damage',()=>fixture((g,a)=>{
 force(g,a,'tornado',2);advance(g,2.05);const h=g.titanHazards[0];
 const beam={owner:'player',shape:'beam',kind:'laser',dir:1,x:h.x-300,y:740,length:600,damage:10,strength:3,life:1};g.laser=beam;
 resolveCombat(g);assert.equal(h.volume.cancelled,true);assert.equal(beam.life,0);updateTitanHazards(g,.01);assert.equal(h.phase,'dissipate');assert.ok(h.volume.life<=0);
}));
