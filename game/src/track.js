// The circuit: a closed Catmull-Rom loop through the track's control points,
// sampled into a dense centreline. Everything about position on track —
// distance off the asphalt, lap progress, corner sharpness ahead — comes
// from these samples.

const SAMPLES_PER_SPAN = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(def) {
    this.def = def;
    this.halfWidth = def.halfWidth;
    const pts = def.points;
    const n = pts.length;
    this.samples = [];
    for (let i = 0; i < n; i += 1) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < SAMPLES_PER_SPAN; s += 1) {
        const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SPAN);
        this.samples.push({ x, y });
      }
    }
    // Cumulative distance along the loop, and the heading of each sample.
    this.count = this.samples.length;
    this.length = 0;
    for (let i = 0; i < this.count; i += 1) {
      const a = this.samples[i];
      const b = this.samples[(i + 1) % this.count];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const seg = Math.hypot(dx, dy);
      a.dist = this.length;
      a.angle = Math.atan2(dy, dx);
      this.length += seg;
    }
    this.start = this.samples[0];
    this.startAngle = this.start.angle;
    // Bounds for the camera and the decorative scatter.
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of this.samples) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
    }
    this.bounds = { minX: minX - 260, maxX: maxX + 260, minY: minY - 260, maxY: maxY + 260 };
  }

  // Nearest centreline sample to a point, with its signed sideways offset.
  // offset is positive to the left of travel; |offset| over halfWidth is off-track.
  nearest(x, y, hint = 0) {
    let best = hint;
    let bestD = Infinity;
    // A local search around the hint keeps this cheap once a car is moving;
    // a full sweep seeds it the first time.
    const sweep = (from, to) => {
      for (let i = from; i < to; i += 1) {
        const s = this.samples[i];
        const dx = x - s.x;
        const dy = y - s.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    };
    if (hint >= 0 && hint < this.count) {
      const span = 60;
      sweep(Math.max(0, hint - span), Math.min(this.count, hint + span));
      // The loop wraps: also check the far side when the hint sits near an end.
      if (hint < span) sweep(this.count - span + hint, this.count);
      if (hint > this.count - span) sweep(0, span - (this.count - hint));
      if (bestD > 120 * 120) sweep(0, this.count);
    } else {
      sweep(0, this.count);
    }
    const s = this.samples[best];
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const offset = (x - s.x) * nx + (y - s.y) * ny;
    return { index: best, dist: s.dist, angle: s.angle, offset, gap: Math.sqrt(bestD) };
  }

  // How far along the loop a sample index sits, as a fraction 0..1.
  progress(index) {
    return this.samples[index].dist / this.length;
  }

  // Sharpest corner ahead within a look-ahead distance, as a target speed
  // fraction: 1 on a straight, down toward 0.35 in a hairpin.
  cornerAhead(dist, lookAhead) {
    const startDist = dist;
    let worst = 1;
    let d = 0;
    while (d < lookAhead) {
      const i = this.sampleAtDistance(startDist + d);
      const j = this.sampleAtDistance(startDist + d + 90);
      const turn = Math.abs(angleDelta(this.samples[i].angle, this.samples[j].angle));
      const tightness = turn / 1.2;
      worst = Math.min(worst, 1 - Math.min(0.65, tightness));
      d += 45;
    }
    return worst;
  }

  sampleAtDistance(dist) {
    const wrapped = ((dist % this.length) + this.length) % this.length;
    // Samples are near-evenly spaced; walk from a linear guess.
    let guess = Math.floor((wrapped / this.length) * this.count);
    for (let steps = 0; steps < 8; steps += 1) {
      const s = this.samples[guess];
      const next = this.samples[(guess + 1) % this.count];
      if (wrapped >= s.dist && wrapped < next.dist) return guess;
      if (wrapped < s.dist) guess = (guess - 1 + this.count) % this.count;
      else guess = (guess + 1) % this.count;
    }
    return guess;
  }

  // A grid slot behind the start line: row back, column across.
  gridSpot(slot) {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const back = 70 + row * 62;
    const across = col * 42;
    const a = this.startAngle;
    const bx = this.start.x - Math.cos(a) * back;
    const by = this.start.y - Math.sin(a) * back;
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    return { x: bx + nx * across, y: by + ny * across, angle: a };
  }
}

export function angleDelta(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
