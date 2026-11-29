import { CREATURE_TUNING, castCreatureProjectile } from './status-effects.js';
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const isCommitted = actor => actor.hp > 0 && ['bite-windup', 'bite', 'leap-windup', 'leap', 'web-windup'].includes(actor.state);

export function createSpider(id, role, x, y = 660) {
  return {
    id, kind: 'ember-spider', faction: 'enemy', role, x, y, homeX: x, homeY: y, previousX: x, previousY: y,
    vx: 0, vy: 0, hp: 55, maxHp: 55, dir: -1, grounded: true,
    body: { halfWidth: 36, height: 85, footInset: 4 },
    state: 'idle', stateTime: 0, action: 'idle', actionTime: 0, stride: 0,
    invincible: 0, guarding: false, guardTime: 0, guardCooldown: 0, guardBroken: 0,
    stamina: 100, staminaDelay: 0, evadeTime: 0, evadeCooldown: 0, parryFlash: 0,
    drop: 0, jumps: 0, dashTime: 0, jumpHeld: false, cooldown: .7, webCooldown: 1.6,
    flankSide: x < 1100 ? 1 : -1, flanked: false, attackEmitted: false,
  };
}

function enter(actor, state) {
  actor.state = state;
  actor.stateTime = 0;
  actor.attackEmitted = false;
}

function emitBite(game, actor, heavy = false) {
  actor.attackEmitted = true;
  game.attackVolumes.push({
    type: 'spider-bite', owner: 'enemy', sourceId: actor.id, source: actor, faction: 'enemy', encounterId: actor.encounterId,
    x: actor.x + actor.dir * 36, y: actor.y - 30, yOffset: 30,
    radius: 32, dir: actor.dir, strength: heavy ? 2 : 1, damage: heavy ? 14 : 10,
    life: .18, max: .18, follow: true, offset: 36, hit: false,
  });
}

function support(platforms, actor) {
  return platforms.find(platform => Math.abs(actor.y - platform.y) < 8 && actor.x >= platform.x && actor.x <= platform.x + platform.w);
}

// A small platform graph gives creatures real jump/drop routes. Unreachable
// targets leave the creature patrolling its current island and trying again.
export function platformRoute(platforms, from, to, maxRise = 190) {
  const queue = [[from]];
  const visited = new Set([from]);
  for (let index = 0; index < queue.length; index++) {
    const route = queue[index], current = route.at(-1);
    if (current === to) return route;
    for (const next of platforms) {
      const gap = Math.max(0, next.x - current.x - current.w, current.x - next.x - next.w);
      if (visited.has(next) || current.y - next.y > maxRise || gap > (next.y < current.y && maxRise <= 190 ? 160 : 240)) continue;
      visited.add(next); queue.push([...route, next]);
    }
  }
  return null;
}

export function navigate(game, actor, goalX, targetActor) {
  const bounds = null;
  const platforms = game.platforms.filter(p => !bounds || (p.x + p.w > bounds.left + 40 && p.x < bounds.right - 40));
  const current = support(platforms, actor);
  const target = [...platforms].sort((a, b) => a.y - b.y).find(platform => targetActor.x >= platform.x && targetActor.x <= platform.x + platform.w && targetActor.y <= platform.y + 8);
  if (!actor.grounded) return actor.navJumpX ?? goalX;
  if (!current) return goalX;
  if (!target) return clamp(goalX, current.x + 40, current.x + current.w - 40);
  if (target === current) return clamp(goalX, current.x + 30, current.x + current.w - 30);
  const route = platformRoute(platforms, current, target, actor.required ? 270 : 190);
  if (!route) return clamp(goalX, current.x + 45, current.x + current.w - 45);
  const next = route[1];
  const landingX = clamp(actor.x, Math.max(next.x + 45, (bounds?.left || 0) + 40), Math.min(next.x + next.w - 45, (bounds?.right || game.world.width) - 40));
  const nearEdge = landingX > actor.x ? current.x + current.w - actor.x < 55 : actor.x - current.x < 55;
  const separated = next.x >= current.x + current.w || next.x + next.w <= current.x;
  if ((next.y < current.y || separated) && (Math.abs(landingX - actor.x) < 120 || nearEdge)) {
    actor.vy = actor.required && current.y - next.y > 190 ? -1050 : -850; actor.grounded = false;
    actor.navJumpX = landingX;
    actor.vx = clamp((landingX - actor.x) / .55, -450, 450);
  } else if (next.y > current.y && current !== platforms[0] && actor.x >= next.x && actor.x <= next.x + next.w) {
    actor.drop = .22; actor.y += 6; actor.grounded = false;
  }
  return landingX;
}

