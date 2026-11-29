// Beamworks physics — a small 2D verlet engine written from scratch.
// Points carry the motion; sticks hold shapes together; sticks snap when strained.
// No library, no canvas dependency: the world only knows numbers.

import {
  GRAVITY, DT, SUBSTEPS, CONSTRAINT_ITERS, COLLIDE_ITERS, DAMPING,
  GROUND_FRICTION, RESTITUTION, GROUND_Y, PIT_Y, GAP_LEFT, GAP_RIGHT, W, H,
} from './config.js';

// A point with a position, a previous position (its velocity), a mass and a size.
export class Particle {
  constructor(x, y, invMass = 1, r = 4, pinned = false) {
    this.x = x; this.y = y; this.px = x; this.py = y;
    this.invMass = pinned ? 0 : invMass;
    this.r = r;
    this.pinned = pinned;
    this.shape = null; // back-reference to the shape that owns this point
  }
  // Velocity the verlet step implies, in px/s.
  vx() { return (this.x - this.px) / DT; }
  vy() { return (this.y - this.py) / DT; }
}

// A distance constraint between two points. stiffness 1 is rigid. breakStrain is the
// stretch (fraction of rest length) past which the stick snaps; null never breaks.
export class Stick {
  // A distance constraint between two particles. `surf` marks the outline of a
  // shape (an edge a foreign particle can rest on); `sr` is that edge's radius.
  // Diagonals and spokes are internal bracing, not surfaces.
  constructor(a, b, stiffness = 1, breakStrain = null, material = 'wood', surf = false, sr = 0) {
    this.a = a; this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.stiffness = stiffness;
    this.breakStrain = breakStrain;
    this.material = material;
    this.broken = false;
    this.strain = 0; // updated every step, so the renderer can show stress
    this.surf = surf;
    this.sr = sr;
  }
  length() { return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y); }
}

// The world: particles, sticks, gravity, collisions, breaking.
export class World {
  constructor() {
    this.particles = [];
    this.sticks = [];
    this.time = 0;
    this.onBreak = null; // (stick) => void, called when a stick snaps
    this.onImpact = null; // (particle, speed) => void, called on a hard landing
    this._cell = 32; // spatial hash cell size
    this._grid = new Map();
  }

  addParticle(p) { this.particles.push(p); return p; }
  addStick(s) { this.sticks.push(s); return s; }
  removeParticle(p) {
    // A particle is dropped only when no shape uses it any more (beams weld their
    // ends to shared joints, so one point can belong to several shapes).
    p.refs = (p.refs || 0) - 1;
    if (p.refs > 0) return;
    this.particles = this.particles.filter((q) => q !== p);
    this.sticks = this.sticks.filter((s) => s.a !== p && s.b !== p);
  }
  removeShape(shape) {
    this.sticks = this.sticks.filter((s) => !shape.sticks.includes(s));
    for (const p of shape.particles) this.removeParticle(p);
    this.particles = this.particles.filter((p) => !shape.particles.includes(p) || (p.refs || 0) > 0);
  }

  // Ground height at x: the two ledges at GROUND_Y, the canyon floor at PIT_Y.
  groundAt(x) {
    if (x > GAP_LEFT && x < GAP_RIGHT) return PIT_Y;
    return GROUND_Y;
  }

