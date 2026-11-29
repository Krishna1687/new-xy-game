import { attackOwnership } from './status-effects.js';
import { navigate } from './spider.js';
export const FLAME_TUNING = Object.freeze({ hp: 62, speed: 175, spinWindup: .45, spinActive: .35, spinRecovery: .65, spinCooldown: 3.2, spinDamage: 14,
  volleyWindup: .45, volleyRecovery: .65, volleyCooldown: 3.8, volleyDamage: 7, volleySpeed: 420,
  chargeWindup: .6, chargeActive: .42, chargeRecovery: .85, chargeCooldown: 4.2, chargeDamage: 18, chargeSpeed: 650 });
export const flameCommitted = a => a.hp > 0 && ['spin-windup','spin','volley-windup','volley','charge-windup','charge'].includes(a.state);
export function createFlame(id, x, y) {
  return { id, kind: 'flame-sprite', faction: 'enemy', role: 'flame', x, y, homeX:x, homeY:y, previousX:x, previousY:y,
    hp:FLAME_TUNING.hp, maxHp:FLAME_TUNING.hp, vx:0, vy:0, dir:-1, grounded:true, body:{halfWidth:25,height:75,footInset:2},
    state:'idle', stateTime:0, stride:0, action:'idle', actionTime:0, invincible:0, guarding:false, guardTime:0, guardBroken:0,
    guardCooldown:0, stamina:100, staminaDelay:0, evadeTime:0, evadeCooldown:0, parryFlash:0, drop:0, jumps:0, dashTime:0,
    cooldown:.8, spinCooldown:0, volleyCooldown:0, chargeCooldown:0, attacksUsed:0 };
}
function enter(a,state) { a.state=state;a.stateTime=0; }
export function hurtFlame(game,a) { game.cancelActorAttacks(a);enter(a,a.hp>0?'hurt':'defeated');a.cooldown=Math.max(a.cooldown,.7); }
function contact(game,a,type,damage,duration,radius) {
  game.attackVolumes.push({ ...attackOwnership(game,a),type,dir:a.dir,x:a.x,y:a.y-42,offset:0,yOffset:42,follow:true,
    radius,damage,strength:2,life:duration,max:duration });
}
export function updateFlame(game,a,dt,canCommit=true) {
  if(a.hp<=0)return;
  a.stateTime+=dt;a.stride+=Math.abs(a.vx)*dt/180;
  for(const key of ['cooldown','spinCooldown','volleyCooldown','chargeCooldown'])a[key]=Math.max(0,a[key]-dt);
  game.updateDefense(a,dt);
  const p=game.player,dx=p.x-a.x,dy=p.y-a.y;
  const near=Math.abs(dx)<700&&Math.abs(dy)<360&&Math.abs(p.x-a.homeX)<1200;
  if(a.state==='hurt') { a.vx*=Math.exp(-dt*10);if(a.stateTime>=.24)enter(a,'recover'); }
  else if(a.state.endsWith('-windup')) {
    a.vx=0;
    const type=a.state.split('-')[0],duration=FLAME_TUNING[type+'Windup'];
    if(a.stateTime>=duration) {
      enter(a,type);a.attacksUsed++;
      if(type==='spin')contact(game,a,'flame-spin',FLAME_TUNING.spinDamage,FLAME_TUNING.spinActive,100);
      if(type==='charge') { a.dir=a.commitDir;a.vx=a.dir*FLAME_TUNING.chargeSpeed;contact(game,a,'flame-charge',FLAME_TUNING.chargeDamage,FLAME_TUNING.chargeActive,44); }
      if(type==='volley') {
        const angle=Math.atan2(a.targetY-(a.y-50),a.targetX-a.x);
        for(const spread of [-.18,0,.18])game.projectiles.push({ ...attackOwnership(game,a),kind:'ember-volley',x:a.x+a.dir*28,y:a.y-50,
          previousX:a.x+a.dir*28,previousY:a.y-50,vx:Math.cos(angle+spread)*FLAME_TUNING.volleySpeed,vy:Math.sin(angle+spread)*FLAME_TUNING.volleySpeed,
          dir:a.dir,rotation:0,radius:10,damage:FLAME_TUNING.volleyDamage,strength:1,projectile:true,life:3,max:3 });
      }
    }
  } else if(['spin','volley','charge'].includes(a.state)) {
    const type=a.state,active=type==='volley'?.16:FLAME_TUNING[type+'Active'];
    if(type==='charge') {
      a.vx=a.commitDir*FLAME_TUNING.chargeSpeed;
      const next=a.x+a.vx*dt;
      if(a.grounded&&!game.platforms.some(p=>Math.abs(p.y-a.y)<5&&next>p.x+25&&next<p.x+p.w-25))a.stateTime=active;
    } else a.vx=0;
    if(a.stateTime>=active) { if(type!=='volley')game.cancelActorAttacks(a);a[type+'Cooldown']=FLAME_TUNING[type+'Cooldown'];a.recovery=FLAME_TUNING[type+'Recovery'];a.cooldown=a.recovery;enter(a,'recover');a.vx=0; }
  } else if(a.state==='recover') { a.vx*=Math.exp(-dt*10);if(a.stateTime>=(a.recovery||.55))enter(a,'idle'); }
  else {
    a.dir=Math.sign(dx)||a.dir;
    const target=near?p:{x:a.homeX,y:a.homeY},distance=Math.abs(dx);
    if(near&&canCommit&&a.cooldown<=0&&a.grounded&&Math.abs(dy)<90) {
      let type=distance<125&&a.spinCooldown<=0?'spin':distance>175&&distance<470&&a.volleyCooldown<=0?'volley':distance>=125&&distance<430&&a.chargeCooldown<=0?'charge':null;
      if(type){a.targetX=p.x;a.targetY=p.y-60;a.commitDir=a.dir;enter(a,type+'-windup');}
    }
    if(!a.state.endsWith('-windup')) {
      const waypoint=navigate(game,a,target.x,target),speed=!a.grounded&&a.navJumpX!=null?450:FLAME_TUNING.speed;
      const desired=Math.abs(waypoint-a.x)<20?0:Math.sign(waypoint-a.x)*speed;
      a.vx+=(desired-a.vx)*(1-Math.exp(-dt*9));a.state=Math.abs(a.vx)>20?'move':'idle';
    }
  }
  game.physics(a,dt);
}
