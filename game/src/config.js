// NEON VOID tuning constants and shared helpers.
// Every number that shapes how the game feels lives here so the other
// modules stay about behaviour, not magic values.

export const VIEW_W = 1024;
export const VIEW_H = 768;

export const PLAYER = {
  radius: 14,
  speed: 305,
  accel: 2600,
  friction: 6.5,
  fireInterval: 0.125,
  bulletSpeed: 740,
  bulletLife: 0.85,
  bulletRadius: 4,
  dashTime: 0.16,
  dashSpeed: 980,
  dashCooldown: 1.15,
  invulnTime: 2.0,
  startLives: 3,
  maxLives: 6,
  extraLifeEvery: 10000,
};

export const COMBO = {
  window: 3.0,
  killsPerStep: 2,
  maxMult: 8,
  riskRange: 130,
};

export const ENEMY_KINDS = {
  chaser: {
    label: 'CHASER',
    color: '#ff2e88',
    radius: 15,
    hp: 1,
    speed: 128,
    points: 100,
  },
  spinner: {
    label: 'SPINNER',
    color: '#ff9f1c',
    radius: 17,
    hp: 3,
    speed: 84,
    points: 250,
    keepDistance: 265,
    shootEvery: 2.1,
    bulletSpeed: 265,
  },
  splitter: {
    label: 'SPLITTER',
    color: '#3dff6e',
    radius: 19,
    hp: 2,
    speed: 66,
    points: 200,
  },
  mini: {
    label: 'CHASER',
    color: '#ff7ab8',
    radius: 9,
    hp: 1,
    speed: 178,
    points: 50,
  },
  dart: {
    label: 'DART',
    color: '#22d3ee',
    radius: 12,
    hp: 1,
    speed: 105,
    points: 150,
    lungeSpeed: 520,
    lungeTime: 0.42,
    windupTime: 0.55,
    restTime: 0.8,
  },
};

export const COLORS = {
  bg: '#050510',
  grid: '#141433',
  player: '#e8f6ff',
  playerGlow: '#38bdf8',
  bullet: '#fef08a',
  enemyBullet: '#fda4af',
  text: '#f8fafc',
  dim: '#94a3b8',
  accent: '#22d3ee',
  warn: '#f87171',
  gold: '#facc15',
};

// A tiny deterministic PRNG so screenshots and replays are stable.
// mulberry32: 32-bit state, period 2^32, good enough for game jitter.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Wave composition: readable escalation. Early waves teach one shape at
// a time; later waves mix everything and speed creeps up.
export function wavePlan(wave) {
  const plan = [];
  const add = (kind, n) => {
    for (let i = 0; i < n; i++) plan.push(kind);
  };
  add('chaser', 4 + wave * 2);
  if (wave >= 2) add('spinner', 1 + Math.floor(wave / 2));
  if (wave >= 3) add('splitter', 1 + Math.floor(wave / 2));
  if (wave >= 4) add('dart', wave - 2);
  if (wave >= 6) add('chaser', wave);
  if (wave >= 8) add('spinner', 2);
  return plan;
}

export function waveSpeedScale(wave) {
  return 1 + Math.min(0.85, (wave - 1) * 0.055);
}

export function waveClearBonus(wave) {
  return 250 + wave * 50;
}
