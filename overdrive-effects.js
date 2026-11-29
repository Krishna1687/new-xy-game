import { CRIMSON_ATLAS } from './crimson-atlas.js';
export { CRIMSON_ATLAS } from './crimson-atlas.js';
function paint(c,image,i,x,y,w,h,dir=1,rotation=0){
  const f=CRIMSON_ATLAS.frames[i];c.save();c.translate(x,y);c.rotate(rotation);c.scale(dir,1);
  // Fixed destination dimensions per effect family, never fitted per frame.
  c.drawImage(image,f.x,f.y,f.w,f.h,-f.anchorX*w/f.w,-f.anchorY*h/f.h,w,h);c.restore();
}
export function drawOverdriveAttack(c,image,a){
  const family=a.odEffect||(a.kind==='scarlet-lance'?'lance':a.type==='overdrive-impact'?'impact':null);if(!family)return false;
  const progress=Math.max(0,Math.min(1,1-a.life/a.max));
  if(!image){c.save();c.strokeStyle='#ff4a68';c.lineWidth=5;c.beginPath();c.arc(a.x,a.y,a.radius||55,0,Math.PI*2);c.stroke();c.restore();return true;}
  if(family==='lance')paint(c,image,5+Math.floor(progress*35)%3,a.x,a.y,230,90,1,Math.atan2(a.vy,a.vx));
  else if(family==='chain'){
    if(a.phase!=='charging')paint(c,image,a.combo===2?4:a.combo===1?3:2,a.x,a.y,170,160,a.dir);
  }else if(family==='cyclone')paint(c,image,10+Math.min(4,Math.floor(progress*5)),a.x,a.y,640,300,a.dir);
  else if(family==='rift')paint(c,image,15+Math.min(4,Math.floor(progress*5)),a.x,a.y,500,450,a.dir);
  else paint(c,image,family==='final'?22+Math.min(2,Math.floor(progress*3)):20+Math.min(4,Math.floor(progress*5)),a.x,a.y,family==='final'?690:360,340,a.dir);
  return true;
}
export function drawFinalXWarning(c,g){
  const cast=g.finalXCast;if(!cast)return;
  const image=g.assets['crimson-overdrive-effects'];
  if(image){c.save();c.globalAlpha=.3+.4*cast.elapsed/cast.windup;paint(c,image,20,g.player.x+cast.dir*180,g.player.y-100,180,180,cast.dir);c.restore();}
}
