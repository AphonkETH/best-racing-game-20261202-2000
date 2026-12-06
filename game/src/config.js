// Terrace GP — a hillside circuit racer. Static numbers, car roster and track
// definitions live here; nothing in this file moves, draws or listens.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

// One race: three laps, eight cars on the grid, the player included.
export const TOTAL_LAPS = 3;
export const FIELD_SIZE = 8;

// How fast the cars feel, in world units per second.
export const CAR_TOP_SPEED = 560;
export const CAR_ACCEL = 420;
export const CAR_BRAKE = 640;
export const CAR_REVERSE_SPEED = 140;

// Steering: radians per second at full lock, scaled by speed in physics.
export const STEER_RATE = 2.6;

// A handbrake drift loosens the rear end and lays smoke; drifting charges boost.
export const DRIFT_GRIP = 0.55;
export const BOOST_TOP_SPEED = 720;
export const BOOST_DRAIN_PER_SECOND = 0.55;
export const DRIFT_CHARGE_PER_SECOND = 0.45;

// Leaving the asphalt costs speed; the wall costs more.
export const OFF_TRACK_DRAG = 0.55;
export const OFF_TRACK_TOP_SPEED = 260;
export const WALL_SCRAPE_LOSS = 0.35;

// Rubber-banding keeps the field close for a whole race: a rival a lap
// behind gains a little, one ahead loses a little.
export const RUBBER_BAND = 0.00012;

// Three cars that play differently, told apart by silhouette and colour.
export const CARS = [
  {
    id: 'kancil',
    name: 'Kancil Hatch',
    body: 'hatch',
    color: '#2ec4b6',
    dark: '#17807a',
    topSpeed: 520,
    accel: 500,
    grip: 1.12,
    blurb: 'Quick off the line, tops out early.',
  },
  {
    id: 'komodo',
    name: 'Komodo Coupe',
    body: 'coupe',
    color: '#e4572e',
    dark: '#9c2f14',
    topSpeed: 580,
    accel: 420,
    grip: 1.0,
    blurb: 'Fast everywhere, best nowhere.',
  },
  {
    id: 'garuda',
    name: 'Garuda GT',
    body: 'longtail',
    color: '#f2a007',
    dark: '#a86e00',
    topSpeed: 640,
    accel: 350,
    grip: 0.9,
    blurb: 'Slow to wake, unstoppable flat out.',
  },
];

// Rival drivers: a name, a colour and how hard they push.
export const RIVALS = [
  { name: 'SARI', color: '#7b5cff', skill: 0.97 },
  { name: 'BIMO', color: '#ff5d8f', skill: 0.95 },
  { name: 'DEWI', color: '#38b000', skill: 0.93 },
  { name: 'AGUS', color: '#00a8e8', skill: 0.91 },
  { name: 'RINA', color: '#ff7b00', skill: 0.89 },
  { name: 'JOKO', color: '#b388ff', skill: 0.87 },
  { name: 'PUTRI', color: '#ef476f', skill: 0.85 },
];

// Tracks are closed loops: control points the centreline threads through.
// halfWidth is the asphalt half-width; palette paints the hillside around it.
export const TRACKS = [
  {
    id: 'terrace',
    name: 'Terrace Loop',
    place: 'Ubud Hillside',
    points: [
      [0, -620], [420, -560], [760, -380], [880, -40], [700, 260],
      [760, 560], [420, 700], [0, 620], [-420, 700], [-760, 540],
      [-880, 180], [-700, -160], [-820, -480], [-420, -640],
    ],
    halfWidth: 92,
    ground: '#5da24a',
    groundDark: '#4c8a3d',
    terrace: '#6fb457',
    asphalt: '#3d3a4a',
    curbA: '#e8e4d8',
    curbB: '#c0392b',
    accent: '#f2c14e',
    blurb: 'Flowing sweepers: brake late, carry speed.',
  },
  {
    id: 'river',
    name: 'River Hairpin',
    place: 'Citarum Bend',
    points: [
      [0, -560], [360, -520], [620, -300], [560, 40], [760, 240],
      [620, 520], [260, 620], [80, 380], [-160, 560], [-520, 620],
      [-780, 420], [-620, 120], [-820, -160], [-560, -460], [-220, -620],
    ],
    halfWidth: 84,
    ground: '#4f9d6b',
    groundDark: '#3f8457',
    terrace: '#5fb27e',
    asphalt: '#40384a',
    curbA: '#e8e4d8',
    curbB: '#247ba0',
    accent: '#7fd1ff',
    blurb: 'Two hairpins, then a long river straight.',
  },
  {
    id: 'ridge',
    name: 'Ridge Sprint',
    place: 'Bromo Ridge',
    points: [
      [0, -520], [520, -480], [860, -220], [820, 160], [480, 380],
      [520, 620], [120, 680], [-240, 520], [-620, 640], [-880, 380],
      [-840, -60], [-560, -320], [-720, -560], [-280, -640],
    ],
    halfWidth: 100,
    ground: '#c98a4b',
    groundDark: '#b5773a',
    terrace: '#d99e5c',
    asphalt: '#453a33',
    curbA: '#efe6cf',
    curbB: '#8e44ad',
    accent: '#ff9f43',
    blurb: 'Flat-out sweepers, wide and fast.',
  },
];
