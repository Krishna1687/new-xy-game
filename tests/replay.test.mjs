import test from 'node:test';
import assert from 'node:assert/strict';
import {ArenaGame} from '../game.js';
import {loadProgress,saveProgress,advanceNest} from '../nest.js';
import {levelSummary} from '../level-roster.js';
import {CANOPY_ROSTER,spawnCanopyEntry} from '../canopy.js';
import {SHRINE_ROSTER,spawnShrineEntry,advanceShrine} from '../shrine.js';
import {advanceBridge} from '../bridge.js';
import {releasePack,advanceHunt,beginNightfangAttack} from '../nightfang.js';
import {recordDefeat} from '../encounters.js';
import {attackOwnership,applyStatus} from '../status-effects.js';

globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
const historical={checkpoint:'moonlit-entrance',clearedEncounters:['spider-nest','broken-skybridge','forgotten-shrine','stone-golem-sanctuary','whispering-canopy','moonlit-hunt'],portalRunes:['ember','shrine-flame','sanctuary-stone'],rewards:['skybridge-cache'],upgrades:{blade:3},unlockedWorlds:['sky','forest'],moonlitComplete:true};
const memory=(seed=historical)=>({value:JSON.stringify(seed),getItem(){return this.value;},setItem(_,v){this.value=v;}});
function game(storage){const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})},{progressStorage:storage});g.setSound(false);return g;}
const kill=(g,a)=>{a.invincible=0;a.guarding=false;g.hit(a,100000,1,'slash',{owner:'player',source:g.player});assert.equal(a.hp,0);};
function step(g,seconds){for(let i=0;i<seconds*120;i++)g.update(1/120);}

test('completed load shows completion; persisted Play Again restores a live boss after immediate refresh',()=>{
 const storage=memory(),g=game(storage);try{
  let shown=0;g.options.onAttemptLoaded=()=>shown++;g.restoreAttempt();assert.equal(g.mode,'completed');assert.equal(shown,1);assert.equal(g.start(),false);
  const permanent=JSON.parse(storage.value).permanent;let checked=false;const reset=g.reset.bind(g);g.reset=()=>{const saved=loadProgress(storage);assert.equal(saved.moonlitComplete,false);assert.equal(saved.activeAttempt.runId,g.runId);checked=true;reset();};
  assert.equal(g.replayLevel(),true);assert.ok(checked);const id=g.runId;assert.equal(g.encounter,'moonlit');assert.equal(g.hunt.exitActive,false);
  const loaded=game(storage);try{loaded.restoreAttempt();assert.equal(loaded.runId,id);assert.equal(loaded.mode,'playing');const a=loaded.spiders[0];assert.equal(a.kind,'nightfang');assert.equal(a.packCalls,0);assert.equal(a.phase,1);
   loaded.player.invincible=100;const x=a.x;step(loaded,1.4);assert.notEqual(a.x,x);const hp=a.hp;loaded.hit(a,10,1,'slash',{owner:'player'});assert.ok(a.hp<hp);
   a.state='idle';assert.equal(beginNightfangAttack(loaded,a,'howl'),true);step(loaded,.7);assert.ok(loaded.projectiles.some(p=>p.kind==='nightfang-sonic'));
  }finally{loaded.destroy();}
  assert.deepEqual(JSON.parse(storage.value).permanent,permanent);
 }finally{g.destroy();}
});

test('second consecutive replay resets boss, summons, hazards and input; stale actors and callbacks cannot mutate it',()=>{
 const storage=memory(),g=game(storage);try{g.restoreAttempt();g.replayLevel();const oldProgress=g.progress,oldRun=g.runId,old=g.spiders[0];releasePack(g,old);assert.equal(old.packCalls,1);assert.equal(g.spiders.length,3);
  let called=false;const delayed=g.guardRun(()=>{called=true;g.progress.moonlitComplete=true;g.persistProgress();});const oldShot=attackOwnership(g,old);
  g.projectiles.push({...oldShot,life:10});g.hazards.push({life:10});g.keys.add('KeyJ');applyStatus(g,'web',oldShot);
  g.replayLevel();assert.notEqual(g.runId,oldRun);assert.equal(g.spiders.length,1);assert.equal(g.spiders[0].packCalls,0);assert.equal(g.hunt.committedWolves.size,0);assert.equal(g.hunt.exitActive,false);assert.equal(g.projectiles.length,0);assert.equal(g.hazards.length,0);assert.equal(g.statuses.web,null);assert.equal(g.keys.size,0);
  const snapshot=storage.value;assert.equal(delayed(),false);assert.equal(called,false);oldProgress.moonlitComplete=true;assert.equal(saveProgress(oldProgress,storage),false);assert.equal(storage.value,snapshot);
  assert.deepEqual(releasePack(g,old),[]);assert.equal(applyStatus(g,'web',oldShot),false);const hp=g.player.hp;g.hit(g.player,10,1,'bite',oldShot);assert.equal(g.player.hp,hp);recordDefeat(g,old);assert.equal(g.progress.moonlitComplete,false);
 }finally{g.destroy();}
});

