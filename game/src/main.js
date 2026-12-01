// NEON VOID boot, game loop, and state machine.
// States: title -> playing <-> paused -> over -> playing ...
// Shot mode (?shot=...) renders one deterministic frame for screenshots.

import { VIEW_W, VIEW_H, makeRng } from './config.js';
import { Input } from './input.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Bleeper } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = parseInt(params.get('seed') || '0', 10);
const waveParam = parseInt(params.get('wave') || '0', 10);

const audio = new Bleeper();
const input = new Input(canvas);
input.onFirstInteraction = () => audio.unlock();

const rng = makeRng(seedParam > 0 ? seedParam * 2654435761 : (Date.now() % 2147483647) + 1);
const world = new World(rng, shot ? null : audio);
const renderer = new Renderer(ctx);

let mode = 'title';
let frozen = false;

function restart() {
  world.reset();
  mode = 'playing';
}

// --- Shot mode: pre-place a rich, deterministic scene, then freeze. ---

function autopilotInput(t) {
  // A stand-in pilot for screenshots: orbit the centre, aim at the
  // nearest hostile, keep firing. Uses the same Input shape the world
  // already polls, so the frame is honest gameplay.
  const p = world.player;
  let nearest = null;
  let best = Infinity;
  for (const e of world.enemies) {
    const d = (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y);
    if (d < best) {
      best = d;
      nearest = e;
    }
  }
  const fake = {
    mouseX: nearest ? nearest.x : VIEW_W / 2,
    mouseY: nearest ? nearest.y : VIEW_H / 2 - 200,
    firing: true,
    dashing: false,
    moveVector() {
      // Slow orbit around the arena centre, leaning away from crowds.
      const cx = VIEW_W / 2;
      const cy = VIEW_H / 2;
      const a = t * 0.55;
      const tx = cx + Math.cos(a) * 190;
      const ty = cy + Math.sin(a) * 130;
      let dx = tx - p.x;
      let dy = ty - p.y;
      if (nearest) {
        const d = Math.sqrt(best);
        if (d < 170) {
          dx += ((p.x - nearest.x) / (d + 1)) * 160;
          dy += ((p.y - nearest.y) / (d + 1)) * 160;
        }
      }
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    },
  };
  input.mouseX = fake.mouseX;
  input.mouseY = fake.mouseY;
  return fake;
}

function setupShot() {
  if (shot === 'title') {
    mode = 'title';
    // Let the starfield drift a little so the frame feels alive.
    for (let i = 0; i < 90; i++) world.update(1 / 60, autopilotInput(i / 60));
    world.enemies.length = 0;
    world.bullets.length = 0;
    world.particles.length = 0;
    frozen = true;
    return;
  }
  if (shot === 'over') {
    mode = 'over';
    world.wave = 6;
    world.score = 18450;
    world.kills = 47;
    world.bestComboMult = 6;
    world.lives = 0;
    world.player.dead = true;
    world.gameOver = true;
    world.hitReason = 'HIT BY DART';
    world.hitReasonTimer = 0;
    // A few drifting hostiles behind the panel keep the frame game-like.
    world.spawnEnemy('chaser', { x: 200, y: 180 });
    world.spawnEnemy('spinner', { x: 820, y: 200 });
    world.spawnEnemy('splitter', { x: 300, y: 560 });
    world.spawnEnemy('dart', { x: 740, y: 580 });
    world.burst(512, 384, '#e8f6ff', 26, 260);
    frozen = true;
    return;
  }
  // shot=play: jump to the requested wave and simulate ~2.4 s of play.
  mode = 'playing';
  const targetWave = waveParam > 0 ? waveParam : 4;
  world.reset();
  world.startWave(targetWave);
  world.waveState = 'fighting';
  world.waveTimer = 0;
  // Seed the arena so the first frame is already busy.
  const seeders = [
    'chaser', 'chaser', 'spinner', 'splitter', 'dart', 'chaser',
    'chaser', 'spinner', 'dart', 'chaser',
  ];
  const spots = [
    { x: 180, y: 150 }, { x: 850, y: 140 }, { x: 880, y: 420 },
    { x: 150, y: 520 }, { x: 520, y: 120 }, { x: 760, y: 640 },
    { x: 320, y: 660 }, { x: 120, y: 300 }, { x: 700, y: 220 }, { x: 430, y: 200 },
  ];
  for (let i = 0; i < seeders.length; i++) world.spawnEnemy(seeders[i], spots[i]);
  if (targetWave >= 7) {
    world.spawnEnemy('chaser', { x: 90, y: 320 });
    world.spawnEnemy('dart', { x: 940, y: 300 });
    world.spawnEnemy('spinner', { x: 500, y: 680 });
    world.spawnEnemy('splitter', { x: 330, y: 120 });
    world.spawnEnemy('chaser', { x: 620, y: 560 });
    world.spawnEnemy('splitter', { x: 240, y: 430 });
  }
  const steps = 170;
  for (let i = 0; i < steps; i++) {
    world.update(1 / 60, autopilotInput(i / 60));
  }
  // Peak-action dressing: fresh muzzle flash, a short burst of bullets
  // in flight, and a RISK x2 floater so the frame sells the scoring.
  const p = world.player;
  p.muzzle = 0.05;
  for (let i = 1; i <= 3; i++) {
    world.bullets.push({
      x: p.x + Math.cos(p.angle) * 22 * i,
      y: p.y + Math.sin(p.angle) * 22 * i,
      vx: Math.cos(p.angle) * 740,
      vy: Math.sin(p.angle) * 740,
      life: 0.8,
    });
  }
  world.floater(p.x + 60, p.y - 70, 'RISK x2', '#facc15', true);
  world.floater(p.x + 60, p.y - 46, '+400', '#facc15', false);
  // Guarantee the screenshot reads as mid-action: live combo, full lives.
  if (world.comboKills < 4) {
    world.comboKills = 5;
    world.comboTimer = 2.2;
    world.bestComboMult = Math.max(world.bestComboMult, world.comboMult);
  }
  if (world.score <= 0) world.score = 2400;
  world.lives = 3;
  world.player.dead = false;
  world.gameOver = false;
  world.player.invuln = 0;
  frozen = true;
}

if (shot) setupShot();

// --- Main loop ---

let last = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;

  if (!frozen) {
    if (mode === 'title') {
      world.time += dt;
      for (const s of world.stars) {
        s.y += s.z * 14 * dt;
        s.tw += dt * 2;
        if (s.y > VIEW_H + 2) s.y = -2;
      }
      if (input.startPressed) restart();
    } else if (mode === 'playing') {
      if (input.pausePressed) {
        mode = 'paused';
      } else {
        world.update(dt, input);
        if (world.gameOver) mode = 'over';
      }
    } else if (mode === 'paused') {
      if (input.pausePressed) mode = 'playing';
    } else if (mode === 'over') {
      world.time += dt;
      for (const s of world.stars) {
        s.y += s.z * 14 * dt;
        s.tw += dt * 2;
        if (s.y > VIEW_H + 2) s.y = -2;
      }
      if (input.justPressed('enter') || input.clicked) restart();
    }
  }

  renderer.draw(world, mode, input);
  input.endFrame();
}

requestAnimationFrame(frame);
