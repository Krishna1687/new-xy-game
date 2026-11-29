import test from 'node:test';
import assert from 'node:assert/strict';
import { ArenaGame } from '../game.js';
import { createFlame,updateFlame,hurtFlame } from '../flame-sprite.js';
import { resolveCombat } from '../combat.js';
import { registerEnemy } from '../encounters.js';
globalThis.window={devicePixelRatio:1,addEventListener(){},removeEventListener(){}};
globalThis.Image=class{set src(_) {}};globalThis.ResizeObserver=class{observe(){}disconnect(){}};
globalThis.requestAnimationFrame=()=>1;globalThis.cancelAnimationFrame=()=>{};
function fixture(run){const g=new ArenaGame({getContext:()=>({}),getBoundingClientRect:()=>({width:1440,height:780})});g.setSound(false);g.selectEncounter('spider');g.start();g.spiders=[];
 const a=createFlame('flame-test',1160,660);registerEnemy(g,a);g.spiders.push(a);a.cooldown=0;try{run(g,a);}finally{g.destroy();}}
function step(g,a,dt){a.previousX=a.x;a.previousY=a.y;updateFlame(g,a,dt);for(const v of g.attackVolumes)if(v.follow){v.x=a.x;v.y=a.y-v.yOffset;}resolveCombat(g);}
test('single hostile Flame Sprite spin telegraphs then hits once at power II and recovers',()=>fixture((g,a)=>{
 step(g,a,.01);assert.equal(a.state,'spin-windup');step(g,a,.4);assert.equal(g.player.hp,100);
 step(g,a,.06);assert.equal(a.state,'spin');assert.equal(g.attackVolumes[0].strength,2);assert.equal(g.player.hp,86);
 g.player.invincible=0;resolveCombat(g);assert.equal(g.player.hp,86);step(g,a,.36);assert.equal(a.state,'recover');assert.ok(a.spinCooldown>0);
}));
test('Ember Volley emits three owned real power-I projectiles after its harmless windup',()=>fixture((g,a)=>{
 a.x=1400;step(g,a,.01);assert.equal(a.state,'volley-windup');step(g,a,.46);assert.equal(g.projectiles.length,3);
 assert.ok(g.projectiles.every(p=>p.source===a&&p.strength===1&&p.damage===7));assert.equal(new Set(g.projectiles.map(p=>p.vy)).size,3);
 step(g,a,.17);assert.equal(g.projectiles.length,3,'recovery does not delete launched embers');
}));
test('Flame Charge locks direction, respects ledges and has recovery',()=>fixture((g,a)=>{
 a.x=1330;a.volleyCooldown=10;step(g,a,.01);assert.equal(a.state,'charge-windup');const dir=a.commitDir;
 g.player.x=1500;step(g,a,.61);assert.equal(a.state,'charge');assert.equal(a.dir,dir);assert.ok(a.vx*dir>0);
 step(g,a,.43);assert.equal(a.state,'recover');assert.equal(a.recovery,.85);
}));
test('Flame Sprite contacts preserve blocking, parrying, invulnerability and projectile clashes',()=>fixture((g,a)=>{
 const attack={owner:'enemy',source:a,dir:-1};const p=g.player;p.dir=1;p.guarding=true;p.guardTime=1;
 assert.equal(g.hit(p,14,-1,'flame-spin',attack).outcome,'blocked');p.invincible=0;p.guardTime=0;
 assert.equal(g.hit(p,14,-1,'flame-spin',attack).outcome,'parried');p.guarding=false;g.dash();
 assert.equal(g.hit(p,18,-1,'flame-charge',attack).outcome,'evaded');
 g.projectiles=[{...attack,kind:'ember-volley',x:1250,y:600,previousX:1250,previousY:600,radius:10,damage:7,strength:1,life:1,projectile:true},
 {owner:'player',x:1250,y:600,previousX:1250,previousY:600,radius:20,damage:13,strength:1,life:1,projectile:true}];
 resolveCombat(g);assert.equal(g.projectiles.length,0);assert.equal(g.clashCounts.cancel,1);
}));
test('death cancels Flame Sprite pending actions and launched attacks',()=>fixture((g,a)=>{
 a.x=1400;step(g,a,.01);step(g,a,.46);assert.equal(g.projectiles.length,3);a.hp=0;hurtFlame(g,a);
 assert.ok(g.projectiles.every(p=>p.cancelled));const count=g.projectiles.length;updateFlame(g,a,3);assert.equal(g.projectiles.length,count);assert.equal(a.state,'defeated');
}));

for(const transformed of [false,true])for(const type of ['spin','volley','charge'])test(`${type} damages ${transformed?'transformed':'normal'} X-Man through the actual fixed-step loop`,()=>fixture((g,a)=>{
 if(transformed){g.energy=100;g.transform();}
 a.x=type==='spin'?1160:type==='volley'?1400:1330;
 if(type==='charge')a.volleyCooldown=100;
 const seconds=type==='spin'?.85:type==='charge'?1.05:1.3;
 for(let i=0;i<Math.round(seconds*120);i++)g.update(1/120);
 assert.equal(g.player.hp,type==='spin'?86:type==='charge'?82:93);
 assert.equal(a.attacksUsed,1);assert.equal(g.player.overdrive,transformed);
}));

for(const transformed of [false,true])test(`${transformed?'Overdrive chain':'normal slash'} damages a real Flame Sprite with unchanged balance`,()=>fixture((g,a)=>{
 a.cooldown=100;if(transformed){g.energy=100;g.transform();}
 g.player.dir=1;g.attack('slash');for(let i=0;i<30;i++)g.update(1/120);
 assert.equal(a.hp,transformed?40.75:45);assert.ok(['hurt','recover','idle'].includes(a.state));
}));

