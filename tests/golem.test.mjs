import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { ArenaGame } from '../game.js';
import { loadProgress } from '../nest.js';
import { resolveCombat } from '../combat.js';
import { recordDefeat } from '../encounters.js';
import { advanceShrine, SHRINE_ROSTER } from '../shrine.js';
import { createGolem, beginGolemAttack, updateGolem, GOLEM_ID, GOLEM_TUNING as T, spawnShockwaves, waveOnTerrain,
  advanceSanctuary, recordSanctuaryDefeat, skyGateReady } from '../golem.js';
import { golemFrames, golemFrame, drawGolem, drawGolemProjectile } from '../golem-sprites.js';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class {set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const memory=()=>({value:JSON.stringify({clearedEncounters:['spider-nest','broken-skybridge','forgotten-shrine'],portalRunes:['ember','shrine-flame'],rewards:['skybridge-cache']}),getItem(){return this.value;},setItem(_,v){this.value=v;}});
function fixture(run,practice=true,storage=memory()){
 const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});g.setSound(false);
 assert.equal(g.selectEncounter(practice?'golem-practice':'sanctuary'),true);g.start();
 if(!practice){g.player.x=700;advanceSanctuary(g);}
 try{run(g,g.spiders[0],storage);}finally{g.destroy();}
}
function advance(g,seconds){for(let i=0;i<Math.round(seconds*120);i++)g.update(1/120);}
function strike(g,a,damage){a.invincible=0;return g.hit(a,damage,1,'slash',{owner:'player'});}
function force(g,a,type,phase=1){a.state='idle';a.cooldown=100;a.phase=phase;a.dir=-1;g.player.invincible=100;assert.equal(beginGolemAttack(a,type),true);}

