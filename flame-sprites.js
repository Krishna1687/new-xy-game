// Uploaded 1402×1122 RGBA source: 5 columns × 4 rows, natural facing right.
// Each frame is registered to the body/feet, independent of flame reach.
export const flameAtlas=Object.freeze({width:1402,height:1122,columns:5,rows:4,naturalFacing:1,sourceSha256:'502798083d0d471527623a2aaf86f71bd2a803bcd048573c9d6e3e43e2f76b48',scale:.66,transparentPixels:1207169});
const bounds=[[89,77,211,243],[352,72,487,243],[620,86,763,245],[881,86,1028,239],[1160,85,1310,243],
  [82,364,220,506],[354,347,499,505],[602,346,791,504],[881,348,1069,506],[1168,342,1305,507],
  [83,610,220,769],[355,610,483,769],[601,610,792,769],[884,612,1056,769],[1171,613,1307,770],
  [85,866,219,1031],[319,884,516,1012],[619,878,758,1029],[881,882,1041,1019],[1161,898,1306,1029]];
const anchorsX=[160,440,720,1000,1280,160,440,720,1000,1280,160,440,720,1000,1280,160,460,720,1000,1280];
const feet=[243,243,245,239,243,506,505,504,506,507,769,769,769,769,770,1031,1012,1029,1019,1029];
const names=['idle','move-a','move-b','move-c','move-d','spin-prep','spin-rotation','spin-active','spin-follow','spin-recover','volley-prep','volley-charge','volley-release-reference','volley-follow-reference','volley-recover','charge-prep','charge-lunge','charge-recover','hurt','defeat'];
export const flameFrames=bounds.map(([x,y,right,bottom],i)=>({name:names[i],x:x-6,y:y-6,w:right-x+13,h:bottom-y+13,ax:anchorsX[i]-(x-6),ay:feet[i]-(y-6),duration:.11}));
export function flameFrame(a) {
  if(a.hp<=0)return 19;if(a.state==='hurt')return 18;
  if(a.state==='spin-windup')return a.stateTime<.25?5:6;
  if(a.state==='spin')return a.stateTime<.23?7:8;
  if(a.state==='volley-windup')return a.stateTime<.2?10:11;
  // Release references 12/13 contain baked flying embers. Use the recovery
  // body while the three collision-bearing projectiles render separately.
  if(a.state==='volley')return 14;
  if(a.state==='charge-windup')return 15;if(a.state==='charge')return 16;
  if(a.state==='recover')return a.recovery===.85?17:9;
  return Math.abs(a.vx)>20?1+Math.floor(a.stride/.11)%4:0;
}
export function drawFlame(c,image,a) {
  const f=flameFrames[flameFrame(a)],s=flameAtlas.scale;
  c.save();c.translate(a.x,a.y);c.scale(a.dir,1);
  if(a.hp<=0)c.globalAlpha=Math.max(0,1-a.stateTime/2);
  if(image)c.drawImage(image,f.x,f.y,f.w,f.h,-f.ax*s,-f.ay*s,f.w*s,f.h*s);
  else {c.fillStyle='#ffa63d';c.beginPath();c.ellipse(0,-45,27,40,0,0,Math.PI*2);c.fill();}
  c.restore();if(a.hp<=0)return;
  c.save();c.textAlign='center';c.font='700 10px Arial';c.fillStyle='#ffd395';
  const windup=a.state.endsWith('-windup');
  c.fillText(windup?({spin:'FLAME SPIN · II',volley:'EMBER VOLLEY · I',charge:'FLAME CHARGE · II'}[a.state.split('-')[0]]):'HOSTILE FLAME SPRITE',a.x,a.y-136);
  c.fillStyle='#211821';c.fillRect(a.x-25,a.y-128,50,4);c.fillStyle='#ff9a45';c.fillRect(a.x-25,a.y-128,50*a.hp/a.maxHp,4);
  if(windup){c.strokeStyle='#ffcf83';c.lineWidth=2;c.beginPath();c.ellipse(a.x,a.y-42,a.state==='spin-windup'?100:46,43,0,0,Math.PI*2);c.stroke();
    if(a.state==='charge-windup'){c.beginPath();c.moveTo(a.x,a.y-20);c.lineTo(a.x+a.commitDir*180,a.y-20);c.stroke();}}
  c.restore();
}
export function drawEmber(c,a) {
  if(a.kind!=='ember-volley')return false;
  c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(a.vy,a.vx));c.fillStyle='#ff742c';c.shadowColor='#ff9c3d';c.shadowBlur=12;
  c.beginPath();c.ellipse(0,0,14,8,0,0,Math.PI*2);c.fill();c.fillStyle='#fff3a0';c.beginPath();c.ellipse(3,0,6,4,0,0,Math.PI*2);c.fill();c.restore();return true;
}
