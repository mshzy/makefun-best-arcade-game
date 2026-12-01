// Keyboard and mouse state for NEON VOID.
// The game polls this object each frame; events only update flags so
// controls answer in the same frame the key goes down.

import { VIEW_W, VIEW_H } from './config.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = VIEW_W / 2;
    this.mouseY = VIEW_H / 2;
    this.mouseDown = false;
    this.clicked = false;
    this.anyInteraction = false;
    this.onFirstInteraction = null;
    this.attach();
  }

  attach() {
    const canvas = this.canvas;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      this.markInteraction();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });
    canvas.addEventListener('mousemove', (e) => {
      const p = this.toGame(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = this.toGame(e.clientX, e.clientY);
      this.mouseX = p.x;
      this.mouseY = p.y;
      this.mouseDown = true;
      this.clicked = true;
      this.markInteraction();
    });
    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toGame(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) / r.width) * VIEW_W,
      y: ((clientY - r.top) / r.height) * VIEW_H,
    };
  }

  markInteraction() {
    if (!this.anyInteraction) {
      this.anyInteraction = true;
      if (this.onFirstInteraction) this.onFirstInteraction();
    }
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  justPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down('a', 'arrowleft')) x -= 1;
    if (this.down('d', 'arrowright')) x += 1;
    if (this.down('w', 'arrowup')) y -= 1;
    if (this.down('s', 'arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      const s = Math.SQRT1_2;
      x *= s;
      y *= s;
    }
    return { x, y };
  }

  get firing() {
    return this.mouseDown || this.down(' ');
  }

  get dashing() {
    return this.down('shift');
  }

  get startPressed() {
    return this.clicked || this.justPressed('enter');
  }

  get pausePressed() {
    return this.justPressed('p', 'escape');
  }

  // Called once at the end of each frame to clear edge-triggered flags.
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }
}