test('practice spawns one real large actor with independent hurtbox and shared attack source',()=>fixture((g,a)=>{
 assert.equal(a.kind,'stone-golem');assert.equal(a.maxHp,720);assert.equal(g.enemyActors().length,1);assert.ok(a.body.height>110);
 force(g,a,'throw');advance(g,.68);assert.equal(g.projectiles.length,0);advance(g,.04);
 const rock=g.projectiles[0];assert.equal(rock.kind,'golem-rock');assert.equal(rock.source,a);assert.equal(rock.sourceId,a.id);assert.equal(rock.strength,2);
 assert.ok(Number.isFinite(rock.vx)&&rock.gravity>0);assert.equal(a.state,'active');
}));
test('lone boss detects locally, walks and returns home without teleporting',()=>fixture((g,a)=>{
 a.cooldown=100;g.player.x=1550;const start=a.x;advance(g,.5);assert.ok(a.x>start&&a.x<start+70);
 g.player.x=3000;const before=a.x;advance(g,.5);assert.ok(a.x<before&&a.x>before-70);assert.equal(a.hp,T.hp);
}));
test('all attack actions have anticipation, finite contact and punishable recovery',()=>{
 for(const [type,phase,wind] of [['combo',1,T.punchWindup],['slam',1,T.slamWindup],['throw',1,T.throwWindup],['double',2,T.doubleWindup],['throw',2,T.throwWindup]])fixture((g,a)=>{
   force(g,a,type,phase);advance(g,wind-.03);assert.equal(a.state,'windup');assert.equal(g.attackVolumes.length,0);assert.equal(g.projectiles.length,0);
   advance(g,.06);assert.equal(a.state,'active');assert.ok(g.attackVolumes.length+g.projectiles.length>0);
   advance(g,type==='double'?1.1:type==='combo'?.8:.3);assert.equal(a.state,'recover');assert.ok(a.recovery>=.8);
   assert.equal(a.coreExposed,phase===2&&type!=='combo');g.player.x=3000;advance(g,1.6);assert.equal(a.coreExposed,false);assert.ok(['move','idle'].includes(a.state));
 });
});
test('combo creates two independent strike windows, each hits a target only once',()=>fixture((g,a)=>{
 force(g,a,'combo');g.player.x=a.x-110;g.player.invincible=0;g.player.hp=100;
 advance(g,.53);assert.equal(g.player.hp,84);const first=g.attackVolumes[0];assert.equal(first.hitTargets.size,1);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,84);
 advance(g,.46);g.player.invincible=0;g.player.x=a.x-110;advance(g,.02);assert.equal(g.player.hp,68);assert.equal(a.strikeIndex,2);
}));
test('half health transitions once, cancels obsolete attacks and retains phase-two cracks',()=>fixture((g,a)=>{
 force(g,a,'throw');advance(g,.72);const rock=g.projectiles[0];strike(g,a,360);
 assert.equal(a.hp,360);assert.equal(a.phase,2);assert.equal(a.state,'transition');assert.equal(a.transitionCount,1);assert.equal(rock.life,0);
 advance(g,1.3);strike(g,a,1);assert.equal(a.phase,2);assert.equal(a.transitionCount,1);assert.notEqual(a.state,'transition');
}));
test('lethal crossing takes priority over phase break and never resurrects',()=>fixture((g,a)=>{
 strike(g,a,1000);assert.equal(a.hp,0);assert.equal(a.state,'defeated');assert.equal(a.transitionCount,0);
 updateGolem(g,a,5);assert.equal(a.hp,0);assert.equal(a.phase,1);assert.equal(g.attackVolumes.length,0);
}));
test('phase-two double slam emits separate tier-III windows and grounded jumpable waves',()=>fixture((g,a)=>{
 force(g,a,'double',2);advance(g,.78);assert.equal(g.attackVolumes[0].strength,3);assert.equal(a.strikeIndex,1);
 const waves=g.projectiles.filter(s=>s.kind==='golem-wave');assert.equal(waves.length,2);assert.ok(waves.every(s=>s.y===683&&s.radius===15));
 advance(g,.75);assert.equal(a.strikeIndex,2);assert.ok(g.projectiles.filter(s=>s.kind==='golem-wave').length>=2);
}));
test('shockwaves stop at gaps even when a swept step lands beyond the gap, but cross floor seams',()=>fixture((g,a)=>{
 spawnShockwaves(g,a);const w=g.projectiles[0];g.platforms=[{x:0,y:700,w:1000},{x:1010,y:700,w:1000}];
 Object.assign(w,{previousX:990,x:1020});assert.equal(waveOnTerrain(g,w),false);assert.equal(w.life,0);
 Object.assign(w,{life:1,previousX:990,x:1020});g.platforms[1].x=1000;assert.equal(waveOnTerrain(g,w),true);
 Object.assign(w,{previousX:1990,x:2100});assert.equal(waveOnTerrain(g,w),false);
}));
test('grounded wave hits once, jumping clears it, and rocks terminate on actual terrain',()=>fixture((g,a)=>{
 spawnShockwaves(g,a);const w=g.projectiles[0];Object.assign(w,{previousX:g.player.x,x:g.player.x,vx:0});g.player.y=540;
 resolveCombat(g);assert.equal(g.player.hp,100);g.player.y=700;resolveCombat(g);assert.equal(g.player.hp,84);
 g.projectiles=[];force(g,a,'throw');advance(g,.72);const rock=g.projectiles[0];
 Object.assign(rock,{previousX:1800,x:1800,previousY:650,y:710,vy:200});resolveCombat(g);assert.equal(rock.life,0);assert.ok(g.effects.some(e=>e.type==='golem-effect'&&e.effect==='slam'));
}));
test('equal-power rocks cancel and stronger attacks break through using shared resolver',()=>fixture((g,a)=>{
 for(const strength of [2,3]){
   g.projectiles=[];force(g,a,'throw');advance(g,.72);const rock=g.projectiles[0];
   const x=1800,y=500;Object.assign(rock,{x,y,previousX:x,previousY:y,vx:0,vy:0});
   const beam={owner:'player',kind:'cross',x,y,previousX:x,previousY:y,radius:25,damage:10,strength,life:1,projectile:true};g.projectiles.push(beam);
   resolveCombat(g);assert.equal(rock.life,0);assert.equal(beam.life>0,strength===3);
 }
 assert.equal(g.clashCounts.cancel,1);assert.equal(g.clashCounts.breakthrough,1);
}));
test('frontal guard, parry and Flash Step invulnerability protect against real boss attacks',()=>{
 for(const defense of ['guard','parry','dash'])fixture((g,a)=>{
   force(g,a,'slam');g.player.x=a.x-90;g.player.dir=1;g.player.invincible=0;
   if(defense==='dash'){g.energy=100;assert.equal(g.dash(),true);}
   else {g.player.guarding=true;g.player.guardTime=defense==='parry'?0:1;}
   // Resolve emitted volume directly to isolate defensive timing from hold-S input.
   updateGolem(g,a,.76);resolveCombat(g);
   assert.equal(g.player.hp,defense==='guard'?95:100);
 });
});
test('exposed-core multiplier composes once with an already applied Overdrive attack bonus',()=>fixture((g,a)=>{
 a.phase=2;a.coreExposed=true;a.state='recover';a.recovery=1;const damage=12*1.25;
 const attack={owner:'player',kind:'slash',x:a.x,y:a.y-70,previousX:a.x,previousY:a.y-70,radius:30,damage,strength:1,life:.2};g.attackVolumes.push(attack);
 resolveCombat(g);assert.equal(a.hp,T.hp-22.5);assert.equal(attack.damage,15);a.invincible=0;resolveCombat(g);assert.equal(a.hp,T.hp-22.5);
}));
test('pause freezes boss state, projectile trajectory, recovery, effects and transformation',()=>fixture((g,a)=>{
 force(g,a,'throw');advance(g,.72);g.energy=100;g.transform();g.pause();const before=JSON.stringify([a,g.projectiles,g.effects,g.overdriveRemaining,g.clock]);
 advance(g,3);assert.equal(JSON.stringify([a,g.projectiles,g.effects,g.overdriveRemaining,g.clock]),before);
 g.resume();advance(g,.1);assert.ok(a.stateTime>0);assert.ok(g.overdriveRemaining<12);
}));
test('defeat/restart cancels pending casts and all boss projectiles; inputs and statuses reset',()=>fixture((g,a)=>{
 force(g,a,'throw');advance(g,.72);g.keys.add('KeyJ');g.hazards.push({life:2});g.finish('enemy');assert.equal(g.projectiles.length,0);
 g.restart();assert.equal(g.keys.size,0);assert.equal(g.hazards.length,0);assert.equal(g.player.hp,100);assert.equal(g.spiders.length,1);assert.equal(g.spiders[0].hp,T.hp);
}));
test('practice defeats never change campaign checkpoint, rewards, rune roster or clear flags',()=>fixture((g,a,storage)=>{
 const before=storage.value;strike(g,a,1000);advanceSanctuary(g);assert.equal(g.mode,'ended');assert.equal(storage.value,before);
 assert.equal(g.progress.sanctuaryDefeated,false);assert.equal(g.progress.portalRunes.length,2);
}));
test('Shrine exit transitions to safe Sanctuary and the boss never joins earlier ledgers',()=>fixture(g=>{
 g.selectEncounter('shrine',{travel:true});g.start();g.progress.shrineDefeated=SHRINE_ROSTER.map(e=>e.id);g.progress.shrineAltarActive=true;
 Object.assign(g.player,{x:3950,y:700,grounded:true,hp:76});g.energy=100;g.transform();advanceShrine(g,.01);
 assert.equal(g.encounter,'sanctuary');assert.equal(g.player.x,300);assert.equal(g.player.hp,76);assert.equal(g.overdriveRemaining,12);
 assert.equal(g.progress.checkpoint,'sanctuary-entrance');assert.equal(g.progress.defeatedEnemies.length,12);assert.equal(g.progress.shrineDefeated.length,8);
 assert.equal(g.enemyActors().length,0);advanceSanctuary(g);assert.equal(g.enemyActors().length,0);
 g.player.x=700;advanceSanctuary(g);advanceSanctuary(g);assert.equal(g.enemyActors().length,1);assert.equal(g.spiders[0].id,GOLEM_ID);
},false));
test('campaign genuine final defeat awards rune and clear once, opens gate and persists across reload',()=>fixture((g,a,storage)=>{
 let events=0;g.options.onSanctuaryClear=()=>events++;assert.equal(skyGateReady(g.progress),false);
 strike(g,a,1000);recordDefeat(g,a);recordSanctuaryDefeat(g,a);assert.equal(events,1);assert.equal(skyGateReady(g.progress),true);
 assert.equal(g.progress.portalRunes.filter(r=>r==='sanctuary-stone').length,1);assert.equal(g.mode,'playing');
 const p=loadProgress(storage);assert.equal(p.sanctuaryDefeated,true);assert.equal(p.checkpoint,'sanctuary-entrance');assert.equal(skyGateReady(p),true);
 Object.assign(g.player,{x:3000,y:700,grounded:true});advanceSanctuary(g);assert.equal(g.mode,'playing');assert.equal(g.encounter,'canopy');assert.equal(g.player.x,300);
},false));
test('gate requires actual defeat and all three specific runes; no empty actor auto-clear',()=>fixture((g,a)=>{
 g.spiders=[];g.player.x=3000;advanceSanctuary(g);assert.equal(g.mode,'playing');assert.equal(g.progress.sanctuaryDefeated,false);
 g.progress.sanctuaryDefeated=true;g.progress.portalRunes=['sanctuary-stone','other','fake'];assert.equal(skyGateReady(g.progress),false);advanceSanctuary(g);assert.equal(g.mode,'playing');
},false));
test('retry, replay and reload preserve older progress without duplicating third rune',()=>fixture((g,a,storage)=>{
 strike(g,a,1000);g.restart();assert.equal(g.progress.sanctuaryDefeated,false);g.player.x=1000;advanceSanctuary(g);assert.equal(g.enemyActors().length,1);
 const rewards=[...g.progress.portalRunes];g.replayLevel();g.player.x=700;advanceSanctuary(g);assert.equal(g.spiders.length,1);assert.equal(g.progress.sanctuaryDefeated,false);
 assert.equal(loadProgress(storage).sanctuaryDefeated,false,'historical clear must not automatically clear a replay on reload');
 strike(g,g.spiders[0],1000);assert.deepEqual(g.progress.portalRunes,rewards);assert.equal(g.progress.shrineDefeated.length,8);assert.ok(loadProgress(storage).sanctuaryDefeated);
},false));
test('backtracking and free traversal cross Sanctuary without restoring barriers or duplicate spawns',()=>fixture((g,a)=>{
 g.player.x=2900;advanceSanctuary(g);assert.equal(g.mode,'playing');assert.equal(g.gate,null);
 g.player.x=1200;advanceSanctuary(g);assert.equal(g.spiders.length,1);g.player.x=140;g.update(1/120);assert.equal(g.encounter,'shrine');assert.equal(g.player.x,3650);
 assert.equal(g.progress.sanctuaryDefeated,false);assert.equal(g.camera.followPlayer,true);
},false));
test('boss legitimately falling records normal defeat rather than silently respawning',()=>fixture((g,a)=>{
 a.y=1500;g.physics(a,.01);assert.equal(a.hp,0);assert.equal(a.defeatRecorded,true);assert.equal(g.progress.sanctuaryDefeated,true);
},false));
test('sprite dispatch covers every state with fixed body scale, cropped baked release rocks and visible fallback',()=>{
 const a=createGolem();for(const state of ['idle','move','hurt','defeated','transition','windup','active','between','recover'])for(const phase of [1,2])for(const attackKind of ['throw','combo','slam','double']){
   Object.assign(a,{state,phase,attackKind,stateTime:.2,strikeIndex:1});const f=golemFrames[golemFrame(a)];assert.ok(f);assert.ok(f.scale>=1.3&&f.scale<=1.46);
 }
 assert.equal(golemFrames[2].w,190);assert.equal(golemFrames[21].w,190);
 const calls=[];const c=new Proxy({},{get:(_,key)=>key==='drawImage'?(...args)=>calls.push(args):()=>{}});
 drawGolem(c,{},a);assert.equal(calls.length,1);drawGolem(c,null,a);assert.equal(drawGolemProjectile(c,{}, {kind:'golem-rock',x:0,y:0,dir:1,rotation:0}),true);
});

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

