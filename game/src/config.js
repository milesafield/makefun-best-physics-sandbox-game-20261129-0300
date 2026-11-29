// Beamworks — tuning, palette, part definitions and challenge setup.
// Every number the game runs on lives here, so balancing is one file.

// Canvas (the game is laid out for 1280x720 and scales to fit the window).
export const W = 1280;
export const H = 720;
export const TOOLBAR_H = 64;
export const GROUND_Y = 620; // top of the two ledges
export const PIT_Y = 700; // floor of the canyon between the ledges
export const GAP_LEFT = 560; // canyon starts here
export const GAP_RIGHT = 720; // canyon ends here
export const GRID = 16; // grid snap step (px)

// Physics.
export const GRAVITY = 1400; // px/s^2
export const DT = 1 / 60; // fixed timestep
export const SUBSTEPS = 2; // substeps per frame (dt/2 each)
export const CONSTRAINT_ITERS = 8; // stick relaxation passes per substep
export const COLLIDE_ITERS = 2; // particle-particle passes per substep
export const DAMPING = 0.999; // velocity kept each step (air drag)
export const GROUND_FRICTION = 0.995; // tangential velocity kept per substep on the ground (a rolling ball keeps most of its speed)
export const RESTITUTION = 0.18; // bounce kept on ground contact

// Materials: wood bends and snaps, rope stretches further, steel never breaks.
export const MATERIALS = {
  wood: { breakStrain: 0.22, color: '#b07a3e', dark: '#8a5a26', light: '#d9a05f' },
  rope: { breakStrain: 0.38, color: '#c9a86a', dark: '#a8874a', light: '#e8cd96' },
  steel: { breakStrain: null, color: '#8d99a6', dark: '#5d6773', light: '#c3ccd6' },
  crate: { breakStrain: 0.30, color: '#c08a4a', dark: '#96682f', light: '#e0aa62' },
};

// Parts the toolbar offers. cost is the build budget a challenge counts.
export const PARTS = {
  beam: { name: 'Beam', key: '1', cost: 1, help: 'Drag to set length + angle' },
  crate: { name: 'Crate', key: '2', cost: 2, help: 'Click to drop a box' },
  wheel: { name: 'Wheel', key: '3', cost: 2, help: 'Click to drop a wheel' },
  rope: { name: 'Rope', key: '4', cost: 1, help: 'Drag from an anchor point' },
  ball: { name: 'Ball', key: '5', cost: 1, help: 'Click to drop, drag to fling' },
  anvil: { name: 'Anvil', key: '6', cost: 3, help: 'Click to drop a heavy weight' },
};
export const PART_ORDER = ['beam', 'crate', 'wheel', 'rope', 'ball', 'anvil'];

// Challenges. Each has a goal line, a pass test and a star rule.
export const CHALLENGES = {
  bridge: {
    title: 'Bridge the Gap',
    goal: 'Build a bridge over the canyon. Run it: if the steel ball rolls across to the flag, the bridge holds.',
    passParts: 6, // 3 stars at or under this many parts
  },
  tower: {
    title: 'High Tower',
    goal: 'Build a tower from beams whose top stays above the red line for 5 seconds. Beams weld into triangles — a truss stands, a loose stack does not.',
    passParts: 8,
    lineY: 500, // top must stay above this line (about three crates high)
    holdTime: 5,
  },
  knockdown: {
    title: 'Knockdown',
    goal: 'Three balls. Fling them at the truss tower — snap its beams and bring it down.',
    balls: 3,
  },
};
export const MODES = ['sandbox', 'bridge', 'tower', 'knockdown'];
export const MODE_TITLES = {
  sandbox: 'Sandbox',
  bridge: 'Bridge the Gap',
  tower: 'High Tower',
  knockdown: 'Knockdown',
};

// Palette: a warm workshop yard at dusk.
export const PALETTE = {
  skyTop: '#2b3a5e',
  skyMid: '#7a6a8a',
  skyLow: '#e8a56b',
  sun: '#ffd98a',
  hillFar: '#4a4a6e',
  hillNear: '#3a3a55',
  ground: '#6e4f2a',
  groundTop: '#8a6534',
  plank: '#7a5a30',
  pit: '#241a12',
  flag: '#e84c3d',
  ink: '#1c1a17',
  paper: '#f5efe4',
  accent: '#e8a33d',
  good: '#58b368',
  bad: '#e84c3d',
  ghost: 'rgba(255,255,255,0.55)',
};
