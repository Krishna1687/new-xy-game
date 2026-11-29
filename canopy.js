import {currentRunSource,runStamp} from './attempt-state.js';
import { clearHostileEffects } from './status-effects.js';

export const CANOPY_WIDTH=7000,CANOPY_HEIGHT=1500,CANOPY_FLOOR=900,TITAN_ID='canopy-vine-titan';
export const CANOPY_ENTRANCE=Object.freeze({x:300,y:900}),CANOPY_BOSS_CHECKPOINT=Object.freeze({x:4050,y:900});
export const CANOPY_ROSTER=Object.freeze([
  {id:'canopy-spider-1',kind:'spider',x:780,y:900,trigger:450,group:0,delay:0},
  {id:'canopy-bat-1',kind:'bat',x:1280,y:715,trigger:1000,group:1,delay:0},
  {id:'canopy-spider-2',kind:'spider',x:1450,y:900,trigger:1000,group:1,delay:.7},
  {id:'canopy-bat-2',kind:'bat',x:2100,y:700,trigger:1850,group:2,delay:0},
  {id:'canopy-spider-3',kind:'spider',x:2350,y:900,trigger:1850,group:2,delay:.8},
  {id:'canopy-spider-4',kind:'spider',x:3100,y:900,trigger:2700,group:3,delay:0},
  {id:'canopy-bat-3',kind:'bat',x:3350,y:720,trigger:2700,group:3,delay:.6},
  {id:'canopy-spider-5',kind:'spider',x:3450,y:900,trigger:2700,group:3,delay:1.2},
  {id:TITAN_ID,kind:'titan',x:5500,y:900,trigger:4150,group:4,delay:0},
  ...['scout','binder','guard','scout','binder','guard'].map((role,i)=>({id:'canopy-leaf-'+role+'-'+(i<3?1:2),kind:'leaf',role,x:[1000,1650,1900,2500,3200,3700][i],y:900,trigger:[450,1000,1000,1850,2700,2700][i],group:[0,1,1,2,3,3][i],delay:[.7,1.4,2.1,1.6,1.8,2.4][i]})),
].map(Object.freeze));
const ids=new Set(CANOPY_ROSTER.map(e=>e.id));
export const canopyEntry=id=>CANOPY_ROSTER.find(e=>e.id===id);
export function migrateCanopy(progress,saved={}){
  const defeated=new Set(Array.isArray(saved.forestDefeated)?saved.forestDefeated.filter(id=>ids.has(id)):[]);
  const historical=progress.clearedEncounters.includes('whispering-canopy');
  const completedOldRoster=saved.forestRosterVersion<2&&saved.forestComplete===true&&(historical||CANOPY_ROSTER.filter(e=>e.kind!=='leaf').every(e=>defeated.has(e.id)));
  if(saved.forestRosterVersion==null&&historical||completedOldRoster)for(const id of ids)defeated.add(id);
  progress.forestRosterVersion=2;progress.forestDefeated=[...defeated];
  progress.forestComplete=defeated.size===CANOPY_ROSTER.length&&(saved.forestComplete===true||saved.forestRosterVersion==null&&progress.clearedEncounters.includes('whispering-canopy'));
  progress.forestRun=Number.isSafeInteger(saved.forestRun)&&saved.forestRun>0?saved.forestRun:1;
  progress.forestCheckpoint=saved.forestCheckpoint==='boss'?'boss':'entrance';return progress;
}
export function createCanopyPlatforms(){return [
  ...[[80,560],[640,560],[1300,650],[1950,650],[2700,600],[3300,600],...[3900,4500,5100,5700,6300].map(x=>[x,600])].map(([x,w],i)=>({x,y:900,w,art:i%2?3:9,solid:true,seamless:true})),
  {x:650,y:700,w:350,art:0},{x:1070,y:540,w:380,art:5},{x:1600,y:650,w:400,art:1},
  {x:2180,y:500,w:360,art:2},{x:2780,y:700,w:400,art:4},{x:3400,y:530,w:400,art:1},{x:3950,y:700,w:300,art:0},
];}
const isForest=g=>['canopy','canopy-practice'].includes(g.encounter);
const defeats=g=>g.encounter==='canopy-practice'?g.canopy.defeated:g.progress.forestDefeated;
export function createCanopy(game){return {triggered:[],pending:[],defeated:[],exitActive:game.encounter==='canopy'&&game.progress.forestComplete};}
export function spawnCanopyEntry(game,e){
  if(!currentRunSource(game,e))return null;
  if(!isForest(game)||!canopyEntry(e.id)||defeats(game).includes(e.id))return null;
  return game.spiders.find(a=>a.id===e.id)||(e.kind==='leaf'?game.spawnLeaf(e.id,e.role,e.x,e.y):e.kind==='titan'?game.spawnTitan(e.id,e.x,e.y):e.kind==='bat'?game.spawnBat(e.x,e.y,true,e.id):game.spawnSpider('chaser',e.x,e.y,true,e.id));
}
export function recordCanopyDefeat(game,a){
  if(!currentRunSource(game,a))return false;
  if(!isForest(game)||a.hp>0||!ids.has(a.id)||defeats(game).includes(a.id))return false;
  defeats(game).push(a.id);if(game.encounter==='canopy'){game.liveEnemySnapshots.delete(a.id);game.persistProgress();}return true;
}
export function activateCanopyExit(game){
  if(!isForest(game)||game.mode!=='playing'||!game.canopy||game.canopy.exitActive||!CANOPY_ROSTER.length||
    game.canopy.pending.length||CANOPY_ROSTER.some(e=>!defeats(game).includes(e.id)))return false;
  game.canopy.exitActive=true;
  if(game.encounter==='canopy-practice'){clearHostileEffects(game);game.titanHazards=[];return true;}
  game.progress.forestComplete=true;
  if(!game.progress.clearedEncounters.includes('whispering-canopy'))game.progress.clearedEncounters.push('whispering-canopy');
  clearHostileEffects(game);game.titanHazards=[];game.persistProgress();game.options.onCanopyClear?.({run:game.progress.forestRun});
  game.options.onNotice?.('WHISPERING CANOPY CLEARED · FOREST EXIT ACTIVE');return true;
}
export function advanceCanopy(game,dt){
  if(game.encounter==='titan-practice'){
    if(game.spiders.some(a=>a.kind==='vine-titan'&&a.hp<=0))game.finish('player');return;
  }
  const area=game.canopy;if(!area||!isForest(game)||game.mode!=='playing')return;
  if(game.encounter==='canopy'&&game.player.x>=3850&&game.progress.forestCheckpoint!=='boss'){
    game.progress.forestCheckpoint='boss';game.progress.checkpoint='canopy-boss';game.persistProgress();game.options.onNotice?.('ROOT GLADE CHECKPOINT SAVED');
  }
  for(let group=0;group<5;group++){
    const entries=CANOPY_ROSTER.filter(e=>e.group===group);
    if(area.triggered.includes(group)||game.player.x<entries[0].trigger)continue;
    area.triggered.push(group);area.pending.push(...entries.filter(e=>!defeats(game).includes(e.id)).map(e=>({...e,...runStamp(game)})));
  }
  for(const e of CANOPY_ROSTER.filter(e=>area.triggered.includes(e.group)))
    if(!defeats(game).includes(e.id)&&!game.spiders.some(a=>a.id===e.id)&&!area.pending.some(p=>p.id===e.id))area.pending.push({...e,delay:0,...runStamp(game)});
  const done=new Set();
  for(const e of area.pending){
    e.delay=Math.max(0,e.delay-dt);
    if(defeats(game).includes(e.id)){done.add(e);continue;}
    if(e.delay>0||Math.abs(e.x-game.player.x)>(e.kind==='titan'?1450:1100))continue;
    spawnCanopyEntry(game,e);done.add(e);
  }
  area.pending=area.pending.filter(e=>!done.has(e));
  game.spiders=game.spiders.filter(a=>a.hp>0||a.stateTime<3);
  activateCanopyExit(game);
  if(game.canopy.exitActive&&game.player.x>6680&&game.player.grounded){if(game.encounter==='canopy')game.transitionArea('moonlit');else game.finish('player');}
}
export function replayCanopy(game){return game.replayLevel();}

