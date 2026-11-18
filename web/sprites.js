// Último Refugio — generación procedural de sprites isométricos e iconos.
'use strict';

const TW = 64, TH = 32, ZH = 30, WALL_H = 2.4;

function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function sh(h, f) {
  if (h[0] !== '#') return h;
  const [r, g, b] = hex2rgb(h);
  if (f <= 1) return `rgb(${r * f | 0},${g * f | 0},${b * f | 0})`;
  const k = Math.min(1, f - 1);
  return `rgb(${r + (255 - r) * k | 0},${g + (255 - g) * k | 0},${b + (255 - b) * k | 0})`;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

class SB {
  constructor(g, ax, ay) { this.g = g; this.ax = ax; this.ay = ay; this.outline = true; }
  P(x, y, z) { return [this.ax + (x - y) * 32, this.ay + (x + y) * 16 - z * ZH]; }
  poly(pts, fill, stroke) {
    const g = this.g; g.beginPath();
    pts.forEach((p, i) => { const q = this.P(p[0], p[1], p[2]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); });
    g.closePath(); g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }
  box(x0, y0, x1, y1, z0, z1, col, o = {}) {
    const st = o.ns ? null : 'rgba(0,0,0,0.3)';
    this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], o.l || sh(col, 0.8), st);
    this.poly([[x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [x1, y0, z0]], o.r || sh(col, 0.62), st);
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], o.t || col, st);
  }
  qx(x, y0, y1, z0, z1, col) { this.poly([[x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0]], col); }
  qy(y, x0, x1, z0, z1, col) { this.poly([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], col); }
  qz(z, x0, y0, x1, y1, col) { this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], col); }
  // línea sobre las dos caras visibles a una altura dada
  band(x0, y0, x1, y1, z0, z1, col) { this.qy(y1, x0, x1, z0, z1, col); this.qx(x1, y0, y1, z0, z1, col); }
}

function mkSprite(b, draw) {
  const x0 = b.x0 ?? 0, x1 = b.x1 ?? 1, y0 = b.y0 ?? 0, y1 = b.y1 ?? 1, z1 = b.z1 ?? 1;
  const minPx = (x0 - y1) * 32, maxPx = (x1 - y0) * 32;
  const minPy = (x0 + y0) * 16 - z1 * ZH, maxPy = (x1 + y1) * 16;
  const pad = 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(maxPx - minPx) + pad * 2; c.height = Math.ceil(maxPy - minPy) + pad * 2;
  const ax = -minPx + pad, ay = -minPy + pad;
  const g = c.getContext('2d');
  draw(new SB(g, ax, ay), g);
  return { c, ax, ay, l: [] };
}

