// Original uploaded images are retained byte-for-byte. Coordinates were
// inspected individually: generated poses do not share a reliable body origin.
export const platformAtlas = { width: 1086, height: 1448, columns: 2, rows: 4 };
export const platformFrames = [
  { x: 150, y: 140, w: 248, h: 162, top: 17, left: 10, surface: 228 },
  { x: 653, y: 146, w: 310, h: 141, top: 19, left: 12, surface: 286 },
  { x: 77, y: 472, w: 393, h: 196, top: 21, left: 15, surface: 363 },
  { x: 605, y: 470, w: 408, h: 192, top: 22, left: 16, surface: 376 },
  { x: 30, y: 817, w: 480, h: 226, top: 21, left: 18, surface: 444 },
  { x: 568, y: 815, w: 490, h: 221, top: 20, left: 18, surface: 454 },
  { x: 43, y: 1213, w: 458, h: 116, top: 20, left: 14, surface: 430 },
  { x: 581, y: 1212, w: 465, h: 119, top: 21, left: 14, surface: 437 },
];
export const batAtlas = { width: 1774, height: 887, naturalFacing: -1, scale: .34 };
export const batFrames = [
  { x: 40, y: 8, w: 380, h: 325, ax: 205, ay: 267, duration: .11 },
  { x: 444, y: 145, w: 443, h: 205, ax: 221, ay: 130, duration: .11 },
  { x: 920, y: 155, w: 365, h: 287, ax: 200, ay: 125, duration: .11 },
  { x: 1410, y: 145, w: 360, h: 205, ax: 140, ay: 140, duration: .11 },
];

export function drawSkyPlatform(c, image, platform) {
  if (!image) return false;
  const f = platformFrames[platform.art];
  const scale = platform.w / f.surface;
  c.drawImage(image, f.x, f.y, f.w, f.h, platform.x - f.left * scale,
    platform.y - f.top * scale, f.w * scale, f.h * scale);
  return true;
}

export function drawBat(c, image, actor) {
  const dead = actor.hp <= 0;
  const index = dead || actor.state === 'dive' ? 3 : ['windup', 'spit-windup'].includes(actor.state) ? 0 : Math.floor(actor.animationTime / .11) % 4;
  const f = batFrames[index];
  c.save(); c.translate(actor.x, actor.y); c.scale(-actor.dir, 1);
  if (dead) { c.rotate(Math.min(1.7, actor.stateTime * 2)); c.globalAlpha = Math.max(0, 1 - actor.stateTime / 2); }
  if (actor.state === 'hurt') c.globalAlpha = .65;
  if (image) c.drawImage(image, f.x, f.y, f.w, f.h, -f.ax * batAtlas.scale, -f.ay * batAtlas.scale, f.w * batAtlas.scale, f.h * batAtlas.scale);
  else { c.fillStyle = '#bb83c8'; c.beginPath(); c.ellipse(0, 0, 40, 18, 0, 0, Math.PI * 2); c.fill(); }
  c.restore();
  if (dead) return;
  c.save(); c.textAlign = 'center'; c.font = '700 11px Arial'; c.fillStyle = '#f2c1ff';
  c.fillText(actor.state === 'windup' ? (actor.state === 'spit-windup' ? 'VENOM!' : 'SWOOP!') : 'VAMPIRE BAT', actor.x, actor.y - 78);
  c.fillStyle = '#171020'; c.fillRect(actor.x - 25, actor.y - 66, 50, 4);
  c.fillStyle = '#ce9bef'; c.fillRect(actor.x - 25, actor.y - 66, 50 * actor.hp / actor.maxHp, 4);
  if (actor.state === 'windup') {
    c.strokeStyle = '#ffc176'; c.lineWidth = 3; c.beginPath(); c.arc(actor.x, actor.y, 58, 0, Math.PI * 2); c.stroke();
    c.setLineDash([6, 8]); c.beginPath(); c.moveTo(actor.x, actor.y); c.lineTo(actor.state === 'spit-windup' ? actor.castX : actor.targetX, actor.state === 'spit-windup' ? actor.castY : actor.targetY); c.stroke();
  }
  c.restore();
}
