import { attackOwnership } from './status-effects.js';

export const TITAN_HEIGHT=560;
export const TITAN_TUNING=Object.freeze({hp:1100,speed:42,detect:1250,transition:1.3,rootBonus:1.5,
  bulletWindup:.7,bulletShots:5,bulletGap:.22,bulletSpeed:520,bulletDamage:8,bulletRecovery:.85,
  whipWindup:.65,whipActive:.22,whipDamage:20,whipRecovery:.9,
  vinesWindup:.7,vineWarning:.65,vineActive:.28,vineDamage:18,vinesRecovery:1.2,
  podWindup:.8,podDamage:18,chargedDamage:27,podGravity:700,podRecovery:1.15,
  tornadoWindup:1.05,tornadoFormation:.9,tornadoActive:2.8,tornadoDissipate:.7,tornadoSpeed:85,tornadoDamage:12,tornadoInterval:.65,tornadoRecovery:1.4,
  attackCooldown:1.05,heavyCooldown:5});
export const titanCommitted=a=>a.hp>0&&['windup','active','transition'].includes(a.state);
export function createTitan(id,x=5500,y=900){return {
  id,kind:'vine-titan',role:'final boss',faction:'enemy',x,y,homeX:x,homeY:y,previousX:x,previousY:y,
  hp:TITAN_TUNING.hp,maxHp:TITAN_TUNING.hp,body:{halfWidth:95,height:TITAN_HEIGHT-20,footInset:100},
  hurtRegions:[{region:'body',xOffset:0,halfWidth:95,height:TITAN_HEIGHT-20,footInset:100},
    {region:'root',xOffset:-105,halfWidth:65,height:95,footInset:0},{region:'root',xOffset:105,halfWidth:65,height:95,footInset:0}],
  vx:0,vy:0,dir:-1,grounded:true,jumps:0,drop:0,invincible:0,evadeTime:0,evadeCooldown:0,
  guarding:false,guardTime:0,guardBroken:0,guardCooldown:0,stamina:100,staminaDelay:0,parryFlash:0,
  action:'idle',actionTime:0,dashTime:0,state:'idle',stateTime:0,stride:0,phase:1,transitionCount:0,
  cooldown:1.2,heavyCooldown:0,attackKind:null,shotsFired:0,attackIndex:0,rootsExposed:false,rootStaggered:false,recovery:0};}
