import {currentRunSource} from './attempt-state.js';
import {createSpider,navigate} from './spider.js';
import {attackOwnership,clearHostileEffects} from './status-effects.js';
import {registerEnemy} from './encounters.js';
import {NIGHTFANG_BODY_HEIGHT,HERO_BODY_HEIGHT,nightfangSocket} from './nightfang-geometry.js';
import {observePlayer,chooseNightfangLeap,beginNightfangLeap,takeoffNightfang,physicsNightfang,addNightfangTrail,howlCosmetics,updateNightfangCosmetics} from './nightfang-motion.js';

export const HUNT_WIDTH=3600,HUNT_HEIGHT=1300,HUNT_FLOOR=900,NIGHTFANG_ID='moonlit-nightfang';
export const HUNT_TUNING=Object.freeze({hp:680,height:NIGHTFANG_BODY_HEIGHT,wolfHeight:55,wolfHp:40,speed:295,
  reactionDelay:.14,memory:1,detect:1250,burstSpeed:440,burstDuration:.18,burstGap:1.2,
  leapCue:.24,leapRecovery:.4,leapCooldown:2.15,patternCooldown:3.2,leapGravity:2800,leapMaxSpeed:1150,leapMaxRiseSpeed:1600,trailSpeed:420,
  leapFlights:Object.freeze({flank:.5,over:.65,retreat:.5,pounce:.45}),flankOffset:200,overOffset:220,retreatDistance:310,pounceStandOff:110,
  trailLife:.18,trailInterval:.045,trailMax:6,
  fangWindup:.28,fangDuration:.23,fangSpeed:560,fangDamage:18,fangCooldown:2.2,
  howlStartRadius:22,howlRadius:HERO_BODY_HEIGHT*.85,howlExpansion:.42,
  clawWindup:.45,clawTimes:Object.freeze([0,.24,.54]),clawDamage:Object.freeze([8,8,14]),clawWindow:.12,
  howlWindup:.65,howlSpeed:500,howlDamage:14,beamWindup:1,beamDamage:24,beamDuration:.3,beamLength:1050,
  darkness:4,stalk:.8,lungeWindup:.65,lungeSpeed:650,lungeDuration:.32,lungeDamage:18,parryPunish:.9,
  transition:.9,recovery:.95,cooldown:.7,packWindup:.9,maxWolves:2,maxCalls:2,wolfWindup:.5,wolfDamage:9});
export const huntMode=mode=>['moonlit','nightfang-practice'].includes(mode);
export const huntCommitted=a=>a.hp>0&&['windup','active','stalk','transition','jump-cue','jump-air','wolf-windup','pounce'].includes(a.state);
const enter=(a,state)=>{a.state=state;a.stateTime=0;};
export function createHuntPlatforms(){return [
  ...[80,940,1800,2660].map(x=>({x,y:900,w:860,solid:true,seamless:true,art:9})),
  {x:700,y:620,w:360,art:0},{x:2450,y:620,w:380,art:1},
];}
export function createNightfang(){return {...createSpider(NIGHTFANG_ID,'boss',1500,900),kind:'nightfang',
  hp:HUNT_TUNING.hp,maxHp:HUNT_TUNING.hp,body:{halfWidth:58,height:NIGHTFANG_BODY_HEIGHT,footInset:0},
  cameraHeight:NIGHTFANG_BODY_HEIGHT+50,cameraHalfWidth:170,cameraMaxZoom:.9,cameraMinZoom:.75,
  leapCooldown:1,fangCooldown:0,burstTimer:0,burstGap:0,patternHistory:[],patternCooldowns:{},
  phase:1,transitionCount:0,attackIndex:0,clawIndex:0,attackKind:null,cooldown:1,recovery:HUNT_TUNING.recovery,packCalls:0};}
