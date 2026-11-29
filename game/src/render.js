// Beamworks renderer — the yard, the materials, the toolbar and the HUD.
// Everything is drawn on one canvas; the toolbar is canvas-drawn so the screenshots
// show the build tools. No images, no fonts from the network (system fonts only).

import {
  W, H, TOOLBAR_H, GROUND_Y, PIT_Y, GAP_LEFT, GAP_RIGHT, PALETTE,
  PART_ORDER, PARTS, MODES, MODE_TITLES, CHALLENGES,
} from './config.js';
import { TABS, PART_BUTTONS, RUN_BUTTON, UNDO_BUTTON, CLEAR_BUTTON } from './input.js';

// A tiny seeded RNG so the clouds and hills are the same every run.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clouds = [];
{
  const rnd = mulberry32(7);
  for (let i = 0; i < 7; i++) {
    clouds.push({ x: rnd() * W, y: 60 + rnd() * 130, s: 0.7 + rnd() * 0.9, v: 4 + rnd() * 7 });
  }
}

function lerpColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1); const b = p(c2);
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}

export function drawBackground(ctx, time) {
  // Dusk sky.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Sun.
  const sun = ctx.createRadialGradient(1060, 150, 10, 1060, 150, 120);
  sun.addColorStop(0, 'rgba(255,217,138,0.95)');
  sun.addColorStop(1, 'rgba(255,217,138,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(920, 10, 280, 280);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath(); ctx.arc(1060, 150, 42, 0, Math.PI * 2); ctx.fill();
  // Clouds.
  ctx.fillStyle = 'rgba(245,239,228,0.16)';
  for (const c of clouds) {
    const x = ((c.x + time * c.v) % (W + 260)) - 130;
    ctx.beginPath();
    ctx.ellipse(x, c.y, 70 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40 * c.s, c.y + 6, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 44 * c.s, c.y + 8, 40 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, 470, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, 500, 1000, GROUND_Y);
  ctx.quadraticCurveTo(1160, 480, W, GROUND_Y);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  // Ground: two ledges and the canyon pit between them.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, GROUND_Y, GAP_LEFT, H - GROUND_Y);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, W - GAP_RIGHT, H - GROUND_Y);
  ctx.fillStyle = PALETTE.pit;
  ctx.fillRect(GAP_LEFT, GROUND_Y, GAP_RIGHT - GAP_LEFT, H - GROUND_Y);
  // Ground tops (planks) and canyon edges.
  ctx.fillStyle = PALETTE.groundTop;
  ctx.fillRect(0, GROUND_Y, GAP_LEFT, 10);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, W - GAP_RIGHT, 10);
  ctx.fillStyle = PALETTE.plank;
  for (let x = 0; x < GAP_LEFT; x += 46) ctx.fillRect(x, GROUND_Y + 10, 2, H - GROUND_Y - 10);
  for (let x = GAP_RIGHT; x < W; x += 46) ctx.fillRect(x, GROUND_Y + 10, 2, H - GROUND_Y - 10);
  ctx.fillStyle = '#3a2a16';
  ctx.fillRect(GAP_LEFT - 4, GROUND_Y, 4, H - GROUND_Y);
  ctx.fillRect(GAP_RIGHT, GROUND_Y, 4, H - GROUND_Y);
  // Goal flag on the right ledge (the bridge's finish).
  drawFlag(ctx, GAP_RIGHT + 46, GROUND_Y, time);
}

function drawFlag(ctx, x, y, time) {
  ctx.strokeStyle = '#d8d2c4';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 64); ctx.stroke();
  const wave = Math.sin(time * 3) * 4;
  ctx.fillStyle = PALETTE.flag;
  ctx.beginPath();
  ctx.moveTo(x, y - 64);
  ctx.quadraticCurveTo(x + 22, y - 60 + wave, x + 40, y - 52);
  ctx.lineTo(x, y - 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.paper;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GOAL', x - 6, y - 72);
}

// --- Shapes ---

function beamColor(stick) {
  const s = Math.min(1, Math.abs(stick.strain || 0) / 0.22);
  return lerpColor('#b07a3e', '#d23c2a', s);
}

function drawBeam(ctx, shape) {
  const [a, b] = shape.particles;
  const dx = b.x - a.x; const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const w = shape.width;
  const stick = shape.sticks[0];
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(ang);
  ctx.fillStyle = beamColor(stick);
  ctx.fillRect(0, -w / 2, len, w);
  // Wood grain.
  ctx.strokeStyle = 'rgba(90,55,20,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(4, -w / 4); ctx.lineTo(len - 4, -w / 4);
  ctx.moveTo(4, w / 4); ctx.lineTo(len - 4, w / 4);
  ctx.stroke();
  // End caps (bolts).
  ctx.fillStyle = '#5d3f16';
  ctx.beginPath(); ctx.arc(6, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(len - 6, 0, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawQuad(ctx, pts, fill, lines) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = lines;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawCrate(ctx, shape) {
  const pts = shape.particles;
  drawQuad(ctx, pts, '#c08a4a', '#7a5222');
  // Planks and cross brace.
  ctx.strokeStyle = 'rgba(122,82,34,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[2].x, pts[2].y);
  ctx.moveTo(pts[1].x, pts[1].y); ctx.lineTo(pts[3].x, pts[3].y);
  ctx.stroke();
  const cx = (pts[0].x + pts[2].x) / 2;
  const cy = (pts[0].y + pts[2].y) / 2;
  ctx.fillStyle = '#5d3f16';
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
}

function drawAnvil(ctx, shape) {
  const pts = shape.particles;
  drawQuad(ctx, pts, '#4a4f57', '#23262b');
  ctx.strokeStyle = 'rgba(200,210,220,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y);
  ctx.stroke();
}

function drawWheel(ctx, shape) {
  const hub = shape.particles[0];
  const rim = shape.particles.slice(1);
  ctx.save();
  ctx.translate(hub.x, hub.y);
  ctx.rotate(shape.spin);
  ctx.fillStyle = '#8d99a6';
  ctx.beginPath(); ctx.arc(0, 0, shape.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d6773';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, shape.radius - 2, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#6a7480';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * shape.radius, Math.sin(a) * shape.radius);
    ctx.stroke();
  }
  ctx.fillStyle = '#3c4148';
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  void rim;
}

function drawRope(ctx, shape) {
  const pts = shape.particles;
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.fillStyle = '#a8874a';
  for (const p of pts) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBall(ctx, shape) {
  const p = shape.particles[0];
  const r = shape.radius;
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
  g.addColorStop(0, '#d7dee6');
  g.addColorStop(0.6, '#8d99a6');
  g.addColorStop(1, '#4c545e');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2f3338';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Spin marks so rolling reads.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(shape.spin);
  ctx.strokeStyle = 'rgba(47,51,56,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r + 4, 0); ctx.lineTo(r - 4, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r + 4); ctx.lineTo(0, r - 4); ctx.stroke();
  ctx.restore();
}

export function drawShape(ctx, shape) {
  switch (shape.kind) {
    case 'beam': drawBeam(ctx, shape); break;
    case 'crate': drawCrate(ctx, shape); break;
    case 'anvil': drawAnvil(ctx, shape); break;
    case 'wheel': drawWheel(ctx, shape); break;
    case 'rope': drawRope(ctx, shape); break;
    case 'ball': drawBall(ctx, shape); break;
  }
}

// --- Toolbar and HUD ---

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function partIcon(ctx, key, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#f5efe4';
  ctx.fillStyle = '#f5efe4';
  ctx.lineWidth = 2.5;
  if (key === 'beam') {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#b07a3e';
    ctx.fillRect(-14, -4, 28, 8);
    ctx.strokeStyle = '#5d3f16';
    ctx.strokeRect(-14, -4, 28, 8);
  } else if (key === 'crate') {
    ctx.strokeRect(-11, -11, 22, 22);
    ctx.beginPath(); ctx.moveTo(-11, -11); ctx.lineTo(11, 11); ctx.moveTo(11, -11); ctx.lineTo(-11, 11); ctx.stroke();
  } else if (key === 'wheel') {
    ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.beginPath(); ctx.moveTo(-Math.cos(a) * 12, -Math.sin(a) * 12); ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); ctx.stroke();
    }
  } else if (key === 'rope') {
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.quadraticCurveTo(0, 12, 14, -8);
    ctx.stroke();
  } else if (key === 'ball') {
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'anvil') {
    ctx.fillRect(-13, -6, 26, 12);
    ctx.fillRect(-9, 6, 18, 5);
  }
  ctx.restore();
}

export function drawToolbar(ctx, game, input) {
  // Bar.
  ctx.fillStyle = 'rgba(24,20,16,0.92)';
  ctx.fillRect(0, 0, W, TOOLBAR_H);
  ctx.fillStyle = '#e8a33d';
  ctx.fillRect(0, TOOLBAR_H - 3, W, 3);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  // Mode tabs.
  for (const t of TABS) {
    const active = game.mode === t.mode;
    ctx.fillStyle = active ? '#e8a33d' : '#3a332a';
    roundRect(ctx, t.x, t.y, t.w, t.h, 8);
    ctx.fill();
    ctx.fillStyle = active ? '#1c1a17' : '#f5efe4';
    ctx.fillText(t.label, t.x + t.w / 2, t.y + 23);
  }
  // Part buttons.
  for (const b of PART_BUTTONS) {
    const active = input.selected === b.key;
    ctx.fillStyle = active ? '#e8a33d' : '#2e2a24';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#1c1a17' : '#6a6258';
    ctx.lineWidth = 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.stroke();
    partIcon(ctx, b.key, b.x + b.w / 2, b.y + 20);
    ctx.fillStyle = active ? '#1c1a17' : '#b9b0a2';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 39);
    ctx.fillStyle = '#8a8175';
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillText(PARTS[b.key].key, b.x + b.w - 9, b.y + 11);
    ctx.font = 'bold 13px system-ui, sans-serif';
  }
  // Run / Undo / Clear.
  const run = RUN_BUTTON;
  ctx.fillStyle = game.running ? '#58b368' : '#e84c3d';
  roundRect(ctx, run.x, run.y, run.w, run.h, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(game.running ? '❚❚ Pause' : '▶ Run', run.x + run.w / 2, run.y + 28);
  for (const b of [UNDO_BUTTON, CLEAR_BUTTON]) {
    ctx.fillStyle = '#2e2a24';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = '#6a6258';
    ctx.lineWidth = 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.stroke();
    ctx.fillStyle = '#f5efe4';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(b === UNDO_BUTTON ? 'Undo' : 'Clear', b.x + b.w / 2, b.y + 28);
  }
  // Stars earned (a compact count, so it never collides with the Clear button).
  ctx.fillStyle = '#e8a33d';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`★ ${game.stars}/9`, W - 14, 40);
  ctx.textAlign = 'center';
}

export function drawBanner(ctx, game) {
  const ch = CHALLENGES[game.mode];
  if (!ch || game.mode === 'sandbox') return;
  const status = game.challenge.status;
  let text = ch.goal;
  let color = PALETTE.paper;
  if (status === 'passed') { text = '✓ ' + ch.title + ' — PASSED!'; color = PALETTE.good; }
  else if (status === 'failed') { text = '✗ The structure gave way — press Run to try again.'; color = PALETTE.bad; }
  else if (status === 'running') { text = game.challenge.hint || ch.goal; color = PALETTE.accent; }
  ctx.fillStyle = 'rgba(24,20,16,0.78)';
  roundRect(ctx, 16, TOOLBAR_H + 10, W - 32, 34, 8);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(text, 30, TOOLBAR_H + 32);
  ctx.textAlign = 'center';
  // Tower challenge timer / height line.
  if (game.mode === 'tower' && status === 'running') {
    ctx.strokeStyle = 'rgba(232,76,61,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(0, CHALLENGES.tower.lineY); ctx.lineTo(W, CHALLENGES.tower.lineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.bad;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TOP MUST STAY ABOVE THIS LINE', 16, CHALLENGES.tower.lineY - 8);
    ctx.fillText(`${game.challenge.timer.toFixed(1)}s`, W - 90, CHALLENGES.tower.lineY - 8);
    ctx.textAlign = 'center';
  }
}