function enter(a,state){a.state=state;a.stateTime=0;}
export function cancelTitanAttacks(game,a){
  game.cancelActorAttacks(a);a.shotsFired=TITAN_TUNING.bulletShots;
  game.titanHazards=game.titanHazards.filter(h=>h.sourceId!==a.id);
}
export function hurtTitan(game,a,region){
  a.vx=a.vy=0;
  if(a.hp<=0){cancelTitanAttacks(game,a);a.rootsExposed=false;enter(a,'defeated');return;}
  if(a.phase===1&&a.hp<=a.maxHp*.5){cancelTitanAttacks(game,a);a.phase=2;a.transitionCount++;a.rootsExposed=false;enter(a,'transition');return;}
  if(region==='root'&&a.rootsExposed&&!a.rootStaggered){
    a.rootStaggered=true;enter(a,'stagger');titanEffect(game,'root-impact',a.x,a.y-50);return;
  }
  if(['idle','move','hurt'].includes(a.state))enter(a,'hurt');
}
export function beginTitanAttack(game,a,type){
  if(a.hp<=0||titanCommitted(a)||['recover','stagger'].includes(a.state))return false;
  if(type==='tornado'&&game.titanHazards.some(h=>h.type==='tornado'))return false;
  a.attackKind=type;a.dir=Math.sign(game.player.x-a.x)||a.dir;a.commitDir=a.dir;
  a.targetX=game.player.x;a.targetY=game.player.y-65;a.shotsFired=0;a.rootsExposed=false;a.rootStaggered=false;a.vx=0;
  enter(a,'windup');return true;
}
export function titanEffect(game,type,x,y,charged=false){game.effects.push({type:'titan-effect',effect:type,x,y,charged,life:.65,max:.65});}
function seed(game,a){
  const x=a.x+a.commitDir*155,y=a.y-350,angle=Math.atan2(a.targetY-y,a.targetX-x),speed=TITAN_TUNING.bulletSpeed;
  game.projectiles.push({...attackOwnership(game,a),kind:'titan-seed',x,y,previousX:x,previousY:y,
    vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,dir:a.commitDir,radius:10,damage:TITAN_TUNING.bulletDamage,strength:1,
    rotation:0,projectile:true,life:3.2,max:3.2});a.shotsFired++;
  titanEffect(game,'muzzle',x,y);
}
function pod(game,a){
  const x=a.x+a.commitDir*120,y=a.y-330,flight=1.1,charged=a.attackKind==='charged',gravity=TITAN_TUNING.podGravity;
  game.projectiles.push({...attackOwnership(game,a),kind:'titan-pod',x,y,previousX:x,previousY:y,
    vx:Math.max(-800,Math.min(800,a.targetX-x))/flight,vy:(a.targetY-y-.5*gravity*flight*flight)/flight,gravity,
    dir:a.commitDir,radius:charged?24:17,damage:charged?TITAN_TUNING.chargedDamage:TITAN_TUNING.podDamage,strength:charged?3:2,
    charged,rotation:0,projectile:true,life:4,max:4});
}
export function podGroundContact(game,a){
  if(a.kind!=='titan-pod'||a.vy<=0)return null;
  const py=a.previousY??a.y,px=a.previousX??a.x,dy=a.y-py;if(dy<=0)return null;let first=null;
  for(const p of game.platforms){const time=(p.y-a.radius-py)/dy,x=px+(a.x-px)*time;
    if(time>=0&&time<=1&&x>=p.x&&x<=p.x+p.w&&(!first||time<first.time))first={time,x,y:p.y};}return first;
}
export function detonatePod(game,a,point,exclude=null){
  if(a.detonated||a.cancelled||a.source?.hp<=0)return false;
  a.detonated=true;titanEffect(game,'explosion',point.x,point.y,a.charged);
  game.attackVolumes.push({...attackOwnership(game,a.source),type:'titan-pod-blast',x:point.x,y:point.y-20,dir:a.dir,
    radius:a.charged?135:95,damage:a.damage,strength:a.strength,life:.2,max:.2,hitTargets:new Set(exclude?[exclude.id]:[])});
  return true;
}
function wildVines(game,a){
  const positions=new Set();
  for(const offset of [0,a.commitDir*220]){
    const x=Math.max(a.homeX-900,Math.min(a.homeX+900,a.targetX+offset));
    if(positions.has(x))continue;positions.add(x);
    const floor=game.platforms.filter(p=>x>=p.x&&x<=p.x+p.w&&p.y>=a.targetY).sort((p,q)=>p.y-q.y)[0];if(!floor)continue;
    const volume={...attackOwnership(game,a),type:'titan-vine',x,y:floor.y-65,dir:a.commitDir,radius:46,
      damage:TITAN_TUNING.vineDamage,strength:2,phase:'charging',windup:TITAN_TUNING.vineWarning,
      life:TITAN_TUNING.vineWarning+TITAN_TUNING.vineActive,max:TITAN_TUNING.vineWarning+TITAN_TUNING.vineActive};
    game.attackVolumes.push(volume);game.titanHazards.push({type:'vine',source:a,sourceId:a.id,x,y:floor.y,age:0,volume});
  }
}
function tornado(game,a){
  if(game.titanHazards.some(h=>h.type==='tornado'))return;
  const x=Math.max(a.homeX-750,Math.min(a.homeX+750,a.targetX));
  game.titanHazards.push({type:'tornado',source:a,sourceId:a.id,encounterId:a.encounterId,x,y:a.y,dir:a.commitDir,age:0,phase:'formation',phaseTime:0,volume:null});
}
export function updateTitanHazards(game,dt){
  const t=TITAN_TUNING;
  for(const h of game.titanHazards){
    if(h.source.hp<=0){h.done=true;if(h.volume)h.volume.life=0;continue;}
    h.age+=dt;
    if(h.type==='vine'){if(h.age>t.vineWarning+t.vineActive+.4)h.done=true;continue;}
    h.phaseTime+=dt;
    if(h.phase==='formation'&&h.phaseTime>=t.tornadoFormation){
      h.phase='active';h.phaseTime=0;
      h.volume={...attackOwnership(game,h.source),type:'titan-tornado',shape:'box',x:h.x,y:h.y-170,width:140,height:340,
        dir:h.dir,damage:t.tornadoDamage,strength:3,repeatInterval:t.tornadoInterval,life:t.tornadoActive,max:t.tornadoActive};
      game.attackVolumes.push(h.volume);
    }else if(h.phase==='active'){
      const next=h.x+h.dir*t.tornadoSpeed*dt;
      const supported=game.platforms.some(p=>Math.abs(p.y-h.y)<3&&next>=p.x&&next<=p.x+p.w);
      if(!supported||h.volume.cancelled||h.volume.life<=0||h.phaseTime>=t.tornadoActive){h.volume.life=0;h.phase='dissipate';h.phaseTime=0;}
      else{h.x=next;h.volume.x=h.x;}
    }else if(h.phase==='dissipate'&&h.phaseTime>=t.tornadoDissipate)h.done=true;
  }
  game.titanHazards=game.titanHazards.filter(h=>!h.done);
}
export function updateTitan(game,a,dt){
  if(a.hp<=0)return;a.stateTime+=dt;a.cooldown=Math.max(0,a.cooldown-dt);a.heavyCooldown=Math.max(0,a.heavyCooldown-dt);
  game.updateDefense(a,dt);const t=TITAN_TUNING,type=a.attackKind;
  if(a.state==='transition'){a.vx=0;if(a.stateTime>=t.transition){a.cooldown=.6;enter(a,'idle');}}
  else if(a.state==='hurt'){a.vx=0;if(a.stateTime>=.24)enter(a,'idle');}
  else if(a.state==='stagger'){a.vx=0;if(a.stateTime>=.55){a.rootsExposed=false;a.cooldown=.7;enter(a,'idle');}}
  else if(a.state==='windup'){
    a.vx=0;const wind=type==='charged'?t.podWindup:type==='whip'?t.whipWindup:type==='bullet'?t.bulletWindup:type==='vines'?t.vinesWindup:type==='tornado'?t.tornadoWindup:t.podWindup;
    if(a.stateTime>=wind){
      enter(a,'active');
      if(type==='whip')game.attackVolumes.push({...attackOwnership(game,a),type:'titan-whip',x:a.x+a.commitDir*290,y:a.y-90,dir:a.commitDir,
        radius:88,damage:t.whipDamage,strength:2,life:t.whipActive,max:t.whipActive});
      if(type==='vines')wildVines(game,a);if(type==='pod'||type==='charged')pod(game,a);if(type==='tornado')tornado(game,a);
    }
  }else if(a.state==='active'){
    a.vx=0;
    if(type==='bullet')while(a.shotsFired<t.bulletShots&&a.stateTime+1e-8>=a.shotsFired*t.bulletGap)seed(game,a);
    const active=type==='bullet'?(t.bulletShots-1)*t.bulletGap+.15:type==='whip'?t.whipActive:.25;
    if(a.stateTime>=active){
      a.recovery=type==='charged'||type==='pod'?t.podRecovery:type==='bullet'?t.bulletRecovery:type==='whip'?t.whipRecovery:type==='vines'?t.vinesRecovery:t.tornadoRecovery;
      a.rootsExposed=['vines','charged','tornado','pod'].includes(type);a.attackIndex++;enter(a,'recover');
      if(type==='tornado')a.heavyCooldown=t.heavyCooldown;
    }
  }else if(a.state==='recover'){
    a.vx=0;if(a.stateTime>=a.recovery){a.rootsExposed=false;a.cooldown=t.attackCooldown;enter(a,'idle');}
  }else{
    const dx=game.player.x-a.x,near=Math.abs(dx)<t.detect&&Math.abs(game.player.y-a.y)<650&&Math.abs(game.player.x-a.homeX)<1500;
    a.dir=Math.sign(near?dx:a.homeX-a.x)||a.dir;
    if(near&&a.cooldown<=0&&a.grounded){
      const cycle=a.phase===2?['tornado','bullet','charged','vines','whip']:['bullet','whip','vines','bullet','pod'];
      let next=cycle[a.attackIndex%cycle.length];
      if(next==='whip'&&Math.abs(dx)>470)next='bullet';
      if(next==='tornado'&&(a.heavyCooldown>0||game.titanHazards.some(h=>h.type==='tornado')))next='charged';
      beginTitanAttack(game,a,next);
    }
    if(a.state!=='windup'){
      const destination=near?Math.max(a.homeX-400,Math.min(a.homeX+400,game.player.x)):a.homeX;
      a.vx=Math.abs(destination-a.x)>(near?330:25)?Math.sign(destination-a.x)*t.speed:0;
      a.state=a.vx?'move':'idle';a.stride+=Math.abs(a.vx)*dt/100;
    }
  }
  game.physics(a,dt);
}
