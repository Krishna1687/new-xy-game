import {NIGHTFANG_SCALE,NIGHTFANG_BASE_FRAMES,NIGHTFANG_MOVEMENT_FRAMES,nightfangPose,nightfangSocket} from './nightfang-geometry.js';
import {HUNT_TUNING as T,HUNT_WIDTH} from './nightfang.js';
function atlas(width,height,columns,rows,anchors,scale){
  return {width,height,columns,rows,scale,frames:anchors.map(([ax,ay],i)=>{
    const x=Math.floor(i%columns*width/columns),y=Math.floor(Math.floor(i/columns)*height/rows);
    return {x,y,w:Math.floor((i%columns+1)*width/columns)-x,h:Math.floor((Math.floor(i/columns)+1)*height/rows)-y,
      foot:{x:ax,y:ay},mouth:{x:ax+40,y:ay-130},eyes:{x:ax+28,y:ay-145},claw:{x:ax+48,y:ay-70},duration:.16};
  })};
}
export const NIGHTFANG_ATLASES={
  'nightfang-boss-combat':{width:1374,height:1145,columns:6,rows:5,scale:NIGHTFANG_SCALE,frames:NIGHTFANG_BASE_FRAMES},
  'nightfang-wolf-minions':atlas(1402,1122,5,4,[[150,255],[150,255],[150,255],[150,255],[150,255],
    [150,240],[155,240],[150,225],[150,240],[150,240],
    [150,225],[150,225],[150,225],[150,225],[150,225],
    [150,215],[150,215],[150,215],[150,215],[150,215]],.43),
  'nightfang-effects':atlas(1374,1145,6,5,Array.from({length:30},()=>[114,114]),1),
};
export const NIGHTFANG_ANIMATIONS={idle:[0,1],run:[2,3],leap:[4,5],claw:[6,7,8,9,10,11],howl:[12,13,14],charged:[15,16,17],nightfall:[18,19,20,21],pack:[22,23],reactions:[24,25,26,27,28,29]};
export const NIGHTFANG_MOVEMENT_ANIMATIONS={
  takeoff:{frames:[0,7],durations:[T.leapCue,.1]},flight:{frames:[8,9,14,15],selection:'pattern and vertical velocity'},
  landing:{frames:[17],duration:T.leapRecovery},fang:{frames:[6,9,17],durations:[T.fangWindup,T.fangDuration,T.recovery]},
  lowClaws:{movementFrames:[4,10],finalBaseFrame:10,contactDuration:T.clawWindow},
  trails:{source:'runtime pose snapshots; baked ghost row excluded',life:T.trailLife,maximum:T.trailMax},
};
// Crouching and airborne heads are lower than standing heads. These measured
// source-space anchors prevent floating eyes during the darkness sequence.
for(const f of NIGHTFANG_ATLASES['nightfang-wolf-minions'].frames){
  f.body={x:f.foot.x,y:f.foot.y-70};f.mouth={x:f.foot.x+90,y:f.foot.y-95};f.eyes={x:f.foot.x+72,y:f.foot.y-105};f.claw={x:f.foot.x+55,y:f.foot.y-10};
}
NIGHTFANG_ATLASES['nightfang-movement-expansion']={width:1536,height:1024,columns:6,rows:4,scale:NIGHTFANG_SCALE,frames:NIGHTFANG_MOVEMENT_FRAMES};
export function nightfangFrame(a){
  if(a.kind==='hunt-wolf')return a.hp<=0?(a.stateTime<.35?18:19):a.state==='hurt'?16:a.state==='wolf-windup'?10:a.state==='pounce'?12+Math.min(2,Math.floor(a.stateTime/.16)):a.state==='recover'?15:a.state==='move'?5+Math.floor(a.stride*4)%5:Math.floor(a.stateTime/.3)%2;
  return nightfangPose(a).index;
}

