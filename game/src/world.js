// NEON VOID world simulation: entities, spawning, combat, scoring.
// The renderer only reads this state; all rules live here.

import {
  VIEW_W,
  VIEW_H,
  PLAYER,
  COMBO,
  ENEMY_KINDS,
  clamp,
  dist2,
  angleTo,
  wavePlan,
  waveSpeedScale,
  waveClearBonus,
} from './config.js';

let nextId = 1;

export class World {
  constructor(rng, audio) {
    this.rng = rng;
    this.audio = audio;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.score = 0;
    this.lives = PLAYER.startLives;
    this.wave = 0;
    this.kills = 0;
    this.comboKills = 0;
    this.comboTimer = 0;
    this.bestComboMult = 1;
    this.nextExtraLife = PLAYER.extraLifeEvery;
    this.player = {
      x: VIEW_W / 2,
      y: VIEW_H / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      fireCd: 0,
      dashCd: 0,
      dashTime: 0,
      invuln: 0,
      muzzle: 0,
      dead: false,
    };
    this.enemies = [];
    this.bullets = [];
    this.enemyBullets = [];
    this.particles = [];
    this.floaters = [];
    this.stars = [];
    for (let i = 0; i < 130; i++) {
      this.stars.push({
        x: this.rng() * VIEW_W,
        y: this.rng() * VIEW_H,
        z: 0.25 + this.rng() * 0.75,
        tw: this.rng() * Math.PI * 2,
      });
    }
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveState = 'banner';
    this.waveTimer = 0;
    this.bannerText = '';
    this.hitReason = '';
    this.hitReasonTimer = 0;
    this.shake = 0;
    this.flash = 0;
    this.gameOver = false;
    this.startWave(1);
  }

  get comboMult() {
    return Math.min(COMBO.maxMult, 1 + Math.floor(this.comboKills / COMBO.killsPerStep));
  }

  get comboFrac() {
    return this.comboKills > 0 ? clamp(this.comboTimer / COMBO.window, 0, 1) : 0;
  }

  startWave(n) {
    this.wave = n;
    this.spawnQueue = wavePlan(n);
    // Shuffle the queue a little so patterns stay readable but not rote.
    for (let i = this.spawnQueue.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = this.spawnQueue[i];
      this.spawnQueue[i] = this.spawnQueue[j];
      this.spawnQueue[j] = tmp;
    }
    this.spawnTimer = 0.35;
    this.waveState = 'banner';
    this.waveTimer = 1.6;
    this.bannerText = 'WAVE ' + n;
  }

  spawnPoint() {
    // Spawn just inside a random edge, never on top of the player.
    for (let tries = 0; tries < 12; tries++) {
      const side = Math.floor(this.rng() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = this.rng() * VIEW_W; y = -24; }
      else if (side === 1) { x = VIEW_W + 24; y = this.rng() * VIEW_H; }
      else if (side === 2) { x = this.rng() * VIEW_W; y = VIEW_H + 24; }
      else { x = -24; y = this.rng() * VIEW_H; }
      if (dist2(x, y, this.player.x, this.player.y) > 240 * 240) return { x, y };
    }
    return { x: 40, y: 40 };
  }