export function drawGhost(ctx, game, input) {
  if (game.running || !input.selected || game.mode === 'knockdown') return;
  const m = input.mouse;
  if (m.y < TOOLBAR_H + 8) return;
  const p = input.snapPoint(m.x, m.y);
  const kind = input.selected;
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (kind === 'beam' || kind === 'rope') {
    if (input.placing) {
      // A live preview of the dragged beam/rope.
      const a = input.placing;
      ctx.strokeStyle = kind === 'beam' ? '#d9a05f' : '#e8cd96';
      ctx.lineWidth = kind === 'beam' ? 12 : 4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo(p.x, p.y); ctx.stroke();
      const len = Math.hypot(p.x - a.x1, p.y - a.y1);
      ctx.fillStyle = PALETTE.paper;
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`${Math.round(len)}px`, (a.x1 + p.x) / 2, (a.y1 + p.y) / 2 - 12);
    } else {
      ctx.fillStyle = PALETTE.ghost;
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('drag to place a ' + kind, p.x, p.y - 14);
    }
  } else if (kind === 'crate' || kind === 'anvil') {
    const size = kind === 'crate' ? 44 : 52;
    ctx.translate(p.x, p.y);
    ctx.rotate((input.ghostAngle * Math.PI) / 180);
    ctx.fillStyle = kind === 'crate' ? '#c08a4a' : '#4a4f57';
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.strokeStyle = '#f5efe4';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-size / 2, -size / 2, size, size);
  } else if (kind === 'wheel') {
    ctx.strokeStyle = '#f5efe4';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'ball') {
    ctx.fillStyle = '#c3ccd6';
    ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Grid, faint, while building.
  if (input.snap) {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) { ctx.moveTo(x, TOOLBAR_H); ctx.lineTo(x, H); }
    for (let y = TOOLBAR_H; y <= H; y += 32) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
  }
}

