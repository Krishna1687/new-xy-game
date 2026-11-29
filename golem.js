import {currentRunSource} from './attempt-state.js';
import { attackOwnership, clearHostileEffects } from './status-effects.js';

export const GOLEM_TUNING=Object.freeze({hp:720,speed:105,detect:850,pursuit:1100,transition:1.15,coreBonus:1.5,
  punchWindup:.5,punchDamage:16,punchActive:.16,comboGap:.32,comboRecovery:.8,comboCooldown:2.6,
  slamWindup:.75,slamDamage:23,slamActive:.18,slamRecovery:1.1,slamCooldown:3.8,
  doubleWindup:.75,doubleGap:.55,doubleDamage:26,doubleRecovery:1.35,doubleCooldown:4.6,
  throwWindup:.7,throwDamage:18,crackedDamage:25,throwRecovery:.95,throwCooldown:3.4,rockGravity:900,
  waveDamage:16,waveSpeed:390,waveRadius:15});
export const GOLEM_ID='sanctuary-stone-golem';
export function createGolem(id=GOLEM_ID,x=1600,y=700){return {
  id,kind:'stone-golem',role:'boss',faction:'enemy',x,y,homeX:x,homeY:y,previousX:x,previousY:y,
  hp:GOLEM_TUNING.hp,maxHp:GOLEM_TUNING.hp,body:{halfWidth:58,height:176,footInset:3},
  vx:0,vy:0,dir:-1,grounded:true,jumps:0,drop:0,invincible:0,evadeTime:0,evadeCooldown:0,
  guarding:false,guardTime:0,guardBroken:0,guardCooldown:0,stamina:100,staminaDelay:0,parryFlash:0,
  action:'idle',actionTime:0,dashTime:0,state:'idle',stateTime:0,stride:0,phase:1,transitionCount:0,
  cooldown:1,punchCooldown:0,slamCooldown:0,throwCooldown:0,doubleCooldown:0,coreExposed:false,
  strikeIndex:0,attacksUsed:0,attackKind:null,recovery:0};}
