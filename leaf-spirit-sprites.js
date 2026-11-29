import { LEAF_TUNING } from './leaf-spirit.js';

// Rectangles follow inspected integer cell edges, not alpha bounds: extended
// shields never rescale the body. Anchors are the bottom of the hovering roots.
function atlas(width,height,columns,rows,anchors,scale){
  return Object.freeze({width,height,columns,rows,scale,frames:Object.freeze(anchors.map(([ax,ay],i)=>{
    const column=i%columns,row=Math.floor(i/columns),x=Math.floor(column*width/columns),y=Math.floor(row*height/rows);
    return Object.freeze({x,y,w:Math.floor((column+1)*width/columns)-x,h:Math.floor((row+1)*height/rows)-y,ax,ay,duration:.22});
  }))});
}
export const LEAF_ATLASES=Object.freeze({
  'leaf-spirit-base-clean':atlas(1448,1086,4,3,[[185,342],[190,324],[190,342],[205,330],[185,330],[190,340],[190,340],[190,340],[185,340],[190,340],[190,335],[190,330]],.31),
  'leaf-spirit-combat-clean':atlas(1402,1122,5,4,[[145,258],[140,260],[140,260],[145,258],[145,260],[145,248],[140,250],[140,240],[140,245],[145,245],[145,230],[140,230],[140,230],[145,230],[145,230],[145,220],[145,220],[145,220],[145,220],[145,220]],.445),
});
export const LEAF_ANIMATIONS=Object.freeze({
  idle:{frames:[0,1],duration:.3,loop:true},move:{frames:[2,3,4,5],duration:.22,loop:true},
  scoutWindup:{frames:[0,1],durations:[.22,.23]},binderWindup:{frames:[5,6],durations:[.22,.23]},
  shield:{frames:[11],duration:.85},counterWindup:{frames:[10],duration:.25},
  active:{duration:.2},recover:{duration:.85},hurt:{frames:[15,16],duration:.15},
  defeat:{frames:[17,18,19],durations:[.25,.25,Infinity]},
});
export function leafFrame(a){
  let sheet='leaf-spirit-combat-clean',index=0;
  if(a.hp<=0)index=a.stateTime<.25?17:a.stateTime<.5?18:19;
  else if(a.state==='hurt')index=a.stateTime<.15?15:16;
  else if(a.state==='shield')index=11;
  else if(a.state==='counter')index=10;
  else if(a.state==='windup')index=a.role==='scout'?(a.stateTime<.22?0:1):a.role==='binder'?(a.stateTime<.22?5:6):10;
  // Do not use the baked volley, remote vines, or detached counter crescent.
  else if(['active','recover'].includes(a.state))index=a.role==='scout'?4:a.role==='binder'?5:14;
  else{sheet='leaf-spirit-base-clean';index=a.state==='move'?2+Math.floor(a.animationTime/.22)%4:Math.floor(a.animationTime/.3)%2;}
  const atlas=LEAF_ATLASES[sheet];return {sheet,index,frame:atlas.frames[index],scale:atlas.scale};
}
export function drawLeaf(c,assets,a){
  const f=leafFrame(a),image=assets[f.sheet],r=f.frame;
  c.save();c.translate(a.x,a.y);c.scale(a.dir,1);
  if(image)c.drawImage(image,r.x,r.y,r.w,r.h,-r.ax*f.scale,-r.ay*f.scale,r.w*f.scale,r.h*f.scale);
  else{c.fillStyle='#8cba6d';c.beginPath();c.ellipse(0,-40,24,42,0,0,Math.PI*2);c.fill();}
  c.restore();
  if(a.hp<=0)return;
  c.save();c.textAlign='center';c.font='bold 11px sans-serif';c.fillStyle=a.role==='guard'?'#efce8a':a.role==='binder'?'#a8eab7':'#d1f88a';
  c.fillText(a.role.toUpperCase(),a.x,a.y-LEAF_TUNING.height-10);
  if(a.state==='windup'||a.state==='counter')c.fillText(a.state==='counter'?'COUNTER!':a.role==='binder'?'ROOTS!':a.role==='guard'?'SHIELD!':'VOLLEY!',a.x,a.y-LEAF_TUNING.height-25);
  c.restore();
}
