import {currentRunSource} from './attempt-state.js';
export const CREATURE_TUNING = Object.freeze({
  rootDuration:1.25, rootMultiplier:.65, rootResistance:1, webWindup: .45, webCooldown: 4, webSpeed: 480, webDuration: 2, webMultiplier: .6, webResistance: 1,
  poisonWindup: .45, poisonCooldown: 5, poisonGravity: 650, poisonFlight: .75,
  poisonDuration: 3, poisonTick: 1, poisonDamage: 2, puddleDuration: 2.5, puddleRadius: 54,
});
export function freshStatuses() { return { web: null, webResistance: 0, root:null, rootResistance:0, poison: null }; }
export function attackOwnership(game, actor) {
  return { runId:actor.runId||game.runId, sourceId: actor.id, source: actor, faction: actor.faction || 'enemy', owner: 'enemy',
    encounterId: actor.encounterId || game.encounterId,
    origin: Object.freeze({ runId:actor.runId||game.runId, id: actor.id, faction: actor.faction || 'enemy', x: actor.x, y: actor.y, encounterId: actor.encounterId || game.encounterId }) };
}
export function castCreatureProjectile(game, actor, kind) {
  if (!currentRunSource(game,actor) || actor.hp <= 0 || game.mode !== 'playing' || !game.isEncounterLive(actor.encounterId || game.encounterId)) return;
  const poison = kind === 'poison', x = actor.x, y = actor.y - (poison ? 0 : 42);
  const tx = actor.castX, ty = actor.castY, length = Math.hypot(tx - x, ty - y) || 1;
  const flight = CREATURE_TUNING.poisonFlight;
  game.projectiles.push({ ...attackOwnership(game, actor), kind: poison ? 'poison-glob' : 'sticky-web', statusEffect: kind,
    x, y, previousX: x, previousY: y,
    vx: poison ? (tx - x) / flight : (tx - x) / length * CREATURE_TUNING.webSpeed,
    vy: poison ? (ty - y - .5 * CREATURE_TUNING.poisonGravity * flight ** 2) / flight : (ty - y) / length * CREATURE_TUNING.webSpeed,
    gravity: poison ? CREATURE_TUNING.poisonGravity : 0,
    dir: Math.sign(tx - x) || actor.dir, strength: 1, damage: 0, radius: poison ? 14 : 21,
    projectile: true, life: 3, max: 3, rotation: 0, survivesSource: true,
  });
}
export const movementSlow=s=>Math.min(s.web?CREATURE_TUNING.webMultiplier:1,s.root?CREATURE_TUNING.rootMultiplier:1);
export function applyStatus(game, kind, ownership) {
  const p = game.player;
  if (!currentRunSource(game,ownership) || game.mode !== 'playing' || p.hp <= 0 || p.invincible > 0 || p.evadeTime > 0) return false;
  const statuses = game.statuses;
  if (kind === 'web'||kind==='root') {
    if(statuses[kind+'Resistance']>0)return false;
    const before=movementSlow(statuses);
    statuses[kind]={remaining:CREATURE_TUNING[kind+'Duration'],origin:ownership.origin,encounterId:ownership.encounterId};
    const after=movementSlow(statuses);if(after<before)p.vx*=after/before;
  } else if(kind==='poison') {
    statuses.poison = { remaining: CREATURE_TUNING.poisonDuration, tickElapsed: statuses.poison?.tickElapsed || 0, origin: ownership.origin, encounterId: ownership.encounterId };
  } else return false;
  return true;
}
export function breakWeb(game) {
  for(const kind of ['web','root'])if(game.statuses[kind]){
    game.statuses[kind]=null;game.statuses[kind+'Resistance']=CREATURE_TUNING[kind+'Resistance'];
  }
}
export function clearHostileEffects(game, encounterId = null) {
  const owned = effect => !encounterId || effect.encounterId === encounterId;
  game.hazards = (game.hazards || []).filter(effect => !owned(effect));
  for(const kind of ['web','root'])if(encounterId&&game.statuses?.[kind]&&owned(game.statuses[kind])){
    game.statuses[kind]=null;game.statuses[kind+'Resistance']=CREATURE_TUNING[kind+'Resistance'];
  }
  for (const kind of ['web','root', 'poison']) if (game.statuses?.[kind] && owned(game.statuses[kind])) game.statuses[kind] = null;
  if (!encounterId && game.statuses) game.statuses.webResistance = game.statuses.rootResistance = 0;
  game.projectiles = game.projectiles.filter(a => a.owner !== 'enemy' || !owned(a));
  game.attackVolumes = game.attackVolumes.filter(a => a.owner !== 'enemy' || !owned(a));
  game.effects = game.effects.filter(a => !a.hostile || !owned(a));
}
export function updateStatuses(game, dt) {
  const s = game.statuses;
  for(const kind of ['web','root']){
    if(s[kind]){
      const leftover=Math.max(0,dt-s[kind].remaining);s[kind].remaining=Math.max(0,s[kind].remaining-dt);
      if(!s[kind].remaining){s[kind]=null;s[kind+'Resistance']=Math.max(0,CREATURE_TUNING[kind+'Resistance']-leftover);}
    }else s[kind+'Resistance']=Math.max(0,(s[kind+'Resistance']||0)-dt);
  }
  if (s.poison) {
    const poison = s.poison;
    poison.tickElapsed += Math.min(dt, poison.remaining);
    poison.remaining = Math.max(0, poison.remaining - dt);
    while (poison.tickElapsed >= CREATURE_TUNING.poisonTick - 1e-9) {
      poison.tickElapsed -= CREATURE_TUNING.poisonTick;
      const p = game.player;
      if (p.hp > 0 && p.invincible <= 0 && p.evadeTime <= 0) {
        p.hp = Math.max(0, p.hp - CREATURE_TUNING.poisonDamage);
        p.lastDamageOrigin = poison.origin;
        game.floaters.push({ x: p.x, y: p.y - 130, text: 'POISON −2', color: '#a2ed6b', life: .8 });
        if (!p.hp) { game.finish('enemy'); return; }
      }
    }
    if (!poison.remaining) s.poison = null;
  }
}
export function poisonGroundContact(game, shot) {
  if (shot.statusEffect !== 'poison' || shot.y <= shot.previousY) return null;
  let contact = null;
  for (const p of game.platforms) {
    const t = (p.y - shot.previousY) / (shot.y - shot.previousY);
    const x = shot.previousX + (shot.x - shot.previousX) * t;
    if (t < 0 || t > 1 || x < p.x || x > p.x + p.w) continue;
    if (!contact || t < contact.time) contact = { time: t, x, y: p.y, platform: p };
  }
  return contact;
}
export function createPoisonPuddle(game, shot, contact) {
  if (shot.encounterId && !game.isEncounterLive(shot.encounterId)) return;
  game.hazards.push({ ...attackOwnership(game, shot.source), origin: shot.origin, encounterId: shot.encounterId,
    type: 'poison-puddle', x: contact.x, y: contact.y, radius: CREATURE_TUNING.puddleRadius,
    left: contact.platform.x, right: contact.platform.x + contact.platform.w, life: CREATURE_TUNING.puddleDuration });
  game.effects.push({ type: 'poison-splash', x: contact.x, y: contact.y, life: .4, max: .4, hostile: true, encounterId: shot.encounterId });
}
export function updateHazards(game, dt) {
  for (const hazard of game.hazards) {
    const p = game.player;
    if (hazard.life > 0 && p.grounded && Math.abs(p.y - hazard.y) < 7 && p.x >= hazard.left && p.x <= hazard.right && Math.abs(p.x - hazard.x) < hazard.radius) applyStatus(game, 'poison', hazard);
    hazard.life -= dt;
  }
  game.hazards = game.hazards.filter(h => h.life > 1e-9);
}
export function drawStatusProjectile(c, shot) {
  if (!shot.statusEffect) return false;
  c.save(); c.translate(shot.x, shot.y);
  if (shot.statusEffect === 'web') {
    c.rotate(shot.rotation); c.strokeStyle = '#e1faff'; c.lineWidth = 2;
    for (const radius of [10, 21]) { c.beginPath(); for (let n = 0; n <= 6; n++) { const a = n * Math.PI / 3; c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius); } c.stroke(); }
    for (let n = 0; n < 6; n++) { const a = n * Math.PI / 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 24, Math.sin(a) * 24); c.stroke(); }
  } else { c.fillStyle = '#9cec4c'; c.shadowColor = '#71d239'; c.shadowBlur = 13; c.beginPath(); c.ellipse(0, 0, 16, 12, .5, 0, Math.PI * 2); c.fill(); c.fillStyle = '#e2ff9c'; c.fillRect(-5, -6, 6, 4); }
  c.restore(); return true;
}
export function drawStatuses(c, game) {
  c.save();
  for (const h of game.hazards) {
    c.fillStyle = '#77d33588'; c.strokeStyle = '#bcf970'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(h.x, h.y - 2, Math.min(h.radius, h.x - h.left, h.right - h.x), 9, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  for (const fx of game.effects) if (fx.type === 'poison-splash') {
    c.globalAlpha = fx.life / fx.max; c.fillStyle = '#a9f56b';
    for (let n = 0; n < 7; n++) { const angle = n * Math.PI / 6 + Math.PI; const r = (1 - fx.life / fx.max) * 65; c.beginPath(); c.arc(fx.x + Math.cos(angle) * r, fx.y + Math.sin(angle) * r, 4, 0, Math.PI * 2); c.fill(); }
  }
  c.globalAlpha = 1;
  if(game.statuses.root){const p=game.player;c.strokeStyle='#b4dd6e';c.lineWidth=3;for(const d of [-1,1]){c.beginPath();c.moveTo(p.x+d*25,p.y);c.quadraticCurveTo(p.x-d*16,p.y-35,p.x+d*8,p.y-42);c.stroke();}}
  if (game.statuses.web) {
    const p = game.player; c.strokeStyle = '#d3f3ff'; c.lineWidth = 2;
    for (const r of [15, 28]) { c.beginPath(); c.ellipse(p.x, p.y - 8, r, r * .4, 0, 0, Math.PI * 2); c.stroke(); }
    for (let n = -2; n <= 2; n++) { c.beginPath(); c.moveTo(game.player.x + n * 12, game.player.y - 20); c.lineTo(game.player.x - n * 12, game.player.y + 2); c.stroke(); }
  }
  c.restore();
}
