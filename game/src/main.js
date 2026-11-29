// Beamworks main — boot, the fixed-timestep loop, the mode and challenge state
// machine, and the actions the toolbar and the playtest drive.

import {
  W, H, DT, GROUND_Y, GAP_LEFT, GAP_RIGHT, CHALLENGES, MODE_TITLES,
} from './config.js';
import { World } from './physics.js';
import { makeBeam, makeCrate, makeWheel, makeRope, makeBall, makeAnvil, makeTower, makeStaticBeam } from './parts.js';
import { Input } from './input.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { sfxClick, sfxThud, sfxSnap, sfxClank, sfxWin, sfxFail, ensureAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const game = {
  world: new World(),
  shapes: [],
  mode: 'sandbox',
  running: false,
  stars: 0,
  challenge: { status: 'build', timer: 0, hint: '' },
  effects: { dust: [], splinters: [], confetti: [], shake: 0, banner: null },
  history: [],
  input: null,
  ball: null, // the bridge test ball
  towerStart: [], // knockdown: each tower crate's start position
  knockdownBalls: 0,
  runTime: 0, // seconds since the current run started (resets on Run)
  time: 0,
};

// --- Effects ---

function puff(x, y, n, color = null) {
  for (let i = 0; i < n; i++) {
    game.effects.dust.push({
      x: x + (Math.random() - 0.5) * 24,
      y: y + (Math.random() - 0.5) * 10,
      r: 3 + Math.random() * 6,
      life: 0.5, maxLife: 0.5,
    });
  }
  void color;
}

function splinterBurst(x, y, color) {
  for (let i = 0; i < 5; i++) {
    game.effects.splinters.push({
      x, y,
      vx: (Math.random() - 0.5) * 260,
      vy: -40 - Math.random() * 160,
      rot: Math.random() * Math.PI,
      len: 8 + Math.random() * 14,
      color,
      life: 0.7, maxLife: 0.7,
    });
  }
}

function confettiBurst() {
  const colors = ['#e8a33d', '#58b368', '#e84c3d', '#5b8dd9', '#f5efe4'];
  for (let i = 0; i < 90; i++) {
    game.effects.confetti.push({
      x: 200 + Math.random() * 880,
      y: -20 - Math.random() * 160,
      vx: (Math.random() - 0.5) * 40,
      vy: 60 + Math.random() * 90,
      color: colors[i % colors.length],
      life: 4, maxLife: 4,
    });
  }
}

function showBanner(title, sub, good) {
  game.effects.banner = { title, sub, good, age: 0 };
}

// --- World events ---

game.world.onBreak = (stick) => {
  const mx = (stick.a.x + stick.b.x) / 2;
  const my = (stick.a.y + stick.b.y) / 2;
  splinterBurst(mx, my, stick.material === 'rope' ? '#c9a86a' : '#b07a3e');
  sfxSnap();
  game.effects.shake = Math.max(game.effects.shake, 3);
};

game.world.onImpact = (p, speed) => {
  if (speed < 260) return;
  puff(p.x, p.y + p.r, 3);
  if (p.shape && (p.shape.kind === 'ball' || p.shape.kind === 'anvil' || p.shape.kind === 'wheel')) sfxClank(speed);
  else sfxThud(speed);
  game.effects.shake = Math.max(game.effects.shake, Math.min(8, speed / 90));
};

// --- Actions ---

game.setMode = function (mode, opts = {}) {
  game.mode = mode;
  game.running = false;
  game.challenge = { status: 'build', timer: 0, hint: '' };
  game.effects.banner = null;
  game.clearShapes();
  if (mode === 'bridge') {
    // The approach ramps are the environment: pinned steel, not player parts, so
    // the ball can roll up onto whatever deck the player builds.
    const left = makeStaticBeam(game.world, 490, 619, 545, 606);
    const right = makeStaticBeam(game.world, 735, 606, 790, 619);
    game.shapes.push(left, right);
    game.challenge.hint = 'Span the canyon with long planks — drag one beam from ledge to ledge. The ball must roll across to the flag.';
  }
  if (mode === 'knockdown') {
    const tower = makeTower(game.world, 1000, GROUND_Y);
    game.shapes.push(...tower);
    // Track every beam of the truss: the tower counts as down when the beams
    // have been knocked out of place.
    game.towerStart = tower
      .map((s) => ({ shape: s, x: center(s).x, y: center(s).y }));
    game.knockdownBalls = CHALLENGES.knockdown.balls;
    game.challenge.hint = `${game.knockdownBalls} balls left — drag one back and let go to fling it at the tower.`;
  }
  if (!opts.silent) sfxClick();
};

