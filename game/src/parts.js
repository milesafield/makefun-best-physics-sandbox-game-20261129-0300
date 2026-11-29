// Beamworks parts — factories that turn a placement into particles and sticks.
// A shape is the game's unit: { kind, particles, sticks, ... } so the renderer, the
// toolbar and the delete key all talk about the same thing.

import { Particle, Stick } from './physics.js';
import { MATERIALS } from './config.js';

let nextId = 1;

// Attach every particle of a shape back to the shape, for hit-testing and deletion,
// and count how many shapes share the point (a welded joint belongs to several).
function tag(shape) {
  for (const p of shape.particles) {
    p.shape = shape;
    p.refs = (p.refs || 0) + 1;
  }
  return shape;
}

// Weld: a new point placed on top of an existing one (within reach) joins it instead
// of making a second point. This is what makes beams connect into a truss — without
// it, two beams that meet at a point are just overlapping, and the structure has no
// joints and falls apart. Loose parts (crates, anvils, balls) never weld: they stack
// and roll by resting on each other.
function weld(world, x, y, reach = 12) {
  let best = null; let bestD = reach;
  for (const p of world.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

function base(kind, particles, sticks, extra = {}) {
  return tag({ id: nextId++, kind, particles, sticks, ...extra });
}

// A wooden beam: two points and one stick. Its ends weld to whatever point they
// land on, so beams join into trusses. It sags under weight and snaps when the
// strain passes wood's limit — that is the whole game.
export function makeBeam(world, x1, y1, x2, y2) {
  const a = weld(world, x1, y1) || new Particle(x1, y1, 1, 7);
  const b = weld(world, x2, y2) || new Particle(x2, y2, 1, 7);
  const stick = new Stick(a, b, 1, MATERIALS.wood.breakStrain, 'wood', true, 6);
  if (!world.particles.includes(a)) world.addParticle(a);
  if (!world.particles.includes(b)) world.addParticle(b);
  world.addStick(stick);
  return base('beam', [a, b], [stick], { width: 12 });
}

// A crate: four corner points, edges plus both diagonals, so it holds its shape until
// a hard hit breaks a diagonal and it folds.
export function makeCrate(world, x, y, size = 44) {
  const h = size / 2;
  const pts = [
    new Particle(x - h, y - h, 1, 2),
    new Particle(x + h, y - h, 1, 2),
    new Particle(x + h, y + h, 1, 2),
    new Particle(x - h, y + h, 1, 2),
  ];
  const s = MATERIALS.crate.breakStrain;
  const sticks = [
    new Stick(pts[0], pts[1], 1, s, 'crate', true, 1),
    new Stick(pts[1], pts[2], 1, s, 'crate', true, 1),
    new Stick(pts[2], pts[3], 1, s, 'crate', true, 1),
    new Stick(pts[3], pts[0], 1, s, 'crate', true, 1),
    new Stick(pts[0], pts[2], 1, s, 'crate'),
    new Stick(pts[1], pts[3], 1, s, 'crate'),
  ];
  for (const p of pts) world.addParticle(p);
  for (const st of sticks) world.addStick(st);
  return base('crate', pts, sticks, { size, angle: 0 });
}

// A wheel: a hub and six rim points, spokes plus a rim ring. It rolls on the ground
// because the rim points collide with it. The hub welds to a nearby point, so a
// wheel can be pinned to a beam frame and become a vehicle.
export function makeWheel(world, x, y, r = 26) {
  const hub = weld(world, x, y) || new Particle(x, y, 0.8, 6);
  const rim = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rim.push(new Particle(x + Math.cos(a) * r, y + Math.sin(a) * r, 0.8, 5));
  }
  const sticks = [];
  for (let i = 0; i < 6; i++) {
    sticks.push(new Stick(hub, rim[i], 1, MATERIALS.steel.breakStrain, 'steel'));
    sticks.push(new Stick(rim[i], rim[(i + 1) % 6], 1, MATERIALS.steel.breakStrain, 'steel', true, 2));
  }
  if (!world.particles.includes(hub)) world.addParticle(hub);
  for (const p of rim) world.addParticle(p);
  for (const st of sticks) world.addStick(st);
  return base('wheel', [hub, ...rim], sticks, { radius: r, spin: 0 });
}

// A rope: a chain of points. Either end grabs the nearest existing point within
// reach (so ropes tie structures together) or hangs free.
export function makeRope(world, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const segs = Math.max(2, Math.min(14, Math.round(dist / 18)));
  const pts = [];
  const attach = (x, y) => {
    let best = null; let bestD = 30;
    for (const p of world.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  };
  const first = attach(x1, y1);
  const last = attach(x2, y2);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (i === 0 && first) pts.push(first);
    else if (i === segs && last) pts.push(last);
    else pts.push(new Particle(x, y, 1, 3));
  }
  const sticks = [];
  for (let i = 0; i < pts.length - 1; i++) {
    sticks.push(new Stick(pts[i], pts[i + 1], 0.9, MATERIALS.rope.breakStrain, 'rope', true, 2));
  }
  for (const p of pts) if (!world.particles.includes(p)) world.addParticle(p);
  for (const st of sticks) world.addStick(st);
  return base('rope', pts, sticks, {});
}

// A static beam: both ends pinned, a steel stick that never breaks. Used for the
// bridge challenge's approach ramps — the environment, not a player part.
export function makeStaticBeam(world, x1, y1, x2, y2) {
  const a = new Particle(x1, y1, 1, 5, true);
  const b = new Particle(x2, y2, 1, 5, true);
  const stick = new Stick(a, b, 1, null, 'steel', true, 6);
  world.addParticle(a); world.addParticle(b); world.addStick(stick);
  return base('beam', [a, b], [stick], { width: 12, env: true });
}

// A steel ball: one heavy point. It rolls, it smashes, it is the bridge's test.
// Its radius is wide enough that it cannot slip between the deck's points.
export function makeBall(world, x, y, r = 18) {
  const p = new Particle(x, y, 0.25, r); // mass 4
  world.addParticle(p);
  return base('ball', [p], [], { radius: r, spin: 0 });
}

// An anvil: a heavy iron box, four points like a crate, six times the mass.
export function makeAnvil(world, x, y) {
  const h = 26;
  const pts = [
    new Particle(x - h, y - h, 1 / 6, 2),
    new Particle(x + h, y - h, 1 / 6, 2),
    new Particle(x + h, y + h, 1 / 6, 2),
    new Particle(x - h, y + h, 1 / 6, 2),
  ];
  const s = MATERIALS.crate.breakStrain;
  const sticks = [
    new Stick(pts[0], pts[1], 1, s, 'steel', true, 1),
    new Stick(pts[1], pts[2], 1, s, 'steel', true, 1),
    new Stick(pts[2], pts[3], 1, s, 'steel', true, 1),
    new Stick(pts[3], pts[0], 1, s, 'steel', true, 1),
    new Stick(pts[0], pts[2], 1, s, 'steel'),
    new Stick(pts[1], pts[3], 1, s, 'steel'),
  ];
  for (const p of pts) world.addParticle(p);
  for (const st of sticks) world.addStick(st);
  return base('anvil', pts, sticks, { size: h * 2, angle: 0 });
}

// The knockdown tower: a two-bay beam truss on the right platform. A truss stands
// on its own — triangulated beams hold it up — but a hard-hit ball snaps a beam
// and the whole tower comes down. That is the target: knock it flat.
export function makeTower(world, baseX, baseY) {
  const shapes = [];
  const w = 80, bay = 60;
  const mk = (x1, y1, x2, y2) => shapes.push(makeBeam(world, x1, y1, x2, y2));
  for (let i = 0; i < 2; i++) {
    const y0 = baseY - i * bay, y1 = baseY - (i + 1) * bay;
    mk(baseX, y0, baseX, y1);          // left chord
    mk(baseX + w, y0, baseX + w, y1);  // right chord
    mk(baseX, y1, baseX + w, y1);      // top of the bay
    if (i % 2 === 0) mk(baseX, y0, baseX + w, y1);
    else mk(baseX + w, y0, baseX, y1); // diagonal brace
  }
  mk(baseX, baseY, baseX + w, baseY);  // base
  return shapes;
}
