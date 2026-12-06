// Rival drivers: each follows the centreline with its own racing line,
// brakes for corners, and rubber-bands to keep the field close.

import { RUBBER_BAND } from './config.js';
import { angleDelta } from './track.js';

export function driveRival(car, rival, track, playerProgress, dt) {
  const near = track.nearest(car.x, car.y, car.nearestIndex);
  const lookAhead = 180 + car.speed * 0.45;
  const aheadIndex = track.sampleAtDistance(near.dist + lookAhead);
  const ahead = track.samples[aheadIndex];
  // Each driver holds a slightly different line through the corner.
  const lineOffset = rival.lineOffset ?? 0;
  const tx = ahead.x + -Math.sin(ahead.angle) * lineOffset;
  const ty = ahead.y + Math.cos(ahead.angle) * lineOffset;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const turn = angleDelta(car.angle, wantAngle);

  // Corner speed: slow for what is coming, flat out on the straight.
  const corner = track.cornerAhead(near.dist, 420);
  let targetSpeed = car.def.topSpeed * corner * rival.skill;
  // Rubber-band: a rival the player has left behind hurries; one ahead eases.
  const gap = playerProgress - car.totalProgress;
  targetSpeed *= 1 + Math.max(-0.06, Math.min(0.08, gap * RUBBER_BAND));
  // A wobble in the line so no two rivals drive identically.
  targetSpeed *= 1 + Math.sin(car.wobblePhase + car.totalProgress * 0.004) * 0.02;

  const forwardSpeed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const input = {
    up: forwardSpeed < targetSpeed,
    down: forwardSpeed > targetSpeed + 40,
    left: turn < -0.06,
    right: turn > 0.06,
    handbrake: false,
    boost: false,
  };
  // A rival that has spun off the asphalt steers back toward the line.
  if (Math.abs(near.offset) > track.halfWidth * 0.7) {
    const back = Math.atan2(track.samples[near.index].y - car.y, track.samples[near.index].x - car.x);
    const backTurn = angleDelta(car.angle, back);
    input.left = backTurn < -0.05;
    input.right = backTurn > 0.05;
    input.up = true;
    input.down = false;
  }
  return input;
}
