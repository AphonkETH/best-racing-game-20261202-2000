// Particles and skid marks: tyre smoke when a car drifts, sparks when it
// scrapes the wall, dust when it leaves the asphalt. Skid marks stay on the
// road; smoke and sparks fade.

export class Particles {
  constructor() {
    this.smoke = [];
    this.sparks = [];
    this.skids = [];
  }

  puffSmoke(x, y, vx, vy, count = 1) {
    for (let i = 0; i < count; i += 1) {
      if (this.smoke.length > 220) return;
      this.smoke.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: vx * 0.2 + (Math.random() - 0.5) * 30,
        vy: vy * 0.2 + (Math.random() - 0.5) * 30,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
        size: 7 + Math.random() * 9,
      });
    }
  }

  burstSparks(x, y, count = 6) {
    for (let i = 0; i < count; i += 1) {
      if (this.sparks.length > 160) return;
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 260;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        age: 0,
        life: 0.25 + Math.random() * 0.3,
      });
    }
  }

  laySkid(x1, y1, x2, y2) {
    if (this.skids.length > 900) this.skids.shift();
    this.skids.push({ x1, y1, x2, y2, age: 0, life: 9 });
  }

  step(dt) {
    for (const p of this.smoke) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 26 * dt;
    }
    this.smoke = this.smoke.filter((p) => p.age < p.life);
    for (const p of this.sparks) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
    for (const s of this.skids) s.age += dt;
    this.skids = this.skids.filter((s) => s.age < s.life);
  }

  reset() {
    this.smoke = [];
    this.sparks = [];
    this.skids = [];
  }
}