  step() {
    const h = DT / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) {
      this.integrate(h);
      for (let i = 0; i < CONSTRAINT_ITERS; i++) this.satisfySticks();
      for (let i = 0; i < COLLIDE_ITERS; i++) this.collide();
      this.groundAndWalls();
    }
    this.time += DT;
    this.breakStrained();
  }

  integrate(h) {
    const g = GRAVITY * h * h;
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      const nx = p.x + (p.x - p.px) * DAMPING + 0;
      const ny = p.y + (p.y - p.py) * DAMPING + g;
      p.px = p.x; p.py = p.y;
      p.x = nx; p.y = ny;
    }
  }

  satisfySticks() {
    for (const s of this.sticks) {
      if (s.broken) continue;
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - s.rest) / dist;
      const w1 = s.a.invMass;
      const w2 = s.b.invMass;
      const wSum = w1 + w2;
      if (wSum === 0) continue;
      const k = s.stiffness * diff;
      const ox = dx * k;
      const oy = dy * k;
      s.a.x += ox * (w1 / wSum);
      s.a.y += oy * (w1 / wSum);
      s.b.x -= ox * (w2 / wSum);
      s.b.y -= oy * (w2 / wSum);
    }
  }

  // Strain is measured after the constraints settle; breaking happens once per step.
  breakStrained() {
    for (const s of this.sticks) {
      if (s.broken || s.breakStrain === null) { s.strain = 0; continue; }
      const len = s.length();
      s.strain = (len - s.rest) / s.rest;
      if (Math.abs(s.strain) > s.breakStrain) {
        s.broken = true;
        if (this.onBreak) this.onBreak(s);
      }
    }
    if (this.sticks.some((s) => s.broken)) {
      this.sticks = this.sticks.filter((s) => !s.broken);
    }
  }

  collide() {
    // Particle-particle, via a uniform grid so a busy scene stays cheap.
    // Each pair is checked once: a particle only pushes against particles with a
    // higher index in the world's list.
    this._grid.clear();
    const cell = this._cell;
    const list = this.particles;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
      let bucket = this._grid.get(key);
      if (!bucket) { bucket = []; this._grid.set(key, bucket); }
      bucket.push(i);
    }
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const cx = Math.floor(p.x / cell);
      const cy = Math.floor(p.y / cell);
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          const bucket = this._grid.get(`${gx},${gy}`);
          if (!bucket) continue;
          for (const j of bucket) {
            if (j <= i) continue;
            this.pushApart(p, list[j]);
          }
        }
      }
    }
    this.collideSticks();
  }

  // Edge collision: a shape's outline is a surface, so any foreign particle that
  // meets one is pushed out of the whole segment, and the edge's ends take the
  // load. Without this, boxes only touch corner-to-corner: a corner slides past
  // its neighbour and the box falls straight through the one below it, so no
  // stack ever stands. This is what makes crates stack, balls roll on beams,
  // and a deck sag under a load until it snaps.
  //
  // A thin edge has two sides, and a plain "push away from the segment" gets the
  // side wrong once a particle has crossed it: a corner that sank a pixel below a
  // crate's top edge would be shoved further down, through the crate. So the push
  // is decided by which side the particle was on in the previous step — if it
  // crossed the edge this step, it is shoved back to the side it came from.
  collideSticks() {
    for (const p of this.particles) {
      for (const s of this.sticks) {
        if (!s.surf || s.broken) continue;
        if (s.a === p || s.b === p) continue;
        if (s.a.shape && p.shape && s.a.shape === p.shape) continue;
        const ax = s.a.x; const ay = s.a.y;
        const dx = s.b.x - ax; const dy = s.b.y - ay;
        const minDist = p.r + s.sr;
        const loX = Math.min(ax, s.b.x) - minDist;
        const hiX = Math.max(ax, s.b.x) + minDist;
        const loY = Math.min(ay, s.b.y) - minDist;
        const hiY = Math.max(ay, s.b.y) + minDist;
        if (p.x < loX || p.x > hiX || p.y < loY || p.y > hiY) continue;
        const len2 = dx * dx + dy * dy || 0.0001;
        let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + dx * t;
        const cy = ay + dy * t;
        const ox = p.x - cx;
        const oy = p.y - cy;
        const dist = Math.hypot(ox, oy) || 0.0001;
        if (dist >= minDist) continue;
        const wP = p.invMass;
        const wA = s.a.invMass * (1 - t);
        const wB = s.b.invMass * t;
        const total = wP + wA + wB;
        if (total === 0) continue;
        // Which side of the edge was the particle on, now and a step ago?
        // cross > 0 means the left-hand normal's side.
        const crossNow = dx * (p.y - ay) - dy * (p.x - ax);
        const crossPrev = dx * (p.py - ay) - dy * (p.px - ax);
        const crossed = (crossNow > 0) !== (crossPrev > 0)
          && Math.abs(crossPrev) > 0.001 && Math.abs(crossNow) > 0.001;
        if (crossed) {
          // Shove it back to the side it came from: along the edge normal, far
          // enough to sit minDist clear on that side.
          const len = Math.sqrt(len2);
          const nx = -dy / len * (crossPrev > 0 ? 1 : -1);
          const ny = dx / len * (crossPrev > 0 ? 1 : -1);
          const mag = dist + minDist;
          p.x += nx * mag * (wP / total);
          p.y += ny * mag * (wP / total);
          s.a.x -= nx * mag * (wA / total);
          s.a.y -= ny * mag * (wA / total);
          s.b.x -= nx * mag * (wB / total);
          s.b.y -= ny * mag * (wB / total);
        } else {
          const push = (minDist - dist) / dist;
          p.x += ox * push * (wP / total);
          p.y += oy * push * (wP / total);
          s.a.x -= ox * push * (wA / total);
          s.a.y -= oy * push * (wA / total);
          s.b.x -= ox * push * (wB / total);
          s.b.y -= oy * push * (wB / total);
        }
      }
    }
  }

  pushApart(a, b) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    const min = a.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    // Exactly on top of each other (two boxes stacked flush): there is no line
    // between the centres to push along, so push them apart vertically instead of
    // letting floating-point noise pick a direction and topple the stack.
    if (d2 < 0.0001) { dx = 0; dy = a.y <= b.y ? -1 : 1; }
    const d = Math.hypot(dx, dy) || 0.0001;
    const overlap = (min - d) / d;
    const w1 = a.invMass;
    const w2 = b.invMass;
    const wSum = w1 + w2;
    if (wSum === 0) return;
    const ox = dx * overlap;
    const oy = dy * overlap;
    a.x -= ox * (w1 / wSum);
    a.y -= oy * (w1 / wSum);
    b.x += ox * (w2 / wSum);
    b.y += oy * (w2 / wSum);
    // A little friction: stacked boxes should settle instead of sliding forever.
    // Damp the relative sliding velocity along the contact by moving the previous
    // positions (verlet has no explicit velocity to scale).
    const nx = dx / d;
    const ny = dy / d;
    const rvx = (a.x - a.px) - (b.x - b.px);
    const rvy = (a.y - a.py) - (b.y - b.py);
    const vn = rvx * nx + rvy * ny;
    const tx = (rvx - vn * nx) * 0.35;
    const ty = (rvy - vn * ny) * 0.35;
    a.px += tx * (w1 / wSum);
    a.py += ty * (w1 / wSum);
    b.px -= tx * (w2 / wSum);
    b.py -= ty * (w2 / wSum);
  }

  groundAndWalls() {
    for (const p of this.particles) {
      if (p.invMass === 0) continue;
      // Side walls.
      if (p.x < p.r) { p.x = p.r; }
      if (p.x > W - p.r) { p.x = W - p.r; }
      if (p.y < p.r) { p.y = p.r; }
      // Canyon walls: the pit's sides, from the ledge down to the pit floor.
      if (p.y > GROUND_Y && p.y < PIT_Y) {
        if (p.x > GAP_LEFT - p.r && p.x < GAP_LEFT + 8) p.x = GAP_LEFT - p.r;
        if (p.x < GAP_RIGHT + p.r && p.x > GAP_RIGHT - 8) p.x = GAP_RIGHT + p.r;
      }
      // Ground (ledge or pit floor).
      const gy = this.groundAt(p.x);
      if (p.y + p.r > gy) {
        const impact = p.vy();
        p.y = gy - p.r;
        // Friction: the ground steals tangential velocity; bounce keeps a little.
        const vx = (p.x - p.px) * GROUND_FRICTION;
        const vy = (p.y - p.py) * -RESTITUTION;
        p.px = p.x - vx;
        p.py = p.y - vy;
        if (impact > 260 && this.onImpact) this.onImpact(p, impact);
      }
    }
  }
}