// --- Effects ---

export function drawEffects(ctx, game) {
  // Dust puffs.
  for (const d of game.effects.dust) {
    const t = 1 - d.life / d.maxLife;
    ctx.fillStyle = `rgba(214,196,170,${0.5 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r * (1 + t), 0, Math.PI * 2);
    ctx.fill();
  }
  // Splinters.
  for (const s of game.effects.splinters) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = s.color;
    ctx.fillRect(-s.len / 2, -1.5, s.len, 3);
    ctx.restore();
  }
  // Confetti on a pass.
  for (const c of game.effects.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - 3, c.y - 2, 6, 4);
  }
  // Pass / fail banner.
  const b = game.effects.banner;
  if (b) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.age * 4);
    ctx.fillStyle = b.good ? 'rgba(40,90,50,0.92)' : 'rgba(120,40,30,0.92)';
    roundRect(ctx, W / 2 - 260, 220, 520, 92, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(b.title, W / 2, 262);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(b.sub, W / 2, 292);
    ctx.restore();
  }
}

export function render(ctx, game, input, time) {
  ctx.save();
  // Screen shake on hard impacts.
  if (game.effects.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * game.effects.shake, (Math.random() - 0.5) * game.effects.shake);
  }
  drawBackground(ctx, time);
  for (const s of game.shapes) drawShape(ctx, s);
  drawEffects(ctx, game);
  drawGhost(ctx, game, input);
  ctx.restore();
  drawToolbar(ctx, game, input);
  drawBanner(ctx, game);
}
