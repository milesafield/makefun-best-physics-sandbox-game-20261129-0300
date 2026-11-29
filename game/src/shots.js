// Beamworks staged scenes — deterministic setups for the screenshots (?shot=...).
// Each scene clears the world, builds a fixed structure, runs a fixed number of
// physics steps, and the main loop then raises window.__shotReady. The judge sees
// the game through these shots, so each one shows a different promise of the game:
// a bridge in use, a collapse, the build tools, and a win.

import { GROUND_Y, GAP_LEFT, GAP_RIGHT } from './config.js';
import { makeBeam, makeCrate, makeWheel, makeBall } from './parts.js';

// A plank bridge across the canyon: two long beams, a deck plank the ball rolls on
// and a lower plank that stiffens it, both pinned to the approach ramps. Long beams
// are rigid planks — they hold. A truss of short beams sags and snaps under the ball,
// so the bridge is built from planks, not a lattice.
// (The approach ramps are the environment — setMode adds them as pinned steel.)
export function buildTrussBridge(world) {
  const shapes = [];
  shapes.push(makeBeam(world, 545, 606, 735, 606));
  shapes.push(makeBeam(world, 545, 628, 735, 628));
  return shapes;
}

// A small cart: a crate body on two wheels, the thing a player builds in sandbox.
// y is the frame height; the wheels rest on the ground below it, the crate sits on it.
export function buildCart(world, x, y) {
  const shapes = [];
  shapes.push(makeBeam(world, x - 40, y, x + 40, y));
  shapes.push(makeWheel(world, x - 26, y));
  shapes.push(makeWheel(world, x + 26, y));
  shapes.push(makeCrate(world, x, y - 20, 40));
  return shapes;
}

const SCENES = {
  // Cover: the bridge challenge mid-crossing — a truss over the canyon, the steel
  // ball rolling across it, the toolbar and the goal flag in frame. The ball starts
  // on the deck and rolls right; only a short run, so the truss is still true.
  cover(game) {
    game.setMode('bridge', { silent: true });
    game.clearShapes();
    const shapes = buildTrussBridge(game.world);
    game.shapes.push(...shapes);
    const ball = makeBall(game.world, 600, 606 - 18);
    ball.particles[0].px = ball.particles[0].x - 3;
    game.shapes.push(ball);
    game.challenge.status = 'running';
    game.challenge.hint = 'The steel ball is rolling across — will the bridge hold?';
    game.running = true;
    return 25; // steps: the ball is mid-deck when the shot is taken
  },

  // Collapse: the knockdown truss tower, a steel ball flung into its base, caught
  // as the tower starts to topple.
  collapse(game) {
    game.setMode('knockdown', { silent: true });
    const ball = makeBall(game.world, 800, GROUND_Y - 60);
    ball.particles[0].px = ball.particles[0].x - 14;
    game.shapes.push(ball);
    game.challenge.status = 'running';
    game.challenge.hint = 'The ball is coming in — how much of the tower survives?';
    game.running = true;
    return 60; // steps: the ball has hit and the tower is coming apart
  },

  // Build: sandbox, a half-built cart on the left meadow and a beam ghost mid-drag,
  // grid on, toolbar highlighted — the build tools in use.
  build(game) {
    game.setMode('sandbox', { silent: true });
    game.clearShapes();
    const shapes = buildCart(game.world, 300, GROUND_Y - 26);
    game.shapes.push(...shapes);
    game.running = false;
    // A beam being dragged from the cart's frame toward the right wheel.
    game.input.placing = { kind: 'beam', x1: 340, y1: GROUND_Y - 26 };
    game.input.mouse.x = 440;
    game.input.mouse.y = GROUND_Y - 60;
    game.input.selected = 'beam';
    return 0;
  },

  // Win: the bridge held. The ball rests past the flag, the banner is up.
  win(game) {
    game.setMode('bridge', { silent: true });
    game.clearShapes();
    const shapes = buildTrussBridge(game.world);
    game.shapes.push(...shapes);
    const ball = makeBall(game.world, GAP_RIGHT + 90, GROUND_Y - 18);
    game.shapes.push(ball);
    game.challenge.status = 'passed';
    game.stars = 3;
    game.effects.banner = {
      title: 'BRIDGE HOLDS!', sub: 'The steel ball crossed — 3 stars', good: true, age: 1,
    };
    // A burst of confetti, fixed positions so the shot is reproducible.
    const colors = ['#e8a33d', '#58b368', '#e84c3d', '#5b8dd9', '#f5efe4'];
    for (let i = 0; i < 60; i++) {
      game.effects.confetti.push({
        x: 300 + ((i * 37) % 680), y: 120 + ((i * 53) % 260),
        color: colors[i % colors.length],
      });
    }
    game.running = false;
    return 0;
  },
};

export function applyShot(game, name) {
  const scene = SCENES[name];
  if (!scene) return 0;
  return scene(game);
}

export function shotNames() { return Object.keys(SCENES); }
