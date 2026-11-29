export const OVERDRIVE_TUNING=Object.freeze({duration:12,damageBonus:1.25,lanceCost:.08,cycloneCost:.12,riftCost:.17,finalMinimum:.25,
  counterDuration:2,counterBonus:1.25,stagger:.15,bossStagger:.08,
  lanceDamage:13,lanceSpeed:950,cycloneDamage:26,cycloneRadius:180,riftDamage:32,riftRadius:160,riftPull:190,riftGather:.38,
  finalDamage:38,finalWindup:.35,finalWidth:440,finalHeight:220});
const eligible=new Set(['cross','orbit','nova','laser','burst']);
export function resetOverdriveCombat(g){g.overdriveDuration=0;g.counterCharge=0;g.finalXCast=null;g.parriedAttacks=new WeakSet();}
export function endOverdrive(g){g.overdriveRemaining=0;g.player.overdrive=false;g.player.formPhase='revert';g.player.formTime=0;g.counterCharge=0;}
function counter(g){if(g.counterCharge<=0)return false;g.counterCharge=0;return true;}
export function grantCounterCharge(g,attack){
  if(!attack||attack.owner!=='enemy'||attack.cancelled||attack.life<=0||attack.encounterId&&!g.isEncounterLive(attack.encounterId)||g.overdriveRemaining<=0||g.mode!=='playing'||g.parriedAttacks.has(attack))return false;
  g.parriedAttacks.add(attack);g.counterCharge=g.overdriveConfig.counterDuration;g.options.onNotice?.('COUNTER READY');return true;
}
export function interruptFinalX(g){if(!g.finalXCast)return false;g.finalXCast=null;return true;}
const ownership=g=>({owner:'player',source:g.player,sourceId:g.player.id,faction:'player',encounterId:g.encounterId});
function snapshot(g,base,boost){return {damage:base*g.overdriveConfig.damageBonus*(boost?g.overdriveConfig.counterBonus:1),counterBoost:boost,formCommitted:true};}
export function commitLaserCounter(g){
  if(g.overdriveRemaining>0&&g.laser){const boost=counter(g);g.laser.counterBoost=boost;g.laser.formCommitted=true;if(boost)g.laser.damage*=g.overdriveConfig.counterBonus;}
}
export function tryOverdriveAttack(g,type,upward){
  if(g.finalXCast)return false;
  if(g.overdriveRemaining<=0)return null;
  if(type==='laser')return g.player.actionTime>0?false:null;
  if(!['slash','cross','orbit','nova','burst'].includes(type))return null;
  const p=g.player,t=g.overdriveConfig;
  if(p.actionTime>0||p.dashTime>0||p.action==='hurt')return false;
  const fraction=type==='cross'?t.lanceCost:type==='orbit'?t.cycloneCost:type==='nova'?t.riftCost:type==='burst'?t.finalMinimum:0;
  const cost=g.overdriveDuration*fraction;
  if(g.overdriveRemaining+1e-8<cost){g.options.onNotice?.('INSUFFICIENT OVERDRIVE RESERVE');return false;}
  const boost=eligible.has(type)&&counter(g),mods=snapshot(g,type==='cross'?t.lanceDamage:type==='orbit'?t.cycloneDamage:type==='nova'?t.riftDamage:type==='burst'?t.finalDamage:17,boost);
  const common={...ownership(g),...mods,dir:p.dir,life:1,max:1};
  p.formPhase=null;p.action=type;
  if(type==='slash'){
    g.cooldowns.slash=.38;p.actionTime=.3;p.slashAirborne=!p.grounded;
    p.slashCombo=g.time-p.lastSlashTime<.85?(p.slashCombo+1)%3:0;p.lastSlashTime=g.time;
    g.attackVolumes.push({...common,type:'slash',odEffect:'chain',combo:p.slashCombo,x:p.x+p.dir*65,y:p.y-65,
      radius:92,strength:1,life:.22,max:.22,follow:true,offset:65,phase:'charging',windup:.08});
  }else if(type==='cross'){
    g.cooldowns.cross=1.25;p.actionTime=.35;
    g.projectiles.push({...common,kind:'scarlet-lance',x:p.x+(upward?0:p.dir*45),y:p.y-65,vx:upward?0:p.dir*t.lanceSpeed,vy:upward?-t.lanceSpeed:0,
      radius:24,strength:3,life:4,max:4,projectile:true,piercing:true,rotation:0});
  }else if(type==='orbit'){
    g.cooldowns.orbit=3.2;p.actionTime=.77;
    g.attackVolumes.push({...common,type:'crimson-cyclone',odEffect:'cyclone',x:p.x,y:p.y-70,radius:t.cycloneRadius,strength:3,
      life:.77,max:.77,follow:true,offset:0,yOffset:70,phase:'charging',windup:.12});
  }else if(type==='nova'){
    g.cooldowns.nova=5.5;p.actionTime=.7;
    g.attackVolumes.push({...common,type:'crimson-rift',odEffect:'rift',x:p.x+p.dir*155,y:p.y-65,radius:t.riftRadius,strength:3,
      life:t.riftGather+.18,max:t.riftGather+.18,phase:'charging',windup:t.riftGather});
  }else{
    g.cooldowns.burst=8;p.actionTime=t.finalWindup+.25;
    g.finalXCast={...common,reserve:g.overdriveRemaining,elapsed:0,dir:p.dir,windup:t.finalWindup};
  }
  if(type!=='burst'&&cost>0){g.overdriveRemaining=Math.max(0,g.overdriveRemaining-cost);if(g.overdriveRemaining<=0)endOverdrive(g);}
  g.emit();return true;
}
export function updateOverdriveCombat(g,dt){
  const cast=g.finalXCast;
  if(cast){
    cast.elapsed+=dt;
    if(g.player.hp<=0||g.player.action==='hurt'||g.player.guardBroken>0){interruptFinalX(g);return;}
    if(cast.elapsed+1e-8>=cast.windup){
      g.attackVolumes.push({...cast,type:'final-x',odEffect:'final',shape:'box',x:g.player.x+cast.dir*225,y:g.player.y-100,
        width:g.overdriveConfig.finalWidth,height:g.overdriveConfig.finalHeight,strength:4,life:.23,max:.23});
      g.finalXCast=null;endOverdrive(g);g.shake=Math.max(g.shake,14);g.flash=.18;
      g.effects.push({type:'overdrive-impact',x:g.player.x+cast.dir*225,y:g.player.y-100,life:.5,max:.5,dir:cast.dir});
    }
  }
  for(const v of g.attackVolumes){
    if(v.type!=='crimson-rift'||v.cancelled||v.life<=0||v.phase!=='charging')continue;
    for(const a of g.enemyActors()){
      if(a.role==='boss'||a.kind==='stone-golem'||a.kind==='vine-titan'||Math.hypot(a.x-v.x,a.y-60-v.y)>g.overdriveConfig.riftRadius)continue;
      const shift=Math.sign(v.x-a.x)*Math.min(Math.abs(v.x-a.x),g.overdriveConfig.riftPull*dt),next=a.x+shift;
      if(!a.grounded||g.platforms.some(p=>Math.abs(p.y-a.y)<4&&next>=p.x+8&&next<=p.x+p.w-8))a.x=next;
    }
  }
}
export function counterStagger(g,target,attack){
  if(!attack?.counterBoost||target===g.player||target.hp<=0)return;
  const boss=['stone-golem','vine-titan','nightfang'].includes(target.kind);
  if(boss){
    if(target.state==='recover')target.recovery=Math.min(1.7,(target.recovery||.5)+g.overdriveConfig.bossStagger);
    else if(target.state==='stagger')target.counterStaggerUntil=g.time+g.overdriveConfig.bossStagger;
  }
  else{target.counterStaggerUntil=g.time+g.overdriveConfig.stagger;target.actionTime=Math.max(target.actionTime||0,.21+g.overdriveConfig.stagger);}
}
