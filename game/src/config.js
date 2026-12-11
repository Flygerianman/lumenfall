// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Survive this many waves and the light is held: the victory screen. */
export const WIN_WAVE = 10;

export const PLAYER = {
  radius: 13,
  speed: 300,
  accel: 2600,
  drag: 6.5,
  maxHealth: 3,
  fireInterval: 0.16,
  bulletSpeed: 620,
  bulletRadius: 4,
  damage: 1,
  dashSpeed: 950,
  dashTime: 0.16,
  dashCooldown: 2.4,
  invulnerable: 1.2,
  pickupRadius: 70,
  shardMagnet: 260,
};

export const ENEMY = {
  mote: { radius: 13, speed: 62, health: 1, score: 10, shards: 1, damage: 1 },
  hunter: { radius: 16, speed: 118, health: 2, score: 20, shards: 2, damage: 1 },
  splitter: { radius: 22, speed: 52, health: 3, score: 30, shards: 3, damage: 1 },
  weaver: { radius: 17, speed: 84, health: 3, score: 40, shards: 2, damage: 1, shotInterval: 2.8, orbSpeed: 170 },
  gloomlord: { radius: 46, speed: 42, health: 26, score: 250, shards: 14, damage: 2 },
};

export const SHARD = { radius: 6, score: 5, lifetime: 12 };

export const BULLET = { enemyRadius: 6, enemySpeed: 170 };

/** Points for clearing a wave, plus a bonus per wave cleared. */
export const WAVE_CLEAR = { base: 50, perWave: 25 };

/** The upgrade cards offered between waves. id, name, one-line effect, and what it changes. */
export const UPGRADES = [
  { id: 'rapid', name: 'Rapid Coil', blurb: 'Fire 22% faster', apply: (p) => { p.fireInterval *= 0.78; } },
  { id: 'split', name: 'Split Shot', blurb: '+1 bullet per shot', apply: (p) => { p.shots += 1; } },
  { id: 'aegis', name: 'Aegis Plating', blurb: '+1 shield, restored now', apply: (p) => { p.maxShield += 1; p.shield = p.maxShield; } },
  { id: 'swift', name: 'Swift Thrusters', blurb: 'Move 14% faster', apply: (p) => { p.speed *= 1.14; } },
  { id: 'heavy', name: 'Heavy Rounds', blurb: '+40% bullet damage', apply: (p) => { p.damage *= 1.4; } },
  { id: 'magnet', name: 'Magnet Core', blurb: 'Shards fly to you from farther', apply: (p) => { p.pickupRadius *= 1.9; } },
  { id: 'dash', name: 'Dash Capacitor', blurb: 'Dash recharges 30% faster', apply: (p) => { p.dashCooldownMax *= 0.7; } },
  { id: 'repair', name: 'Light Mend', blurb: 'Restore 1 hull, +25 score', apply: (p) => { p.health = Math.min(p.maxHealth, p.health + 1); } },
];

export const PALETTE = {
  backdrop: '#07080f',
  arena: '#0b0e1c',
  grid: '#161c33',
  gridBright: '#1e2647',
  star: '#8fa3ff',
  player: '#ffe9a3',
  playerCore: '#fff7d6',
  bullet: '#ffd76a',
  shard: '#7df9d4',
  shardCore: '#d8fff2',
  mote: '#b06cff',
  hunter: '#ff5d8f',
  splitter: '#c86bff',
  weaver: '#7d6bff',
  gloomlord: '#ff3d5e',
  orb: '#e05cff',
  text: '#eef1ff',
  muted: '#9aa3c7',
  panel: '#12162b',
  panelEdge: '#2b3560',
  gold: '#f2c94c',
  danger: '#ff4d6d',
  heal: '#7df9d4',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lumenfall.best';
