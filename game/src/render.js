// Everything on screen: the hillside, the asphalt, the cars, the HUD, the
// menus and the results table. World drawing happens in world coordinates
// under a camera; HUD and menus in screen coordinates on top.

import { CARS, TOTAL_LAPS, TRACKS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { makeRng } from './rng.js';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function trackPath(ctx, track) {
  ctx.beginPath();
  const samples = track.samples;
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function edgePath(ctx, track, side) {
  const hw = track.halfWidth;
  ctx.beginPath();
  for (let i = 0; i < track.samples.length; i += 1) {
    const s = track.samples[i];
    const nx = -Math.sin(s.angle) * side;
    const ny = Math.cos(s.angle) * side;
    const x = s.x + nx * hw;
    const y = s.y + ny * hw;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0, zoom: 1 };
    this.decor = new Map();
    this.buttons = [];
  }

  // Decorative scatter (trees, huts, rocks) per track, seeded and placed
  // off the asphalt so the road is never blocked.
  decorations(track) {
    if (this.decor.has(track.def.id)) return this.decor.get(track.def.id);
    const rng = makeRng(track.def.id.length * 7919 + 13);
    const items = [];
    const b = track.bounds;
    for (let i = 0; i < 260; i += 1) {
      const x = b.minX + rng() * (b.maxX - b.minX);
      const y = b.minY + rng() * (b.maxY - b.minY);
      const near = track.nearest(x, y, 0);
      if (near.gap < track.halfWidth + 55) continue;
      const roll = rng();
      items.push({
        x,
        y,
        kind: roll < 0.62 ? 'tree' : roll < 0.8 ? 'bush' : roll < 0.92 ? 'hut' : 'rock',
        size: 14 + rng() * 22,
        shade: rng(),
      });
    }
    this.decor.set(track.def.id, items);
    return items;
  }

  // ---- world ----

  drawWorld(game, dt) {
    const ctx = this.ctx;
    const race = game.race;
    const track = race.track;
    const player = race.playerCar();
    const cam = this.camera;
    const zoom = game.shotZoom ?? 1;
    cam.zoom += (zoom - cam.zoom) * Math.min(1, dt * 3);
    cam.x += (player.x - cam.x) * Math.min(1, dt * 5);
    cam.y += (player.y - cam.y) * Math.min(1, dt * 5);

    ctx.save();
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // Hillside: base ground, then wide terrace rings that follow the loop.
    ctx.fillStyle = track.def.ground;
    ctx.fillRect(cam.x - VIEW_WIDTH, cam.y - VIEW_HEIGHT, VIEW_WIDTH * 2, VIEW_HEIGHT * 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let ring = 5; ring >= 1; ring -= 1) {
      ctx.strokeStyle = ring % 2 === 0 ? track.def.terrace : track.def.groundDark;
      ctx.lineWidth = track.halfWidth * 2 + ring * 150;
      trackPath(ctx, track);
      ctx.stroke();
    }

    // Decorations under the road.
    for (const item of this.decorations(track)) {
      this.drawDecoration(item, track);
    }

    // Asphalt, then red-and-white curbs on both edges.
    ctx.strokeStyle = track.def.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    trackPath(ctx, track);
    ctx.stroke();
    for (const side of [1, -1]) {
      ctx.strokeStyle = track.def.curbA;
      ctx.lineWidth = 10;
      edgePath(ctx, track, side);
      ctx.stroke();
      ctx.strokeStyle = track.def.curbB;
      ctx.setLineDash([30, 30]);
      ctx.lineWidth = 10;
      edgePath(ctx, track, side);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232, 228, 216, 0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 46]);
    trackPath(ctx, track);
    ctx.stroke();
    ctx.setLineDash([]);

    this.drawStartLine(track);
    this.drawSkids(game.particles);
    for (const car of race.cars) this.drawCar(car);
    this.drawParticles(game.particles);
    ctx.restore();
  }

  drawDecoration(item, track) {
    const ctx = this.ctx;
    if (item.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(item.x + 4, item.y + 6, item.size * 0.7, item.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = item.shade > 0.5 ? '#2f7a33' : '#3a8f3e';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57a75a';
      ctx.beginPath();
      ctx.arc(item.x - item.size * 0.18, item.y - item.size * 0.18, item.size * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'bush') {
      ctx.fillStyle = '#6fb457';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'hut') {
      ctx.fillStyle = '#8a5a3b';
      ctx.fillRect(item.x - 12, item.y - 9, 24, 18);
      ctx.fillStyle = '#b5773a';
      ctx.beginPath();
      ctx.moveTo(item.x - 15, item.y - 9);
      ctx.lineTo(item.x, item.y - 20);
      ctx.lineTo(item.x + 15, item.y - 9);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#9a938a';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStartLine(track) {
    const ctx = this.ctx;
    const s = track.start;
    const a = s.angle;
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const hw = track.halfWidth;
    const cols = 8;
    const rows = 2;
    const cell = (hw * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = -14 + r * 14;
        const across = -hw + c * cell;
        const x = s.x + Math.cos(a) * along + nx * across;
        const y = s.y + Math.sin(a) * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#16161c';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.fillRect(0, 0, 14, cell);
        ctx.restore();
      }
    }
    // Gantry banner over the line.
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#20242e';
    ctx.fillRect(-hw - 8, -64, 10, 64);
    ctx.fillRect(hw - 2, -64, 10, 64);
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(-hw - 8, -72, hw * 2 + 16, 16);
    ctx.fillStyle = '#20242e';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T E R R A C E   G P', 0, -64);
    ctx.restore();
  }

  drawSkids(particles) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(20, 18, 24, 0.4)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const s of particles.skids) {
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
    }
    ctx.stroke();
  }

  drawCar(car) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 26, 15, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    const body = car.def.body;
    const len = body === 'longtail' ? 52 : body === 'coupe' ? 46 : 40;
    const wid = body === 'hatch' ? 24 : 22;
    // Body silhouette: each car reads differently at a glance.
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    if (body === 'hatch') {
      ctx.roundRect(-len / 2, -wid / 2, len, wid, 9);
    } else if (body === 'coupe') {
      ctx.moveTo(-len / 2 + 4, -wid / 2);
      ctx.lineTo(len / 2 - 8, -wid / 2);
      ctx.lineTo(len / 2, -wid / 2 + 6);
      ctx.lineTo(len / 2, wid / 2 - 6);
      ctx.lineTo(len / 2 - 8, wid / 2);
      ctx.lineTo(-len / 2 + 4, wid / 2);
      ctx.quadraticCurveTo(-len / 2 - 4, 0, -len / 2 + 4, -wid / 2);
    } else {
      ctx.moveTo(-len / 2, -wid / 2 + 4);
      ctx.lineTo(-len / 2 + 10, -wid / 2);
      ctx.lineTo(len / 2 - 6, -wid / 2);
      ctx.lineTo(len / 2, 0);
      ctx.lineTo(len / 2 - 6, wid / 2);
      ctx.lineTo(-len / 2 + 10, wid / 2);
      ctx.lineTo(-len / 2, wid / 2 - 4);
      ctx.closePath();
    }
    ctx.fill();
    // Cockpit and details.
    ctx.fillStyle = 'rgba(16, 20, 28, 0.85)';
    ctx.beginPath();
    ctx.roundRect(-4, -wid / 2 + 4, 14, wid - 8, 4);
    ctx.fill();
    ctx.fillStyle = car.def.dark;
    ctx.fillRect(-len / 2 + 2, -wid / 2, 4, wid);
    if (body === 'coupe' || body === 'longtail') {
      ctx.fillRect(-len / 2, -wid / 2 - 2, 4, wid + 4);
    }
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(len / 2 - 2, -wid / 2 + 3, 2, 4);
    ctx.fillRect(len / 2 - 2, wid / 2 - 7, 2, 4);
    // Race number.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16161c';
    ctx.font = 'bold 9px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.position ?? 8), -2, 0.5);
    ctx.restore();
    // The player gets a marker so the eye finds them in the pack.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 34);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const p of particles.smoke) {
      const alpha = 0.35 * (1 - p.age / p.life);
      ctx.fillStyle = `rgba(226, 226, 226, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const p of particles.sparks) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
    }
    ctx.stroke();
  }

  // ---- HUD ----

  panel(x, y, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(14, 18, 26, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawHud(game) {
    const ctx = this.ctx;
    const race = game.race;
    const player = race.playerCar();
    ctx.textBaseline = 'alphabetic';

    // Top left: lap, position, times.
    this.panel(16, 14, 250, 108);
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 50);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(`P${player.position ?? 8}/8`, 168, 50);
    ctx.fillStyle = '#c9d1d9';
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText(`TIME ${formatTime(race.time)}`, 30, 78);
    ctx.fillText(`BEST ${formatTime(player.bestLapTime)}`, 30, 102);

    // Top right: speed and boost.
    this.panel(VIEW_WIDTH - 236, 14, 220, 108);
    const kmh = Math.round(player.speed * 0.42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${kmh}`, VIEW_WIDTH - 66, 62);
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#c9d1d9';
    ctx.fillText('km/h', VIEW_WIDTH - 30, 62);
    ctx.fillStyle = '#2b3242';
    ctx.fillRect(VIEW_WIDTH - 222, 78, 192, 10);
    ctx.fillStyle = player.boost > 0.98 ? '#f2c14e' : '#2ec4b6';
    ctx.fillRect(VIEW_WIDTH - 222, 78, 192 * player.boost, 10);
    ctx.fillStyle = '#c9d1d9';
    ctx.font = '13px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(player.boost > 0.98 ? 'BOOST READY — hold SHIFT' : 'DRIFT TO CHARGE BOOST', VIEW_WIDTH - 222, 108);

    // Right: the field, live.
    const standings = race.standings();
    const rowH = 24;
    this.panel(VIEW_WIDTH - 236, 136, 220, 26 + rowH * standings.length);
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillStyle = '#f2c14e';
    ctx.textAlign = 'left';
    ctx.fillText('FIELD', VIEW_WIDTH - 222, 158);
    standings.forEach((car, i) => {
      const y = 158 + (i + 1) * rowH;
      ctx.fillStyle = car.isPlayer ? '#ffffff' : '#c9d1d9';
      ctx.font = (car.isPlayer ? 'bold ' : '') + '14px Arial, sans-serif';
      const gap = car.isPlayer
        ? ''
        : car.finished
          ? formatTime(car.finishTime)
          : `+${((race.player.totalProgress - car.totalProgress) / 100).toFixed(1)}m`;
      ctx.fillText(`${i + 1}. ${car.name}`, VIEW_WIDTH - 222, y);
      ctx.textAlign = 'right';
      ctx.fillText(gap, VIEW_WIDTH - 30, y);
      ctx.textAlign = 'left';
    });

    this.drawMinimap(game);

    if (race.state === 'countdown') this.drawCountdown(race);
    if (player.offTrack && race.state === 'racing') {
      ctx.fillStyle = 'rgba(242, 193, 78, 0.95)';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING', VIEW_WIDTH / 2, VIEW_HEIGHT - 24);
    }
  }

  drawMinimap(game) {
    const ctx = this.ctx;
    const track = game.race.track;
    const b = track.bounds;
    const w = 190;
    const h = 130;
    const x0 = VIEW_WIDTH - w - 16;
    const y0 = VIEW_HEIGHT - h - 16;
    this.panel(x0 - 8, y0 - 8, w + 16, h + 16);
    const scale = Math.min(w / (b.maxX - b.minX), h / (b.maxY - b.minY));
    const ox = x0 + (w - (b.maxX - b.minX) * scale) / 2;
    const oy = y0 + (h - (b.maxY - b.minY) * scale) / 2;
    const mapX = (x) => ox + (x - b.minX) * scale;
    const mapY = (y) => oy + (y - b.minY) * scale;
    ctx.strokeStyle = '#e8e4d8';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      if (i === 0) ctx.moveTo(mapX(s.x), mapY(s.y));
      else ctx.lineTo(mapX(s.x), mapY(s.y));
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of game.race.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(mapX(car.x), mapY(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#16161c';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  drawCountdown(race) {
    const ctx = this.ctx;
    const n = Math.ceil(race.countdown);
    const label = race.countdown > 0.2 ? String(Math.max(1, n - 1)) : 'GO!';
    ctx.fillStyle = 'rgba(14, 18, 26, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    // Start lights.
    const cx = VIEW_WIDTH / 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = race.lights > i ? '#e5484d' : '#3a4152';
      ctx.beginPath();
      ctx.arc(cx - 56 + i * 56, 190, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 110px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, 400);
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('HOLD UP TO LAUNCH — BRAKE LATE, DRIFT THE CORNERS', cx, 452);
  }

  // ---- menus ----

  drawMenu(game) {
    const ctx = this.ctx;
    this.buttons = [];
    const race = game.race;
    // The track behind the menu, dimmed, so the game is visible from the start.
    this.drawWorld(game, 0.016);
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('TERRACE GP', VIEW_WIDTH / 2, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('A hillside circuit racer — 3 laps, 8 cars, brake late, drift everything', VIEW_WIDTH / 2, 144);

    // Track cards.
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#c9d1d9';
    ctx.textAlign = 'left';
    ctx.fillText('TRACK', 90, 196);
    TRACKS.forEach((t, i) => {
      const x = 90 + i * 380;
      const y = 206;
      const selected = game.trackIndex === i;
      ctx.fillStyle = selected ? 'rgba(242, 193, 78, 0.22)' : 'rgba(14, 18, 26, 0.72)';
      ctx.beginPath();
      ctx.roundRect(x, y, 360, 92, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#f2c14e' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(t.name, x + 16, y + 30);
      ctx.fillStyle = '#f2c14e';
      ctx.font = 'bold 14px Arial, sans-serif';
      ctx.fillText(t.place, x + 16, y + 54);
      ctx.fillStyle = '#c9d1d9';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText(t.blurb, x + 16, y + 76);
      this.buttons.push({ id: `track:${i}`, x, y, w: 360, h: 92 });
    });

    // Car cards.
    ctx.fillStyle = '#c9d1d9';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText('CAR', 90, 336);
    CARS.forEach((c, i) => {
      const x = 90 + i * 380;
      const y = 346;
      const selected = game.carIndex === i;
      ctx.fillStyle = selected ? 'rgba(242, 193, 78, 0.22)' : 'rgba(14, 18, 26, 0.72)';
      ctx.beginPath();
      ctx.roundRect(x, y, 360, 92, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? '#f2c14e' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = selected ? 3 : 1;
      ctx.stroke();
      // A top-down look at the car.
      ctx.save();
      ctx.translate(x + 40, y + 46);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(-22, -11, 44, 22, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(16,20,28,0.85)';
      ctx.beginPath();
      ctx.roundRect(-4, -7, 13, 14, 3);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.name, x + 74, y + 30);
      ctx.fillStyle = '#c9d1d9';
      ctx.font = '14px Arial, sans-serif';
      ctx.fillText(c.blurb, x + 74, y + 54);
      ctx.fillStyle = '#f2c14e';
      ctx.font = 'bold 13px Arial, sans-serif';
      const gripWord = c.grip >= 1.1 ? 'High grip' : c.grip >= 1 ? 'Balanced grip' : 'Loose tail';
      ctx.fillText(`Top ${Math.round(c.topSpeed * 0.42)} km/h · ${gripWord}`, x + 74, y + 76);
      this.buttons.push({ id: `car:${i}`, x, y, w: 360, h: 92 });
    });

    // Start button.
    const bx = VIEW_WIDTH / 2 - 150;
    const by = 478;
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.roundRect(bx, by, 300, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#16161c';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('START RACE', VIEW_WIDTH / 2, by + 42);
    this.buttons.push({ id: 'start', x: bx, y: by, w: 300, h: 64 });

    ctx.fillStyle = '#c9d1d9';
    ctx.font = '16px Arial, sans-serif';
    ctx.fillText('Arrows / WASD drive · Space drifts · Shift spends boost · R restarts · M mutes', VIEW_WIDTH / 2, 584);
    ctx.fillText('Enter starts the race · Click a track or a car to change it', VIEW_WIDTH / 2, 610);
    if (game.bestLap) {
      ctx.fillStyle = '#f2c14e';
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.fillText(`Your best lap on this track: ${formatTime(game.bestLap)}`, VIEW_WIDTH / 2, 644);
    }
  }

  drawResults(game) {
    const ctx = this.ctx;
    const race = game.race;
    this.buttons = [];
    this.drawWorld(game, 0.016);
    ctx.fillStyle = 'rgba(10, 14, 20, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const standings = race.standings();
    const playerPos = standings.findIndex((c) => c.isPlayer) + 1;

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `P${playerPos} — RACE OVER`, VIEW_WIDTH / 2, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText(`${race.track.def.name} · ${race.track.def.place} · ${TOTAL_LAPS} laps · your best lap ${formatTime(race.player.bestLapTime)}`, VIEW_WIDTH / 2, 130);

    const x = VIEW_WIDTH / 2 - 330;
    let y = 176;
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillStyle = '#c9d1d9';
    ctx.textAlign = 'left';
    ctx.fillText('POS', x, y);
    ctx.fillText('DRIVER', x + 70, y);
    ctx.fillText('CAR', x + 220, y);
    ctx.textAlign = 'right';
    ctx.fillText('TIME', x + 660, y);
    y += 12;
    standings.forEach((car, i) => {
      y += 34;
      ctx.fillStyle = car.isPlayer ? 'rgba(242, 193, 78, 0.2)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(x - 12, y - 24, 684, 30);
      ctx.fillStyle = car.isPlayer ? '#f2c14e' : '#ffffff';
      ctx.font = (car.isPlayer ? 'bold ' : '') + '19px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`P${i + 1}`, x, y);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(x + 56, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, x + 70, y);
      ctx.fillText(car.def.name, x + 220, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime), x + 660, y);
    });

    const again = { id: 'again', x: VIEW_WIDTH / 2 - 310, y: y + 46, w: 300, h: 56 };
    const change = { id: 'menu', x: VIEW_WIDTH / 2 + 10, y: y + 46, w: 300, h: 56 };
    for (const b of [again, change]) {
      ctx.fillStyle = b.id === 'again' ? '#f2c14e' : 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.fillStyle = b.id === 'again' ? '#16161c' : '#ffffff';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.id === 'again' ? 'RACE AGAIN' : 'CHANGE TRACK', b.x + b.w / 2, b.y + 37);
      this.buttons.push(b);
    }
  }
}
