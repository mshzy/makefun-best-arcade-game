// Tiny WebAudio bleeps, generated in code. No audio files.
// The context stays suspended until the first user interaction so the
// browser never complains and screenshots stay silent.

export class Bleeper {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.lastShoot = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.16;
    this.master.connect(this.ctx.destination);
    this.enabled = true;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  shoot() {
    const now = performance.now();
    if (now - this.lastShoot < 70) return;
    this.lastShoot = now;
    this.tone(880, 0.07, 'square', 0.18, 320);
  }

  explode(big) {
    this.tone(big ? 160 : 220, big ? 0.28 : 0.16, 'sawtooth', 0.4, 40);
    this.tone(90, 0.2, 'triangle', 0.3, 30);
  }

  hurt() {
    this.tone(140, 0.35, 'sawtooth', 0.55, 45);
  }

  dash() {
    this.tone(300, 0.12, 'sine', 0.3, 720);
  }

  waveClear() {
    this.tone(523, 0.12, 'square', 0.3);
    setTimeout(() => this.tone(659, 0.12, 'square', 0.3), 90);
    setTimeout(() => this.tone(784, 0.2, 'square', 0.3), 180);
  }

  extraLife() {
    this.tone(660, 0.1, 'square', 0.35);
    setTimeout(() => this.tone(990, 0.16, 'square', 0.35), 100);
  }

  gameOver() {
    this.tone(392, 0.2, 'triangle', 0.4);
    setTimeout(() => this.tone(311, 0.2, 'triangle', 0.4), 200);
    setTimeout(() => this.tone(233, 0.45, 'triangle', 0.45), 400);
  }
}
