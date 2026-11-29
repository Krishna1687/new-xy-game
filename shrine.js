import {currentRunSource,runStamp} from './attempt-state.js';
import { clearHostileEffects } from './status-effects.js';
export const SHRINE_WIDTH=4200, SHRINE_HEIGHT=1100;
export const SHRINE_CHECKPOINT=Object.freeze({x:300,y:700});
export const SHRINE_ROSTER=Object.freeze([
  {x:850,y:700,trigger:550,group:0,delay:0},
  {x:1450,y:700,trigger:1150,group:1,delay:0},{x:1670,y:700,trigger:1150,group:1,delay:1},
  {x:2200,y:700,trigger:1900,group:2,delay:0},{x:2430,y:700,trigger:1900,group:2,delay:1},
  {x:3000,y:700,trigger:2700,group:3,delay:0},{x:3240,y:700,trigger:2700,group:3,delay:1},{x:3470,y:700,trigger:2700,group:3,delay:2},
].map((e,i)=>Object.freeze({...e,id:`shrine-flame-${i+1}`})));
const ids=new Set(SHRINE_ROSTER.map(e=>e.id));
export function shrineEntry(id){return SHRINE_ROSTER.find(e=>e.id===id);}
export function migrateShrine(progress,saved={}){
  const defeated=new Set(Array.isArray(saved.shrineDefeated)?saved.shrineDefeated.filter(id=>ids.has(id)):[]);
  if(saved.shrineRosterVersion!==1&&progress.clearedEncounters.includes('forgotten-shrine'))for(const id of ids)defeated.add(id);
  progress.shrineDefeated=[...defeated];progress.shrineRosterVersion=1;
  progress.shrineRun=Number.isSafeInteger(saved.shrineRun)&&saved.shrineRun>0?saved.shrineRun:1;
  progress.shrineAltarActive=defeated.size===8&&saved.shrineAltarActive===true;
  return progress;
}
export function createShrinePlatforms(){return [
  ...[80,720,1360,2000,2640,3280].map((x,i)=>({x,y:700,w:i===5?840:640,art:i%2?5:4,solid:true,seamless:true})),
  {x:600,y:510,w:400,art:2},{x:1180,y:400,w:390,art:1},{x:1700,y:510,w:400,art:3},
  {x:2330,y:500,w:430,art:6},{x:2860,y:380,w:400,art:7},{x:3370,y:510,w:400,art:2},
];}
export function createShrine(game){
  return {triggered:[],pending:[],altarActive:game.progress.shrineAltarActive,cleared:false};
}
export function spawnShrineEntry(game,entry){
  if(!currentRunSource(game,entry))return null;
  if(game.encounter!=='shrine'||!shrineEntry(entry.id)||game.progress.shrineDefeated.includes(entry.id))return null;
  return game.spiders.find(a=>a.id===entry.id)||game.spawnFlame(entry.x,entry.y,entry.id);
}
export function recordShrineDefeat(game,actor){
  if(!currentRunSource(game,actor))return false;
  if(game.encounter!=='shrine'||actor.hp>0||!shrineEntry(actor.id)||game.progress.shrineDefeated.includes(actor.id))return;
  game.progress.shrineDefeated.push(actor.id);game.liveEnemySnapshots.delete(actor.id);game.persistProgress();
}
export function activateAltar(game){
  if(game.encounter!=='shrine'||game.mode!=='playing'||game.progress.shrineAltarActive||SHRINE_ROSTER.length!==8||
    SHRINE_ROSTER.some(e=>!game.progress.shrineDefeated.includes(e.id))||game.shrine.pending.length)return false;
  game.progress.shrineAltarActive=true;game.shrine.altarActive=true;
  if(!game.progress.portalRunes.includes('shrine-flame'))game.progress.portalRunes.push('shrine-flame');
  if(!game.progress.clearedEncounters.includes('forgotten-shrine'))game.progress.clearedEncounters.push('forgotten-shrine');
  clearHostileEffects(game);game.persistProgress();game.options.onAltarActivated?.({stage:'forgotten-shrine'});
  game.options.onNotice?.('ALTAR ACTIVE · SECOND PORTAL RUNE · 2/3');return true;
}
export function advanceShrine(game,dt){
  const shrine=game.shrine;if(!shrine||shrine.cleared||game.mode!=='playing')return;
  for(let group=0;group<4;group++){
    const entries=SHRINE_ROSTER.filter(e=>e.group===group);
    if(shrine.triggered.includes(group)||game.player.x<entries[0].trigger)continue;
    shrine.triggered.push(group);shrine.pending.push(...entries.filter(e=>!game.progress.shrineDefeated.includes(e.id)).map(e=>({...e,...runStamp(game)})));
  }
  for(const entry of SHRINE_ROSTER.filter(e=>shrine.triggered.includes(e.group)))
    if(!game.progress.shrineDefeated.includes(entry.id)&&!game.spiders.some(a=>a.id===entry.id)&&!shrine.pending.some(e=>e.id===entry.id))shrine.pending.push({...entry,delay:0,...runStamp(game)});
  const done=new Set();
  for(const spawn of shrine.pending){
    spawn.delay=Math.max(0,spawn.delay-dt);
    if(game.progress.shrineDefeated.includes(spawn.id)){done.add(spawn);continue;}
    if(spawn.delay>0||Math.abs(spawn.x-game.player.x)>950||game.enemyActors().filter(a=>Math.abs(a.x-game.player.x)<850).length>=4)continue;
    spawnShrineEntry(game,spawn);done.add(spawn);
  }
  shrine.pending=shrine.pending.filter(e=>!done.has(e));
  game.spiders=game.spiders.filter(a=>a.hp>0||a.stateTime<3);
  activateAltar(game);
  if(game.progress.shrineAltarActive&&game.player.x>3900&&game.player.grounded&&game.player.y===700){shrine.cleared=true;game.transitionArea('sanctuary');}
}
export function replayShrine(game){return game.replayLevel();}