function enter(a,state){a.state=state;a.stateTime=0;}
export const golemCommitted=a=>a.hp>0&&['windup','active','between','transition'].includes(a.state);
export function hurtGolem(game,a){
  if(a.hp<=0){game.cancelActorAttacks(a);a.coreExposed=false;a.vx=a.vy=0;enter(a,'defeated');return;}
  if(a.phase===1&&a.hp<=a.maxHp*.5){
    game.cancelActorAttacks(a);a.phase=2;a.transitionCount++;a.coreExposed=false;a.vx=0;
    a.attackKind=null;enter(a,'transition');golemEffect(game,a,'armor',a.x,a.y-90);return;
  }
  // Heavy anticipation is interruptible only at the phase break. The core
  // remains punishable for its full recovery instead of resetting on each hit.
  a.vx=0;a.vy=0;
  if(a.coreExposed)golemEffect(game,a,'core',a.x,a.y-105);
  if(['idle','move','hurt'].includes(a.state))enter(a,'hurt');
}
export function beginGolemAttack(a,type){
  if(a.hp<=0||golemCommitted(a)||a.state==='recover')return false;
  a.attackKind=type;a.commitDir=a.dir;a.strikeIndex=0;a.coreExposed=false;a.vx=0;enter(a,'windup');return true;
}
export function golemEffect(game,a,effect,x,y){game.effects.push({type:'golem-effect',effect,x,y,sourceId:a?.id,life:.55,max:.55});}
function strike(game,a){
  const t=GOLEM_TUNING,type=a.attackKind,heavy=type==='slam'||type==='double';a.strikeIndex++;a.attacksUsed++;
  const radius=heavy?82:49,offset=heavy?75:105,yOffset=heavy?24:95;
  game.attackVolumes.push({...attackOwnership(game,a),type:heavy?'golem-slam':'golem-punch',
    dir:a.commitDir,x:a.x+a.commitDir*offset,y:a.y-yOffset,offset,yOffset,follow:true,radius,
    damage:type==='double'?t.doubleDamage:heavy?t.slamDamage:t.punchDamage,strength:a.phase===2&&heavy?3:2,
    life:heavy?t.slamActive:t.punchActive,max:heavy?t.slamActive:t.punchActive});
  if(heavy){golemEffect(game,a,'slam',a.x+a.commitDir*75,a.y);game.shake=Math.max(game.shake,6);if(a.phase===2)spawnShockwaves(game,a);}
}
export function spawnGolemRock(game,a){
  const t=GOLEM_TUNING,x=a.x+a.commitDir*60,y=a.y-165;
  const flight=.85,aim=Math.max(-650,Math.min(650,game.player.x-x));
  game.projectiles.push({...attackOwnership(game,a),kind:'golem-rock',x,y,previousX:x,previousY:y,
    vx:aim/flight,vy:((game.player.y-55)-y-.5*t.rockGravity*flight*flight)/flight,gravity:t.rockGravity,
    dir:Math.sign(aim)||a.commitDir,radius:25,rotation:0,damage:a.phase===2?t.crackedDamage:t.throwDamage,
    strength:a.phase===2?3:2,cracked:a.phase===2,projectile:true,life:4,max:4});a.attacksUsed++;
}
export function spawnShockwaves(game,a){
  const floor=game.platforms.find(p=>Math.abs(p.y-a.y)<5&&a.x>=p.x&&a.x<=p.x+p.w);if(!floor)return;
  for(const dir of [-1,1])game.projectiles.push({...attackOwnership(game,a),kind:'golem-wave',
    x:a.x+dir*70,y:floor.y-17,previousX:a.x+dir*70,previousY:floor.y-17,vx:dir*GOLEM_TUNING.waveSpeed,vy:0,
    floorY:floor.y,dir,radius:GOLEM_TUNING.waveRadius,rotation:0,damage:GOLEM_TUNING.waveDamage,strength:3,projectile:true,life:2.3,max:2.3});
}
export function waveOnTerrain(game,shot){
  if(shot.kind!=='golem-wave')return true;
  // Check the entire swept interval, not just its destination, so a fast wave
  // cannot skip over a narrow gap. Adjacent coplanar floor tiles are continuous.
  if(surfaceCovers(game,Math.min(shot.previousX,shot.x),Math.max(shot.previousX,shot.x),shot.floorY))return true;
  shot.life=0;return false;
}
function surfaceCovers(game,edge,end,y){
  for(const p of game.platforms.filter(p=>Math.abs(p.y-y)<2).sort((a,b)=>a.x-b.x)){
    if(p.x>edge+1e-6)continue;if(p.x+p.w>=edge)edge=Math.max(edge,p.x+p.w);if(edge>=end)return true;
  }return false;
}
export function rockGroundContact(game,a){
  if(a.kind!=='golem-rock'||a.vy<=0)return null;
  const py=a.previousY??a.y,px=a.previousX??a.x,dy=a.y-py;if(dy<=0)return null;
  let first=null;
  for(const p of game.platforms){const time=(p.y-a.radius-py)/dy,x=px+(a.x-px)*time;
    if(time>=0&&time<=1&&x>=p.x&&x<=p.x+p.w&&(!first||time<first.time))first={time,x,y:p.y};}
  return first;
}
export function updateGolem(game,a,dt){
  if(a.hp<=0)return;a.stateTime+=dt;
  const t=GOLEM_TUNING;game.updateDefense(a,dt);a.stride+=Math.abs(a.vx)*dt/120;
  for(const k of ['cooldown','punchCooldown','slamCooldown','doubleCooldown','throwCooldown'])a[k]=Math.max(0,a[k]-dt);
  if(a.state==='transition'){a.vx=0;if(a.stateTime>=t.transition){a.cooldown=.5;enter(a,'idle');}}
  else if(a.state==='hurt'){a.vx=0;if(a.stateTime>=.22)enter(a,'idle');}
  else if(a.state==='windup'){
    a.vx=0;const duration=a.attackKind==='combo'?t.punchWindup:a.attackKind==='throw'?t.throwWindup:a.attackKind==='double'?t.doubleWindup:t.slamWindup;
    if(a.stateTime>=duration){enter(a,'active');if(a.attackKind==='throw')spawnGolemRock(game,a);else strike(game,a);}
  }else if(a.state==='active'){
    a.vx=0;const duration=a.attackKind==='combo'?t.punchActive:t.slamActive;
    if(a.stateTime>=duration){
      const repeat=(a.attackKind==='combo'||a.attackKind==='double')&&a.strikeIndex<2;
      if(repeat)enter(a,'between');else{
        a.recovery=a.attackKind==='combo'?t.comboRecovery:a.attackKind==='double'?t.doubleRecovery:a.attackKind==='throw'?t.throwRecovery:t.slamRecovery;
        a[a.attackKind==='combo'?'punchCooldown':a.attackKind+'Cooldown']=t[a.attackKind+'Cooldown'];
        a.coreExposed=a.phase===2&&['double','slam','throw'].includes(a.attackKind);enter(a,'recover');
      }
    }
  }else if(a.state==='between'){
    a.vx=0;const gap=a.attackKind==='double'?t.doubleGap:t.comboGap;
    if(a.stateTime>=gap){enter(a,'active');strike(game,a);}
  }else if(a.state==='recover'){
    a.vx=0;if(a.stateTime>=a.recovery){a.coreExposed=false;a.cooldown=.4;enter(a,'idle');}
  }else{
    const dx=game.player.x-a.x,near=Math.abs(dx)<t.detect&&Math.abs(game.player.y-a.y)<380&&Math.abs(game.player.x-a.homeX)<t.pursuit;
    a.dir=Math.sign(near?dx:a.homeX-a.x)||a.dir;
    if(near&&a.grounded&&a.cooldown<=0){
      const distance=Math.abs(dx);let type=null;
      if(distance<200&&a.phase===2&&a.doubleCooldown<=0)type='double';
      else if(distance<190&&a.slamCooldown<=0)type='slam';
      else if(distance<215&&a.punchCooldown<=0)type='combo';
      else if(distance>=200&&distance<700&&a.throwCooldown<=0)type='throw';
      if(type)beginGolemAttack(a,type);
    }
    if(a.state!=='windup'){
      const destination=near?game.player.x:a.homeX,dx=destination-a.x;
      a.vx=Math.abs(dx)>(near?145:20)?Math.sign(dx)*t.speed:0;
      const next=a.x+a.vx*dt;
      if(!surfaceCovers(game,next-a.body.halfWidth,next+a.body.halfWidth,a.y))a.vx=0;
      // Pursuit returns by walking; it never teleports or marks an enemy dead.
      a.state=a.vx?'move':'idle';
    }
  }
  game.physics(a,dt);
  if(a.y>game.world.height+100){a.hp=0;hurtGolem(game,a);game.recordGolemFall?.(a);}
}

