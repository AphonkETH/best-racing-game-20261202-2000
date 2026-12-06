// The race itself: the grid, the countdown lights, lap counting, positions,
// lap times and the results table. One Race object owns the cars and the
// clock; main.js owns the menu around it.

import { CARS, FIELD_SIZE, RIVALS, TOTAL_LAPS } from './config.js';
import { makeCar, separateCars, stepCar } from './physics.js';
import { driveRival } from './rivals.js';
import { makeRng, randomIn } from './rng.js';

export class Race {
  constructor(track, carDef, seed = 1) {
    this.track = track;
    this.carDef = carDef;
    this.rng = makeRng(seed);
    this.cars = [];
    this.state = 'countdown'; // countdown | racing | finished
    this.countdown = 3.2;
    this.lights = 0;
    this.time = 0;
    this.results = [];
    this.playerIndex = 0;
    this.buildGrid();
  }

  buildGrid() {
    const rivals = [...RIVALS];
    // Shuffle the rival order so the grid is never the same twice.
    for (let i = rivals.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.rng() * (i + 1));
      [rivals[i], rivals[j]] = [rivals[j], rivals[i]];
    }
    const defs = [this.carDef];
    const names = ['YOU'];
    const colors = [this.carDef.color];
    for (let i = 0; i < FIELD_SIZE - 1; i += 1) {
      const rival = rivals[i];
      defs.push(CARS[(i + 1) % CARS.length]);
      names.push(rival.name);
      colors.push(rival.color);
    }
    // The player starts last, so the race is a climb through the field.
    const order = defs.map((_, i) => i);
    order.sort((a, b) => (a === 0 ? 1 : 0) - (b === 0 ? 1 : 0));
    this.cars = order.map((orig, slot) => {
      const spot = this.track.gridSpot(slot);
      const car = makeCar(defs[orig], spot.x, spot.y, spot.angle);
      car.name = names[orig];
      car.color = colors[orig];
      car.isPlayer = orig === 0;
      car.skill = orig === 0 ? 1 : rivals[orig - 1].skill;
      car.lineOffset = orig === 0 ? 0 : randomIn(this.rng, -52, 52);
      car.wobblePhase = this.rng() * Math.PI * 2;
      car.nearestIndex = this.track.nearest(car.x, car.y, 0).index;
      car.started = false;
      car.prevDist = null;
      if (car.isPlayer) this.playerIndex = slot;
      return car;
    });
    this.player = this.cars[this.playerIndex];
  }

  playerCar() {
    return this.player;
  }

  // A car's race progress: laps completed, then distance along this lap.
  raceProgress(car) {
    return (car.lap - 1) * this.track.length + car.progressDistance;
  }

  step(playerInput, dt, particles) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      this.lights = this.countdown > 2.2 ? 1 : this.countdown > 1.2 ? 2 : this.countdown > 0.2 ? 3 : 0;
      if (this.countdown <= 0) {
        this.state = 'racing';
        for (const car of this.cars) {
          car.lapStartTime = 0;
          car.progressDistance = 0;
          car.totalProgress = 0;
        }
      }
      return;
    }
    if (this.state !== 'racing') return;
    this.time += dt;

    for (const car of this.cars) {
      if (car.finished) continue;
      const input = car.isPlayer
        ? playerInput
        : driveRival(car, car, this.track, this.player.totalProgress, dt);
      const prevX = car.x;
      const prevY = car.y;
      const near = stepCar(car, input, dt, this.track);
      car.progressDistance = near.dist;
      car.totalProgress = this.raceProgress(car);

      // Crossing the start line with the lap behind us counts a lap.
      const prevProgress = car.prevDist ?? near.dist;
      if (prevProgress > this.track.length * 0.92 && near.dist < this.track.length * 0.08) {
        this.crossLine(car);
      }
      car.prevDist = near.dist;

      // Effects: smoke and skid marks while drifting, sparks on the wall.
      if (car.drifting) {
        const bx = car.x - Math.cos(car.angle) * 16;
        const by = car.y - Math.sin(car.angle) * 16;
        particles.puffSmoke(bx, by, -car.vx * 0.3, -car.vy * 0.3, 2);
        particles.laySkid(prevX, prevY, car.x, car.y);
      }
      if (car.scraping) {
        particles.burstSparks(car.x, car.y, 2);
      }
      if (car.offTrack && car.speed > 200) {
        particles.puffSmoke(car.x, car.y, 0, 0, 1);
      }
    }

    // Cars bump each other instead of driving through.
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        separateCars(this.cars[i], this.cars[j]);
      }
    }

    // Positions, best first.
    this.updatePositions();

    if (this.player.finished) {
      this.finishTimer = (this.finishTimer ?? 0) + dt;
      if (this.results.length === this.cars.length || this.finishTimer > 25) {
        for (const car of this.standings()) {
          if (!car.finished) {
            car.finished = true;
            car.finishTime = this.time;
            this.results.push(car);
          }
        }
        this.state = 'finished';
      }
    }
  }

  crossLine(car) {
    if (car.finished) return;
    // The first crossing is the start of lap 1, not the end of one: the
    // grid sits behind the line, so every car crosses it once to begin.
    if (!car.started) {
      car.started = true;
      car.lapStartTime = this.time;
      return;
    }
    const lapTime = this.time - car.lapStartTime;
    car.lastLapTime = lapTime;
    if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
    car.lapStartTime = this.time;
    car.lap += 1;
    if (car.lap > TOTAL_LAPS) {
      car.finished = true;
      car.finishTime = this.time;
      this.results.push(car);
    }
  }

  updatePositions() {
    // Finished cars hold their finish order; the rest rank by progress.
    // (A car that stops at the flag must not slide down the order while the
    // field behind it keeps racing.)
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    order.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  // Standings right now, best first.
  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
  }
}
