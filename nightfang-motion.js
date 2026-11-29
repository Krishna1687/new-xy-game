import {nightfangPose,nightfangSocket} from './nightfang-geometry.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function observePlayer(g,a,dt,t){
 a.sensorTime=(a.sensorTime||0)+dt;a.observations??=[];
 const p=g.player,visible=Math.hypot(p.x-a.x,p.y-a.y)<t.detect;
 const eye=nightfangSocket(a,'eyes'),dy=p.y-60-eye.y;
 const obscured=g.platforms.some(s=>{
  if(Math.abs(dy)<1e-6)return false;
  const fraction=(s.y+14-eye.y)/dy,x=eye.x+(p.x-eye.x)*fraction;
  return fraction>0&&fraction<1&&x>s.x&&x<s.x+s.w;
 });
 if(visible)a.observations.push({time:a.sensorTime,x:p.x,y:p.y,vx:p.vx,vy:p.vy,grounded:p.grounded,
  attacking:!obscured&&p.actionTime>0&&['slash','cross','nova','orbit','laser','laser-charge','beam','burst'].includes(p.action)});
 while(a.observations.length&&a.observations[0].time<=a.sensorTime-t.reactionDelay)a.observed=a.observations.shift();
 if(a.observed&&a.sensorTime-a.observed.time>t.memory)a.observed=null;
 a.observations=a.observations.slice(-40);return a.observed;
}
function overlapsBody(p,x,y,body){return x+body.halfWidth>p.x+1&&x-body.halfWidth<p.x+p.w-1&&y>p.y+2&&y-body.height<p.y+28;}
export function landingSupported(g,a,x,y){
 const spans=g.platforms.filter(p=>Math.abs(p.y-y)<2).map(p=>[p.x,p.x+p.w]).sort((p,q)=>p[0]-q[0]);
 const merged=[];for(const span of spans){const last=merged.at(-1);if(last&&span[0]<=last[1]+1)last[1]=Math.max(last[1],span[1]);else merged.push([...span]);}
 return merged.some(([l,r])=>x-a.body.halfWidth-8>=l&&x+a.body.halfWidth+8<=r)&&!g.platforms.some(p=>overlapsBody(p,x,y,a.body));
}
export function planNightfangLeap(g,a,pattern,target,t){
 if(!target||!a.grounded)return null;
 const dir=Math.sign(target.x-a.x)||a.dir,lead=clamp(target.vx*.12,-60,60);
 const goal=pattern==='over'?target.x+lead+dir*t.overOffset:pattern==='retreat'?a.x-dir*t.retreatDistance:pattern==='flank'?target.x-dir*t.flankOffset:target.x+lead-dir*t.pounceStandOff;
 const flight=t.leapFlights[pattern];
 const options=g.platforms.map(p=>({p,x:clamp(goal,p.x+a.body.halfWidth+10,p.x+p.w-a.body.halfWidth-10)}))
  .filter(({p,x})=>p.w>=a.body.halfWidth*2+20&&landingSupported(g,a,x,p.y))
  .sort((u,v)=>Math.abs(u.x-goal)+Math.abs(u.p.y-target.y)*.7-Math.abs(v.x-goal)-Math.abs(v.p.y-target.y)*.7);
 for(const {p,x} of options){
  if(Math.abs(x-goal)>100||pattern==='over'&&(x-target.x)*dir<150||pattern==='retreat'&&(x-a.x)*dir>-150)continue;
  const vx=(x-a.x)/flight,vy=(p.y-a.y-.5*t.leapGravity*flight**2)/flight;
  if(Math.abs(vx)>t.leapMaxSpeed||Math.abs(vy)>t.leapMaxRiseSpeed||Math.abs(x-a.x)<90)continue;
  let clear=true;
  for(let i=1;i<=40;i++){
   const time=flight*i/40,px=a.x+vx*time,py=a.y+vy*time+.5*t.leapGravity*time*time;
   if(px<a.body.halfWidth+22||px>g.world.width-a.body.halfWidth-22||py-a.body.height<15||g.platforms.some(q=>overlapsBody(q,px,py,a.body))){clear=false;break;}
  }
  if(clear)return {pattern,x,y:p.y,vx,vy,flight,gravity:t.leapGravity};
 }
 return null;
}
export function chooseNightfangLeap(g,a,target,t){
 const cooldowns=a.patternCooldowns||{},history=a.patternHistory||[];
 const choices=['flank','over','retreat','pounce'].filter(p=>(cooldowns[p]||0)<=0&&history.at(-1)!==p)
  .map(pattern=>({pattern,plan:planNightfangLeap(g,a,pattern,target,t),weight:pattern==='retreat'&&target.attacking?4:pattern==='pounce'&&!target.grounded?4:pattern==='over'&&Math.abs(target.x-a.x)<300?3:2}))
  .filter(c=>c.plan).map(c=>({...c,weight:c.weight*(history.includes(c.pattern)?.35:1)}));
 let pick=(g.options.nightfangRandom?.()??Math.random())*choices.reduce((sum,c)=>sum+c.weight,0);
 for(const c of choices){pick-=c.weight;if(pick<=0)return c.pattern;}return choices.at(-1)?.pattern||null;
}
export function beginNightfangLeap(g,a,pattern,target,t){
 if(a.leapCooldown>0||!planNightfangLeap(g,a,pattern,target,t))return false;
 g.cancelActorAttacks(a);a.attackKind='jump';a.jumpPattern=pattern;a.jumpPlan=null;a.state='jump-cue';a.stateTime=0;a.vx=0;
 a.commitDir=Math.sign(target.x-a.x)||a.dir;g.tone(340,520,.12,'sine',.025);return true;
}
export function takeoffNightfang(g,a,t){
 const plan=planNightfangLeap(g,a,a.jumpPattern,a.observed,t);if(!plan)return false;
 a.jumpPlan=Object.freeze(plan);a.vx=plan.vx;a.vy=plan.vy;a.motionGravity=plan.gravity;a.grounded=false;
 a.state='jump-air';a.stateTime=0;a.leapCooldown=t.leapCooldown;
 a.patternCooldowns??={};a.patternCooldowns[plan.pattern]=t.patternCooldown;a.patternHistory=[...(a.patternHistory||[]),plan.pattern].slice(-3);
 return true;
}
export function physicsNightfang(g,a,dt){
 const count=Math.max(1,Math.ceil(Math.max(Math.abs(a.vx),Math.abs(a.vy))*dt/12));
 for(let i=0;i<count;i++){
  const x=a.x,y=a.y;g.physics(a,dt/count);
  a.x=clamp(a.x,a.body.halfWidth+22,g.world.width-a.body.halfWidth-22);
  for(const p of g.platforms){
   if(!overlapsBody(p,a.x,a.y,a.body))continue;
   if(y-a.body.height>=p.y+27&&a.vy<0){a.y=p.y+28+a.body.height;a.vy=0;}
   else if(x+a.body.halfWidth<=p.x+1&&a.vx>0){a.x=p.x-a.body.halfWidth-1;a.vx=0;}
   else if(x-a.body.halfWidth>=p.x+p.w-1&&a.vx<0){a.x=p.x+p.w+a.body.halfWidth+1;a.vx=0;}
  }
 }
}
export function addNightfangTrail(g,a,dt,t){
 a.trailDelay=Math.max(0,(a.trailDelay||0)-dt);
 if(!g.hunt||g.hunt.darkness>0||a.hp<=0||a.trailDelay>0||Math.hypot(a.vx,a.vy)<t.trailSpeed)return;
 const pose=nightfangPose(a);g.hunt.trails??=[];g.hunt.trails.push({x:a.x,y:a.y,dir:a.dir,sheet:pose.sheet,index:pose.index,life:t.trailLife,max:t.trailLife});
 g.hunt.trails=g.hunt.trails.slice(-t.trailMax);a.trailDelay=t.trailInterval;
}
export function howlCosmetics(g,a,origin,t){
 const rand=()=>g.options.nightfangRandom?.()??Math.random();g.hunt.debris??=[];
 for(let i=0;i<16;i++)g.hunt.debris.push({kind:i<5?'stone':i<10?'leaf':'dust',x:origin.x,y:a.y-3,
  vx:a.commitDir*(70+rand()*180),vy:-70-rand()*180,gravity:650,life:.65+rand()*.3,max:1,bounces:0});
 g.hunt.debris=g.hunt.debris.slice(-36);g.shake=Math.max(g.shake,2.5);
 g.tone(105,63,.46,'sine',.045);g.tone(230,120,.28,'triangle',.025);
}
export function updateNightfangCosmetics(g,dt){
 const h=g.hunt;if(!h)return;
 h.trails=(h.trails||[]).filter(f=>{f.life-=dt;return f.life>0&&h.darkness<=0;});
 for(const p of h.debris||[]){
  const old=p.y;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.gravity*dt;p.life-=dt;
  const floor=g.platforms.find(s=>p.x>=s.x&&p.x<=s.x+s.w&&old<=s.y&&p.y>=s.y);
  if(floor&&p.vy>0){p.y=floor.y;p.vy=p.bounces?-0:-p.vy*.32;p.vx*=.6;p.bounces++;}
 }
 h.debris=(h.debris||[]).filter(p=>p.life>0);
}