  spawnEnemy(kind, at) {
    const def = ENEMY_KINDS[kind];
    const p = at || this.spawnPoint();
    const scale = waveSpeedScale(this.wave);
    this.enemies.push({
      id: nextId++,
      kind,
      x: p.x,
      y: p.y,
      vx: 0,
      vy: 0,
      hp: def.hp,
      radius: def.radius,
      angle: this.rng() * Math.PI * 2,
      spin: (this.rng() - 0.5) * 3,
      speed: def.speed * scale * (0.9 + this.rng() * 0.2),
      shootCd: 0.8 + this.rng() * 1.2,
      state: 'approach',
      stateT: 0,
      lungeAngle: 0,
      flash: 0,
      born: this.time,
    });
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.3 + this.rng() * 0.9);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + this.rng() * 0.5,
        maxLife: 0.85,
        size: 2 + this.rng() * 3,
        color,
      });
    }
  }

  floater(x, y, text, color, big) {
    this.floaters.push({ x, y, text, color, life: 1.0, big: !!big });
  }

  addScore(base, x, y) {
    const d = Math.sqrt(dist2(x, y, this.player.x, this.player.y));
    const risk = d < COMBO.riskRange;
    const mult = this.comboMult;
    const pts = base * mult * (risk ? 2 : 1);
    this.score += pts;
    this.floater(x, y - 14, '+' + pts, risk ? '#facc15' : '#e2e8f0', risk);
    if (risk) this.floater(x, y - 34, 'RISK x2', '#facc15', true);
    if (this.score >= this.nextExtraLife) {
      this.nextExtraLife += PLAYER.extraLifeEvery;
      if (this.lives < PLAYER.maxLives) {
        this.lives += 1;
        this.floater(this.player.x, this.player.y - 40, 'EXTRA LIFE', '#3dff6e', true);
        if (this.audio) this.audio.extraLife();
      }
    }
    return pts;
  }

  killEnemy(e) {
    const def = ENEMY_KINDS[e.kind];
    this.kills += 1;
    this.comboKills += 1;
    this.comboTimer = COMBO.window;
    if (this.comboMult > this.bestComboMult) this.bestComboMult = this.comboMult;
    this.addScore(def.points, e.x, e.y);
    this.burst(e.x, e.y, def.color, e.kind === 'splitter' ? 26 : 16, 240);
    this.shake = Math.min(8, this.shake + 2);
    if (this.audio) this.audio.explode(e.kind === 'splitter' || e.kind === 'spinner');
    if (e.kind === 'splitter') {
      for (let i = 0; i < 2; i++) {
        const a = this.rng() * Math.PI * 2;
        this.spawnEnemy('mini', { x: e.x + Math.cos(a) * 16, y: e.y + Math.sin(a) * 16 });
      }
    }
  }

  hurtPlayer(reason) {
    const p = this.player;
    if (p.invuln > 0 || p.dashTime > 0 || this.gameOver) return;
    this.lives -= 1;
    this.hitReason = 'HIT BY ' + reason;
    this.hitReasonTimer = 2.2;
    this.shake = 16;
    this.flash = 0.5;
    this.burst(p.x, p.y, '#e8f6ff', 30, 320);
    this.comboKills = 0;
    this.comboTimer = 0;
    this.enemyBullets.length = 0;
    if (this.audio) this.audio.hurt();
    if (this.lives <= 0) {
      this.gameOver = true;
      p.dead = true;
      if (this.audio) this.audio.gameOver();
    } else {
      p.invuln = PLAYER.invulnTime;
      p.x = VIEW_W / 2;
      p.y = VIEW_H / 2;
      p.vx = 0;
      p.vy = 0;
    }
  }

  updatePlayer(dt, input) {
    const p = this.player;
    if (p.dead) return;
    p.angle = angleTo(p.x, p.y, input.mouseX, input.mouseY);
    const mv = input.moveVector();
    p.fireCd -= dt;
    p.dashCd -= dt;
    p.invuln -= dt;
    p.muzzle -= dt;

    if (input.dashing && p.dashCd <= 0 && (mv.x !== 0 || mv.y !== 0)) {
      p.dashTime = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCooldown;
      if (this.audio) this.audio.dash();
    }

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = mv.x * PLAYER.dashSpeed;
      p.vy = mv.y * PLAYER.dashSpeed;
      this.particles.push({
        x: p.x, y: p.y, vx: -mv.x * 40, vy: -mv.y * 40,
        life: 0.25, maxLife: 0.25, size: 4, color: '#38bdf8',
      });
    } else {
      p.vx += mv.x * PLAYER.accel * dt;
      p.vy += mv.y * PLAYER.accel * dt;
      const damp = Math.max(0, 1 - PLAYER.friction * dt);
      if (mv.x === 0) p.vx *= damp;
      if (mv.y === 0) p.vy *= damp;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > PLAYER.speed) {
        p.vx = (p.vx / sp) * PLAYER.speed;
        p.vy = (p.vy / sp) * PLAYER.speed;
      }
    }

    p.x = clamp(p.x + p.vx * dt, 20, VIEW_W - 20);
    p.y = clamp(p.y + p.vy * dt, 20, VIEW_H - 20);

    if (input.firing && p.fireCd <= 0) {
      p.fireCd = PLAYER.fireInterval;
      p.muzzle = 0.05;
      const spread = (this.rng() - 0.5) * 0.045;
      const a = p.angle + spread;
      this.bullets.push({
        x: p.x + Math.cos(p.angle) * 18,
        y: p.y + Math.sin(p.angle) * 18,
        vx: Math.cos(a) * PLAYER.bulletSpeed + p.vx * 0.25,
        vy: Math.sin(a) * PLAYER.bulletSpeed + p.vy * 0.25,
        life: PLAYER.bulletLife,
      });
      if (this.audio) this.audio.shoot();
    }
  }

  updateEnemy(e, dt) {
    const p = this.player;
    const def = ENEMY_KINDS[e.kind];
    e.flash -= dt;
    e.angle += e.spin * dt;
    const toPlayer = angleTo(e.x, e.y, p.x, p.y);
    const d = Math.sqrt(dist2(e.x, e.y, p.x, p.y));

    if (e.kind === 'chaser' || e.kind === 'mini' || e.kind === 'splitter') {
      e.vx = Math.cos(toPlayer) * e.speed;
      e.vy = Math.sin(toPlayer) * e.speed;
    } else if (e.kind === 'spinner') {
      const want = def.keepDistance;
      const radial = d > want + 24 ? 1 : d < want - 24 ? -0.7 : 0;
      const orbit = 0.55;
      e.vx = (Math.cos(toPlayer) * radial + Math.cos(toPlayer + Math.PI / 2) * orbit) * e.speed;
      e.vy = (Math.sin(toPlayer) * radial + Math.sin(toPlayer + Math.PI / 2) * orbit) * e.speed;
      e.shootCd -= dt;
      if (e.shootCd <= 0 && !p.dead) {
        e.shootCd = def.shootEvery * (0.85 + this.rng() * 0.3);
        this.enemyBullets.push({
          x: e.x, y: e.y,
          vx: Math.cos(toPlayer) * def.bulletSpeed,
          vy: Math.sin(toPlayer) * def.bulletSpeed,
          life: 3.2,
        });
      }
    } else if (e.kind === 'dart') {
      e.stateT -= dt;
      if (e.state === 'approach') {
        e.vx = Math.cos(toPlayer) * e.speed;
        e.vy = Math.sin(toPlayer) * e.speed;
        if (d < 300) {
          e.state = 'windup';
          e.stateT = def.windupTime;
        }
      } else if (e.state === 'windup') {
        e.vx *= 0.9;
        e.vy *= 0.9;
        e.lungeAngle = toPlayer;
        if (e.stateT <= 0) {
          e.state = 'lunge';
          e.stateT = def.lungeTime;
        }
      } else if (e.state === 'lunge') {
        e.vx = Math.cos(e.lungeAngle) * def.lungeSpeed;
        e.vy = Math.sin(e.lungeAngle) * def.lungeSpeed;
        if (e.stateT <= 0) {
          e.state = 'rest';
          e.stateT = def.restTime;
        }
      } else {
        e.vx *= 0.92;
        e.vy *= 0.92;
        if (e.stateT <= 0) e.state = 'approach';
      }
    }

    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.x = clamp(e.x, -60, VIEW_W + 60);
    e.y = clamp(e.y, -60, VIEW_H + 60);
  }

  update(dt, input) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    this.flash = Math.max(0, this.flash - dt);
    this.hitReasonTimer -= dt;

    for (const s of this.stars) {
      s.y += s.z * 14 * dt;
      s.tw += dt * 2;
      if (s.y > VIEW_H + 2) {
        s.y = -2;
        s.x = this.rng() * VIEW_W;
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboKills = 0;
        this.comboTimer = 0;
      }
    }

    if (this.waveState === 'banner') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.waveState = 'fighting';
    }

    if (this.waveState === 'fighting' && this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = Math.max(0.28, 0.85 - this.wave * 0.04);
        this.spawnEnemy(this.spawnQueue.shift());
      }
    }

    this.updatePlayer(dt, input);
    for (const e of this.enemies) this.updateEnemy(e, dt);

    // Separation so swarms read as individuals, not one blob.
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = a.radius + b.radius + 4;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }

    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    }
    this.bullets = this.bullets.filter(
      (b) => b.life > 0 && b.x > -30 && b.x < VIEW_W + 30 && b.y > -30 && b.y < VIEW_H + 30
    );

    for (const b of this.enemyBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    }
    this.enemyBullets = this.enemyBullets.filter(
      (b) => b.life > 0 && b.x > -30 && b.x < VIEW_W + 30 && b.y > -30 && b.y < VIEW_H + 30
    );

    // Bullets vs enemies.
    for (const b of this.bullets) {
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const rr = e.radius + PLAYER.bulletRadius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          b.life = 0;
          e.hp -= 1;
          e.flash = 0.08;
          this.burst(b.x, b.y, '#fef08a', 3, 120);
          if (e.hp <= 0) this.killEnemy(e);
          break;
        }
      }
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);

    // Enemies and their shots vs player.
    const p = this.player;
    if (!p.dead) {
      for (const e of this.enemies) {
        const rr = e.radius + PLAYER.radius - 2;
        if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
          this.hurtPlayer(ENEMY_KINDS[e.kind].label);
          break;
        }
      }
      if (!this.gameOver) {
        for (const b of this.enemyBullets) {
          const rr = 5 + PLAYER.radius - 3;
          if (dist2(b.x, b.y, p.x, p.y) < rr * rr) {
            b.life = 0;
            this.hurtPlayer('SPINNER SHOT');
            break;
          }
        }
      }
    }

    for (const pt of this.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.life -= dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const f of this.floaters) {
      f.y -= 42 * dt;
      f.life -= dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    if (
      this.waveState === 'fighting' &&
      this.spawnQueue.length === 0 &&
      this.enemies.length === 0 &&
      !this.gameOver
    ) {
      const bonus = waveClearBonus(this.wave);
      this.score += bonus;
      this.floater(VIEW_W / 2, VIEW_H / 2 - 60, 'WAVE CLEAR +' + bonus, '#3dff6e', true);
      if (this.audio) this.audio.waveClear();
      this.startWave(this.wave + 1);
    }
  }
}
