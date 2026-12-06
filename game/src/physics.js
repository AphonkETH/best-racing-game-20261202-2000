// Car physics: an arcade model with a velocity vector, a heading, and a
// grip blend that pulls velocity toward the heading. Handbrake drops the
// grip so the tail steps out and the car drifts.

import {
  BOOST_TOP_SPEED,
  CAR_BRAKE,
  CAR_REVERSE_SPEED,
  DRIFT_CHARGE_PER_SECOND,
  DRIFT_GRIP,
  OFF_TRACK_DRAG,
  OFF_TRACK_TOP_SPEED,
  STEER_RATE,
  WALL_SCRAPE_LOSS,
} from './config.js';
import { angleDelta } from './track.js';

export function makeCar(def, x, y, angle) {
  return {
    def,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    drifting: false,
    offTrack: false,
    scraping: false,
    boost: 0,
    boosting: false,
    steer: 0,
    throttle: 0,
    // Race bookkeeping, filled in by race.js.
    lap: 1,
    progress: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    lapStartTime: 0,
    nearestIndex: 0,
  };
}

// One fixed step. input: { up, down, left, right, handbrake, boost }.
// Returns nothing; the car's fields move.
export function stepCar(car, input, dt, track) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;

  // Pedals.
  if (input.up) {
    const top = car.boosting ? BOOST_TOP_SPEED : car.def.topSpeed;
    if (forwardSpeed < top) {
      car.vx += forwardX * car.def.accel * dt;
      car.vy += forwardY * car.def.accel * dt;
    }
  }
  if (input.down) {
    if (forwardSpeed > 20) {
      car.vx -= forwardX * CAR_BRAKE * dt;
      car.vy -= forwardY * CAR_BRAKE * dt;
    } else if (forwardSpeed > -CAR_REVERSE_SPEED) {
      car.vx -= forwardX * car.def.accel * 0.6 * dt;
      car.vy -= forwardY * car.def.accel * 0.6 * dt;
    }
  }

  // Steering bites harder the faster the car goes, then fades near the top.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 220);
  const steerAmount = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const steerSign = forwardSpeed >= 0 ? 1 : -1;
  car.steer = steerAmount;
  car.angle += steerAmount * STEER_RATE * speedFactor * steerSign * dt;

  // Grip: velocity eases toward the heading. Drifting loosens it, so the
  // car slides sideways and keeps some of its old direction.
  const grip = car.def.grip * (input.handbrake && Math.abs(forwardSpeed) > 120 ? DRIFT_GRIP : 1);
  const blend = Math.min(1, grip * 6 * dt);
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  const newForward = car.vx * nx + car.vy * ny;
  const latX = car.vx - (car.vx * nx + car.vy * ny) * nx;
  const latY = car.vy - (car.vx * nx + car.vy * ny) * ny;
  car.vx = nx * newForward + latX * (1 - blend);
  car.vy = ny * newForward + latY * (1 - blend);

  car.drifting = input.handbrake && Math.abs(forwardSpeed) > 120 && steerAmount !== 0;
  if (car.drifting) {
    car.boost = Math.min(1, car.boost + DRIFT_CHARGE_PER_SECOND * dt);
  }
  car.boosting = input.boost && car.boost > 0.05 && forwardSpeed > 60;
  if (car.boosting) {
    car.boost = Math.max(0, car.boost - 0.55 * dt);
    car.vx += nx * 260 * dt;
    car.vy += ny * 260 * dt;
  }

  // Move, then ask the track where we ended up.
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  const near = track.nearest(car.x, car.y, car.nearestIndex);
  car.nearestIndex = near.index;
  car.offTrack = Math.abs(near.offset) > track.halfWidth - 6;

  if (car.offTrack) {
    // Grass and dirt scrub speed and cap the top end.
    car.vx *= 1 - OFF_TRACK_DRAG * dt;
    car.vy *= 1 - OFF_TRACK_DRAG * dt;
    const sp = Math.hypot(car.vx, car.vy);
    if (sp > OFF_TRACK_TOP_SPEED) {
      car.vx *= OFF_TRACK_TOP_SPEED / sp;
      car.vy *= OFF_TRACK_TOP_SPEED / sp;
    }
  }

  // The wall: clamp the car inside the asphalt and bleed speed with a scrape.
  const limit = track.halfWidth - 14;
  car.scraping = false;
  if (Math.abs(near.offset) > limit) {
    const push = Math.abs(near.offset) - limit;
    const side = near.offset > 0 ? 1 : -1;
    const px = -Math.sin(near.angle) * side;
    const py = Math.cos(near.angle) * side;
    car.x -= px * push;
    car.y -= py * push;
    const intoWall = car.vx * px + car.vy * py;
    if (intoWall * side > 0) {
      car.vx -= px * intoWall * (1 + WALL_SCRAPE_LOSS);
      car.vy -= py * intoWall * (1 + WALL_SCRAPE_LOSS);
      car.scraping = true;
    }
  }

  car.speed = Math.hypot(car.vx, car.vy);
  return near;
}

// Keep two cars from overlapping: push them apart along the line between them.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 44;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const ux = dx / d;
    const uy = dy / d;
    a.x -= ux * push;
    a.y -= uy * push;
    b.x += ux * push;
    b.y += uy * push;
    const swap = 0.5;
    const avx = a.vx;
    const avy = a.vy;
    a.vx = a.vx * (1 - swap) + b.vx * swap;
    a.vy = a.vy * (1 - swap) + b.vy * swap;
    b.vx = b.vx * (1 - swap) + avx * swap;
    b.vy = b.vy * (1 - swap) + avy * swap;
  }
}

export { angleDelta };