function center(shape) {
  const pts = shape.particles;
  let x = 0; let y = 0;
  for (const p of pts) { x += p.x; y += p.y; }
  return { x: x / pts.length, y: y / pts.length };
}

game.clearShapes = function () {
  // Environment shapes (the bridge ramps) stay; everything the player built goes.
  for (const s of game.shapes) {
    if (!s.env) game.world.removeShape(s);
  }
  game.shapes = game.shapes.filter((s) => s.env);
  game.history = [];
  game.ball = null;
  game.effects.dust = [];
  game.effects.splinters = [];
  game.effects.confetti = [];
  game.effects.banner = null;
};

game.undo = function () {
  const last = game.history.pop();
  if (!last || last.env) return;
  game.world.removeShape(last);
  game.shapes = game.shapes.filter((s) => s !== last);
  sfxClick();
};

game.deleteNearest = function (x, y) {
  let best = null; let bestD = 40;
  for (const s of game.shapes) {
    if (s.env) continue;
    const c = center(s);
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) { best = s; bestD = d; }
  }
  if (best) {
    game.world.removeShape(best);
    game.shapes = game.shapes.filter((s) => s !== best);
    game.history = game.history.filter((s) => s !== best);
    sfxClick();
  }
};

game.placePart = function (kind, x1, y1, x2, y2, angle = 0) {
  const world = game.world;
  let shape = null;
  if (kind === 'beam') shape = makeBeam(world, x1, y1, x2, y2);
  else if (kind === 'crate') shape = makeCrate(world, x1, y1, 44);
  else if (kind === 'wheel') shape = makeWheel(world, x1, y1);
  else if (kind === 'rope') shape = makeRope(world, x1, y1, x2, y2);
  else if (kind === 'ball') shape = makeBall(world, x1, y1);
  else if (kind === 'anvil') shape = makeAnvil(world, x1, y1);
  if (shape) {
    if (kind === 'crate' || kind === 'anvil') rotateShape(shape, angle);
    game.shapes.push(shape);
    game.history.push(shape);
    sfxClick();
  }
  return shape;
};

// Rotate a box shape's points around its centre (the ghost's R key).
function rotateShape(shape, degrees) {
  if (!degrees) return;
  const c = center(shape);
  const a = (degrees * Math.PI) / 180;
  const cos = Math.cos(a); const sin = Math.sin(a);
  for (const p of shape.particles) {
    const dx = p.x - c.x; const dy = p.y - c.y;
    p.x = c.x + dx * cos - dy * sin;
    p.y = c.y + dx * sin + dy * cos;
    p.px = p.x; p.py = p.y;
  }
}

game.toggleRun = function () {
  if (game.mode === 'knockdown' && game.knockdownBalls <= 0 && !game.running) {
    game.challenge.hint = 'Out of balls — switch modes or clear to try again.';
    return;
  }
  game.running = !game.running;
  if (game.running) {
    game.runTime = 0;
    game.challenge.status = 'running';
    game.effects.banner = null;
    if (game.mode === 'bridge') spawnBridgeBall();
    if (game.mode === 'tower') game.challenge.timer = 0;
    sfxClick();
  }
};

function spawnBridgeBall() {
  if (game.ball) return;
  const ball = makeBall(game.world, 470, GROUND_Y - 18);
  // A running start onto the bridge.
  ball.particles[0].px = ball.particles[0].x - 4.4;
  game.shapes.push(ball);
  game.ball = ball;
  game.challenge.hint = 'The steel ball is rolling — will the bridge hold?';
}

