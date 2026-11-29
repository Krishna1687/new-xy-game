// Original base sheet was not supplied. Combat poses provide explicit visible
// idle/walk/reaction fallbacks; there is no fabricated twelve-pose source asset.
const feet=[220,219,218,218,207,207,210,207,195,195,194,194,192,192,192,192,184,190,185,189,181,181,183,181];
const anchors=[132,127,110,111,133,130,119,126,128,109,105,113,132,131,116,115,132,124,105,118,135,112,125,113];
const scales=[1.46,1.46,1.46,1.46,1.36,1.36,1.36,1.36,1.38,1.38,1.38,1.38,1.30,1.30,1.30,1.30,1.32,1.32,1.32,1.32,1.44,1.44,1.44,1.44];
export const golemFrames=Object.freeze(feet.map((foot,i)=>Object.freeze({x:i%4*256,y:Math.floor(i/4)*256,
  w:i===2?190:i===21?190:256,h:256,anchorX:anchors[i],anchorY:foot,scale:scales[i],duration:.14})));
export const golemAtlas=Object.freeze({image:'stone-golem-boss-combat',width:1024,height:1536,facing:1,frames:golemFrames,
  sequences:{throw:[0,1,2,3],slam:[4,5,6,7],combo:[8,9,10,11],transition:[12,13,14,15],double:[16,17,18,19],phaseThrow:[20,21,22,23]}});
export const golemEffects=Object.freeze(Array.from({length:24},(_,i)=>Object.freeze({x:i%4*256,y:Math.floor(i/4)*256,w:256,h:256,
  anchorX:128,anchorY:i<8?165:i<16?184:92,duration:.13})));
export function golemFrame(a){
  if(a.state==='transition')return 12+Math.min(3,Math.floor(a.stateTime/1.15*4));
  if(a.state==='defeated')return 22;
  if(a.state==='hurt')return a.phase===2?23:12;
  if(a.state==='idle'||a.state==='move')return a.phase===2?15:12;
  const type=a.attackKind;
  if(type==='throw')return a.phase===2?(a.state==='windup'?20:a.state==='active'?21:22):(a.state==='windup'?(a.stateTime<.3?0:1):a.state==='active'?2:3);
  if(type==='combo')return a.state==='windup'?8:a.state==='between'?10:a.state==='active'?(a.strikeIndex===1?9:11):12;
  if(type==='double')return a.state==='windup'?16:a.state==='between'?18:a.state==='active'?(a.strikeIndex===1?17:19):22;
  return a.state==='windup'?(a.stateTime<.3?4:5):a.state==='active'?6:a.phase===2?22:7;
}
function sprite(c,image,f,x,y,scale=1,dir=1){c.save();c.translate(x,y);c.scale(dir*scale,scale);c.drawImage(image,f.x,f.y,f.w,f.h,-f.anchorX,-f.anchorY,f.w,f.h);c.restore();}
export function drawGolem(c,image,a){
  c.save();
  if(a.hp<=0){c.globalAlpha=Math.max(.25,1-a.stateTime*.2);}
  const f=golemFrames[golemFrame(a)];
  if(image){
    // Phase-two cracks are retained on every pose, including phase-one reused
    // combo/slam bodies, through an additional anchored golden core cue below.
    if(a.state==='defeated'){c.translate(a.x,a.y);c.scale(1,.25);sprite(c,image,f,0,0,f.scale,a.dir);}
    else sprite(c,image,f,a.x,a.y+(a.state==='move'?Math.sin(a.stride*8)*2:0),f.scale,a.dir);
  }else{
    // Loading/failure fallback is deliberately visible and never an opaque tile.
    c.fillStyle='#747566';c.fillRect(a.x-48,a.y-170,96,125);c.fillRect(a.x-55,a.y-50,35,50);c.fillRect(a.x+20,a.y-50,35,50);
    c.fillStyle='#839151';c.fillRect(a.x-65,a.y-155,40,25);c.fillStyle='#e9ca66';c.fillRect(a.x-22,a.y-160,8,5);
  }
  if(a.phase===2&&a.hp>0){c.strokeStyle='#ffc447';c.lineWidth=a.coreExposed?5:2;c.beginPath();c.moveTo(a.x-20,a.y-130);c.lineTo(a.x,a.y-105);c.lineTo(a.x-9,a.y-82);c.stroke();
    c.fillStyle=a.coreExposed?'#fff0ad':'#ffb333';c.beginPath();c.arc(a.x,a.y-105,a.coreExposed?12:6,0,Math.PI*2);c.fill();}
  if(a.hp>0){
    c.font='700 12px Arial';c.textAlign='center';c.fillStyle=a.coreExposed?'#fff1a9':'#e4d9b8';
    c.fillText(a.coreExposed?'CORE EXPOSED · DAMAGE ×1.5':a.state==='windup'||a.state==='between'?(a.attackKind+' · WIND-UP').toUpperCase():'STONE GOLEM · PHASE '+a.phase,a.x,a.y-245);
    if(a.state==='windup'||a.state==='between'){c.strokeStyle='#ffcc70';c.lineWidth=3;c.beginPath();c.arc(a.x+a.dir*80,a.y-12,35+Math.sin(a.stateTime*16)*5,Math.PI,0);c.stroke();}
  }
  c.restore();
}
export function drawGolemProjectile(c,image,a){
  if(!['golem-rock','golem-wave'].includes(a.kind))return false;
  const i=a.kind==='golem-rock'?(a.cracked?4:0)+Math.floor((a.rotation||0)*2)%4:8+Math.floor((a.max-a.life)*12)%4;
  if(image)sprite(c,image,golemEffects[i],a.x,a.kind==='golem-wave'?a.y+17:a.y,a.kind==='golem-rock'?.38:.6,a.dir);
  else {c.fillStyle=a.cracked||a.kind==='golem-wave'?'#ffcb5b':'#8b8e78';c.beginPath();c.ellipse(a.x,a.y,a.radius,a.radius,0,0,Math.PI*2);c.fill();}return true;
}
export function drawGolemEffect(c,image,fx){
  if(fx.type!=='golem-effect')return false;
  const base=fx.effect==='slam'?12:fx.effect==='core'?16:20,i=base+Math.min(3,Math.floor((1-fx.life/fx.max)*4));
  if(image){c.save();c.globalAlpha=Math.min(1,fx.life*4);sprite(c,image,golemEffects[i],fx.x,fx.y,fx.effect==='slam'?1:.8);c.restore();}return true;
}