export function shrineSummary(game){
  if(!game.shrine)return null;
  const outstanding=SHRINE_ROSTER.filter(e=>!game.progress.shrineDefeated.includes(e.id));
  return {total:8,remaining:outstanding.length,pending:game.shrine.pending.length,altarActive:game.progress.shrineAltarActive,cleared:game.shrine.cleared,
    markers:outstanding.map(e=>{const a=game.spiders.find(a=>a.id===e.id)||e;return {id:e.id,x:a.x,y:a.y};}),platforms:game.platforms.map(p=>({x:p.x,y:p.y,w:p.w}))};
}
export function drawShrine(c,game){
  c.save();
  for(const x of [530,1100,1880,2550,3600]){
    c.fillStyle='#303044';c.fillRect(x-22,240,44,460);c.fillStyle='#6a6073';c.fillRect(x-35,240,70,18);c.fillRect(x-33,676,66,24);
    c.strokeStyle='#af94c044';c.lineWidth=3;c.strokeRect(x-14,270,28,385);
    c.fillStyle='#312838';c.fillRect(x-50,205,140,22);
  }
  for(const x of [420,1250,2100,2770,3580]){
    c.fillStyle='#5f4b47';c.fillRect(x-15,658,30,42);c.fillStyle='#ff963d';c.beginPath();c.ellipse(x,643+Math.sin(game.clock*5+x)*3,16,24,0,0,Math.PI*2);c.fill();
    c.fillStyle='#f8e29e';c.beginPath();c.ellipse(x,648,6,13,0,0,Math.PI*2);c.fill();
  }
  for(const x of [750,1750,2600,3700]){c.fillStyle='#b56bfa';c.beginPath();c.moveTo(x,650);c.lineTo(x+13,675);c.lineTo(x,700);c.lineTo(x-13,675);c.closePath();c.fill();}
  c.fillStyle='#51425d';c.fillRect(3110,640,180,60);c.fillStyle=game.progress.shrineAltarActive?'#ffca72':'#7d688d';
  c.beginPath();c.moveTo(3200,560);c.lineTo(3230,600);c.lineTo(3200,635);c.lineTo(3170,600);c.closePath();c.fill();
  c.font='700 18px Arial';c.textAlign='center';c.fillStyle='#ffe1bc';c.fillText('FORGOTTEN SHRINE',350,550);
  c.font='12px Arial';c.fillText('SAFE ENTRANCE CHECKPOINT',350,575);c.fillText('← BROKEN SKYBRIDGE',350,600);
  c.fillText(game.progress.shrineAltarActive?'ALTAR ACTIVE · RUNE 2/3':'CENTRAL RUNE ALTAR · DEFEAT ALL 8 FLAME SPRITES',3200,530);
  c.strokeStyle=game.progress.shrineAltarActive?'#ffd58b':'#776a80';c.lineWidth=6;c.beginPath();c.ellipse(3980,610,50,90,0,Math.PI,Math.PI*2);c.stroke();
  c.fillText(game.progress.shrineAltarActive?'STONE GOLEM SANCTUARY →':'EXIT DORMANT',3910,490);c.restore();
}