test('Sky replay refresh retains legitimate deaths; dormant populations and area travel share one run',()=>{
 const storage=memory(),g=game(storage);try{g.selectEncounter('bridge');g.replayLevel();const id=g.runId;assert.equal(levelSummary(g).remaining,12);g.player.x=850;advanceBridge(g,.01);const bat=g.spiders[0];assert.equal(bat.kind,'vampire-bat');kill(g,bat);
  const loaded=game(storage);try{loaded.restoreAttempt();assert.equal(loaded.runId,id);assert.equal(loaded.progress.defeatedEnemies.length,1);assert.equal(levelSummary(loaded).remaining,11);assert.equal(loaded.progress.portalActivated,false);
   for(const x of [850,1600,3000]){loaded.player.x=x;advanceBridge(loaded,2);}assert.equal(loaded.spiders.length,5);assert.ok(loaded.spiders.some(a=>a.kind==='ember-spider'));
   loaded.transitionArea('nest',{x:2400,y:660});assert.equal(loaded.runId,id);advanceNest(loaded,2);assert.ok(loaded.spiders.some(a=>a.kind==='ember-spider'));loaded.transitionArea('bridge',{x:850,y:700});assert.equal(loaded.runId,id);advanceBridge(loaded,2);assert.ok(!loaded.spiders.some(a=>a.id===bat.id));
  }finally{loaded.destroy();}
 }finally{g.destroy();}
});

test('Shrine mid-replay refresh preserves defeats, spawns real Flame Sprites and genuine final clear awards no duplicate rune',()=>{
 const storage=memory(),g=game(storage);try{g.selectEncounter('shrine');g.replayLevel();spawnShrineEntry(g,SHRINE_ROSTER[0]);kill(g,g.spiders[0]);const id=g.runId;
  const h=game(storage);try{h.restoreAttempt();assert.equal(h.runId,id);assert.equal(h.progress.shrineDefeated.length,1);assert.equal(h.shrine.altarActive,false);let clears=0;h.options.onAltarActivated=()=>clears++;
   for(const e of SHRINE_ROSTER.slice(1))spawnShrineEntry(h,e);assert.equal(h.spiders.length,7);h.player.invincible=100;const a=h.spiders[0],hp=a.hp;h.hit(a,1,1,'slash',{owner:'player'});assert.ok(a.hp<hp);
   for(const a of h.spiders)kill(h,a);advanceShrine(h,.01);advanceShrine(h,.01);assert.equal(h.progress.shrineAltarActive,true);assert.equal(clears,1);assert.equal(h.progress.portalRunes.filter(r=>r==='shrine-flame').length,1);assert.equal(loadProgress(storage).shrineAltarActive,true);
  }finally{h.destroy();}
 }finally{g.destroy();}
});

test('forest mid-replay checkpoint reload retains defeats and restores Titan and dormant Leaf roster',()=>{
 const storage=memory(),g=game(storage);try{g.selectEncounter('canopy');g.replayLevel();spawnCanopyEntry(g,CANOPY_ROSTER[0]);kill(g,g.spiders[0]);g.progress.forestCheckpoint='boss';g.progress.checkpoint='canopy-boss';g.persistProgress();const id=g.runId;
  const h=game(storage);try{h.restoreAttempt();assert.equal(h.runId,id);assert.equal(h.progress.forestComplete,false);assert.equal(h.progress.forestDefeated.length,1);assert.equal(h.progress.checkpoint,'canopy-boss');for(const e of CANOPY_ROSTER)spawnCanopyEntry(h,e);assert.equal(h.spiders.length,14);assert.equal(h.spiders.filter(a=>a.kind==='vine-titan').length,1);assert.equal(h.spiders.filter(a=>a.kind==='leaf-spirit').length,6);
  }finally{h.destroy();}
 }finally{g.destroy();}
});

test('whole-world replay resets included areas together; Continue restores campaign attempts and checkpoint without altering rewards',()=>{
 const storage=memory(),g=game(storage);try{g.restoreAttempt();const baseline=JSON.parse(storage.value).permanent;g.selectEncounter('bridge');const original=structuredClone(g.progress.attempts);g.replayLevel({wholeWorld:true});assert.equal(g.progress.shrineDefeated.length,0);assert.equal(g.progress.sanctuaryDefeated,false);assert.equal(g.progress.attempts.sky.runId,g.progress.attempts.shrine.runId);assert.equal(g.progress.attempts.sky.runId,g.progress.attempts.sanctuary.runId);assert.deepEqual(g.progress.attempts.canopy,original.canopy);
  // The campaign destination was selected before replay and remains that selection.
  const destination=g.progress.campaignCheckpoint;assert.equal(destination,'bridge-entrance');assert.equal(g.progress.forestComplete,true);g.continueCampaign();assert.equal(g.progress.replaySession,false);assert.equal(g.encounter,'bridge');assert.equal(g.mode,'completed');assert.equal(g.progress.defeatedEnemies.length,12);assert.equal(g.progress.shrineDefeated.length,8);assert.equal(g.progress.sanctuaryDefeated,true);assert.deepEqual(g.progress.upgrades,baseline.upgrades);assert.deepEqual(g.progress.portalRunes,baseline.portalRunes);assert.deepEqual(g.progress.rewards,baseline.rewards);
 }finally{g.destroy();}
});

test('Moonlit replay final genuine boss and summon defeats open portal once despite existing completion reward',()=>{
 const storage=memory(),g=game(storage);try{g.restoreAttempt();g.replayLevel();let clears=0;g.options.onMoonlitClear=()=>clears++;const a=g.spiders[0];releasePack(g,a);kill(g,a);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,false);for(const w of g.spiders.filter(a=>a.kind==='hunt-wolf'))kill(g,w);advanceHunt(g,.01);advanceHunt(g,.01);assert.equal(g.hunt.exitActive,true);assert.equal(clears,1);assert.equal(g.progress.moonlitComplete,true);
  const h=game(storage);try{h.restoreAttempt();assert.equal(h.mode,'completed');h.replayLevel();assert.equal(h.spiders[0].packCalls,0);assert.equal(h.progress.moonlitComplete,false);assert.equal(h.progress.clearedEncounters.filter(x=>x==='moonlit-hunt').length,1);}finally{h.destroy();}
 }finally{g.destroy();}
});
