// Measured skull-to-planted-foot spans, excluding shoulder weapons, tails,
// ears/spikes, effects and transparent cell padding. Fixed source scales only.
export const NIGHTFANG_MEASUREMENTS=Object.freeze({
  hero:{sheet:'x-man-atlas',top:134,bottom:390,scale:.43},
  boss:{sheet:'nightfang-boss-combat',top:62,bottom:218},
});
export const HERO_BODY_HEIGHT=(NIGHTFANG_MEASUREMENTS.hero.bottom-NIGHTFANG_MEASUREMENTS.hero.top)*NIGHTFANG_MEASUREMENTS.hero.scale;
export const NIGHTFANG_BODY_HEIGHT=HERO_BODY_HEIGHT*2;
export const NIGHTFANG_SCALE=NIGHTFANG_BODY_HEIGHT/(NIGHTFANG_MEASUREMENTS.boss.bottom-NIGHTFANG_MEASUREMENTS.boss.top);
const feet=[[130,218],[130,218],[135,218],[140,210],[140,218],[145,180],
 [130,215],[140,215],[140,215],[140,215],[140,215],[140,215],
 [135,215],[135,215],[135,215],[135,215],[135,215],[135,215],
 [130,215],[140,215],[145,200],[140,215],[140,215],[140,215],
 [130,215],[140,215],[140,215],[140,215],[140,215],[140,215]];
function frames(anchors,cell){return anchors.map(([ax,ay],i)=>({x:i%6*cell,y:Math.floor(i/6)*cell,w:cell,h:cell,
 foot:{x:ax,y:ay},body:{x:ax,y:ay-85},mouth:{x:ax+40,y:ay-130},eyes:{x:ax+28,y:ay-145},claw:{x:ax+48,y:ay-55},offhand:{x:ax-45,y:ay-55},duration:.16}));}
export const NIGHTFANG_BASE_FRAMES=frames(feet,229);
for(const [i,eyes,mouth,claw,offhand] of [
 [0,[166,75],[175,86],[178,176],[78,178]], [4,[174,104],[186,119],[166,202],[123,178]],
 [5,[170,66],[192,83],[214,95],[198,112]], [19,[175,132],[190,145],[188,205],[138,208]],
 [7,[180,93],[190,107],[207,107],[142,162]], [9,[184,86],[197,98],[202,90],[105,148]],
 [10,[180,127],[195,140],[184,196],[150,186]],
])Object.assign(NIGHTFANG_BASE_FRAMES[i],{eyes:{x:eyes[0],y:eyes[1]},mouth:{x:mouth[0],y:mouth[1]},claw:{x:claw[0],y:claw[1]},offhand:{x:offhand[0],y:offhand[1]}});
export const NIGHTFANG_MOVEMENT_FRAMES=frames([
 [160,222],[160,220],[160,214],[160,222],[160,222],[160,222],
 [160,220],[155,218],[155,188],[155,196],[155,218],[155,218],
 [155,218],[155,218],[155,202],[155,202],[155,218],[155,218],
 [160,222],[160,220],[160,214],[160,222],[160,222],[160,222],
],256);
for(const [i,mouth,eyes,claw] of [
 [4,[222,185],[210,170],[224,213]], [6,[211,127],[201,113],[213,181]],
 [9,[222,154],[220,138],[240,191]], [10,[217,174],[207,160],[213,207]],
 [0,[218,138],[205,126],[212,209]],
])Object.assign(NIGHTFANG_MOVEMENT_FRAMES[i],{mouth:{x:mouth[0],y:mouth[1]},eyes:{x:eyes[0],y:eyes[1]},claw:{x:claw[0],y:claw[1]}});
NIGHTFANG_MOVEMENT_FRAMES[9].offhand={x:197,y:187};
export function nightfangPose(a){
 let movement=false,index=0;
 if(a.hp<=0)index=a.stateTime<.4?28:29;
 else if(a.parryFlash>0)index=25;
 else if(a.guarding)index=24;
 else if(a.state==='transition')index=18;
 else if(a.state==='stagger')index=27;
 else if(a.state==='jump-cue'){movement=true;index=0;}
 else if(a.state==='jump-air'){
  movement=true;index=a.stateTime<.1?7:a.jumpPlan?.pattern==='over'?a.vy<0?14:15:a.vy<0?8:9;
 }else if((a.attackKind==='fang'||a.attackKind==='lunge'&&a.state==='active')&&['windup','active'].includes(a.state)){movement=true;index=a.state==='windup'?6:9;}
 else if(a.attackKind==='beam'&&['windup','active'].includes(a.state)){movement=true;index=4;}
 else if(a.state==='recover'){
  if(a.attackKind==='jump'||a.attackKind==='fang'){movement=true;index=17;}
  else index=a.attackKind==='claw'?11:a.attackKind==='howl'?14:a.attackKind==='beam'?17:21;
 }else if(a.state==='stalk')index=19;
 else if(a.state==='move'){movement=true;index=1+Math.floor(a.stride*4)%2;}
 else if(a.state==='windup')index={claw:6,howl:12,lunge:0,pack:22}[a.attackKind]??0;
 else if(a.state==='active'){
  if(a.attackKind==='claw'){
   const strike=Math.max(0,a.clawIndex-1);
   if(a.clawHigh)index=[7,9,10][strike];else if(strike<2){movement=true;index=strike===0?4:10;}else index=10;
  }else index=a.attackKind==='howl'?14:a.attackKind==='lunge'?5:23;
 }else if(a.action==='hurt'&&a.actionTime>0)index=26;
 else index=Math.floor(a.stateTime/.3)%2;
 return {sheet:movement?'nightfang-movement-expansion':'nightfang-boss-combat',index,
  frame:(movement?NIGHTFANG_MOVEMENT_FRAMES:NIGHTFANG_BASE_FRAMES)[index],scale:NIGHTFANG_SCALE};
}
export function nightfangSocket(a,name,pose=nightfangPose(a)){
 const f=pose.frame,p=f[name];return {x:a.x+(p.x-f.foot.x)*pose.scale*(a.commitDir||a.dir),y:a.y+(p.y-f.foot.y)*pose.scale};
}