game.onCanvasDown = function (x, y, input) {
  if (game.mode === 'knockdown' && input.selected === 'ball' && !game.running) {
    // Slingshot: a fresh ball appears at the sling, ready to be dragged back.
    if (game.knockdownBalls <= 0) return;
    const ball = makeBall(game.world, 220, GROUND_Y - 120);
    game.shapes.push(ball);
    game.history.push(ball);
    game.knockdownBalls -= 1;
    input.grabbed = ball.particles[0];
    input.grabOffset = { x: 0, y: 0 };
    game.challenge.hint = `${game.knockdownBalls} balls left.`;
    return;
  }
  if (game.running) {
    // Grab the nearest point and drag it.
    let best = null; let bestD = 30;
    for (const p of game.world.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    if (best) {
      input.grabbed = best;
      input.grabOffset = { x: x - best.x, y: y - best.y };
    }
    return;
  }
  // Building (paused): start a beam/rope drag, or place a part at once.
  const kind = input.selected;
  if (!kind) return;
  const p = input.snapPoint(x, y);
  if (kind === 'beam' || kind === 'rope') {
    input.placing = { kind, x1: p.x, y1: p.y };
  } else {
    game.placePart(kind, p.x, p.y, p.x, p.y, input.ghostAngle);
  }
};

game.onCanvasUp = function (x, y, input) {
  if (input.grabbed) { input.releaseGrab(); return; }
  if (input.placing) {
    const a = input.placing;
    const p = input.snapPoint(x, y);
    const len = Math.hypot(p.x - a.x1, p.y - a.y1);
    if (len > 20) game.placePart(a.kind, a.x1, a.y1, p.x, p.y);
    input.placing = null;
  }
};

// --- Challenge checks (run every frame while running) ---

function checkBridge() {
  const ball = game.ball;
  if (!ball) return;
  const p = ball.particles[0];
  // Reached the goal platform, past the flag.
  if (p.x > GAP_RIGHT + 40 && p.y < GROUND_Y + 6) return pass('bridge');
  // Fell into the pit.
  if (p.y > GROUND_Y + 60) return fail('bridge', 'The ball fell into the canyon — brace the bridge and try again.');
  // Rolled back off the left edge or stalled for too long.
  if (p.x < 60) return fail('bridge', 'The ball rolled away — give the bridge a flatter deck.');
  game.challenge.timer += DT;
  if (game.challenge.timer > 20) return fail('bridge', 'The ball never made it across — try a stiffer bridge.');
}

function checkTower() {
  // The top of anything the player built — a beam truss, a stack, a wheel on a
  // pole. A truss is the honest way up: beams weld into triangles that stand.
  const tops = [];
  for (const s of game.shapes) {
    if (s.env) continue;
    for (const p of s.particles) tops.push(p.y);
  }
  if (tops.length === 0) return;
  const topY = Math.min(...tops);
  const lineY = CHALLENGES.tower.lineY;
  const ch = game.challenge;
  if (topY > lineY + 40) return fail('tower', 'The tower fell below the line — build it sturdier.');
  ch.timer += DT;
  if (ch.timer >= CHALLENGES.tower.holdTime) return pass('tower');
  ch.hint = `Holding… ${Math.max(0, CHALLENGES.tower.holdTime - ch.timer).toFixed(1)}s to go. Top must stay above the line.`;
}

function checkKnockdown() {
  // The truss counts as down when its beams have been knocked out of place.
  // A glancing hit that only nudges one beam is not enough.
  let down = 0;
  for (const t of game.towerStart) {
    const c = center(t.shape);
    const moved = Math.hypot(c.x - t.x, c.y - t.y);
    if (moved > 46) down += 1;
  }
  if (down >= 3) return pass('knockdown');
  const settled = game.world.particles.every((p) => Math.hypot(p.vx(), p.vy()) < 30);
  if (game.knockdownBalls <= 0 && settled && game.runTime > 6) {
    return fail('knockdown', `The tower is still standing — out of balls.`);
  }
  game.challenge.hint = `${game.knockdownBalls} balls left — ${down}/${game.towerStart.length} beams knocked out of place.`;
}

function partsUsed() {
  return game.history.length;
}

function starsFor(mode) {
  const used = partsUsed();
  const par = CHALLENGES[mode].passParts || 8;
  if (mode === 'knockdown') return 3 - Math.max(0, (CHALLENGES.knockdown.balls - game.knockdownBalls) - 1);
  return used <= par ? 3 : used <= par + 4 ? 2 : 1;
}

function pass(mode) {
  const stars = starsFor(mode);
  game.stars = Math.max(game.stars, stars);
  game.challenge.status = 'passed';
  game.running = false;
  confettiBurst();
  showBanner(
    mode === 'bridge' ? 'BRIDGE HOLDS!' : mode === 'tower' ? 'TOWER STANDS!' : 'TOWER DOWN!',
    `${MODE_TITLES[mode]} — ${stars} star${stars > 1 ? 's' : ''} · ${partsUsed()} parts used`,
    true,
  );
  sfxWin();
}

function fail(mode, hint) {
  game.challenge.status = 'failed';
  game.challenge.hint = hint;
  game.running = false;
  showBanner('IT FELL APART', hint, false);
  sfxFail();
}

// --- Loop ---

game.input = new Input(canvas, game);
let last = performance.now();
let acc = 0;
let shotSteps = 0;
let shotDone = false;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  game.time += dt;
  // A grabbed particle follows the mouse even while paused — that is how the
  // knockdown slingshot is aimed (drag back, let go, then Run). Without this the
  // ball never moves until the sim runs, so it just drops at the anchor.
  game.input.applyGrab();
  if (game.running) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 5) {
      game.input.applyGrab();
      game.world.step();
      game.runTime += DT;
      acc -= DT;
      n++;
    }
    // Challenge checks.
    if (game.challenge.status === 'running') {
      if (game.mode === 'bridge') checkBridge();
      else if (game.mode === 'tower') checkTower();
      else if (game.mode === 'knockdown') checkKnockdown();
    }
    // Spin wheels and balls from their rolling speed.
    for (const s of game.shapes) {
      if (s.kind === 'wheel' || s.kind === 'ball') {
        const p = s.particles[0];
        s.spin += (p.vx() / (s.radius || 26)) * DT;
      }
    }
  }
  // Effects age.
  const fx = game.effects;
  fx.shake *= 0.88;
  if (fx.shake < 0.1) fx.shake = 0;
  for (const d of fx.dust) { d.life -= dt; d.y -= 12 * dt; }
  fx.dust = fx.dust.filter((d) => d.life > 0);
  for (const s of fx.splinters) {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt; s.rot += dt * 6;
  }
  fx.splinters = fx.splinters.filter((s) => s.life > 0);
  for (const c of fx.confetti) {
    c.life -= dt; c.x += c.vx * dt + Math.sin(game.time * 6 + c.y * 0.05) * 0.6; c.y += c.vy * dt;
  }
  fx.confetti = fx.confetti.filter((c) => c.life > 0 && c.y < H + 20);
  if (fx.banner) {
    fx.banner.age += dt;
    if (fx.banner.age > 5) fx.banner = null;
  }
  render(ctx, game, game.input, game.time);
  // A staged shot: run its fixed steps, then signal readiness once.
  if (shotSteps > 0) {
    for (let i = 0; i < shotSteps; i++) {
      game.input.applyGrab();
      game.world.step();
    }
    shotSteps = 0;
  }
  if (!shotDone && window.__shotPending) {
    window.__shotReady = true;
    shotDone = true;
  }
  requestAnimationFrame(frame);
}

