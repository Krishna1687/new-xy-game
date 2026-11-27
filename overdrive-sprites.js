import { overdriveFrames } from './overdrive-frames.js';

export const TRANSFORM_DURATION = .96;
export const REVERT_DURATION = .6;
export const CHAIN_CONTACT = Object.freeze({ start: .08, end: .22 });

const frame = (sheet, index) => ({ sheet, index, ...overdriveFrames[sheet][index] });
const movement = index => frame('xman-overdrive-movement', index);
const combat = index => frame('xman-overdrive-combat', index);
const transformation = index => frame('xman-transform', index);

function sequence(indices, durations, elapsed, loop = false) {
  const total = durations.reduce((sum, duration) => sum + duration, 0);
  let remaining = Math.max(0, elapsed);
  if (loop) remaining %= total;
  for (let i = 0; i < indices.length; i++) {
    if (remaining < durations[i]) return indices[i];
    remaining -= durations[i];
  }
  return indices.at(-1);
}

// Selection reads simulation state only. It never advances an animation or
// applies combat, so extra renders and runtime ghosts cannot duplicate a hit.
export function overdriveFrame(pose, clock = 0) {
  if (pose.formPhase === 'defeat') return movement(clock - pose.defeatStarted < .3 ? 16 : 17);
  if (!pose.overdrive) {
    if (pose.formPhase === 'revert' && pose.grounded && Math.abs(pose.vx) < 70 && pose.actionTime <= 0 && !pose.guarding) {
      return movement(18 + Math.min(5, Math.floor(pose.formTime / .1)));
    }
    return null;
  }
  if (pose.action === 'hurt' || pose.guardBroken > 0) return movement(15);
  if (pose.dashTime > 0) return movement(sequence([12, 13, 14], [.04, .09, .04], .17 - pose.dashTime));
  if (pose.guarding) return combat(pose.guardTime < .12 ? 14 : 15);
  if (pose.action === 'slash' && pose.actionTime > 0) {
    const elapsed = .3 - pose.actionTime;
    if (pose.slashAirborne) return combat(sequence([12, 13, 12], [.08, .14, .08], elapsed));
    const combos = [[0, 1, 2, 3], [3, 4, 5, 6], [6, 7, 0]];
    const indices = combos[pose.slashCombo || 0];
    const durations = indices.length === 4 ? [.06, .06, .1, .08] : [.08, .14, .08];
    return combat(sequence(indices, durations, elapsed));
  }
  if (pose.action === 'orbit' && pose.actionTime > 0) return combat(sequence([8, 9, 10, 11], [.12, .12, .35, .18], .77 - pose.actionTime));
  if (['cross', 'laser', 'nova', 'burst'].includes(pose.action) && pose.actionTime > 0) return transformation(11);
  if (!pose.grounded) {
    if (pose.vy > 65) return movement(10);
    if (pose.jumps > 1 && pose.jumpElapsed < .18) return movement(9);
    return movement(sequence([6, 7, 8], [.035, .065, .1], pose.jumpElapsed || 0));
  }
  if (pose.action === 'land' && pose.actionTime > 0) return movement(11);
  if (Math.abs(pose.vx) > 70) return movement(sequence([2, 3, 4, 5], [.1, .1, .1, .1], pose.poseTime || 0, true));
  if (pose.formPhase === 'transform') return transformation(Math.min(7, Math.floor(pose.formTime / .12)));
  return movement(sequence([0, 1], [.4, .4], pose.idleTime || 0, true));
}

export function drawOverdrive(context, assets, selected, ghost) {
  const image = assets[selected?.sheet];
  if (!image) return false;
  context.save();
  if (ghost) {
    context.globalAlpha *= Math.pow(ghost.life / ghost.max, 1.35) * .32;
    context.globalCompositeOperation = 'screen';
  }
  const { x, y, w, h, ax, ay, scale } = selected;
  context.drawImage(image, x, y, w, h, -ax * scale, -ay * scale, w * scale, h * scale);
  context.restore();
  return true;
}