test('both prepared atlases have transparent empty areas, no opaque frame borders and visible content in all 48 cells',()=>{
 for(const sheet of ['stone-golem-boss-combat','stone-golem-effects']){
  const {width,height,data}=decodeRGBA(readFileSync(new URL('../assets/'+sheet+'.png',import.meta.url)));
  assert.equal(width,1024);assert.equal(height,1536);
  for(let i=0;i<24;i++){
   let visible=0,dark=0;const ox=i%4*256,oy=Math.floor(i/4)*256;
   for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const p=((oy+y)*width+ox+x)*4,alpha=data[p+3];
    if(x===0&&y===0)assert.equal(alpha,0,'empty cell corners must be transparent');
    if(x===0||y===0||x===255||y===255)assert.ok(alpha<=(sheet==='stone-golem-effects'?8:1),'only negligible antialias/glow alpha may reach a cell border');
    if(alpha>100){visible++;if(Math.max(data[p],data[p+1],data[p+2])<100)dark++;}
   }
   assert.ok(visible>300,'every frame must contain visible artwork');
   if(sheet==='stone-golem-boss-combat')assert.ok(dark>100,'dark stone and joint details survive cleanup');
  }
 }
});

test('normal and transformed player attacks use real contact windows against the boss',()=>{
 for(const transformed of [false,true])for(const type of ['slash','cross','nova','orbit','laser','burst'])fixture((g,a)=>{
   g.player.x=a.x-130;g.player.dir=1;g.player.invincible=100;a.cooldown=100;a.phase=2;
   if(transformed){g.energy=100;g.transform();advance(g,1.1);}
   g.energy=100;a.cooldown=100;assert.equal(g.attack(type),true,type+' should activate');advance(g,type==='laser'?1.6:.6);
   assert.ok(a.hp<T.hp,(transformed?'transformed ':'normal ')+type+' damages the real boss actor');
 });
});
test('actual Overdrive slash and exposed core multiply exactly once through shared collision',()=>fixture((g,a)=>{
 g.player.x=a.x-130;g.player.dir=1;g.energy=100;g.transform();g.player.invincible=100;a.cooldown=100;advance(g,1.1);
 a.phase=2;a.coreExposed=true;a.state='recover';a.recovery=2;a.stateTime=0;a.invincible=0;
 g.attack('slash');advance(g,.2);assert.equal(a.hp,T.hp-17*1.25*T.coreBonus);
}));