// --- Boot ---

function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

// A staged screenshot (?shot=cover|collapse|build|win) sets the scene up, runs its
// fixed steps on the first frames, and raises window.__shotReady.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  window.__shotPending = true;
  shotSteps = applyShot(game, shot);
  // A scene that needs no steps is ready after its first render.
  if (shotSteps === 0) {
    requestAnimationFrame(() => { window.__shotReady = true; shotDone = true; });
  }
}

// Debug handle for the playtest: state plus the actions a player would take.
window.__game = {
  get state() {
    const ball = game.ball ? game.ball.particles[0] : null;
    return {
      mode: game.mode,
      running: game.running,
      shapes: game.shapes.length,
      parts: game.history.length,
      stars: game.stars,
      status: game.challenge.status,
      hint: game.challenge.hint,
      ballsLeft: game.knockdownBalls,
      time: Math.round(game.world.time * 10) / 10,
      ball: ball ? { x: Math.round(ball.x), y: Math.round(ball.y) } : null,
      sticks: game.world.sticks.length,
    };
  },
  setMode: (m) => game.setMode(m),
  toggleRun: () => game.toggleRun(),
  clear: () => game.clearShapes(),
  place: (kind, x1, y1, x2, y2) => game.placePart(kind, x1, y1, x2, y2),
  select: (kind) => { game.input.selected = kind; },
};

requestAnimationFrame(frame);
ensureAudio();
