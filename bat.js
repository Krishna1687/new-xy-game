import { CREATURE_TUNING, castCreatureProjectile } from './status-effects.js';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const batCommitted = actor => actor.hp > 0 && ['windup', 'dive', 'spit-windup'].includes(actor.state);
export function createBat(id, x, y) {
  return { id, kind: 'vampire-bat', faction: 'enemy', role: 'bat', x, y, previousX: x, previousY: y,
    homeX: x, homeY: y, vx: 0, vy: 0, hp: 38, maxHp: 38, dir: -1,
    body: { halfWidth: 32, height: 26, footInset: -22 },
    state: 'hover', stateTime: 0, animationTime: 0, cooldown: .8, poisonCooldown: 1.6, invincible: 0,
    guarding: false, grounded: false, stamina: 100, actionTime: 0,
  };
}
function enter(actor, state) { actor.state = state; actor.stateTime = 0; }
export function hurtBat(game, actor) {
  game.cancelActorAttacks(actor);
  enter(actor, actor.hp > 0 ? 'hurt' : 'defeated');
  actor.vx = 0; actor.vy = 0;
}
export function updateBat(game, actor, dt, canCommit = true) {
  if (actor.hp <= 0) return;
  actor.stateTime += dt; actor.animationTime += dt;
  actor.invincible = Math.max(0, actor.invincible - dt);
  actor.cooldown = Math.max(0, actor.cooldown - dt);
  actor.poisonCooldown = Math.max(0, actor.poisonCooldown - dt);
  const p = game.player, dx = p.x - actor.x;
  const nearby = Math.abs(dx) < 850 && Math.abs(p.y - actor.y) < 380 && Math.abs(p.x - actor.homeX) < 1000;
  if (!nearby && batCommitted(actor)) { game.cancelActorAttacks(actor); enter(actor, 'recover'); }
  if (actor.state === 'hurt') {
    actor.vx *= Math.exp(-dt * 12); actor.vy *= Math.exp(-dt * 12);
    if (actor.stateTime > .25) { enter(actor, 'recover'); actor.cooldown = .8; }
  } else if (actor.state === 'spit-windup') {
    actor.vx = 0; actor.vy = 0;
    if (actor.stateTime >= CREATURE_TUNING.poisonWindup) {
      castCreatureProjectile(game, actor, 'poison'); actor.poisonCooldown = CREATURE_TUNING.poisonCooldown;
      enter(actor, 'recover'); actor.cooldown = .8;
    }
  } else if (actor.state === 'windup') {
    actor.vx = 0; actor.vy = 0;
    if (actor.stateTime >= .6) {
      const tx = actor.targetX - actor.x, ty = actor.targetY - actor.y, length = Math.hypot(tx, ty) || 1;
      actor.vx = tx / length * 560; actor.vy = ty / length * 560;
      actor.dir = Math.sign(tx) || actor.dir;
      enter(actor, 'dive');
      game.attackVolumes.push({ type: 'bat-swoop', owner: 'enemy', source: actor, sourceId: actor.id, faction: 'enemy', encounterId: actor.encounterId,
        x: actor.x, y: actor.y, previousX: actor.x, previousY: actor.y, yOffset: 0, offset: 0,
        dir: actor.dir, radius: 27, damage: 12, strength: 1, life: .45, max: .45, follow: true });
    }
  } else if (actor.state === 'dive') {
    if (actor.stateTime >= .45) { game.cancelActorAttacks(actor); enter(actor, 'recover'); actor.cooldown = 1.35; }
  } else if (actor.state === 'recover') {
    actor.vx *= Math.exp(-dt * 7); actor.vy += (-105 - actor.vy) * (1 - Math.exp(-dt * 6));
    if (actor.stateTime > .65) enter(actor, 'hover');
  } else {
    actor.dir = Math.sign(dx) || actor.dir;
    const near = nearby;
    const targetX = near ? p.x + (actor.x < p.x ? -140 : 140) : actor.homeX + Math.sin(actor.animationTime * .9) * 90;
    const targetY = near ? p.y - 135 : actor.homeY + Math.sin(actor.animationTime * 2.3) * 20;
    actor.vx += (clamp((targetX - actor.x) * 2.5, -210, 210) - actor.vx) * (1 - Math.exp(-dt * 5));
    actor.vy += (clamp((targetY - actor.y) * 2.5, -180, 180) - actor.vy) * (1 - Math.exp(-dt * 5));
    actor.state = near ? 'approach' : 'hover';
    if (near && Math.abs(dx) < 550 && actor.poisonCooldown <= 0 && actor.cooldown <= 0 && canCommit) {
      actor.castX = p.x; actor.castY = p.y - 35; enter(actor, 'spit-windup');
    } else if (near && Math.hypot(dx, p.y - 55 - actor.y) < 280 && Math.abs(p.y - actor.y) < 210 && actor.cooldown <= 0 && canCommit) {
      actor.targetX = p.x; actor.targetY = p.y - 55; enter(actor, 'windup');
    }
  }
  actor.x = clamp(actor.x + actor.vx * dt, 65, game.world.width - 65);
  actor.y = clamp(actor.y + actor.vy * dt, 160, 840);
}
