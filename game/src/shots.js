// Staged screenshot scenes: ?shot=race|start|drift|finish&seed=N renders one
// fixed, deterministic scene through the game's own render code, so the
// screenshots are real renders of this game and reproducible from the seed.
// Nothing here changes how the game plays; it only poses a moment in it.

import { CARS, TRACKS } from './config.js';
import { Race } from './race.js';
import { driveRival } from './rivals.js';
import { Track } from './track.js';
import { makeRng, randomIn } from './rng.js';

function spreadField(race, seconds) {
  // Let the race run on its own for a while so the field spreads out.
  // The player drives itself here too, on the same rival line.
  const dt = 1 / 60;
  const steps = Math.floor(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    race.state = 'racing';
    race.countdown = 0;
    const playerInput = driveRival(race.player, race.player, race.track, race.player.totalProgress, dt);
    race.step(playerInput, dt, race.particles);
  }
}

function poseDrift(race) {
  // Park the player sideways across a corner exit, tail out, smoke up.
  // The lap and position stay exactly as the spread left them.
  const player = race.playerCar();
  const near = race.track.nearest(player.x, player.y, player.nearestIndex);
  player.angle = near.angle + 0.7;
  player.vx = Math.cos(player.angle) * 320;
  player.vy = Math.sin(player.angle) * 320;
  player.speed = Math.hypot(player.vx, player.vy);
  player.drifting = true;
  player.boost = 1;
  const bx = player.x - Math.cos(player.angle) * 16;
  const by = player.y - Math.sin(player.angle) * 16;
  // Smoke trails behind the car, not on top of it: a line of puffs
  // streaming back from the rear wheels.
  for (let i = 0; i < 12; i += 1) {
    const back = randomIn(race.rng, 10, 70);
    const side = randomIn(race.rng, -24, 24);
    const px = bx - Math.cos(player.angle) * back - Math.sin(player.angle) * side;
    const py = by - Math.sin(player.angle) * back + Math.cos(player.angle) * side;
    race.particles.puffSmoke(px, py, -player.vx * 0.15, -player.vy * 0.15, 1);
  }
  race.particles.laySkid(player.x - 120, player.y - 40, player.x, player.y);
  race.particles.laySkid(player.x - 110, player.y - 10, player.x + 10, player.y + 30);
  race.updatePositions();
}

export function stageShot(game, shot, seed) {
  const rng = makeRng(seed * 1013 + 7);
  game.shotZoom = 1;
  game.state = 'racing';
  game.trackIndex = shot === 'finish' ? 1 : 0;
  game.carIndex = 1;
  const track = new Track(TRACKS[game.trackIndex]);
  const race = new Race(track, CARS[game.carIndex], seed);
  race.particles = game.particles;
  game.race = race;

  if (shot === 'start') {
    game.state = 'racing';
    race.state = 'countdown';
    race.countdown = 1.6;
    race.lights = 2;
    game.shotZoom = 0.62;
    return;
  }

  if (shot === 'race') {
    spreadField(race, 14);
    game.shotZoom = 0.58;
    return;
  }

  if (shot === 'drift') {
    spreadField(race, 26);
    poseDrift(race);
    game.shotZoom = 0.85;
    return;
  }

  if (shot === 'finish') {
    // A finished race: the player takes the flag in P2, table ready.
    spreadField(race, 26);
    for (const car of race.cars) {
      car.finished = true;
      car.finishTime = 178 + race.cars.indexOf(car) * 2.4;
      car.lap = 4;
    }
    // Put the player second: swap its time with the runner-up's.
    const player = race.playerCar();
    const runnerUp = race.cars.find((c) => !c.isPlayer && Math.abs(c.finishTime - 180.4) < 0.01);
    if (runnerUp) {
      const tmp = player.finishTime;
      player.finishTime = runnerUp.finishTime;
      runnerUp.finishTime = tmp;
    }
    race.player.bestLapTime = 58.214;
    race.state = 'finished';
    race.results = [...race.cars];
    game.state = 'results';
    game.shotZoom = 0.7;
    return;
  }

  // Default: the race shot.
  spreadField(race, 14);
  game.shotZoom = 0.58;
}
