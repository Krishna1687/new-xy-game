import { CANOPY_ATLASES } from './canopy-atlas.js';
import { TITAN_HEIGHT, TITAN_TUNING as T } from './titan.js';
import { CANOPY_FLOOR } from './canopy.js';
export { CANOPY_ATLASES } from './canopy-atlas.js';
export const TITAN_SCALES=Object.freeze({base:2.4,boss:2.16});
export const TITAN_ANIMATIONS=Object.freeze({idle:[0,1,2,3],whip:[4,5,6,7],pod:[8,9,10,11],vines:[12,13,14,15],charged:[16,17,18,19],reactions:[20,21,22,23],
  bullet:[0,1,2,3,4],tornado:[5,6,7,8,9],transition:[10,11,12,13,14],roots:[15,16,17,18,19]});
export function titanFrame(a){
  let sheet='vine-creature-combat',index=0;
  if(a.state==='defeated')index=a.stateTime<.4?22:23;
  else if(a.state==='transition'){sheet='vine-titan-boss-attacks';index=10+Math.min(4,Math.floor(a.stateTime/T.transition*5));}
  else if(a.state==='stagger'){sheet='vine-titan-boss-attacks';index=17+Math.min(1,Math.floor(a.stateTime/.3));}
  else if(a.rootsExposed){sheet='vine-titan-boss-attacks';index=15+Math.min(1,Math.floor(a.stateTime/.3));}
  else if(a.state==='hurt')index=21;
  else if(['idle','move'].includes(a.state))index=a.state==='move'?2+Math.floor(a.stride*4)%2:Math.floor(a.stateTime/.3)%2;
  else if(a.attackKind==='bullet'){sheet='vine-titan-boss-attacks';index=a.state==='windup'?Math.min(2,Math.floor(a.stateTime/.25)):a.state==='active'?2+Math.floor(a.stateTime/.15)%2:4;}
  else if(a.attackKind==='tornado'){sheet='vine-titan-boss-attacks';index=a.state==='windup'?5+Math.min(2,Math.floor(a.stateTime/.4)):a.state==='active'?8:9;}
  else{
    const base=a.attackKind==='whip'?4:a.attackKind==='pod'?8:a.attackKind==='vines'?12:16;
    // Release uses follow-through bodies so detached baked pods and the baked
    // local eruption do not duplicate simulation projectiles/ground volumes.
    index=a.state==='windup'?base+(a.stateTime<.35?0:1):a.state==='active'?(a.attackKind==='whip'?6:base+3):base+3;
  }
  return {sheet,index,frame:CANOPY_ATLASES[sheet].frames[index],scale:sheet==='vine-creature-combat'?TITAN_SCALES.base:TITAN_SCALES.boss};
}
function sprite(c,image,f,x,y,scale,dir=1,anchorX=f.anchorX,anchorY=f.anchorY){
  c.save();c.translate(x,y);c.scale(dir*scale,scale);c.drawImage(image,f.x,f.y,f.w,f.h,-anchorX,-anchorY,f.w,f.h);c.restore();
}
export function drawTitan(c,assets,a){
  const pose=titanFrame(a),image=assets[pose.sheet];c.save();
  if(a.hp<=0)c.globalAlpha=Math.max(.2,1-a.stateTime*.2);
  if(image)sprite(c,image,pose.frame,a.x,a.y,pose.scale,a.dir);
  else{
    c.strokeStyle='#497d39';c.lineWidth=70;c.beginPath();c.moveTo(a.x,a.y);c.bezierCurveTo(a.x-95,a.y-200,a.x+80,a.y-350,a.x,a.y-TITAN_HEIGHT+20);c.stroke();
    c.fillStyle='#3ed7bf';c.beginPath();c.arc(a.x-25,a.y-450,15,0,Math.PI*2);c.fill();
  }
  if(a.phase===2&&a.hp>0){c.strokeStyle='#69edb2';c.lineWidth=4;c.beginPath();c.moveTo(a.x-30,a.y-440);c.lineTo(a.x+20,a.y-300);c.lineTo(a.x-30,a.y-175);c.stroke();}
  if(a.hp>0){
    c.textAlign='center';c.font='700 16px Arial';c.fillStyle='#e2ffd0';c.fillText('VINE TITAN · PHASE '+a.phase,a.x,a.y-TITAN_HEIGHT-30);
    if(a.state==='windup'){c.fillStyle='#ffe29c';c.font='700 14px Arial';c.fillText(a.attackKind.toUpperCase()+' · PREPARING',a.x,a.y-TITAN_HEIGHT-5);}
    if(a.rootsExposed){
      for(const sign of [-1,1]){c.strokeStyle='#c4ff8e';c.lineWidth=4;c.beginPath();c.ellipse(a.x+sign*105,a.y-45,66,40,0,0,Math.PI*2);c.stroke();}
      c.fillStyle='#edffb2';c.font='700 15px Arial';c.fillText('ROOTS EXPOSED · ×1.5',a.x,a.y+32);
    }
    if(a.attackKind==='whip'&&['windup','active'].includes(a.state)){
      c.strokeStyle=a.state==='active'?'#c9e97a':'#b9d57688';c.lineWidth=a.state==='active'?14:3;c.setLineDash(a.state==='active'?[]:[9,12]);
      c.beginPath();c.moveTo(a.x+a.commitDir*90,a.y-350);c.quadraticCurveTo(a.x+a.commitDir*360,a.y-300,a.x+a.commitDir*290,a.y-90);c.stroke();
    }
  }c.restore();
}
export function drawTitanProjectile(c,assets,a){
  if(!['titan-seed','titan-pod'].includes(a.kind))return false;
  const seed=a.kind==='titan-seed',sheet=seed?'vine-titan-signature-effects':'vine-creature-effects';
  const i=seed?Math.floor((a.max-a.life)*12)%3:(a.charged?3:0)+Math.floor((a.rotation||0)*2)%3;
  const f=CANOPY_ATLASES[sheet].frames[i],image=assets[sheet];
  if(image){const bounds=f.bounds;const ax=(bounds[0]+bounds[2])/2,ay=(bounds[1]+bounds[3])/2;
    c.save();c.translate(a.x,a.y);if(seed)c.rotate(Math.atan2(a.vy,a.vx));sprite(c,image,f,0,0,seed?.32:a.charged?.31:.30,seed?1:a.dir,ax,ay);c.restore();
  }else{c.fillStyle='#c9ff85';c.beginPath();c.arc(a.x,a.y,a.radius,0,Math.PI*2);c.fill();}return true;
}
export function drawTitanEffect(c,assets,fx){
  if(fx.type!=='titan-effect')return false;
  // Bullet poses already contain a palm flash; it is not rendered twice.
  if(fx.effect==='muzzle')return true;
  const sheet=fx.effect==='explosion'?'vine-creature-effects':'vine-titan-signature-effects';
  const i=fx.effect==='explosion'?6+Math.min(5,Math.floor((1-fx.life/fx.max)*6)):fx.effect==='seed-impact'?4+Math.min(1,Math.floor((1-fx.life/fx.max)*2)):22+Math.min(1,Math.floor((1-fx.life/fx.max)*2));
  const f=CANOPY_ATLASES[sheet].frames[i],image=assets[sheet];
  if(image){c.save();c.globalAlpha=Math.min(1,fx.life*4);sprite(c,image,f,fx.x,fx.y,fx.charged?1.2:.8,1,128,128);c.restore();}return true;
}
export function drawTitanHazards(c,game){
  for(const h of game.titanHazards){
    c.save();
    if(h.type==='vine'){
      const warning=h.age<T.vineWarning;
      const image=game.assets['vine-creature-effects'];
      if(warning){
        if(image)sprite(c,image,CANOPY_ATLASES['vine-creature-effects'].frames[12],h.x,h.y,.85,1,128,190);
        else{c.strokeStyle='#d4f28a';c.lineWidth=3;c.setLineDash([7,5]);c.beginPath();c.ellipse(h.x,h.y-3,65,12,0,0,Math.PI*2);c.stroke();}
        c.textAlign='center';c.font='700 13px Arial';c.fillStyle='#efffb1';c.fillText('VINES!',h.x,h.y-30);
      }else if(!h.volume.cancelled){
        const elapsed=h.age-T.vineWarning,index=elapsed<T.vineActive?13+Math.min(2,Math.floor(elapsed/T.vineActive*3)):16+Math.min(1,Math.floor((elapsed-T.vineActive)/.2));
        const f=CANOPY_ATLASES['vine-creature-effects'].frames[index];
        if(image)sprite(c,image,f,h.x,h.y,.85,1,128,190);else{c.fillStyle='#8bbd4a';c.fillRect(h.x-35,h.y-120,70,120);}
      }
    }else{
      if(h.phase==='formation'){c.strokeStyle='#e4fbb0';c.lineWidth=3;c.setLineDash([10,7]);c.beginPath();c.ellipse(h.x,h.y-3,110,18,0,0,Math.PI*2);c.stroke();c.fillStyle='#ebffb7';c.textAlign='center';c.font='700 14px Arial';c.fillText('LEAF STORM · MOVE!',h.x,h.y-40);}
      const i=h.phase==='formation'?6+Math.min(5,Math.floor(h.phaseTime/T.tornadoFormation*6)):h.phase==='active'?12+Math.floor(h.phaseTime/.12)%6:18+Math.min(3,Math.floor(h.phaseTime/T.tornadoDissipate*4));
      const f=CANOPY_ATLASES['vine-titan-signature-effects'].frames[i],image=game.assets['vine-titan-signature-effects'];
      if(image)sprite(c,image,f,h.x,h.y,1.6,h.dir,128,217);else{c.strokeStyle='#a7f3a4';c.lineWidth=15;c.beginPath();c.moveTo(h.x-50,h.y);c.lineTo(h.x+60,h.y-340);c.stroke();}
    }c.restore();
  }
}
// Collision surfaces refer to the painted grass/deck, not the top of crystals,
// hanging roots, bridge posts, or the rectangular image bounds.
const surfaces=[[82,170,228],[55,168,253],[29,153,302],[20,129,322],[27,109,312],[44,170,266],null,null,null,[22,133,320],null,[28,173,303]];
export const terrainFrames=Object.freeze(CANOPY_ATLASES['whispering-canopy-terrain'].frames.map((f,i)=>{
  const [l,t,r,b]=f.bounds,s=surfaces[i];return Object.freeze({x:f.x+l,y:f.y+t,w:r-l+1,h:b-t+1,
    surfaceLeft:s?s[0]-l:0,surfaceTop:s?s[1]-t:0,surfaceWidth:s?s[2]:r-l+1});
}));
export function drawCanopyPlatform(c,image,p){
  if(!image){c.fillStyle='#587c3b';c.fillRect(p.x,p.y,p.w,35);return;}
  const f=terrainFrames[p.art],scale=p.w/f.surfaceWidth;
  c.drawImage(image,f.x,f.y,f.w,f.h,p.x-f.surfaceLeft*scale,p.y-f.surfaceTop*scale,f.w*scale,f.h*scale);
}
export function drawCanopyScenery(c,game){
  const image=game.assets['whispering-canopy-terrain'];
  if(image)for(const [index,x,w] of [[6,1650,420],[7,2750,450],[8,3650,180],[10,900,200],[11,320,190],[11,4050,190]]){
    const f=terrainFrames[index],scale=w/f.w;c.drawImage(image,f.x,f.y,f.w,f.h,x-w/2,CANOPY_FLOOR-f.h*scale,w,f.h*scale);
  }
  c.save();c.textAlign='center';c.font='700 18px Arial';c.fillStyle='#e5ffd2';
  c.fillText(game.encounter==='titan-practice'?'VINE TITAN · ISOLATED PRACTICE':'WHISPERING CANOPY',430,690);
  c.font='13px Arial';c.fillText(game.encounter==='titan-practice'?'NO CAMPAIGN PROGRESS OR REWARDS':'ENTRANCE CHECKPOINT · ← STONE GOLEM SANCTUARY',430,720);
  if(['canopy','canopy-practice'].includes(game.encounter)){
    c.fillText('HOLLOW-TREE PASSAGE · OPEN BELOW',2750,570);c.fillText('ROOT GLADE CHECKPOINT',4050,795);
    const active=game.canopy?.exitActive;c.strokeStyle=active?'#b6ffaf':'#697e67';c.lineWidth=8;c.beginPath();c.ellipse(6750,790,60,110,0,0,Math.PI*2);c.stroke();
    c.fillStyle=active?'#dbffc9':'#bfd0b0';c.fillText(active?'FOREST EXIT · ENTER →':'EXIT DORMANT · CLEAR ALL FOREST ENEMIES',6600,640);
  }c.restore();
}
