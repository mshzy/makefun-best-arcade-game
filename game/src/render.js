// NEON VOID renderer: every pixel on the canvas is drawn here.
// Reads world state, never mutates it.

import { VIEW_W, VIEW_H, PLAYER, ENEMY_KINDS, COLORS } from './config.js';

function poly(ctx, x, y, r, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawShipShape(ctx, x, y, angle, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, 11);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, -11);
  ctx.closePath();
  ctx.restore();
}

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
  }

  draw(world, mode, input) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (world.shake > 0) {
      const s = world.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    this.drawGrid();
    this.drawStars(world);
    this.drawOffscreenMarkers(world);
    this.drawParticles(world);
    this.drawEnemyBullets(world);
    this.drawBullets(world);
    this.drawEnemies(world);
    if (mode !== 'title') this.drawPlayer(world, input);
    this.drawFloaters(world);
    ctx.restore();

    if (world.flash > 0) {
      ctx.fillStyle = 'rgba(248,113,113,' + (world.flash * 0.5).toFixed(3) + ')';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    if (mode === 'playing' || mode === 'paused') this.drawHud(world);
    if (world.waveState === 'banner' && mode === 'playing') this.drawBanner(world);
    if (world.hitReasonTimer > 0 && mode === 'playing') this.drawHitReason(world);
    if (mode === 'title') this.drawTitle(world);
    if (mode === 'paused') this.drawPaused();
    if (mode === 'over') this.drawGameOver(world);
  }

  drawGrid() {
    const ctx = this.ctx;
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= VIEW_W; x += 64) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VIEW_H);
    }
    for (let y = 0; y <= VIEW_H; y += 64) {
      ctx.moveTo(0, y);
      ctx.lineTo(VIEW_W, y);
    }
    ctx.stroke();
    ctx.strokeStyle = '#2a2a5e';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, VIEW_W - 8, VIEW_H - 8);
  }

  drawStars(world) {
    const ctx = this.ctx;
    for (const s of world.stars) {
      const a = 0.35 + 0.3 * Math.sin(s.tw);
      ctx.fillStyle = 'rgba(186,230,253,' + a.toFixed(2) + ')';
      ctx.fillRect(s.x, s.y, s.z * 2.4, s.z * 2.4);
    }
  }

  // Small triangles at the arena edge pointing at hostiles that are
  // still off-screen, so incoming threats are never a surprise.
  drawOffscreenMarkers(world) {
    const ctx = this.ctx;
    for (const e of world.enemies) {
      if (e.x >= 0 && e.x <= VIEW_W && e.y >= 0 && e.y <= VIEW_H) continue;
      const cx = Math.max(18, Math.min(VIEW_W - 18, e.x));
      const cy = Math.max(18, Math.min(VIEW_H - 18, e.y));
      const a = Math.atan2(e.y - cy, e.x - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = ENEMY_KINDS[e.kind].color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, 6);
      ctx.lineTo(-7, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawParticles(world) {
    const ctx = this.ctx;
    for (const pt of world.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  drawBullets(world) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.bullet;
    ctx.shadowColor = COLORS.bullet;
    ctx.shadowBlur = 8;
    for (const b of world.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, PLAYER.bulletRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  drawEnemyBullets(world) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.enemyBullet;
    ctx.shadowColor = COLORS.enemyBullet;
    ctx.shadowBlur = 8;
    for (const b of world.enemyBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  drawEnemies(world) {
    const ctx = this.ctx;
    for (const e of world.enemies) {
      const def = ENEMY_KINDS[e.kind];
      const flash = e.flash > 0;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.shadowColor = def.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = flash ? '#ffffff' : def.color;
      ctx.strokeStyle = '#0b0b1e';
      ctx.lineWidth = 2;
      if (e.kind === 'chaser' || e.kind === 'mini') {
        poly(ctx, 0, 0, e.radius, 4, e.angle);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0b0b1e';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'spinner') {
        poly(ctx, 0, 0, e.radius, 4, e.angle);
        ctx.fill();
        ctx.stroke();
        poly(ctx, 0, 0, e.radius * 0.55, 4, -e.angle * 1.6);
        ctx.fillStyle = '#0b0b1e';
        ctx.fill();
        // HP pips so damage reads at a glance.
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < e.hp; i++) {
          ctx.fillRect(-10 + i * 8, -e.radius - 12, 6, 4);
        }
      } else if (e.kind === 'splitter') {
        poly(ctx, 0, 0, e.radius, 6, e.angle);
        ctx.fill();
        ctx.stroke();
        poly(ctx, 0, 0, e.radius * 0.55, 6, -e.angle);
        ctx.fillStyle = '#0b0b1e';
        ctx.fill();
      } else if (e.kind === 'dart') {
        const aim = e.state === 'lunge' || e.state === 'windup' ? e.lungeAngle : e.angle;
        ctx.rotate(aim);
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-14, 7);
        ctx.lineTo(-9, 0);
        ctx.lineTo(-14, -7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (e.state === 'windup') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(24, 0);
          ctx.lineTo(70, 0);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  drawPlayer(world, input) {
    const ctx = this.ctx;
    const p = world.player;
    if (p.dead) return;
    const blink = p.invuln > 0 && Math.floor(world.time * 12) % 2 === 0;
    ctx.save();
    ctx.globalAlpha = blink ? 0.3 : 1;
    // Aim guide.
    ctx.strokeStyle = 'rgba(56,189,248,0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(input.mouseX, input.mouseY);
    ctx.stroke();
    ctx.setLineDash([]);
    // Ship.
    ctx.shadowColor = COLORS.playerGlow;
    ctx.shadowBlur = 18;
    drawShipShape(ctx, p.x, p.y, p.angle, 1);
    ctx.fillStyle = COLORS.player;
    ctx.fill();
    ctx.strokeStyle = COLORS.playerGlow;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cockpit.
    ctx.shadowBlur = 0;
    ctx.fillStyle = COLORS.playerGlow;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.angle) * 3, p.y + Math.sin(p.angle) * 3, 4, 0, Math.PI * 2);
    ctx.fill();
    // Muzzle flash.
    if (p.muzzle > 0) {
      const mx = p.x + Math.cos(p.angle) * 24;
      const my = p.y + Math.sin(p.angle) * 24;
      ctx.fillStyle = '#fef08a';
      ctx.shadowColor = '#fef08a';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(mx, my, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // Dash cooldown ring.
    if (p.dashCd > 0) {
      const frac = 1 - p.dashCd / PLAYER.dashCooldown;
      ctx.strokeStyle = 'rgba(56,189,248,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Crosshair.
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    const cx = input.mouseX;
    const cy = input.mouseY;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.moveTo(cx - 14, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.moveTo(cx + 4, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx, cy - 4);
    ctx.moveTo(cx, cy + 4);
    ctx.lineTo(cx, cy + 14);
    ctx.stroke();
  }

  drawFloaters(world) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.font = f.big ? 'bold 24px monospace' : 'bold 16px monospace';
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 8;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  drawHud(world) {
    const ctx = this.ctx;
    // Score, top center.
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px monospace';
    ctx.fillText('S C O R E', VIEW_W / 2, 26);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 38px monospace';
    ctx.shadowColor = COLORS.accent;
    ctx.shadowBlur = 12;
    ctx.fillText(String(world.score).padStart(6, '0'), VIEW_W / 2, 62);
    ctx.shadowBlur = 0;
    // Combo meter under the score.
    const mult = world.comboMult;
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = mult > 1 ? COLORS.gold : COLORS.dim;
    ctx.fillText('COMBO x' + mult, VIEW_W / 2, 86);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(VIEW_W / 2 - 90, 94, 180, 7);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(VIEW_W / 2 - 90, 94, 180 * world.comboFrac, 7);
    // Lives, top-left corner as ship icons.
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px monospace';
    ctx.fillText('LIVES', 18, 26);
    for (let i = 0; i < world.lives; i++) {
      const x = 32 + i * 34;
      const y = 48;
      ctx.shadowColor = COLORS.playerGlow;
      ctx.shadowBlur = 10;
      drawShipShape(ctx, x, y, -Math.PI / 2, 0.85);
      ctx.fillStyle = COLORS.player;
      ctx.fill();
      ctx.strokeStyle = COLORS.playerGlow;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    // Wave, top-right corner.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 13px monospace';
    ctx.fillText('WAVE', VIEW_W - 18, 26);
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 34px monospace';
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 10;
    ctx.fillText(String(world.wave), VIEW_W - 18, 60);
    ctx.shadowBlur = 0;
    ctx.font = '13px monospace';
    ctx.fillStyle = COLORS.dim;
    const left = world.enemies.length + world.spawnQueue.length;
    ctx.fillText('HOSTILES ' + left, VIEW_W - 18, 82);
    // Dash hint, bottom-left.
    ctx.textAlign = 'left';
    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(148,163,184,0.75)';
    ctx.fillText('WASD move · MOUSE aim · CLICK/SPACE fire · SHIFT dash · P pause', 18, VIEW_H - 14);
  }

  drawBanner(world) {
    const ctx = this.ctx;
    const t = 1.6 - world.waveTimer;
    const alpha = t < 0.2 ? t / 0.2 : world.waveTimer < 0.35 ? world.waveTimer / 0.35 : 1;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px monospace';
    ctx.fillStyle = COLORS.text;
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 26;
    ctx.fillText(world.bannerText, VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '16px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.shadowBlur = 0;
    ctx.fillText('clear the wave for a bonus', VIEW_W / 2, VIEW_H / 2 + 24);
    ctx.restore();
  }

  drawHitReason(world) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, world.hitReasonTimer));
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px monospace';
    ctx.fillStyle = COLORS.warn;
    ctx.shadowColor = COLORS.warn;
    ctx.shadowBlur = 16;
    ctx.fillText(world.hitReason, VIEW_W / 2, 150);
    ctx.restore();
  }

  drawTitle(world) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.font = 'bold 92px monospace';
    ctx.fillStyle = COLORS.text;
    ctx.shadowColor = COLORS.accent;
    ctx.shadowBlur = 30;
    ctx.fillText('NEON VOID', VIEW_W / 2, 230);
    ctx.shadowBlur = 0;
    ctx.font = '18px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('a wave arena shooter — survive the void, chase the combo', VIEW_W / 2, 266);

    // Legend of shapes.
    const rows = [
      ['chaser', 'magenta diamond — hunts you down'],
      ['spinner', 'orange square — orbits and shoots'],
      ['splitter', 'green hexagon — splits into two'],
      ['dart', 'cyan dart — winds up, then lunges'],
    ];
    let y = 330;
    ctx.font = '15px monospace';
    for (const [kind, desc] of rows) {
      const def = ENEMY_KINDS[kind];
      ctx.save();
      ctx.translate(VIEW_W / 2 - 250, y - 5);
      ctx.fillStyle = def.color;
      ctx.shadowColor = def.color;
      ctx.shadowBlur = 10;
      if (kind === 'chaser') { poly(ctx, 0, 0, 13, 4, 0.6); ctx.fill(); }
      else if (kind === 'spinner') { poly(ctx, 0, 0, 14, 4, 0.3); ctx.fill(); }
      else if (kind === 'splitter') { poly(ctx, 0, 0, 15, 6, 0.2); ctx.fill(); }
      else {
        ctx.beginPath();
        ctx.moveTo(16, 0); ctx.lineTo(-11, 6); ctx.lineTo(-7, 0); ctx.lineTo(-11, -6);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.text;
      ctx.fillText(desc, VIEW_W / 2 - 220, y);
      ctx.textAlign = 'center';
      y += 34;
    }

    ctx.font = '16px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('WASD / arrows move · mouse aim · click or SPACE fire · SHIFT dash', VIEW_W / 2, 500);
    ctx.fillText('kill fast to build COMBO x8 · close kills pay RISK x2 · extra life every 10000', VIEW_W / 2, 526);

    const pulse = 0.65 + 0.35 * Math.sin(world.time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 26px monospace';
    ctx.fillStyle = COLORS.gold;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 14;
    ctx.fillText('CLICK OR PRESS ENTER TO START', VIEW_W / 2, 600);
    ctx.restore();

    ctx.font = '12px monospace';
    ctx.fillStyle = 'rgba(148,163,184,0.6)';
    ctx.fillText('P pauses · 3 lives · waves escalate forever', VIEW_W / 2, 640);
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,5,16,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px monospace';
    ctx.fillStyle = COLORS.text;
    ctx.shadowColor = COLORS.accent;
    ctx.shadowBlur = 18;
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.shadowBlur = 0;
    ctx.font = '16px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('press P or ESC to resume', VIEW_W / 2, VIEW_H / 2 + 28);
  }

  drawGameOver(world) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(5,5,16,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 72px monospace';
    ctx.fillStyle = COLORS.warn;
    ctx.shadowColor = COLORS.warn;
    ctx.shadowBlur = 26;
    ctx.fillText('GAME OVER', VIEW_W / 2, 220);
    ctx.shadowBlur = 0;

    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('F I N A L   S C O R E', VIEW_W / 2, 286);
    ctx.font = 'bold 64px monospace';
    ctx.fillStyle = COLORS.text;
    ctx.shadowColor = COLORS.gold;
    ctx.shadowBlur = 18;
    ctx.fillText(String(world.score).padStart(6, '0'), VIEW_W / 2, 352);
    ctx.shadowBlur = 0;

    ctx.font = '18px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('waves survived: ' + Math.max(0, world.wave - 1) + '  (fell on wave ' + world.wave + ')', VIEW_W / 2, 410);
    ctx.fillText('best combo: x' + world.bestComboMult + '   ·   kills: ' + world.kills, VIEW_W / 2, 442);
    if (world.hitReason) {
      ctx.fillStyle = COLORS.warn;
      ctx.fillText(world.hitReason, VIEW_W / 2, 474);
    }

    const pulse = 0.65 + 0.35 * Math.sin(world.time * 3);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = 'bold 24px monospace';
    ctx.fillStyle = COLORS.gold;
    ctx.fillText('PRESS ENTER TO RESTART', VIEW_W / 2, 550);
    ctx.restore();
  }
}