test('main render uses Sanctuary background/platforms and boss atlases with finite draw coordinates',()=>fixture((g,a)=>{
 const boss={},floor={},sky={},effects={};Object.assign(g.assets,{'stone-golem-boss-combat':boss,'stone-golem-effects':effects,'sky-ruins-platforms':floor,'sky-ruins-background':sky});
 const calls=[],gradient={addColorStop(){}};
 g.ctx=new Proxy({drawImage(image,...args){assert.ok(args.every(Number.isFinite));calls.push(image);},createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}},{get:(t,k)=>k in t?t[k]:()=>{}});
 g.scale=1;g.offsetX=g.offsetY=0;force(g,a,'throw');advance(g,.72);g.render();
 assert.ok(calls.includes(sky));assert.equal(calls.filter(i=>i===floor).length,7);assert.equal(calls.filter(i=>i===boss).length,1);assert.ok(calls.includes(effects));
}));
test('broad floor seams do not strand the boss or create player drop-through holes',()=>fixture((g,a)=>{
 a.cooldown=100;a.x=1250;g.player.x=1800;advance(g,1);assert.ok(a.x>1320,'boss must walk across the floor seam at 1296');
 for(const x of [688,1296,1904,2512]){Object.assign(g.player,{x,y:700,vy:0,vx:0,grounded:true});assert.equal(g.dropThrough(),false);g.physics(g.player,.02);assert.equal(g.player.y,700);}
}));