export function createHunt(game){
  const completed=game.encounter==='moonlit'&&game.progress.moonlitComplete;
  const hunt={practice:game.encounter!=='moonlit',exitActive:!!completed,bossDead:!!completed,darkness:0,committedWolves:new Set(),clearCount:0,trails:[],debris:[]};
  if(!completed){const a=createNightfang();registerEnemy(game,a,true);game.spiders.push(a);}
  return hunt;
}
function recover(game,a,duration=HUNT_TUNING.recovery){if(a.attackKind==='claw')a.clawPhase='recover';a.vx=0;a.motionGravity=null;a.jumpPlan=null;a.recovery=duration;enter(a,'recover');}
export function beginNightfangAttack(game,a,type){
  if(!currentRunSource(game,a)||a.hp<=0||game.mode!=='playing'||!game.hunt||game.hunt.exitActive)return false;
  if(type==='fang'&&a.fangCooldown>0)return false;
  if(type==='pack'&&(a.packCalls>=HUNT_TUNING.maxCalls||game.spiders.filter(w=>w.kind==='hunt-wolf'&&w.hp>0).length>=HUNT_TUNING.maxWolves))return false;
  game.cancelActorAttacks(a);a.attackKind=type;a.commitDir=Math.sign(game.player.x-a.x)||a.dir;a.dir=a.commitDir;a.vx=0;a.clawIndex=0;
  const target=a.observed||game.player;a.commitDir=Math.sign(target.x-a.x)||a.dir;a.dir=a.commitDir;a.aimTarget={x:target.x,y:target.y-60};a.clawHigh=target.y<a.y-110;a.clawPhase=type==='claw'?'windup':null;
  if(type==='fang')a.fangCooldown=HUNT_TUNING.fangCooldown;
  if(type==='nightfall'){game.hunt.darkness=HUNT_TUNING.darkness;game.hunt.trails=[];enter(a,'stalk');game.tone(130,270,.4,'sine',.035);}
  else{enter(a,'windup');game.tone(type==='lunge'?420:180,type==='lunge'?180:320,.22,'sine',.035);}
  return true;
}
export function releasePack(game,a){
  if(!currentRunSource(game,a))return [];
  if(a.hp<=0||game.mode!=='playing'||!game.hunt||a.packCalls>=HUNT_TUNING.maxCalls)return [];
  const capacity=HUNT_TUNING.maxWolves-game.spiders.filter(w=>w.kind==='hunt-wolf'&&w.hp>0).length;
  if(capacity<=0)return [];
  const call=a.packCalls+1;
  // Prepare the complete batch before publishing it. Budget and registered IDs
  // change only at release; unused opportunities are never roster entries.
  const wolves=Array.from({length:Math.min(2,capacity)},(_,i)=>{
    const x=Math.max(150,Math.min(HUNT_WIDTH-150,a.x+(i?230:-230)));
    const wolf={...createSpider(`moonlit-wolf-${call}-${i+1}`,'pack',x,900),kind:'hunt-wolf',
      hp:HUNT_TUNING.wolfHp,maxHp:HUNT_TUNING.wolfHp,body:{halfWidth:25,height:55,footInset:0},cooldown:1+i*.4};
    registerEnemy(game,wolf,true);return wolf;
  });
  a.packCalls=call;for(const w of wolves)game.hunt.committedWolves.add(w.id);game.spiders.push(...wolves);
  game.effects.push({type:'nightfang-summon',x:a.x,y:a.y,life:.55,max:.55});return wolves;
}
function releaseAttack(game,a){
  const t=HUNT_TUNING,own=attackOwnership(game,a),dir=a.commitDir;
  if(a.attackKind==='howl'){
    const mouth=nightfangSocket(a,'mouth'),target=a.aimTarget||{x:game.player.x,y:game.player.y-60};
    const angle=Math.atan2(target.y-mouth.y,target.x-mouth.x),radius=t.howlStartRadius;
    const x=mouth.x+Math.cos(angle)*radius*.6,y=mouth.y+Math.sin(angle)*radius*.6;
    if(!game.platforms.some(p=>x+radius>p.x&&x-radius<p.x+p.w&&y+radius>p.y&&y-radius<p.y+28)){
      game.projectiles.push({...own,kind:'nightfang-sonic',x,y,previousX:x,previousY:y,
        vx:Math.cos(angle)*t.howlSpeed,vy:Math.sin(angle)*t.howlSpeed,dir:Math.sign(Math.cos(angle))||dir,radius,age:0,
        damage:t.howlDamage,strength:2,life:3,max:3,projectile:true,rotation:angle});
      howlCosmetics(game,a,mouth,t);
    }
  }
  if(a.attackKind==='beam'){
    const mouth=nightfangSocket(a,'mouth');
    game.attackVolumes.push({...own,type:'nightfang-beam',shape:'beam',x:mouth.x,y:mouth.y,dir,
      length:t.beamLength,damage:t.beamDamage,strength:3,life:t.beamDuration,max:t.beamDuration});
  }
  if(['lunge','fang'].includes(a.attackKind)){
    const mouth=nightfangSocket(a,'mouth'),fang=a.attackKind==='fang';a.vx=dir*(fang?t.fangSpeed:t.lungeSpeed);
    a.lungeVolume={...own,type:fang?'nightfang-fang':'nightfang-lunge',x:mouth.x,y:mouth.y,dir,radius:fang?30:38,
      damage:fang?t.fangDamage:t.lungeDamage,strength:2,life:fang?t.fangDuration:t.lungeDuration,max:fang?t.fangDuration:t.lungeDuration,
      follow:true,offset:(mouth.x-a.x)*dir,yOffset:a.y-mouth.y,socket:'mouth'};
    game.attackVolumes.push(a.lungeVolume);
  }
  if(a.attackKind==='pack')releasePack(game,a);
}
export function hurtNightfang(game,a){
  if(!currentRunSource(game,a))return;
  if(a.hp<=0){game.cancelActorAttacks(a);game.hunt.darkness=0;game.hunt.bossDead=true;game.hunt.trails=[];game.hunt.debris=[];a.jumpPlan=null;a.motionGravity=null;a.vx=0;enter(a,'defeated');return;}
  if(a.phase===1&&a.hp<=a.maxHp*.5){a.phase=2;a.attackIndex=0;a.transitionCount++;a.motionGravity=null;a.jumpPlan=null;a.afterLeap=null;game.cancelActorAttacks(a);game.hunt.darkness=0;a.vx=0;enter(a,'transition');}
  // Boss commitment has limited poise; ordinary hits do not restart wind-ups.
}
export function parryNightfang(game,attack){
  const a=attack?.source;
  if(!['nightfang-lunge','nightfang-fang'].includes(attack?.type)||a?.kind!=='nightfang'||a.hp<=0)return;
  game.cancelActorAttacks(a);game.hunt.darkness=0;a.vx=0;a.recovery=HUNT_TUNING.parryPunish;enter(a,'stagger');
}
export function updateNightfang(game,a,dt){
  if(a.hp<=0){if(!a.grounded)physicsNightfang(game,a,dt);return;}
  const t=HUNT_TUNING;a.stateTime+=dt;a.cooldown=Math.max(0,a.cooldown-dt);game.updateDefense(a,dt);
  observePlayer(game,a,dt,t);
  for(const key of ['leapCooldown','fangCooldown','burstTimer','burstGap'])a[key]=Math.max(0,(a[key]||0)-dt);
  for(const key of Object.keys(a.patternCooldowns||{}))a.patternCooldowns[key]=Math.max(0,a.patternCooldowns[key]-dt);
  if(a.state==='jump-cue'){
    a.vx=0;if(a.stateTime>=t.leapCue&&!takeoffNightfang(game,a,t))recover(game,a,t.leapRecovery);
  }else if(a.state==='jump-air'){
    if(a.grounded&&a.stateTime>.08||a.stateTime>(a.jumpPlan?.flight||.65)+.2){
      const pattern=a.jumpPlan?.pattern;a.afterLeap=pattern==='retreat'?'howl':pattern==='pounce'?'fang':null;
      a.motionGravity=null;recover(game,a,t.leapRecovery);
    }
  }else if(a.state==='transition'){a.vx=0;if(a.stateTime>=t.transition)recover(game,a,.5);}
  else if(a.state==='stagger'){a.vx=0;if(a.stateTime>=a.recovery)recover(game,a,.4);}
  else if(a.state==='stalk'){
    a.vx=(game.player.x>a.x?-1:1)*95;
    if(a.stateTime>=t.stalk)beginNightfangAttack(game,a,'lunge');
  }else if(a.state==='windup'){
    a.vx=0;
    const wind={claw:t.clawWindup,howl:t.howlWindup,beam:t.beamWindup,lunge:t.lungeWindup,pack:t.packWindup,fang:t.fangWindup}[a.attackKind];
    if(a.stateTime>=wind){enter(a,'active');releaseAttack(game,a);}
  }else if(a.state==='active'){
    if(!['lunge','fang'].includes(a.attackKind))a.vx=0;
    if(['lunge','fang'].includes(a.attackKind)&&a.lungeVolume?.cancelled){game.hunt.darkness=0;recover(game,a);physicsNightfang(game,a,dt);return;}
    if(a.attackKind==='claw')while(a.clawIndex<3&&a.stateTime+1e-8>=t.clawTimes[a.clawIndex]){
      const i=a.clawIndex++;game.attackVolumes.push({...attackOwnership(game,a),type:'nightfang-claw',strike:i,
        ...nightfangSocket(a,'claw'),dir:a.commitDir,radius:i===2?46:38,follow:true,offset:(nightfangSocket(a,'claw').x-a.x)*a.commitDir,yOffset:a.y-nightfangSocket(a,'claw').y,socket:'claw',damage:t.clawDamage[i],strength:i===2?2:1,life:t.clawWindow,max:t.clawWindow});
    }
    if(a.attackKind==='claw')a.clawPhase=a.stateTime<t.clawTimes[Math.max(0,a.clawIndex-1)]+t.clawWindow?'contact':'follow-through';
    const duration=a.attackKind==='claw'?.78:a.attackKind==='lunge'?t.lungeDuration:a.attackKind==='fang'?t.fangDuration:a.attackKind==='beam'?t.beamDuration:.22;
    if(a.stateTime>=duration){a.attackIndex++;recover(game,a,a.attackKind==='lunge'?Math.max(t.recovery,game.hunt.darkness):t.recovery);}
  }else if(a.state==='recover'){
    a.vx=0;if(a.stateTime>=a.recovery){
      const next=a.afterLeap;a.afterLeap=null;
      const started=next&&Math.abs((a.observed||game.player).x-a.x)<(next==='fang'?250:900)&&beginNightfangAttack(game,a,next);
      if(!started){a.cooldown=t.cooldown;enter(a,'idle');}
    }
  }else{
    const target=a.observed,dx=target?target.x-a.x:0;a.dir=Math.sign(dx)||a.dir;
    const near=target&&Math.abs(dx)<t.detect&&Math.abs(target.y-a.y)<600;
    const wolvesBusy=game.spiders.some(w=>w.kind==='hunt-wolf'&&huntCommitted(w));
    let acted=false;
    if(near&&a.grounded&&!wolvesBusy&&game.hunt.darkness<=0){
      if(a.leapCooldown<=0&&(Math.abs(dx)>240||!target.grounded||target.attacking||a.attackIndex%3===2)){
        const pattern=chooseNightfangLeap(game,a,target,t);if(pattern)acted=beginNightfangLeap(game,a,pattern,target,t);
      }
      if(!acted&&a.cooldown<=0){
        const cycle=a.phase===2?['nightfall','beam','pack','claw','howl','pack']:['claw','howl','fang'];
        let type=cycle[a.attackIndex%cycle.length];
        if(!target.grounded||Math.abs(target.y-a.y)>100)type='howl';
        else if(type==='claw'&&Math.abs(dx)>235)type=Math.abs(dx)<340?'fang':'howl';
        if(type==='fang'&&Math.abs(dx)>340)type='howl';
        acted=beginNightfangAttack(game,a,type)||beginNightfangAttack(game,a,'howl');
      }
    }
    if(!acted){
      const goal=near?target:{x:1500,y:900},waypoint=goal.x;
      if(near&&a.burstGap<=0&&Math.abs(dx)>300){a.burstTimer=t.burstDuration;a.burstGap=t.burstGap;}
      const speed=a.burstTimer>0?t.burstSpeed:t.speed;
      const arrived=Math.abs(goal.x-a.x)<(near?180:25)&&Math.abs(goal.y-a.y)<90;
      a.vx=!arrived&&Math.abs(waypoint-a.x)>8?Math.sign(waypoint-a.x)*speed:0;a.state=a.vx?'move':'idle';
    }
  }
  a.stride+=Math.abs(a.vx)*dt/100;physicsNightfang(game,a,dt);addNightfangTrail(game,a,dt,t);
}
export function updateHuntWolf(game,a,dt){
  if(a.hp<=0){if(!a.grounded)game.physics(a,dt);return;}a.stateTime+=dt;a.cooldown=Math.max(0,a.cooldown-dt);game.updateDefense(a,dt);
  const boss=game.spiders.find(b=>b.kind==='nightfang'&&b.hp>0),busy=boss&&huntCommitted(boss)||game.hunt.darkness>0;
  if(busy&&['wolf-windup','pounce'].includes(a.state)){game.cancelActorAttacks(a);enter(a,'recover');a.cooldown=.8;}
  if(a.state==='hurt'){a.vx*=Math.exp(-dt*12);if(a.stateTime>=.3)enter(a,'recover');}
  else if(a.state==='wolf-windup'){
    a.vx=0;if(a.stateTime>=HUNT_TUNING.wolfWindup){enter(a,'pounce');a.vx=a.commitDir*340;a.vy=-300;a.grounded=false;a.emitted=false;}
  }else if(a.state==='pounce'){
    if(!a.emitted&&a.stateTime>=.12){a.emitted=true;game.attackVolumes.push({...attackOwnership(game,a),type:'wolf-bite',
      x:a.x+a.commitDir*30,y:a.y-30,dir:a.commitDir,radius:27,damage:HUNT_TUNING.wolfDamage,strength:1,follow:true,offset:30,yOffset:30,life:.16,max:.16});}
    if(a.stateTime>=.5){game.cancelActorAttacks(a);enter(a,'recover');a.cooldown=1.3;}
  }else if(a.state==='recover'){a.vx*=Math.exp(-dt*12);if(a.stateTime>=.65)enter(a,'idle');}
  else{
    const dx=game.player.x-a.x,near=Math.abs(dx)<800&&Math.abs(game.player.y-a.y)<250;
    a.dir=Math.sign(dx)||a.dir;
    const otherBusy=game.spiders.some(w=>w!==a&&w.kind==='hunt-wolf'&&huntCommitted(w));
    if(near&&!busy&&!otherBusy&&a.cooldown<=0&&a.grounded&&Math.abs(dx)<300){a.commitDir=a.dir;enter(a,'wolf-windup');a.vx=0;}
    else{
      const goal=busy?game.player.x+(a.x<game.player.x?-250:250):near?game.player.x:a.homeX;
      const waypoint=navigate(game,a,goal,{x:goal,y:900});a.vx=Math.abs(waypoint-a.x)>35?Math.sign(waypoint-a.x)*135:0;a.state=a.vx?'move':'idle';
    }
  }
  a.stride+=Math.abs(a.vx)*dt/100;game.physics(a,dt);
}
export function hurtHuntWolf(game,a){game.cancelActorAttacks(a);enter(a,a.hp<=0?'defeated':'hurt');a.cooldown=1;}
export function advanceHunt(game,dt){
  if(!game.hunt||game.mode!=='playing')return;
  updateNightfangCosmetics(game,dt);
  const h=game.hunt;h.darkness=Math.max(0,h.darkness-dt);
  if(!h.exitActive&&h.bossDead&&[...h.committedWolves].every(id=>game.spiders.some(a=>a.id===id&&a.hp<=0))){
    h.exitActive=true;h.darkness=0;h.clearCount++;clearHostileEffects(game);
    if(!h.practice){game.progress.moonlitComplete=true;if(!game.progress.clearedEncounters.includes('moonlit-hunt'))game.progress.clearedEncounters.push('moonlit-hunt');game.persistProgress();game.options.onMoonlitClear?.();}
    game.options.onNotice?.('MOONLIT HUNT CLEARED · EXIT ACTIVE');
  }
  if(h.exitActive&&game.player.x>3300&&game.player.grounded)game.finish('player');
}
export function huntSummary(game){
  if(!game.hunt)return null;const boss=game.spiders.find(a=>a.kind==='nightfang');
  return {platforms:game.platforms.map(p=>({x:p.x,y:p.y,w:p.w})),practice:game.hunt.practice,exitActive:game.hunt.exitActive,darkness:game.hunt.darkness,
    wolves:game.spiders.filter(a=>a.kind==='hunt-wolf'&&a.hp>0).length,calls:boss?.packCalls||0,
    boss:boss?{hp:boss.hp,maxHp:boss.maxHp,phase:boss.phase,state:boss.state,attack:boss.attackKind}:null};
}

export function updateNightfangWave(shot,dt){
 if(shot.kind!=='nightfang-sonic')return;
 shot.age=(shot.age||0)+dt;shot.radius=HUNT_TUNING.howlStartRadius+(HUNT_TUNING.howlRadius-HUNT_TUNING.howlStartRadius)*Math.min(1,shot.age/HUNT_TUNING.howlExpansion);
}