// Niveles de luz
const LIGHT_F = [0.06, 0.15, 0.26, 0.39, 0.53, 0.68, 0.84, 1];
const NLIGHT = LIGHT_F.length;
function lit(spr, L) {
  if (L >= NLIGHT - 1) return spr.c;
  if (L < 0) L = 0;
  let c = spr.l[L];
  if (!c) {
    c = document.createElement('canvas'); c.width = spr.c.width; c.height = spr.c.height;
    const g = c.getContext('2d');
    g.drawImage(spr.c, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(6,9,26,${1 - LIGHT_F[L]})`;
    g.fillRect(0, 0, c.width, c.height);
    spr.l[L] = c;
  }
  return c;
}
// color de entidad según nivel de luz
function litCol(hex, L) {
  const f = LIGHT_F[Math.max(0, Math.min(NLIGHT - 1, L))];
  const [r, g, b] = hex2rgb(hex);
  return `rgb(${6 + (r - 6) * f | 0},${9 + (g - 9) * f | 0},${26 + (b - 26) * f | 0})`;
}

// ---------------------------------------------------------------- suelos
const GROUND_COL = {
  grass: '#4c7a3a', dirt: '#7b664a', road: '#3b3e44', roadlv: '#3b3e44', roadlh: '#3b3e44', sidewalk: '#8c9096',
  wood: '#9a7248', tile: '#c3cace', concrete: '#7d8186', water: '#2c6c9c', sand: '#c8b67c', forest: '#3a6130',
  carpet: '#7c3d3d', parking: '#4b4e54', field: '#674f33',
};
const groundSprites = {};
function groundSprite(key, variant) {
  const k = key + variant;
  if (groundSprites[k]) return groundSprites[k];
  const col = GROUND_COL[key] || '#f0f';
  const R = rnd(key.length * 977 + variant * 131 + key.charCodeAt(0) * 7);
  const s = mkSprite({ z1: 0 }, (sb, g) => {
    sb.poly([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], col, col);
    const dots = (n, f0, f1, w = 2) => {
      for (let i = 0; i < n; i++) {
        const u = 0.05 + R() * 0.9, v = 0.05 + R() * 0.9, p = sb.P(u, v, 0);
        g.fillStyle = sh(col, f0 + R() * (f1 - f0));
        g.fillRect(p[0] | 0, p[1] | 0, w, 1);
      }
    };
    const line = (a, b, c2, lw = 1) => {
      const p = sb.P(a[0], a[1], 0), q = sb.P(b[0], b[1], 0);
      g.strokeStyle = c2; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    };
    switch (key) {
      case 'grass': dots(26, 0.8, 1.25); dots(6, 1.3, 1.5, 1); break;
      case 'forest': dots(26, 0.7, 1.2); dots(5, 0.5, 0.6, 3); break;
      case 'dirt': dots(22, 0.8, 1.15); break;
      case 'sand': dots(18, 0.88, 1.12); break;
      case 'field': for (let i = 1; i < 6; i++) line([i / 6, 0.02], [i / 6, 0.98], sh(col, 0.75), 2); dots(8, 0.9, 1.2); break;
      case 'road': case 'parking': dots(18, 0.85, 1.2, 1); if (key === 'parking' && variant === 0) sb.poly([[0.94, 0, 0], [1, 0, 0], [1, 1, 0], [0.94, 1, 0]], 'rgba(230,230,230,0.35)'); break;
      case 'roadlv': dots(14, 0.85, 1.2, 1); sb.poly([[0.9, 0, 0], [1, 0, 0], [1, 1, 0], [0.9, 1, 0]], '#cdbb45'); break;
      case 'roadlh': dots(14, 0.85, 1.2, 1); sb.poly([[0, 0.9, 0], [1, 0.9, 0], [1, 1, 0], [0, 1, 0]], '#cdbb45'); break;
      case 'sidewalk': dots(10, 0.9, 1.1, 1); line([0, 0], [1, 0], sh(col, 0.78)); line([0, 0], [0, 1], sh(col, 0.78)); break;
      case 'wood': for (let i = 1; i < 4; i++) line([i / 4, 0], [i / 4, 1], sh(col, 0.78)); line([0.25, 0.4 + variant * 0.1], [0.5, 0.4 + variant * 0.1], sh(col, 0.78)); line([0.75, 0.7 - variant * 0.1], [1, 0.7 - variant * 0.1], sh(col, 0.78)); break;
      case 'tile': line([0.5, 0], [0.5, 1], sh(col, 0.85)); line([0, 0.5], [1, 0.5], sh(col, 0.85)); line([0, 0], [1, 0], sh(col, 0.85)); line([0, 0], [0, 1], sh(col, 0.85)); break;
      case 'concrete': dots(12, 0.88, 1.1, 2); if (variant === 1) line([0.2, 0.3], [0.6, 0.7], sh(col, 0.8)); break;
      case 'carpet': dots(20, 0.9, 1.12, 1); break;
      case 'water':
        for (let i = 0; i < 5; i++) { const u = 0.1 + R() * 0.6, v = 0.1 + R() * 0.8; line([u, v], [u + 0.22, v - 0.22], 'rgba(190,225,255,0.35)'); }
        break;
    }
  });
  return groundSprites[k] = s;
}

// ---------------------------------------------------------------- objetos
const WALL_COL = { wall_brick: '#9c4f3e', wall_wood: '#c7b089', wall_white: '#d6d6d0', wall_metal: '#7f8b96', wall_concrete: '#8b8d89', wall_log: '#8a6238' };
const ROOF_COL = ['#7a3b32', '#4f6f8f', '#b9c0c4', '#3f4a5a', '#8a3a2e', '#5a7a4a', '#6b4a36', '#3d5a3a', '#6a7078', '#4a5238'];
const CAR_COL = ['#a83232', '#2f5f9a', '#d9d9d9', '#2e2e33', '#c9a227', '#3f7a4a', '#7a4a8a'];

function wallDetail(sb, key, col, h) {
  if (key === 'wall_brick') { for (let z = 0.3; z < h; z += 0.3) sb.band(0, 0, 1, 1, z, z + 0.03, 'rgba(0,0,0,0.22)'); }
  else if (key === 'wall_wood') { for (let z = 0.35; z < h; z += 0.35) sb.band(0, 0, 1, 1, z, z + 0.03, 'rgba(0,0,0,0.16)'); }
  else if (key === 'wall_metal') { for (let u = 0.2; u < 1; u += 0.2) { sb.qy(1, u, u + 0.03, 0, h, 'rgba(0,0,0,0.2)'); sb.qx(1, u, u + 0.03, 0, h, 'rgba(0,0,0,0.2)'); } }
  else if (key === 'wall_log') { for (let u = 0.25; u < 1; u += 0.25) { sb.qy(1, u, u + 0.03, 0, h, 'rgba(0,0,0,0.3)'); sb.qx(1, u, u + 0.03, 0, h, 'rgba(0,0,0,0.3)'); } sb.band(0, 0, 1, 1, h * 0.75, h * 0.75 + 0.06, 'rgba(60,40,20,0.5)'); sb.band(0, 0, 1, 1, h * 0.25, h * 0.25 + 0.06, 'rgba(60,40,20,0.5)'); }
  else if (key === 'wall_concrete') { sb.band(0, 0, 1, 1, h * 0.5, h * 0.5 + 0.03, 'rgba(0,0,0,0.15)'); }
}

// Cada función dibuja el objeto. o = {or:'x'|'y', wall:key, low:bool, v:variante}
const OBJ_DRAW = {
  wall(sb, key, o) { const h = o.low ? 0.45 : WALL_H; const c = WALL_COL[key]; sb.box(0, 0, 1, 1, 0, h, c, { t: sh(c, 0.45) }); wallDetail(sb, key, c, h); },
  fence_wood(sb, o) {
    const c = '#9a7a52';
    if (o.or === 'x') { sb.box(0, 0.44, 0.12, 0.56, 0, 1.0, c); sb.box(0, 0.47, 1, 0.53, 0.35, 0.47, c); sb.box(0, 0.47, 1, 0.53, 0.72, 0.84, c); sb.box(0.88, 0.44, 1, 0.56, 0, 1.0, c); }
    else { sb.box(0.44, 0, 0.56, 0.12, 0, 1.0, c); sb.box(0.47, 0, 0.53, 1, 0.35, 0.47, c); sb.box(0.47, 0, 0.53, 1, 0.72, 0.84, c); sb.box(0.44, 0.88, 0.56, 1, 0, 1.0, c); }
  },
  fence_metal(sb, o) {
    const c = '#8f9aa3', m = 'rgba(170,185,195,0.38)';
    if (o.or === 'x') { sb.box(0, 0.46, 0.08, 0.54, 0, 1.7, c); sb.qy(0.5, 0, 1, 0.05, 1.6, m); for (let u = 0.15; u < 1; u += 0.15) sb.qy(0.5, u, u + 0.02, 0.05, 1.6, 'rgba(60,70,80,0.5)'); sb.box(0, 0.48, 1, 0.52, 1.6, 1.68, c); sb.box(0.92, 0.46, 1, 0.54, 0, 1.7, c); }
    else { sb.box(0.46, 0, 0.54, 0.08, 0, 1.7, c); sb.qx(0.5, 0, 1, 0.05, 1.6, m); for (let u = 0.15; u < 1; u += 0.15) sb.qx(0.5, u, u + 0.02, 0.05, 1.6, 'rgba(60,70,80,0.5)'); sb.box(0.48, 0, 0.52, 1, 1.6, 1.68, c); sb.box(0.46, 0.92, 0.54, 1, 0, 1.7, c); }
  },
  doorBase(sb, o, col, extra) {
    const h = o.low ? 1.25 : 2.15;
    if (o.or === 'x') {
      sb.box(0, 0.36, 1, 0.64, 0, h, col);
      sb.qy(0.64, 0.1, 0.9, 0.1, h - 0.1, 'rgba(0,0,0,0.12)');
      sb.qy(0.64, 0.78, 0.86, h * 0.42, h * 0.5, '#d9c06a');
      if (extra) extra(true, h);
      if (!o.low) sb.box(0, 0.2, 1, 0.8, 2.15, WALL_H, WALL_COL[o.wall] || '#777', { t: sh(WALL_COL[o.wall] || '#777', 0.45) });
    } else {
      sb.box(0.36, 0, 0.64, 1, 0, h, col);
      sb.qx(0.64, 0.1, 0.9, 0.1, h - 0.1, 'rgba(0,0,0,0.12)');
      sb.qx(0.64, 0.14, 0.22, h * 0.42, h * 0.5, '#d9c06a');
      if (extra) extra(false, h);
      if (!o.low) sb.box(0.2, 0, 0.8, 1, 2.15, WALL_H, WALL_COL[o.wall] || '#777', { t: sh(WALL_COL[o.wall] || '#777', 0.45) });
    }
  },
  door(sb, o) { OBJ_DRAW.doorBase(sb, o, '#8a5a30'); },
  door_locked(sb, o) { OBJ_DRAW.doorBase(sb, o, '#6f4526'); },
  door_metal(sb, o) {
    OBJ_DRAW.doorBase(sb, o, '#59636e', (x, h) => {
      if (x) { sb.qy(0.64, 0.05, 0.95, h * 0.3, h * 0.36, '#c9a227'); sb.qy(0.64, 0.05, 0.95, h * 0.7, h * 0.76, '#c9a227'); }
      else { sb.qx(0.64, 0.05, 0.95, h * 0.3, h * 0.36, '#c9a227'); sb.qx(0.64, 0.05, 0.95, h * 0.7, h * 0.76, '#c9a227'); }
    });
  },
  door_barr(sb, o) {
    OBJ_DRAW.doorBase(sb, o, '#7a5230', (x, h) => {
      const p = '#b08a55';
      for (const z of [0.3, 0.9, 1.5]) {
        if (z > h - 0.25) continue;
        if (x) { sb.box(-0.02, 0.64, 1.02, 0.7, z, z + 0.22, p); } else { sb.box(0.64, -0.02, 0.7, 1.02, z, z + 0.22, p); }
      }
    });
  },
  door_open(sb, o) {
    const h = o.low ? 1.25 : 2.15, col = '#8a5a30';
    if (o.or === 'x') { sb.box(0.02, 0.36, 0.14, 1.0, 0, h, col); if (!o.low) sb.box(0, 0.2, 1, 0.8, 2.15, WALL_H, WALL_COL[o.wall] || '#777', { t: sh(WALL_COL[o.wall] || '#777', 0.45) }); }
    else { sb.box(0.36, 0.02, 1.0, 0.14, 0, h, col); if (!o.low) sb.box(0.2, 0, 0.8, 1, 2.15, WALL_H, WALL_COL[o.wall] || '#777', { t: sh(WALL_COL[o.wall] || '#777', 0.45) }); }
  },
  windowBase(sb, o, mode) {
    const c = WALL_COL[o.wall] || '#aaa', top = { t: sh(c, 0.45) };
    const sill = o.low ? 0.45 : 0.85, head = 1.9;
    sb.box(0, 0, 1, 1, 0, sill, c, top);
    const glass = 'rgba(150,205,235,0.5)';
    const hi = o.low ? 0.95 : head;
    if (o.or === 'x') {
      if (mode === 'ok') sb.box(0, 0.44, 1, 0.56, sill, hi, glass, { l: glass, r: glass, t: glass });
      if (mode === 'broken') { sb.poly([[0, 0.5, sill], [0.25, 0.5, sill + 0.45], [0.4, 0.5, sill]], glass); sb.poly([[0.6, 0.5, sill], [0.85, 0.5, sill + 0.3], [1, 0.5, sill]], glass); }
      if (mode === 'barr') for (const z of [sill + 0.05, sill + 0.4, sill + 0.75]) { if (z + 0.25 <= hi + 0.01) sb.box(-0.02, 0.95, 1.02, 1.03, z, z + 0.24, '#b08a55'); }
    } else {
      if (mode === 'ok') sb.box(0.44, 0, 0.56, 1, sill, hi, glass, { l: glass, r: glass, t: glass });
      if (mode === 'broken') { sb.poly([[0.5, 0, sill], [0.5, 0.25, sill + 0.45], [0.5, 0.4, sill]], glass); sb.poly([[0.5, 0.6, sill], [0.5, 0.85, sill + 0.3], [0.5, 1, sill]], glass); }
      if (mode === 'barr') for (const z of [sill + 0.05, sill + 0.4, sill + 0.75]) { if (z + 0.25 <= hi + 0.01) sb.box(0.95, -0.02, 1.03, 1.02, z, z + 0.24, '#b08a55'); }
    }
    if (!o.low) { sb.box(0, 0, 1, 1, head, WALL_H, c, top); }
  },
  window(sb, o) { OBJ_DRAW.windowBase(sb, o, 'ok'); },
  window_broken(sb, o) { OBJ_DRAW.windowBase(sb, o, 'broken'); },
  window_barr(sb, o) { OBJ_DRAW.windowBase(sb, o, 'barr'); },
  tree(sb) { sb.box(0.42, 0.42, 0.58, 0.58, 0, 1.3, '#5d4025'); sb.box(0.02, 0.02, 0.98, 0.98, 1.1, 2.3, '#2f6e2c'); sb.box(0.18, 0.18, 0.82, 0.82, 2.3, 3.1, '#3b8136'); sb.qy(0.98, 0.2, 0.5, 1.5, 1.9, 'rgba(255,255,255,0.06)'); },
  pine(sb) { sb.box(0.44, 0.44, 0.56, 0.56, 0, 0.9, '#4d3520'); sb.box(0.08, 0.08, 0.92, 0.92, 0.7, 1.5, '#1f5230'); sb.box(0.2, 0.2, 0.8, 0.8, 1.5, 2.3, '#256038'); sb.box(0.32, 0.32, 0.68, 0.68, 2.3, 3.1, '#2b6c40'); sb.box(0.43, 0.43, 0.57, 0.57, 3.1, 3.6, '#327848'); },
  bush(sb) { sb.box(0.14, 0.14, 0.86, 0.86, 0, 0.6, '#3c7534'); sb.box(0.28, 0.28, 0.72, 0.72, 0.6, 0.85, '#468540'); },
  bush_berry(sb) {
    OBJ_DRAW.bush(sb);
    const R = rnd(77);
    for (let i = 0; i < 7; i++) { const u = 0.2 + R() * 0.6, z = 0.15 + R() * 0.4; sb.qy(0.86, u, u + 0.07, z, z + 0.08, '#a23ad6'); const v = 0.2 + R() * 0.6, z2 = 0.15 + R() * 0.4; sb.qx(0.86, v, v + 0.07, z2, z2 + 0.08, '#8a2fb8'); }
    sb.qz(0.86, 0.4, 0.4, 0.47, 0.47, '#b24ae6'); sb.qz(0.86, 0.55, 0.5, 0.62, 0.57, '#b24ae6');
  },
  rock(sb) { sb.box(0.15, 0.2, 0.8, 0.82, 0, 0.45, '#878782'); sb.box(0.3, 0.3, 0.68, 0.66, 0.45, 0.75, '#9a9a94'); },
  fridge(sb) { sb.box(0.15, 0.15, 0.85, 0.85, 0, 1.9, '#e2e6e9'); sb.band(0.15, 0.15, 0.85, 0.85, 1.25, 1.28, 'rgba(0,0,0,0.3)'); sb.qy(0.85, 0.72, 0.76, 1.4, 1.7, '#8d959c'); sb.qy(0.85, 0.72, 0.76, 0.7, 1.1, '#8d959c'); },
  cupboard(sb) { const c = '#a87f52'; sb.box(0.1, 0.12, 0.9, 0.88, 0, 1.75, c); sb.qy(0.88, 0.49, 0.51, 0.1, 1.65, 'rgba(0,0,0,0.35)'); sb.band(0.1, 0.12, 0.9, 0.88, 0.85, 0.88, 'rgba(0,0,0,0.3)'); sb.qy(0.88, 0.42, 0.46, 1.2, 1.3, '#e0c070'); sb.qy(0.88, 0.54, 0.58, 1.2, 1.3, '#e0c070'); },
  counter(sb) { const c = '#b08a5e'; sb.box(0.05, 0.05, 0.95, 0.95, 0, 0.86, c); sb.box(0.03, 0.03, 0.97, 0.97, 0.86, 0.93, '#d9d3c7'); sb.band(0.05, 0.05, 0.95, 0.95, 0.56, 0.585, 'rgba(0,0,0,0.3)'); sb.band(0.05, 0.05, 0.95, 0.95, 0.28, 0.305, 'rgba(0,0,0,0.3)'); sb.qy(0.95, 0.42, 0.58, 0.68, 0.72, '#e0c070'); sb.qy(0.95, 0.42, 0.58, 0.4, 0.44, '#e0c070'); },
  stove(sb) { sb.box(0.08, 0.08, 0.92, 0.92, 0, 0.9, '#cfd3d6', { t: '#2c2e31' }); for (const [u, v] of [[0.25, 0.25], [0.6, 0.25], [0.25, 0.6], [0.6, 0.6]]) sb.qz(0.9, u, v, u + 0.18, v + 0.18, '#55585c'); sb.qy(0.92, 0.2, 0.8, 0.15, 0.6, '#3a3d41'); sb.qy(0.92, 0.25, 0.75, 0.68, 0.72, '#8d959c'); },
  sink(sb) { const c = '#b08a5e'; sb.box(0.05, 0.05, 0.95, 0.95, 0, 0.86, c); sb.box(0.03, 0.03, 0.97, 0.97, 0.86, 0.93, '#d9d3c7'); sb.qz(0.93, 0.25, 0.25, 0.75, 0.75, '#7f8d96'); sb.qz(0.93, 0.3, 0.3, 0.7, 0.7, '#5d7f96'); sb.box(0.46, 0.12, 0.54, 0.2, 0.93, 1.25, '#aab4bb'); sb.box(0.46, 0.2, 0.54, 0.4, 1.19, 1.25, '#aab4bb'); },
  table(sb) { const c = '#9a6f43'; for (const [u, v] of [[0.14, 0.14], [0.8, 0.14], [0.14, 0.8], [0.8, 0.8]]) sb.box(u, v, u + 0.07, v + 0.07, 0, 0.7, sh(c, 0.8)); sb.box(0.08, 0.08, 0.92, 0.92, 0.7, 0.8, c); },
  sofa(sb) { const c = '#6b4f7c'; sb.box(0.08, 0.1, 0.92, 0.32, 0, 1.0, sh(c, 0.9)); sb.box(0.08, 0.32, 0.92, 0.9, 0, 0.48, c); sb.box(0.08, 0.32, 0.2, 0.9, 0.48, 0.7, sh(c, 0.9)); sb.box(0.8, 0.32, 0.92, 0.9, 0.48, 0.7, sh(c, 0.9)); },
  bed(sb) { sb.box(0.04, 0.04, 0.96, 0.96, 0, 0.32, '#7a5a3a'); sb.box(0.04, 0.04, 0.96, 0.12, 0.32, 0.85, '#6b4c30'); sb.box(0.07, 0.12, 0.93, 0.93, 0.32, 0.52, '#e9e5db'); sb.box(0.07, 0.42, 0.93, 0.93, 0.52, 0.58, '#4a6fa5'); sb.box(0.22, 0.15, 0.78, 0.36, 0.52, 0.64, '#ffffff'); },
  wardrobe(sb) { const c = '#7a5632'; sb.box(0.1, 0.15, 0.9, 0.85, 0, 2.0, c); sb.qy(0.85, 0.49, 0.51, 0.08, 1.92, 'rgba(0,0,0,0.4)'); sb.qy(0.85, 0.43, 0.46, 0.9, 1.05, '#e0c070'); sb.qy(0.85, 0.54, 0.57, 0.9, 1.05, '#e0c070'); },
  dresser(sb) { const c = '#8f6a42'; sb.box(0.12, 0.2, 0.88, 0.8, 0, 0.85, c); for (const z of [0.28, 0.56]) sb.band(0.12, 0.2, 0.88, 0.8, z, z + 0.025, 'rgba(0,0,0,0.35)'); for (const z of [0.12, 0.4, 0.68]) sb.qy(0.8, 0.44, 0.56, z, z + 0.05, '#e0c070'); },
  bookshelf(sb) {
    const c = '#6e4f2f'; sb.box(0.08, 0.25, 0.92, 0.75, 0, 1.9, c);
    const cols = ['#a83232', '#32508a', '#3f8a45', '#c9a227', '#7a4a8a', '#d9d9d9', '#b5651d'], R = rnd(5);
    for (const z of [0.15, 0.6, 1.05, 1.5]) { sb.qy(0.75, 0.12, 0.88, z, z + 0.34, '#2a2018'); for (let u = 0.13; u < 0.86; u += 0.065) sb.qy(0.75, u, u + 0.055, z, z + 0.2 + R() * 0.12, cols[R() * cols.length | 0]); }
  },
  tv(sb) { sb.box(0.15, 0.3, 0.85, 0.7, 0, 0.5, '#4a3a2a'); sb.box(0.1, 0.44, 0.9, 0.54, 0.5, 1.15, '#17191c'); sb.qy(0.54, 0.14, 0.86, 0.56, 1.1, '#2c4a66'); sb.qy(0.54, 0.2, 0.45, 0.8, 1.05, 'rgba(255,255,255,0.12)'); },
  toilet(sb) { sb.box(0.3, 0.15, 0.7, 0.32, 0, 0.9, '#eceff1'); sb.box(0.3, 0.32, 0.7, 0.78, 0, 0.45, '#f4f6f7'); sb.qz(0.45, 0.36, 0.4, 0.64, 0.72, '#b9c7cf'); },
  medcab(sb) { sb.box(0.2, 0.3, 0.8, 0.7, 0, 1.35, '#f1f3f4'); sb.qy(0.7, 0.44, 0.56, 0.75, 1.15, '#d43b3b'); sb.qy(0.7, 0.34, 0.66, 0.9, 1.0, '#d43b3b'); },
  desk(sb) { const c = '#8a6a45'; sb.box(0.62, 0.15, 0.94, 0.85, 0, 0.7, sh(c, 0.92)); sb.box(0.08, 0.17, 0.14, 0.23, 0, 0.7, sh(c, 0.8)); sb.box(0.08, 0.77, 0.14, 0.83, 0, 0.7, sh(c, 0.8)); sb.box(0.05, 0.13, 0.96, 0.87, 0.7, 0.8, c); sb.qy(0.85, 0.7, 0.86, 0.45, 0.5, '#e0c070'); sb.qy(0.85, 0.7, 0.86, 0.2, 0.25, '#e0c070'); sb.box(0.2, 0.3, 0.45, 0.6, 0.8, 0.84, '#e8e8e0'); },
  filecab(sb) { sb.box(0.25, 0.25, 0.75, 0.75, 0, 1.35, '#8d959c'); for (const z of [0.45, 0.9]) sb.band(0.25, 0.25, 0.75, 0.75, z, z + 0.025, 'rgba(0,0,0,0.4)'); for (const z of [0.2, 0.65, 1.1]) sb.qy(0.75, 0.42, 0.58, z, z + 0.06, '#d5dade'); },
  locker(sb) { const c = '#5f7fa0'; sb.box(0.18, 0.15, 0.82, 0.85, 0, 1.95, c); sb.qy(0.85, 0.49, 0.51, 0.05, 1.9, 'rgba(0,0,0,0.4)'); for (const u of [0.27, 0.6]) for (const z of [1.55, 1.65, 1.75]) sb.qy(0.85, u, u + 0.14, z, z + 0.035, 'rgba(0,0,0,0.4)'); sb.qy(0.85, 0.43, 0.46, 0.95, 1.05, '#d5dade'); },
  shelfBase(sb, col, cols, seed) {
    sb.box(0.04, 0.22, 0.96, 0.78, 0, 1.6, col);
    const R = rnd(seed);
    for (const z of [0.1, 0.6, 1.1]) {
      sb.qy(0.78, 0.07, 0.93, z, z + 0.4, 'rgba(0,0,0,0.45)'); sb.qx(0.96, 0.25, 0.75, z, z + 0.4, 'rgba(0,0,0,0.45)');
      for (let u = 0.09; u < 0.9; u += 0.1) if (R() < 0.8) sb.qy(0.78, u, u + 0.08, z, z + 0.16 + R() * 0.2, cols[R() * cols.length | 0]);
      for (let v = 0.28; v < 0.7; v += 0.12) if (R() < 0.8) sb.qx(0.96, v, v + 0.09, z, z + 0.16 + R() * 0.2, cols[R() * cols.length | 0]);
    }
  },
  shelf(sb, o) { OBJ_DRAW.shelfBase(sb, '#b4bac0', ['#c0392b', '#e0b13a', '#3d6fa8', '#3f8a45', '#e8e2d0', '#d9702b'], 11 + (o.v || 0)); },
  medshelf(sb) { OBJ_DRAW.shelfBase(sb, '#eef1f3', ['#ffffff', '#7fd1c3', '#d43b3b', '#e6e04a', '#9bd0f0'], 23); sb.qz(1.6, 0.4, 0.42, 0.6, 0.58, '#d43b3b'); },
  crate(sb) { const c = '#a07a45'; sb.box(0.1, 0.1, 0.9, 0.9, 0, 0.85, c); sb.band(0.1, 0.1, 0.9, 0.9, 0.4, 0.44, 'rgba(0,0,0,0.3)'); sb.band(0.1, 0.1, 0.9, 0.9, 0.0, 0.08, 'rgba(60,40,20,0.5)'); sb.band(0.1, 0.1, 0.9, 0.9, 0.77, 0.85, 'rgba(60,40,20,0.5)'); sb.poly([[0.1, 0.1, 0.85], [0.18, 0.1, 0.85], [0.9, 0.82, 0.85], [0.9, 0.9, 0.85], [0.82, 0.9, 0.85], [0.1, 0.18, 0.85]], 'rgba(60,40,20,0.35)'); },
  cardbox(sb) { const c = '#c2a070'; sb.box(0.2, 0.2, 0.8, 0.8, 0, 0.6, c); sb.qz(0.6, 0.47, 0.2, 0.53, 0.8, '#e0d0a8'); sb.qy(0.8, 0.47, 0.53, 0.35, 0.6, '#e0d0a8'); },
  milcrate(sb) { const c = '#515f35'; sb.box(0.08, 0.15, 0.92, 0.85, 0, 0.7, c); sb.band(0.08, 0.15, 0.92, 0.85, 0.5, 0.53, 'rgba(0,0,0,0.4)'); sb.qy(0.85, 0.38, 0.62, 0.18, 0.36, '#d8d8c8'); sb.qy(0.85, 0.12, 0.2, 0.55, 0.62, '#2e2e2e'); sb.qy(0.85, 0.8, 0.88, 0.55, 0.62, '#2e2e2e'); },
  gunlocker(sb) { const c = '#3f4d3c'; sb.box(0.15, 0.2, 0.85, 0.8, 0, 2.0, c); sb.qy(0.8, 0.49, 0.51, 0.05, 1.95, 'rgba(0,0,0,0.5)'); sb.band(0.15, 0.2, 0.85, 0.8, 1.55, 1.68, '#c9a227'); sb.qy(0.8, 0.53, 0.6, 0.95, 1.1, '#c9ced3'); },
  toolbox(sb) { const c = '#c0392b'; sb.box(0.15, 0.2, 0.85, 0.8, 0.12, 1.05, c, { t: '#2c2e31' }); for (const z of [0.4, 0.62, 0.84]) sb.band(0.15, 0.2, 0.85, 0.8, z, z + 0.025, 'rgba(0,0,0,0.4)'); for (const z of [0.27, 0.5, 0.72, 0.93]) sb.qy(0.8, 0.4, 0.6, z, z + 0.04, '#d5dade'); sb.box(0.18, 0.72, 0.26, 0.8, 0, 0.12, '#1c1c1c'); sb.box(0.74, 0.72, 0.82, 0.8, 0, 0.12, '#1c1c1c'); },
  trash(sb) { sb.box(0.28, 0.28, 0.72, 0.72, 0, 0.8, '#4f5d4f'); sb.box(0.25, 0.25, 0.75, 0.75, 0.8, 0.88, '#3a463a'); },
  vending(sb) {
    sb.box(0.12, 0.18, 0.88, 0.82, 0, 2.0, '#b8322a'); sb.qy(0.82, 0.18, 0.62, 0.55, 1.85, '#1d2a33');
    const cols = ['#e0b13a', '#3d6fa8', '#3f8a45', '#e8e2d0', '#d9702b', '#d12f2f'], R = rnd(41);
    for (const z of [0.65, 0.95, 1.25, 1.55]) for (let u = 0.21; u < 0.58; u += 0.08) sb.qy(0.82, u, u + 0.06, z, z + 0.2, cols[R() * cols.length | 0]);
    sb.qy(0.82, 0.68, 0.82, 1.0, 1.3, '#d5dade'); sb.qy(0.82, 0.2, 0.6, 0.15, 0.4, '#16191c');
  },
  register(sb) { const c = '#7a6248'; sb.box(0.04, 0.1, 0.96, 0.9, 0, 0.92, c); sb.box(0.02, 0.08, 0.98, 0.92, 0.92, 0.98, '#3a3d41'); sb.box(0.34, 0.34, 0.66, 0.66, 0.98, 1.25, '#2d2f33'); sb.qy(0.66, 0.38, 0.62, 1.05, 1.2, '#6fd08c'); },
  freezer(sb) { sb.box(0.04, 0.1, 0.96, 0.9, 0, 0.92, '#dfe6ea'); sb.qz(0.92, 0.1, 0.16, 0.9, 0.84, 'rgba(120,190,230,0.7)'); sb.qz(0.92, 0.49, 0.16, 0.51, 0.84, '#aab4bb'); sb.band(0.04, 0.1, 0.96, 0.9, 0.1, 0.16, '#4f7fa8'); },
  hospbed(sb) { const m = '#aab4bb'; for (const [u, v] of [[0.1, 0.06], [0.84, 0.06], [0.1, 0.88], [0.84, 0.88]]) sb.box(u, v, u + 0.06, v + 0.06, 0, 0.5, m); sb.box(0.08, 0.04, 0.92, 0.96, 0.5, 0.56, m); sb.box(0.1, 0.06, 0.9, 0.94, 0.56, 0.7, '#eef2f4'); sb.box(0.22, 0.1, 0.78, 0.3, 0.7, 0.8, '#ffffff'); sb.box(0.1, 0.45, 0.9, 0.94, 0.7, 0.74, '#9bd0c8'); sb.box(0.08, 0.04, 0.92, 0.08, 0.56, 1.0, m); },
  workbench(sb) { const c = '#8a6a45'; for (const [u, v] of [[0.06, 0.18], [0.88, 0.18], [0.06, 0.76], [0.88, 0.76]]) sb.box(u, v, u + 0.07, v + 0.07, 0, 0.8, sh(c, 0.75)); sb.box(0.02, 0.14, 0.98, 0.86, 0.8, 0.92, c); sb.box(0.15, 0.3, 0.4, 0.4, 0.92, 1.0, '#c0392b'); sb.box(0.55, 0.5, 0.8, 0.56, 0.92, 0.98, '#8d959c'); sb.box(0.75, 0.25, 0.9, 0.4, 0.92, 1.15, '#5f666d'); },
  barrel(sb) { const c = '#3f6f8f'; sb.box(0.25, 0.25, 0.75, 0.75, 0, 1.0, c, { t: sh(c, 0.7) }); for (const z of [0.25, 0.7]) sb.band(0.25, 0.25, 0.75, 0.75, z, z + 0.05, 'rgba(0,0,0,0.35)'); },
  gaspump(sb) { sb.box(0.28, 0.3, 0.72, 0.7, 0, 1.6, '#d94a3a'); sb.qy(0.7, 0.34, 0.66, 1.05, 1.45, '#e8eef2'); sb.qy(0.7, 0.38, 0.62, 1.15, 1.35, '#1d2a33'); sb.box(0.72, 0.45, 0.78, 0.55, 0.4, 1.1, '#1c1c1c'); sb.box(0.25, 0.27, 0.75, 0.73, 1.6, 1.7, '#f0f0f0'); },
  carBase(sb, o, along) {
    const col = CAR_COL[(o.v || 0) % CAR_COL.length], gl = '#222b33', wh = '#17181a';
    const B = (a0, b0, a1, b1, z0, z1, c, op) => along === 'x' ? sb.box(a0, b0, a1, b1, z0, z1, c, op) : sb.box(b0, a0, b1, a1, z0, z1, c, op);
    B(0.22, 0.86, 0.58, 0.95, 0, 0.42, wh); B(1.42, 0.86, 1.78, 0.95, 0, 0.42, wh);
    B(0.06, 0.12, 1.94, 0.88, 0.2, 0.78, col);
    B(0.5, 0.17, 1.45, 0.83, 0.78, 1.26, gl, { t: col });
    if (along === 'x') { sb.qy(0.88, 0.1, 0.3, 0.5, 0.62, '#f3e9a8'); sb.qx(1.94, 0.2, 0.36, 0.5, 0.62, '#c94a3a'); sb.qx(1.94, 0.64, 0.8, 0.5, 0.62, '#c94a3a'); }
    else { sb.qx(0.88, 0.1, 0.3, 0.5, 0.62, '#f3e9a8'); sb.qy(1.94, 0.2, 0.36, 0.5, 0.62, '#c94a3a'); sb.qy(1.94, 0.64, 0.8, 0.5, 0.62, '#c94a3a'); }
  },
  car_a(sb, o) { OBJ_DRAW.carBase(sb, o, 'x'); },
  car_b(sb, o) { OBJ_DRAW.carBase(sb, o, 'y'); },
  tent(sb) { const c = '#c0562b'; sb.box(0.04, 0.08, 0.96, 0.92, 0, 0.5, c); sb.box(0.04, 0.24, 0.96, 0.76, 0.5, 0.85, sh(c, 1.08)); sb.box(0.04, 0.4, 0.96, 0.6, 0.85, 1.1, sh(c, 1.15)); sb.qx(0.96, 0.38, 0.62, 0, 0.7, '#3a1c10'); },
  sleepbag(sb) { sb.box(0.15, 0.25, 0.88, 0.75, 0, 0.12, '#3f8a6a'); sb.box(0.15, 0.3, 0.32, 0.7, 0.12, 0.2, '#e9e5db'); },
  chest(sb) { const c = '#8a5a2b'; sb.box(0.14, 0.2, 0.86, 0.8, 0, 0.58, c); sb.box(0.12, 0.18, 0.88, 0.82, 0.58, 0.72, sh(c, 0.85)); sb.band(0.14, 0.2, 0.86, 0.8, 0.5, 0.58, '#5f666d'); sb.qy(0.82, 0.45, 0.55, 0.4, 0.62, '#d9c06a'); },
  fire_off(sb) { for (const [u, v] of [[0.18, 0.4], [0.72, 0.4], [0.4, 0.18], [0.45, 0.74], [0.24, 0.66], [0.68, 0.22]]) sb.box(u, v, u + 0.14, v + 0.14, 0, 0.14, '#85857f'); sb.box(0.28, 0.44, 0.74, 0.56, 0.02, 0.16, '#5a3d22'); sb.box(0.44, 0.28, 0.56, 0.74, 0.1, 0.24, '#4a321c'); },
  fire_on(sb) { OBJ_DRAW.fire_off(sb); sb.qz(0.25, 0.38, 0.38, 0.62, 0.62, '#e2711d'); },
  collector(sb) { sb.box(0.22, 0.22, 0.78, 0.78, 0, 0.9, '#6a7f8f'); sb.box(0.1, 0.1, 0.9, 0.9, 0.9, 1.02, '#8fa3b3'); sb.qz(1.02, 0.2, 0.2, 0.8, 0.8, '#3d8fc0'); for (const z of [0.3, 0.6]) sb.band(0.22, 0.22, 0.78, 0.78, z, z + 0.04, 'rgba(0,0,0,0.3)'); },
  soil(sb) { sb.box(0.04, 0.04, 0.96, 0.96, 0, 0.07, '#5d452c'); for (let u = 0.2; u < 0.9; u += 0.2) sb.qz(0.07, u, 0.06, u + 0.06, 0.94, '#49351f'); },
  cropBase(sb, h, fruit) {
    OBJ_DRAW.soil(sb);
    for (const u of [0.25, 0.65]) for (const v of [0.22, 0.5, 0.78]) {
      sb.box(u - 0.07, v - 0.07, u + 0.07, v + 0.07, 0.07, 0.07 + h, '#4f9a3c');
      if (h > 0.3) sb.box(u - 0.12, v - 0.12, u + 0.12, v + 0.12, 0.07 + h * 0.5, 0.07 + h * 0.8, '#5fae48');
      if (fruit) { sb.qy(v + 0.12, u - 0.05, u + 0.04, 0.07 + h * 0.55, 0.07 + h * 0.75, '#e2792a'); sb.qz(0.07 + h, u - 0.04, v - 0.04, u + 0.04, v + 0.04, '#e6c13a'); }
    }
  },
  crop1(sb) { OBJ_DRAW.cropBase(sb, 0.14, false); },
  crop2(sb) { OBJ_DRAW.cropBase(sb, 0.42, false); },
  crop3(sb) { OBJ_DRAW.cropBase(sb, 0.7, true); },
  spikes(sb) { const c = '#9a7a4a'; const R = rnd(9); for (let u = 0.12; u < 0.9; u += 0.19) for (let v = 0.12; v < 0.9; v += 0.19) { const h = 0.35 + R() * 0.3; sb.box(u, v, u + 0.05, v + 0.05, 0, h, c); } },
  pile(sb) { sb.box(0.3, 0.3, 0.72, 0.72, 0, 0.3, '#a38c5c'); sb.box(0.4, 0.38, 0.62, 0.6, 0.3, 0.44, '#b49c6a'); sb.band(0.3, 0.3, 0.72, 0.72, 0.2, 0.24, '#6b5a3a'); },
  corpse(sb) { sb.qz(0.01, 0.1, 0.2, 0.95, 0.85, 'rgba(110,15,15,0.55)'); sb.box(0.12, 0.38, 0.5, 0.66, 0, 0.16, '#3d4658'); sb.box(0.5, 0.34, 0.78, 0.7, 0, 0.2, '#6b5a4a'); sb.box(0.78, 0.42, 0.93, 0.62, 0, 0.2, '#c9a58a'); },
  hay(sb) { const c = '#d2b24c'; sb.box(0.08, 0.08, 0.92, 0.92, 0, 0.9, c); for (const z of [0.3, 0.6]) sb.band(0.08, 0.08, 0.92, 0.92, z, z + 0.03, 'rgba(120,90,20,0.5)'); },
  well(sb) { const c = '#8b8d89'; sb.box(0.15, 0.15, 0.85, 0.85, 0, 0.7, c); sb.qz(0.7, 0.26, 0.26, 0.74, 0.74, '#1f4f70'); sb.box(0.15, 0.46, 0.22, 0.54, 0.7, 1.75, '#6b4c30'); sb.box(0.78, 0.46, 0.85, 0.54, 0.7, 1.75, '#6b4c30'); sb.box(0.1, 0.36, 0.9, 0.64, 1.75, 1.9, '#7a3b32'); sb.box(0.48, 0.48, 0.52, 0.52, 1.2, 1.75, '#c2a56b'); },
};

const objSprites = {};
const OBJ_BOUNDS = { tree: { z1: 3.2 }, pine: { z1: 3.7 }, car_a: { x1: 2, z1: 1.4 }, car_b: { y1: 2, z1: 1.4 }, window_barr: { x0: -0.05, x1: 1.05, y0: -0.05, y1: 1.05, z1: 2.5 }, door_barr: { x0: -0.05, x1: 1.05, y0: -0.05, y1: 1.05, z1: 2.5 } };
// getObjSprite(key, {or, wall, low, v})
function getObjSprite(key, o) {
  const id = key + '|' + (o.or || '') + '|' + (o.wall || '') + '|' + (o.low ? 1 : 0) + '|' + (o.v || 0);
  let s = objSprites[id];
  if (s !== undefined) return s;
  let fn = OBJ_DRAW[key], isWall = false;
  if (!fn && WALL_COL[key]) isWall = true;
  if (!fn && !isWall) return objSprites[id] = null;
  const b = Object.assign({ z1: 2.5 }, OBJ_BOUNDS[key] || {});
  s = mkSprite(b, (sb) => isWall ? OBJ_DRAW.wall(sb, key, o) : fn(sb, o));
  return objSprites[id] = s;
}
const roofSprites = [];
function roofSprite(i) {
  if (roofSprites[i]) return roofSprites[i];
  const c = ROOF_COL[i % ROOF_COL.length];
  return roofSprites[i] = mkSprite({ z1: WALL_H + 0.3 }, (sb) => {
    sb.box(0, 0, 1, 1, WALL_H, WALL_H + 0.2, c, { ns: true });
    for (let u = 0.25; u < 1; u += 0.25) sb.qz(WALL_H + 0.2, 0, u, 1, u + 0.03, 'rgba(0,0,0,0.13)');
  });
}

// ---------------------------------------------------------------- iconos
const iconCache = {};
function iconURL(spec) {
  if (iconCache[spec]) return iconCache[spec];
  const [shape, col] = spec.split(':');
  const c = document.createElement('canvas'); c.width = c.height = 40;
  const g = c.getContext('2d');
  const R = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const RR = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const C = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const L = (x1, y1, x2, y2, w, f) => { g.strokeStyle = f; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const PG = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
  const d = sh(col, 0.65), l = sh(col, 1.35), wood = '#8a6238', steel = '#b9c1c8', dk = '#2b2d31';
  switch (shape) {
    case 'can': RR(11, 8, 18, 25, 3, col); R(11, 14, 18, 9, '#f1ece0'); R(11, 8, 18, 3, steel); R(11, 30, 18, 3, sh(steel, 0.8)); R(14, 17, 12, 3, d); break;
    case 'box': RR(9, 7, 22, 27, 2, col); R(9, 7, 22, 6, l); R(13, 17, 14, 10, 'rgba(255,255,255,0.35)'); break;
    case 'bag': PG([[10, 10], [30, 10], [32, 33], [8, 33]], col); R(10, 8, 20, 4, d); R(14, 17, 12, 8, 'rgba(255,255,255,0.3)'); break;
    case 'bar': RR(8, 13, 24, 14, 2, col); R(8, 13, 9, 14, '#c9a227'); R(20, 16, 3, 8, l); R(25, 16, 3, 8, l); break;
    case 'bread': RR(7, 13, 26, 16, 7, col); L(13, 16, 15, 24, 2, d); L(19, 16, 21, 24, 2, d); L(25, 16, 27, 24, 2, d); break;
    case 'fruit': C(20, 22, 11, col); C(16, 18, 3.5, l); L(20, 11, 22, 6, 2, '#5a3d22'); PG([[22, 8], [29, 6], [25, 11]], '#4f9a3c'); break;
    case 'cheese': PG([[6, 28], [34, 28], [34, 16], [20, 10]], col); PG([[6, 28], [20, 10], [20, 14], [8, 31]], d); C(26, 22, 2.5, d); C(19, 24, 2, d); break;
    case 'meat': RR(8, 12, 24, 18, 8, col); C(20, 21, 5, l); C(20, 21, 2.5, '#f1ece0'); break;
    case 'fish': PG([[6, 20], [16, 12], [28, 20], [16, 28]], col); PG([[27, 20], [35, 13], [35, 27]], d); C(12, 19, 1.6, dk); break;
    case 'bowl': PG([[6, 18], [34, 18], [29, 31], [11, 31]], '#d9d3c7'); g.fillStyle = col; g.beginPath(); g.ellipse(20, 18, 14, 5, 0, 0, 7); g.fill(); break;
    case 'carrot': PG([[12, 12], [20, 10], [31, 33]], col); L(14, 11, 10, 5, 2.5, '#4f9a3c'); L(16, 10, 16, 4, 2.5, '#4f9a3c'); L(18, 10, 22, 5, 2.5, '#4f9a3c'); break;
    case 'berries': C(15, 22, 6, col); C(25, 23, 6, d); C(20, 14, 6, l); C(13, 20, 1.5, '#fff'); break;
    case 'bottle': RR(13, 14, 14, 21, 3, col); R(17, 6, 6, 9, col); R(16, 4, 8, 4, dk); R(15, 20, 3, 10, 'rgba(255,255,255,0.4)'); break;
    case 'bandage': RR(8, 11, 24, 18, 8, col); C(20, 20, 4, '#cfc8b8'); L(26, 14, 33, 9, 3, col); break;
    case 'rag': PG([[7, 12], [30, 9], [33, 27], [22, 24], [12, 32]], col); L(12, 16, 26, 14, 1.5, d); L(13, 21, 25, 20, 1.5, d); break;
    case 'pill': RR(11, 12, 18, 23, 3, '#f1ece0'); R(11, 9, 18, 5, col); R(14, 19, 12, 9, col); break;
    case 'kit': RR(6, 11, 28, 22, 3, col); R(15, 7, 10, 5, d); R(17, 15, 6, 14, '#fff'); R(13, 19, 14, 6, '#fff'); break;
    case 'syringe': L(8, 32, 28, 12, 6, '#dfe6ea'); L(12, 28, 22, 18, 3, col); L(28, 12, 34, 6, 1.5, steel); L(5, 31, 11, 35, 2.5, dk); break;
    case 'knife': PG([[18, 20], [34, 5], [36, 8], [22, 24]], col); L(8, 33, 19, 22, 5, wood); break;
    case 'pan': C(25, 15, 10, col); C(25, 15, 7, sh(col, 1.3)); L(6, 34, 18, 22, 4, dk); break;
    case 'hammer': L(9, 33, 25, 13, 4, wood); g.save(); g.translate(26, 12); g.rotate(-0.9); R(-9, -4, 18, 9, col); g.restore(); break;
    case 'bat': L(8, 33, 20, 19, 4, d); L(20, 19, 31, 7, 7, col); break;
    case 'pipe': L(7, 33, 31, 7, 5, col); L(9, 31, 29, 9, 1.5, l); break;
    case 'wrench': L(9, 32, 26, 13, 5, col); C(28, 10, 6, col); C(30, 8, 3, '#1e2227'); break;
    case 'crowbar': L(8, 33, 28, 9, 4, col); L(28, 9, 34, 11, 4, col); L(8, 33, 5, 29, 4, col); break;
    case 'shovel': L(9, 33, 24, 14, 3.5, col); PG([[22, 16], [28, 4], [36, 12]], steel); break;
    case 'axe': L(9, 34, 26, 10, 4, wood); PG([[20, 8], [31, 4], [35, 16], [26, 15]], col); break;
    case 'sword': L(10, 31, 33, 5, 3.5, col); L(8, 26, 15, 33, 3, '#c9a227'); L(6, 35, 11, 30, 4, dk); break;
    case 'spear': L(6, 35, 28, 10, 3, col); PG([[25, 13], [29, 9], [36, 3], [31, 12]], steel); break;
    case 'pistol': R(8, 12, 24, 8, col); R(10, 20, 8, 12, sh(col, 0.8)); R(30, 13, 3, 3, dk); L(18, 21, 21, 24, 1.5, dk); break;
    case 'shotgun': L(4, 26, 13, 21, 7, col); L(13, 20, 37, 12, 3.5, dk); L(18, 21, 28, 18, 5, col); break;
    case 'rifle': L(3, 27, 14, 22, 7, col); L(14, 21, 38, 11, 3, dk); L(20, 15, 27, 12, 3, '#555'); L(20, 22, 22, 28, 3, dk); break;
    case 'ammo': for (let i = 0; i < 3; i++) { RR(9 + i * 8, 14, 6, 18, 1, col); PG([[9 + i * 8, 14], [12 + i * 8, 7], [15 + i * 8, 14]], sh(col, 0.75)); } break;
    case 'molotov': RR(14, 16, 12, 19, 2, '#6f8f5a'); R(18, 9, 4, 8, '#6f8f5a'); PG([[17, 10], [20, 1], [24, 10]], col); PG([[19, 9], [20, 5], [22, 9]], '#f6d743'); break;
    case 'clock': C(20, 22, 12, col); C(20, 22, 9, '#fff'); L(20, 22, 20, 16, 2, dk); L(20, 22, 25, 23, 2, dk); C(11, 10, 4, '#c0392b'); C(29, 10, 4, '#c0392b'); break;
    case 'saw': PG([[6, 14], [30, 9], [34, 18], [8, 23]], col); for (let i = 0; i < 7; i++) PG([[8 + i * 3.6, 23 - i * 0.7], [10 + i * 3.6, 27 - i * 0.7], [11.6 + i * 3.6, 22.3 - i * 0.7]], col); L(4, 14, 8, 26, 5, wood); break;
    case 'flash': g.save(); g.translate(20, 20); g.rotate(-0.7); R(-13, -4, 17, 8, dk); PG([[4, -4], [12, -8], [12, 8], [4, 4]], col); R(12, -8, 3, 16, '#fff7c2'); g.restore(); break;
    case 'battery': RR(12, 10, 16, 24, 2, col); R(16, 6, 8, 5, steel); R(12, 10, 16, 6, '#c9a227'); R(18, 20, 4, 8, '#fff'); R(16, 22, 8, 4, '#fff'); break;
    case 'lighter': RR(13, 15, 14, 19, 2, col); R(15, 10, 10, 6, steel); PG([[18, 10], [20, 2], [23, 10]], '#f6a53a'); break;
    case 'pot': RR(8, 14, 24, 17, 3, col); R(6, 13, 28, 4, sh(col, 1.2)); L(4, 19, 8, 19, 3, dk); L(32, 19, 36, 19, 3, dk); break;
    case 'rod': L(5, 34, 33, 5, 2.5, col); g.strokeStyle = '#ddd'; g.lineWidth = 1; g.beginPath(); g.moveTo(33, 5); g.quadraticCurveTo(36, 20, 28, 30); g.stroke(); C(28, 31, 2, '#c0392b'); break;
    case 'jerry': RR(8, 11, 24, 23, 3, col); R(24, 6, 6, 6, d); L(12, 15, 28, 30, 2, d); L(28, 15, 12, 30, 2, d); break;
    case 'plank': g.save(); g.translate(20, 20); g.rotate(-0.5); R(-16, -5, 32, 10, col); R(-16, -1, 32, 1, d); C(-12, 0, 1.2, dk); C(12, 0, 1.2, dk); g.restore(); break;
    case 'nails': for (const [x, a] of [[12, -0.3], [20, 0.1], [28, 0.4]]) { g.save(); g.translate(x, 20); g.rotate(a); R(-1, -9, 2.5, 20, col); R(-4, -11, 8.5, 3, sh(col, 0.8)); g.restore(); } break;
    case 'log': g.save(); g.translate(20, 20); g.rotate(-0.45); RR(-16, -7, 30, 14, 3, col); g.fillStyle = '#c9a36b'; g.beginPath(); g.ellipse(14, 0, 4, 7, 0, 0, 7); g.fill(); g.restore(); break;
    case 'stick': L(7, 33, 32, 7, 3, col); L(20, 19, 27, 20, 2, col); break;
    case 'stone': PG([[8, 26], [12, 14], [24, 10], [33, 18], [31, 29], [16, 32]], col); PG([[12, 14], [24, 10], [22, 18], [14, 20]], l); break;
    case 'cloth': RR(7, 10, 26, 22, 2, col); L(7, 17, 33, 17, 1, d); L(7, 24, 33, 24, 1, d); L(20, 10, 20, 32, 1, d); break;
    case 'tape': C(20, 20, 12, col); C(20, 20, 5, '#1e2227'); break;
    case 'rope': g.strokeStyle = col; g.lineWidth = 4; for (const r of [5, 10]) { g.beginPath(); g.arc(20, 20, r, 0, 7); g.stroke(); } L(29, 25, 35, 34, 3, col); break;
    case 'scrap': PG([[7, 27], [14, 12], [22, 20], [29, 9], [34, 24], [24, 32]], col); L(14, 12, 20, 28, 1.5, d); L(29, 9, 26, 30, 1.5, d); break;
    case 'jacket': PG([[12, 8], [28, 8], [36, 16], [31, 21], [29, 18], [29, 34], [11, 34], [11, 18], [9, 21], [4, 16]], col); L(20, 9, 20, 34, 1.5, d); PG([[16, 8], [20, 14], [24, 8]], d); break;
    case 'vest': PG([[11, 7], [16, 7], [20, 12], [24, 7], [29, 7], [31, 33], [9, 33]], col); R(12, 18, 7, 6, d); R(21, 18, 7, 6, d); R(12, 27, 16, 3, d); break;
    case 'backpack': RR(9, 10, 22, 25, 5, col); RR(13, 21, 14, 11, 2, d); g.strokeStyle = d; g.lineWidth = 3; g.beginPath(); g.arc(20, 10, 5, Math.PI, 0); g.stroke(); break;
    case 'seeds': PG([[11, 10], [29, 10], [31, 34], [9, 34]], '#e8e2d0'); R(11, 8, 18, 4, '#b9b29c'); C(20, 23, 6, col); break;
    case 'book': RR(9, 7, 22, 27, 2, col); R(9, 7, 4, 27, d); R(16, 12, 12, 3, '#f1ece0'); R(16, 18, 12, 2, 'rgba(255,255,255,0.5)'); break;
    case 'sleepbag': RR(7, 13, 26, 16, 8, col); L(13, 14, 13, 28, 2, d); L(20, 13, 20, 29, 2, d); L(27, 14, 27, 28, 2, d); break;
    default: RR(10, 10, 20, 20, 3, col || '#888');
  }
  return iconCache[spec] = c.toDataURL();
}