export function canopySummary(game){
  if(!['canopy','canopy-practice','titan-practice','leaf-scout-practice','leaf-binder-practice','leaf-guard-practice'].includes(game.encounter))return null;
  const outstanding=CANOPY_ROSTER.filter(e=>!(game.canopy?defeats(game):[]).includes(e.id)),boss=game.spiders.find(a=>a.kind==='vine-titan');
  return {world:['canopy','canopy-practice'].includes(game.encounter),practice:game.encounter!=='canopy',practiceLabel:game.encounter==='canopy-practice'?'UPDATED CANOPY REPLAY':game.encounter==='titan-practice'?'TITAN PRACTICE':game.encounter.split('-')[1]?.toUpperCase()+' PRACTICE',total:CANOPY_ROSTER.length,remaining:outstanding.length,minions:outstanding.filter(e=>e.kind!=='titan').length,
    pending:game.canopy?.pending.length||0,exitActive:!!game.canopy?.exitActive,
    boss:boss?{hp:boss.hp,maxHp:boss.maxHp,phase:boss.phase,state:boss.state,rootsExposed:boss.rootsExposed,nearby:Math.abs(boss.x-game.player.x)<1600}:null,
    platforms:game.platforms.map(p=>({x:p.x,y:p.y,w:p.w})),
    markers:outstanding.map(e=>{const a=game.spiders.find(a=>a.id===e.id)||e;return {id:e.id,kind:e.kind,x:a.x,y:a.y};})};
}