export function updateSpider(game, actor, dt, canCommit = true) {
  if (actor.hp <= 0) return;
  actor.stateTime += dt;
  actor.cooldown = Math.max(0, actor.cooldown - dt);
  actor.webCooldown = Math.max(0, actor.webCooldown - dt);
  if (actor.grounded) actor.navJumpX = null;
  game.updateDefense(actor, dt);
  const realPlayer = game.player;
  const engaged = Math.abs(realPlayer.x - actor.x) < 750 && Math.abs(realPlayer.y - actor.y) < 380 && Math.abs(realPlayer.x - actor.homeX) < 1000;
  const player = engaged ? realPlayer : { x: actor.homeX, y: actor.homeY };
  if (!engaged) {
    canCommit = false;
    if (isCommitted(actor)) { game.cancelActorAttacks(actor); enter(actor, 'recover'); }
  }
  const dx = player.x - actor.x, dy = player.y - actor.y;
  const distance = Math.abs(dx);
  actor.stride += dt * Math.abs(actor.vx) / 180;
  if (actor.state === 'hurt') {
    actor.vx *= Math.exp(-dt * 9);
    if (actor.stateTime >= .24) { enter(actor, 'recover'); actor.cooldown = Math.max(actor.cooldown, .5); }
  } else if (actor.state === 'web-windup') {
    actor.vx = 0;
    if (actor.stateTime >= CREATURE_TUNING.webWindup) {
      castCreatureProjectile(game, actor, 'web'); actor.webCooldown = CREATURE_TUNING.webCooldown;
      enter(actor, 'recover'); actor.cooldown = .55;
    }
  } else if (actor.state === 'bite-windup') {
    actor.vx = 0;
    if (actor.stateTime >= .55) { enter(actor, 'bite'); emitBite(game, actor); }
  } else if (actor.state === 'bite') {
    actor.vx = 0;
    if (actor.stateTime >= .18) { enter(actor, 'recover'); actor.cooldown = 1.1; actor.flanked = false; actor.flankSide *= -1; }
  } else if (actor.state === 'leap-windup') {
    actor.vx = 0;
    if (actor.stateTime >= .75) enter(actor, 'leap');
  } else if (actor.state === 'leap') {
    if (actor.stateTime >= .12 && !actor.launched) {
      actor.launched = true; actor.grounded = false;
      actor.vy = -600; actor.vx = clamp((actor.leapX - actor.x) / .65, -520, 520);
    }
    if (actor.launched && actor.vy > 0 && actor.y >= player.y - 65 && !actor.attackEmitted) emitBite(game, actor, true);
    if ((actor.launched && actor.grounded) || actor.stateTime > 1.3) { enter(actor, 'recover'); actor.cooldown = 1.6; }
  } else if (actor.state === 'recover') {
    actor.vx *= Math.exp(-dt * 12);
    if (actor.stateTime >= .55) enter(actor, 'idle');
  } else {
    if (dx) actor.dir = Math.sign(dx);
    let goalX = player.x;
    if (engaged && actor.role === 'flanker' && !actor.flanked) {
      goalX = player.x + actor.flankSide * 140;
      if (Math.abs(goalX - actor.x) < 35 && Math.abs(dy) < 65) actor.flanked = true;
    }
    if (engaged && actor.role === 'leaper' && distance < 170) goalX = player.x - Math.sign(dx || 1) * 260;
    const canAttack = canCommit && actor.cooldown <= 0 && actor.grounded && Math.abs(dy) < 65;
    if (canCommit && actor.cooldown <= 0 && actor.webCooldown <= 0 && actor.grounded && distance > 160 && distance < 650 && Math.abs(dy) < 240) {
      actor.castX = player.x; actor.castY = player.y - 60; enter(actor, 'web-windup');
    } else if (canAttack && ['leaper', 'ember'].includes(actor.role) && distance >= 170 && distance < 380) {
      actor.leapX = player.x; actor.launched = false; enter(actor, 'leap-windup');
    } else if (canAttack && actor.role !== 'leaper' && distance < 80 && (actor.role !== 'flanker' || actor.flanked)) enter(actor, 'bite-windup');
    else if (distance < 900 || !engaged) {
      const waypoint = navigate(game, actor, goalX, player);
      const speed = !actor.grounded && actor.navJumpX != null ? 450 : actor.role === 'flanker' ? 205 : 175;
      const desired = Math.abs(waypoint - actor.x) < 16 ? 0 : Math.sign(waypoint - actor.x) * speed;
      actor.vx += (desired - actor.vx) * (1 - Math.exp(-dt * 10));
      actor.state = Math.abs(actor.vx) > 20 ? 'walk' : 'idle';
    } else actor.vx *= Math.exp(-dt * 10);
  }
  game.physics(actor, dt);
}

export function hurtSpider(game, actor) {
  game.cancelActorAttacks(actor);
  enter(actor, actor.hp <= 0 ? 'defeated' : 'hurt');
  actor.cooldown = Math.max(actor.cooldown, .8);
}