export const SANCTUARY_WIDTH=3200,SANCTUARY_HEIGHT=1100,SANCTUARY_CHECKPOINT=Object.freeze({x:300,y:700});
export function createSanctuaryPlatforms(){return [
  ...Array.from({length:5},(_,i)=>({x:80+i*608,y:700,w:608,art:i%2?5:4,solid:true,seamless:true})),
  {x:650,y:510,w:350,art:2},{x:2350,y:510,w:350,art:3}];}
export function migrateSanctuary(progress,saved={}){
  progress.sanctuaryDefeated=typeof saved.sanctuaryDefeated==='boolean'?saved.sanctuaryDefeated:progress.clearedEncounters.includes('stone-golem-sanctuary');
  progress.sanctuaryRun=Number.isSafeInteger(saved.sanctuaryRun)&&saved.sanctuaryRun>0?saved.sanctuaryRun:1;
  if(progress.sanctuaryDefeated&&!progress.portalRunes.includes('sanctuary-stone'))progress.portalRunes.push('sanctuary-stone');
  return progress;
}
export function skyGateReady(progress){return progress.sanctuaryDefeated&&['ember','shrine-flame','sanctuary-stone'].every(r=>progress.portalRunes.includes(r));}
export function recordSanctuaryDefeat(game,a){
  if(!currentRunSource(game,a))return false;
  if(game.encounter!=='sanctuary'||a.id!==GOLEM_ID||a.hp>0||game.progress.sanctuaryDefeated)return false;
  game.progress.sanctuaryDefeated=true;
  if(!game.progress.portalRunes.includes('sanctuary-stone'))game.progress.portalRunes.push('sanctuary-stone');
  if(!game.progress.clearedEncounters.includes('stone-golem-sanctuary'))game.progress.clearedEncounters.push('stone-golem-sanctuary');
  clearHostileEffects(game);game.persistProgress();game.options.onSanctuaryClear?.({actorId:a.id});
  game.options.onNotice?.('THIRD PORTAL RUNE · 3/3 · SKY GATE READY');return true;
}
export function advanceSanctuary(game){
  if(game.encounter==='golem-practice'){
    if(game.spiders.some(a=>a.kind==='stone-golem'&&a.hp<=0))game.finish('player');return;
  }
  if(game.encounter!=='sanctuary')return;
  if(!game.progress.sanctuaryDefeated&&!game.spiders.some(a=>a.id===GOLEM_ID)&&game.player.x>650)game.spawnGolem(GOLEM_ID,1600,700);
  if(skyGateReady(game.progress)&&game.player.x>2920&&game.player.grounded)game.transitionArea('canopy');
}
export function replaySanctuary(game){return game.replayLevel();}

