// Terrace GP — boot and the frame loop. The game object holds the menu
// choices, the race, the sound bank and the particles; main.js steps the race,
// answers clicks and hands each frame to the renderer.

import { CARS, TRACKS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { stageShot } from './shots.js';
import { Track } from './track.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const renderer = new Renderer(canvas);
const sounds = new SoundBank();
const particles = new Particles();

const game = {
  state: 'menu', // menu | racing | results
  trackIndex: 0,
  carIndex: 1,
  race: null,
  particles,
  sounds,
  shotZoom: null,
  frozen: false,
  bestLap: 0,
};

function loadBestLap() {
  try {
    const raw = localStorage.getItem(`terrace-gp-best-${TRACKS[game.trackIndex].id}`);
    game.bestLap = raw ? Number(raw) : 0;
  } catch {
    game.bestLap = 0;
  }
}

function saveBestLap(seconds) {
  if (!seconds || seconds <= 0) return;
  if (game.bestLap && seconds >= game.bestLap) return;
  game.bestLap = seconds;
  try {
    localStorage.setItem(`terrace-gp-best-${TRACKS[game.trackIndex].id}`, String(seconds));
  } catch {
    // Private browsing or a host that blocks storage: the lap still shows.
  }
}

function newRace() {
  particles.reset();
  const track = new Track(TRACKS[game.trackIndex]);
  const race = new Race(track, CARS[game.carIndex], (Date.now() % 2147483647) || 1);
  race.particles = particles;
  game.race = race;
  game.state = 'racing';
  game.shotZoom = null;
  sounds.countdown();
  announce('Race starting. Three laps, eight cars.');
}

function backToMenu() {
  game.state = 'menu';
  loadBestLap();
  // A fresh preview race sits behind the menu so the track shows through.
  const track = new Track(TRACKS[game.trackIndex]);
  const preview = new Race(track, CARS[game.carIndex], 7);
  preview.particles = particles;
  preview.state = 'countdown';
  preview.countdown = 2.4;
  preview.lights = 1;
  game.race = preview;
  game.shotZoom = 0.62;
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    sounds.unlock();
    for (const button of renderer.buttons) {
      if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
        if (button.id === 'start' || button.id === 'again') {
          newRace();
        } else if (button.id === 'menu') {
          backToMenu();
        } else if (button.id.startsWith('track:')) {
          game.trackIndex = Number(button.id.slice(6));
          loadBestLap();
          backToMenu();
        } else if (button.id.startsWith('car:')) {
          game.carIndex = Number(button.id.slice(4));
          backToMenu();
        }
        break;
      }
    }
  }
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_WIDTH, window.innerHeight / VIEW_HEIGHT);
  canvas.style.width = `${Math.floor(VIEW_WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_HEIGHT * scale)}px`;
}

let lastTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  handleClicks();
  if (input.wasPressed('enter') && (game.state === 'menu' || game.state === 'results')) {
    newRace();
  }
  if (input.wasPressed('m')) {
    sounds.toggleMute();
  }
  if (input.wasPressed('r') && game.state === 'racing') {
    newRace();
  }

  if (game.state === 'racing' && !game.frozen) {
    const race = game.race;
    const wasCountdown = race.state === 'countdown';
    race.step(input.drive(), dt, particles);
    if (wasCountdown && race.state === 'racing') announce('Go!');
    const player = race.playerCar();
    sounds.setEngine(Math.min(1, player.speed / 620), race.state === 'racing');
    sounds.setSkid(player.drifting && race.state === 'racing');
    if (race.state === 'finished') {
      saveBestLap(player.bestLapTime);
      sounds.fanfare();
      announce(`Race over. You finished P${player.position} of 8.`);
      game.state = 'results';
    }
  }
  // A frozen staged scene keeps its smoke and sparks exactly as posed.
  if (!game.frozen) particles.step(dt);

  if (game.state === 'menu') renderer.drawMenu(game);
  else if (game.state === 'results') renderer.drawResults(game);
  else {
    renderer.drawWorld(game, dt);
    renderer.drawHud(game);
  }

  input.endFrame();
  requestAnimationFrame(frame);
}

function boot() {
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  // A handle for play-testing from the console; the game never reads it.
  window.__terraceGame = game;
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  loadBestLap();
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    const seed = Number(params.get('seed') ?? 1) || 1;
    game.frozen = true;
    stageShot(game, shot, seed);
    if (game.state === 'racing') {
      // The staged scene renders through the race path, frozen in place.
    }
  } else {
    backToMenu();
  }
  requestAnimationFrame(frame);
}

boot();