function sprite(c,assets,name,index,x,y,scale=1,dir=1,anchor='foot'){
  const a=NIGHTFANG_ATLASES[name],f=a.frames[index],image=assets[name];if(!image)return false;
  const point=f[anchor];c.save();c.translate(x,y);c.scale(dir*scale,scale);c.drawImage(image,f.x,f.y,f.w,f.h,-point.x,-point.y,f.w,f.h);c.restore();return true;
}
export function drawNightfang(c,game,a){
  const wolf=a.kind==='hunt-wolf',pose=wolf?null:nightfangPose(a),name=wolf?'nightfang-wolf-minions':pose.sheet,atlas=NIGHTFANG_ATLASES[name],index=wolf?nightfangFrame(a):pose.index;
  const hidden=!wolf&&game.hunt.darkness>0&&['stalk','windup','active'].includes(a.state)&&['nightfall','lunge'].includes(a.attackKind);
  c.save();if(hidden)c.globalAlpha=.13;
  if(!sprite(c,game.assets,name,index,a.x,a.y,atlas.scale,a.dir)){c.fillStyle='#b2bacf';c.fillRect(a.x-25,a.y-(wolf?55:T.height),50,wolf?55:T.height);}
  c.restore();
  if(a.hp<=0)return;
  if(hidden){
    const f=atlas.frames[index];
    for(const [anchor,effect] of [['eyes',18],['claw',20],['offhand',20]]){
      const point=f[anchor],x=a.x+(point.x-f.foot.x)*atlas.scale*a.dir,y=a.y+(point.y-f.foot.y)*atlas.scale;
      if(name==='nightfang-boss-combat'&&index===19&&anchor!=='eyes'){
        // Reveal the already-painted claw light in this pose, rather than
        // layering a second different glow over its baked effect.
        c.save();c.beginPath();c.arc(x,y,17,0,Math.PI*2);c.clip();sprite(c,game.assets,name,index,a.x,a.y,atlas.scale,a.dir);c.restore();
      }else sprite(c,game.assets,'nightfang-effects',effect,x,y,.35,a.dir);
    }
  }
  c.save();c.textAlign='center';c.font='bold 12px Arial';c.fillStyle='#dfdcff';
  if(a.state==='windup'||a.state==='wolf-windup'||a.state==='transition'||a.state==='jump-cue'){
    const label=wolf?'POUNCE!':a.state==='transition'?'MOON RISES':a.state==='jump-cue'?'LEAP '+(a.commitDir>0?'→':'←'):({fang:'FANG STRIKE!',claw:'CLAWS!',howl:'SONIC HOWL!',beam:'CHARGED HOWL →',lunge:a.commitDir>0?'AMBUSH →':'← AMBUSH',pack:'PACK CALL!'})[a.attackKind];
    c.fillText(label,a.x,a.y-(wolf?95:T.height+30));
  }
  if(!wolf&&a.state==='windup'&&a.attackKind==='beam'){
    const mouth=nightfangSocket(a,'mouth');
    c.strokeStyle='#b3c9ff';c.setLineDash([12,10]);c.lineWidth=2;c.beginPath();c.moveTo(mouth.x,mouth.y);c.lineTo(mouth.x+a.commitDir*T.beamLength,mouth.y);c.stroke();
    sprite(c,game.assets,'nightfang-effects',7,a.x+a.commitDir*45,a.y-94,.35,a.commitDir);
  }
  c.restore();
}
export function drawHuntAttack(c,assets,a){
  if(a.kind==='nightfang-sonic'){
    const r=a.radius||T.howlStartRadius;c.save();c.translate(a.x,a.y);c.rotate(Math.atan2(a.vy,a.vx));
    c.strokeStyle='#a6dfff';c.lineWidth=2;c.globalAlpha=.3;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
    c.globalAlpha=.85;c.shadowColor='#7b92ff';c.shadowBlur=10;
    for(const fraction of [.55,.78,1]){c.strokeStyle=fraction===1?'#ddf5ff':'#969aff';c.lineWidth=fraction===1?4:2;c.beginPath();c.arc(0,0,r*fraction,-1.45,1.45);c.stroke();}
    c.globalAlpha=.45;c.lineWidth=2;for(let i=-1;i<=1;i++){c.beginPath();c.moveTo(-r*1.7,i*r*.4);c.quadraticCurveTo(-r*.7,i*r*.5,-r*.2,i*r*.35);c.stroke();}
    c.restore();return true;
  }
  if(a.type==='nightfang-beam'){
    if(a.cancelled||a.life<=0)return true;
    const image=assets['nightfang-effects'],f=NIGHTFANG_ATLASES['nightfang-effects'].frames[9];
    c.save();c.translate(a.x,a.y);c.scale(a.dir,1);
    // The central beam core matches the resolver's 54-unit beam height. Start
    // and tip are visual endcaps; there is one shared activation hit volume.
    if(image)c.drawImage(image,f.x+8,f.y+75,f.w-16,80,0,-27,a.length,54);
    else{c.fillStyle='#baadff';c.fillRect(0,-27,a.length,54);}
    c.restore();sprite(c,assets,'nightfang-effects',8,a.x,a.y,.45,a.dir);sprite(c,assets,'nightfang-effects',10,a.x+a.dir*a.length,a.y,.45,a.dir);return true;
  }
  if(a.type==='nightfang-summon'){sprite(c,assets,'nightfang-effects',25,a.x,a.y,.8,1);return true;}
  return false;
}
export function drawHuntWorld(c,game){
  const dark=game.hunt.darkness>0;
  c.save();c.fillStyle=dark?'rgba(5,8,29,.66)':'rgba(10,15,48,.35)';c.fillRect(0,0,HUNT_WIDTH,1300);
  c.strokeStyle=dark?'#bad7e6':'#8ea6ba';c.lineWidth=3;
  for(const p of game.platforms){c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x+p.w,p.y);c.stroke();}
  c.fillStyle='#e4e6ff';c.textAlign='center';c.font='bold 18px Arial';c.fillText('MOONLIT HUNT',420,700);
  c.font='12px Arial';c.fillText(game.hunt.practice?'ISOLATED PRACTICE · NO SAVE CHANGES':'ENTRANCE CHECKPOINT · ← WHISPERING CANOPY',420,730);
  c.strokeStyle=game.hunt.exitActive?'#c1ffcb':'#737995';c.lineWidth=5;c.beginPath();c.ellipse(3370,805,45,95,0,0,Math.PI*2);c.stroke();
  c.fillText(game.hunt.exitActive?'HUNT COMPLETE · EXIT →':'DEFEAT NIGHTFANG AND HIS SUMMONED PACK',3150,670);c.restore();
  for(const trail of game.hunt.trails||[])if(!dark){c.save();c.globalAlpha=.2*trail.life/trail.max;c.shadowColor='#878bff';c.shadowBlur=12;sprite(c,game.assets,trail.sheet,trail.index,trail.x,trail.y,NIGHTFANG_SCALE,trail.dir);c.restore();}
  for(const p of game.hunt.debris||[]){c.save();c.globalAlpha=Math.min(1,p.life*2);c.fillStyle=p.kind==='stone'?'#9dabbc':p.kind==='leaf'?'#82a8b1':'#c4ccd6';c.beginPath();c.ellipse(p.x,p.y,p.kind==='dust'?7:3,p.kind==='leaf'?1.5:3,0,0,Math.PI*2);c.fill();c.restore();}
  for(const a of game.spiders)if(a.kind==='nightfang'&&a.state==='jump-air'&&a.jumpPlan){c.save();c.strokeStyle='#b8c8ee';c.setLineDash([6,6]);c.beginPath();c.ellipse(a.jumpPlan.x,a.jumpPlan.y,55,9,0,0,Math.PI*2);c.stroke();c.restore();}
}