export function sanctuarySummary(game){
  if(!['sanctuary','golem-practice'].includes(game.encounter))return null;
  const a=game.spiders.find(a=>a.kind==='stone-golem');
  return {practice:game.encounter==='golem-practice',phase:a?.phase||1,hp:a?.hp??(game.progress.sanctuaryDefeated?0:GOLEM_TUNING.hp),
    maxHp:GOLEM_TUNING.hp,state:a?.state||'dormant',coreExposed:!!a?.coreExposed,gateReady:game.encounter==='sanctuary'&&skyGateReady(game.progress),cleared:game.progress.sanctuaryDefeated};
}
export function drawSanctuary(c,game){
  const practice=game.encounter==='golem-practice';
  c.save();c.textAlign='center';c.font='700 18px Arial';c.fillStyle='#e8ddbd';c.fillText(practice?'STONE GOLEM · PRACTICE':'STONE GOLEM SANCTUARY',450,460);
  c.font='12px Arial';c.fillText(practice?'ISOLATED PRACTICE · NO CAMPAIGN PROGRESS':'SAFE ENTRANCE CHECKPOINT · ← FORGOTTEN SHRINE',450,490);
  for(const x of [550,1100,2100,2750]){c.fillStyle='#555367';c.fillRect(x-22,300,44,400);c.fillRect(x-38,300,76,24);c.fillStyle='#9e8e59';c.fillRect(x-30,680,60,20);}
  if(practice){c.restore();return;}
  const active=skyGateReady(game.progress);c.strokeStyle=active?'#ffd777':'#615c72';c.lineWidth=12;
  c.beginPath();c.ellipse(3000,570,70,130,0,0,Math.PI*2);c.stroke();c.fillStyle=active?'#ffd777':'#a49bb0';
  c.fillText(active?'SKY GATE · ENTER →':'SKY GATE DORMANT · THREE RUNES & GOLEM CLEAR',2850,400);c.restore();
}
