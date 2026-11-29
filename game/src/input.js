// Beamworks input — mouse and keyboard, the toolbar, placement and dragging.
// The toolbar is drawn on the canvas (so screenshots show it) and hit-tested here;
// the same rectangles are exported for the renderer.

import { W, TOOLBAR_H, PART_ORDER, PARTS, MODES, MODE_TITLES } from './config.js';
import { sfxClick, ensureAudio } from './audio.js';

// Toolbar geometry, shared with the renderer.
export const TABS = MODES.map((mode, i) => ({
  mode, label: MODE_TITLES[mode],
  x: 16 + i * 118, y: 14, w: 110, h: 36,
}));
export const PART_BUTTONS = PART_ORDER.map((key, i) => ({
  key, label: PARTS[key].name,
  x: 496 + i * 70, y: 10, w: 64, h: 44,
}));
export const RUN_BUTTON = { x: 926, y: 10, w: 92, h: 44 };
export const UNDO_BUTTON = { x: 1026, y: 10, w: 64, h: 44 };
export const CLEAR_BUTTON = { x: 1098, y: 10, w: 64, h: 44 };

function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game; // the main state object (world, shapes, mode, running, ...)
    this.mouse = { x: 0, y: 0, down: false };
    this.prevMouse = { x: 0, y: 0 };
    this.mouseVel = { x: 0, y: 0 };
    this.selected = 'beam';
    this.ghostAngle = 0; // rotation for crates/anvils, R steps it 15 degrees
    this.snap = true; // grid snap
    this.placing = null; // { kind, x1, y1 } while dragging a beam/rope
    this.grabbed = null; // particle being dragged while the sim runs
    this.grabOffset = { x: 0, y: 0 };
    this._attach();
  }

  _attach() {
    const toCanvas = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.canvas.width / rect.width;
      const scaleY = this.canvas.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      ensureAudio();
      const p = toCanvas(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true;
      if (e.button === 2) { this.game.deleteNearest(p.x, p.y); return; }
      if (p.y < TOOLBAR_H) { this._toolbarClick(p.x, p.y); return; }
      this.game.onCanvasDown(p.x, p.y, this);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const p = toCanvas(e);
      this.mouseVel.x = p.x - this.mouse.x;
      this.mouseVel.y = p.y - this.mouse.y;
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    const up = (e) => {
      if (!this.mouse.down) return;
      this.mouse.down = false;
      const p = toCanvas(e);
      this.game.onCanvasUp(p.x, p.y, this);
    };
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      ensureAudio();
      const k = e.key;
      if (k >= '1' && k <= '6') { this.selected = PART_ORDER[Number(k) - 1]; sfxClick(); }
      else if (k === ' ') { e.preventDefault(); this.game.toggleRun(); }
      else if (k === 'r' || k === 'R') { this.ghostAngle = (this.ghostAngle + 15) % 360; }
      else if (k === 'g' || k === 'G') { this.snap = !this.snap; }
      else if (k === 'u' || k === 'U') { this.game.undo(); }
      else if (k === 'c' || k === 'C') { this.game.clearShapes(); }
      else if (k === 'Delete' || k === 'Backspace') { this.game.deleteNearest(this.mouse.x, this.mouse.y); }
      else if (k === 'Escape') { this.selected = null; this.placing = null; }
    });
  }

  _toolbarClick(x, y) {
    for (const t of TABS) {
      if (inRect(x, y, t)) { this.game.setMode(t.mode); sfxClick(); return; }
    }
    for (const b of PART_BUTTONS) {
      if (inRect(x, y, b)) { this.selected = b.key; sfxClick(); return; }
    }
    if (inRect(x, y, RUN_BUTTON)) { this.game.toggleRun(); return; }
    if (inRect(x, y, UNDO_BUTTON)) { this.game.undo(); return; }
    if (inRect(x, y, CLEAR_BUTTON)) { this.game.clearShapes(); return; }
  }

  // Snap a point to the grid when snapping is on.
  snapPoint(x, y) {
    if (!this.snap) return { x, y };
    return { x: Math.round(x / 16) * 16, y: Math.round(y / 16) * 16 };
  }

  // While a particle is grabbed, hold it at the mouse; its previous position trails
  // the mouse velocity, so releasing it flings it.
  applyGrab() {
    if (!this.grabbed) return;
    const p = this.grabbed;
    const tx = this.mouse.x - this.grabOffset.x;
    const ty = this.mouse.y - this.grabOffset.y;
    p.px = p.x;
    p.py = p.y;
    p.x = tx;
    p.y = ty;
    // Keep the velocity the mouse implies, so the release throws.
    p.px = p.x - this.mouseVel.x * 0.9;
    p.py = p.y - this.mouseVel.y * 0.9;
  }

  releaseGrab() {
    this.grabbed = null;
  }
}
