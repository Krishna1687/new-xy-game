// Unmodified uploaded RGBA source, 1448 × 1086. The head faces left.
// Registration follows the thorax and planted feet, independently of leg spread.
export const spiderAtlas = Object.freeze({ sourceSha256: 'dfa5ee49fd2b860288a878d01b2f2d5d6979ece725bbaf3b879c18d292ff8fff', width: 1448, height: 1086, columns: 4, rows: 3, naturalFacing: -1, scale: .44 });
export const spiderFrames = [
  { name: 'idle', x: 0, y: 0, w: 362, h: 362, ax: 180, ay: 296, duration: .3 },
  { name: 'walk-contact-a', x: 362, y: 0, w: 362, h: 362, ax: 180, ay: 295, duration: .11 },
  { name: 'walk-passing-a', x: 724, y: 0, w: 362, h: 362, ax: 180, ay: 293, duration: .11 },
  { name: 'walk-contact-b', x: 1086, y: 0, w: 362, h: 362, ax: 180, ay: 296, duration: .11 },
  { name: 'walk-passing-b', x: 0, y: 362, w: 362, h: 362, ax: 180, ay: 297, duration: .11 },
  { name: 'windup', x: 362, y: 362, w: 362, h: 362, ax: 180, ay: 296, duration: .55 },
  { name: 'takeoff', x: 724, y: 362, w: 362, h: 362, ax: 180, ay: 299, duration: .12 },
  { name: 'airborne', x: 1086, y: 362, w: 362, h: 362, ax: 180, ay: 296, duration: .15 },
  { name: 'bite', x: 0, y: 724, w: 362, h: 362, ax: 180, ay: 291, duration: .18 },
  { name: 'hurt', x: 362, y: 724, w: 362, h: 362, ax: 180, ay: 290, duration: .24 },
  { name: 'collapsing', x: 724, y: 724, w: 362, h: 362, ax: 180, ay: 286, duration: .35 },
  { name: 'defeated', x: 1086, y: 724, w: 362, h: 362, ax: 180, ay: 281, duration: 2 },
];

export function spiderFrame(actor) {
  if (actor.hp <= 0) return actor.stateTime < .35 ? 10 : 11;
  if (actor.state === 'hurt') return 9;
  if (actor.state.endsWith('windup')) return 5;
  if (actor.state === 'leap') return actor.stateTime < .12 ? 6 : actor.attackEmitted ? 8 : 7;
  if (actor.state === 'bite') return 8;
  if (!actor.grounded) return 7;
  if (Math.abs(actor.vx) > 20) return 1 + Math.floor(actor.stride / .11) % 4;
  return 0;
}

export function drawSpider(context, image, actor) {
  const frame = spiderFrames[spiderFrame(actor)];
  context.save();
  context.translate(actor.x, actor.y);
  context.scale(actor.dir * spiderAtlas.naturalFacing, 1);
  context.globalAlpha = actor.hp <= 0 ? Math.max(0, 1 - Math.max(0, actor.stateTime - 1.5) / 1.5) : 1;
  if (image) {
    const scale = spiderAtlas.scale;
    context.drawImage(image, frame.x, frame.y, frame.w, frame.h, -frame.ax * scale, -frame.ay * scale, frame.w * scale, frame.h * scale);
  } else {
    context.fillStyle = '#ed8124';
    context.beginPath(); context.ellipse(0, -35, 32, 25, 0, 0, Math.PI * 2); context.fill();
    context.strokeStyle = '#eeac65'; context.lineWidth = 4;
    for (const side of [-1, 1]) for (let leg = 0; leg < 4; leg++) {
      context.beginPath(); context.moveTo(side * 12, -28); context.lineTo(side * (36 + leg * 7), -15); context.lineTo(side * (42 + leg * 7), 0); context.stroke();
    }
  }
  context.restore();
  if (actor.hp <= 0) return;
  context.save();
  context.textAlign = 'center'; context.font = '700 10px Arial'; context.fillStyle = '#ffd19b';
  context.fillText(actor.role.toUpperCase(), actor.x, actor.y - 112);
  context.fillStyle = '#120e12'; context.fillRect(actor.x - 29, actor.y - 105, 58, 4);
  context.fillStyle = '#ff9245'; context.fillRect(actor.x - 29, actor.y - 105, 58 * actor.hp / actor.maxHp, 4);
  if (actor.state.endsWith('windup')) {
    context.strokeStyle = '#ffc78a'; context.lineWidth = 2;
    context.beginPath(); context.ellipse(actor.x, actor.y - 38, 72, 52, 0, 0, Math.PI * 2); context.stroke();
    context.fillText(actor.state === 'web-windup' ? 'WEB!' : actor.state === 'leap-windup' ? 'LEAP!' : 'BITE!', actor.x, actor.y - 125);
  }
  context.restore();
}
