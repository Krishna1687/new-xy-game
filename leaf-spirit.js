import { createSpider } from './spider.js';
import { attackOwnership } from './status-effects.js';
import { TITAN_TUNING } from './titan.js';

export const LEAF_TUNING=Object.freeze({height:98,speed:95,detect:600,leash:750,range:440,
  windup:.45,recovery:.85,cooldown:3.5,shotSpeed:390,shotDamage:7,rootDamage:10,
  shieldDuration:.85,counterWindup:.25,counterDamage:12,
  hp:Object.freeze({scout:38,binder:46,guard:58})});
export const leafCommitted=a=>a.kind==='leaf-spirit'&&a.hp>0&&['windup','shield','counter','active'].includes(a.state);
const enter=(a,state)=>{a.state=state;a.stateTime=0;};
export function createLeaf(id,role,x,y=900){
  return {...createSpider(id,role,x,y-18),kind:'leaf-spirit',homeX:x,homeY:y,
    hp:LEAF_TUNING.hp[role],maxHp:LEAF_TUNING.hp[role],body:{halfWidth:22,height:78,footInset:0},
    grounded:false,cooldown:.8,animationTime:0};
}
export function beginLeafAttack(game,a){
  if(a.hp<=0||game.mode!=='playing'||leafCommitted(a))return false;
  a.dir=Math.sign(game.player.x-a.x)||a.dir;
  a.aim=Math.atan2(game.player.y-60-(a.y-48),game.player.x-a.x);
  enter(a,'windup');a.vx=0;return true;
}
function shoot(game,a,counter=false){
  for(const offset of counter?[0]:[-.16,0,.16]){
    const angle=a.aim+offset,x=a.x+a.dir*22,y=a.y-48;
    game.projectiles.push({...attackOwnership(game,a),kind:'titan-seed',type:'leaf-volley',
      x,y,previousX:x,previousY:y,vx:Math.cos(angle)*LEAF_TUNING.shotSpeed,vy:Math.sin(angle)*LEAF_TUNING.shotSpeed,
      dir:a.dir,strength:counter?2:1,damage:counter?LEAF_TUNING.counterDamage:LEAF_TUNING.shotDamage,
      radius:counter?19:12,projectile:true,life:2.5,max:2.5,rotation:angle});
  }
}
function roots(game,a){
  const p=game.player;
  const terrain=game.platforms.filter(s=>p.x>=s.x&&p.x<=s.x+s.w&&s.y>=p.y-8).sort((s,t)=>s.y-t.y)[0];
  if(!terrain||Math.abs(p.x-a.x)>LEAF_TUNING.range+80)return;
  // Warning fixes the target in world space. The shared vine renderer and combat
  // volume use exactly the same anticipation and active interval.
  const x=p.x,y=terrain.y,warning=TITAN_TUNING.vineWarning,active=TITAN_TUNING.vineActive;
  const volume={...attackOwnership(game,a),type:'titan-vine',shape:'box',x,y:y-60,width:90,height:120,
    dir:a.dir,damage:LEAF_TUNING.rootDamage,statusOnHit:'root',strength:2,
    phase:'charging',windup:warning,activeDuration:active,life:warning+active,max:warning+active};
  game.attackVolumes.push(volume);
  game.titanHazards.push({type:'vine',source:a,sourceId:a.id,x,y,age:0,volume});
}
export function hurtLeaf(game,a,outcome){
  if(outcome==='blocked'&&a.guarding&&a.guardBroken<=0)return;
  a.guarding=false;game.cancelActorAttacks(a);
  for(const h of game.titanHazards)if(h.sourceId===a.id){h.volume.life=0;h.done=true;}
  game.titanHazards=game.titanHazards.filter(h=>!h.done);
  enter(a,a.hp<=0?'defeated':'hurt');a.cooldown=1;
}
export function updateLeaf(game,a,dt,canCommit=true){
  if(a.hp<=0)return;
  a.stateTime+=dt;a.animationTime+=dt;a.invincible=Math.max(0,a.invincible-dt);
  a.cooldown=Math.max(0,a.cooldown-dt);game.updateDefense(a,dt);
  if(a.state==='hurt'){if(a.stateTime>=.3)enter(a,'idle');}
  else if(a.state==='windup'&&a.stateTime>=LEAF_TUNING.windup){
    if(a.role==='guard'){enter(a,'shield');a.guarding=a.guardBroken<=0&&a.stamina>15;a.guardTime=0;}
    else{if(a.role==='scout')shoot(game,a);else roots(game,a);enter(a,'active');}
  }else if(a.state==='shield'&&(a.stateTime>=LEAF_TUNING.shieldDuration||!a.guarding||a.guardBroken>0)){
    a.guarding=false;enter(a,'counter');
  }else if(a.state==='counter'&&a.stateTime>=LEAF_TUNING.counterWindup){shoot(game,a,true);enter(a,'active');}
  else if(a.state==='active'&&a.stateTime>=.2)enter(a,'recover');
  else if(a.state==='recover'&&a.stateTime>=LEAF_TUNING.recovery){a.cooldown=LEAF_TUNING.cooldown;enter(a,'idle');}
  else if(['idle','move'].includes(a.state)){
    const dx=game.player.x-a.x,near=Math.abs(dx)<LEAF_TUNING.detect&&Math.abs(game.player.y-a.homeY)<250&&Math.abs(game.player.x-a.homeX)<LEAF_TUNING.leash;
    const goal=near?game.player.x:a.homeX,distance=goal-a.x;
    a.dir=Math.sign(distance)||a.dir;
    a.vx=Math.abs(distance)>(near?190:10)?Math.sign(distance)*LEAF_TUNING.speed:0;
    a.state=a.vx?'move':'idle';
    if(near&&Math.abs(dx)<LEAF_TUNING.range&&a.cooldown<=0&&canCommit)beginLeafAttack(game,a);
  }
  if(!['idle','move'].includes(a.state))a.vx=0;
  // Low flight crosses the small main-route gaps without teleporting. Home
  // altitude and local pursuit keep every spirit reachable by normal melee.
  a.x=Math.max(50,Math.min(game.world.width-50,a.x+a.vx*dt));
  a.y=a.homeY-18+Math.sin(a.animationTime*2.8)*5;a.vy=0;a.grounded=false;
}
