// Último Refugio — utilidades de color, niveles de luz y generación de iconos.
'use strict';

const WALL_H = 2.4;
function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function sh(h, f) {
  if (h[0] !== '#') return h;
  const [r, g, b] = hex2rgb(h);
  if (f <= 1) return `rgb(${r * f | 0},${g * f | 0},${b * f | 0})`;
  const k = Math.min(1, f - 1);
  return `rgb(${r + (255 - r) * k | 0},${g + (255 - g) * k | 0},${b + (255 - b) * k | 0})`;
}
function rnd(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// Niveles de luz para objetos (se guardan copias oscurecidas de cada sprite)
const LIGHT_F = [0.05, 0.1, 0.16, 0.23, 0.31, 0.4, 0.5, 0.61, 0.73, 0.86, 1];
const NLIGHT = LIGHT_F.length;
// las copias oscurecidas se reciclan (las más antiguas se descartan) para no llenar la memoria
const LIT_Q = [];
const LIT_MAX = 2200;
function lit(spr, L) {
  if (L >= NLIGHT - 1) return spr.c;
  if (L < 0) L = 0;
  if (!spr.l) spr.l = [];
  let c = spr.l[L];
  if (!c) {
    c = document.createElement('canvas'); c.width = spr.c.width; c.height = spr.c.height;
    const g = c.getContext('2d');
    g.drawImage(spr.c, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(6,9,26,${1 - LIGHT_F[L]})`;
    g.fillRect(0, 0, c.width, c.height);
    spr.l[L] = c;
    LIT_Q.push(spr, L);
    if (LIT_Q.length > LIT_MAX * 2) { const s2 = LIT_Q.shift(), l2 = LIT_Q.shift(); if (s2.l[l2] && (s2 !== spr || l2 !== L)) s2.l[l2] = null; }
  }
  return c;
}

const GROUND_COL = {
  grass: '#4c7a3a', dirt: '#7b664a', road: '#3b3e44', roadlv: '#3b3e44', roadlh: '#3b3e44', sidewalk: '#8c9096',
  wood: '#9a7248', tile: '#c3cace', concrete: '#7d8186', water: '#2c6c9c', sand: '#c8b67c', forest: '#3a6130',
  carpet: '#7c3d3d', parking: '#4b4e54', field: '#674f33',
};
const WALL_COL = { wall_brick: '#9c4f3e', wall_wood: '#c7b089', wall_white: '#d6d6d0', wall_metal: '#7f8b96', wall_concrete: '#8b8d89', wall_log: '#8a6238' };
const ROOF_COL = ['#7a3b32', '#4f6f8f', '#b9c0c4', '#3f4a5a', '#8a3a2e', '#5a7a4a', '#6b4a36', '#3d5a3a', '#6a7078', '#4a5238'];
const CAR_COL = ['#a83232', '#2f5f9a', '#d9d9d9', '#2e2e33', '#c9a227', '#3f7a4a', '#7a4a8a'];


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
    case 'cleaver': L(8, 33, 17, 24, 5, '#3b2a1c'); PG([[15, 22], [30, 7], [36, 13], [22, 28]], col); break;
    case 'pick': L(9, 34, 25, 12, 4, wood); g.strokeStyle = col; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(12, 6); g.quadraticCurveTo(26, 6, 34, 20); g.stroke(); break;
    case 'golf': L(10, 34, 28, 7, 2.5, col); RR(24, 4, 10, 6, 2, '#5d646b'); break;
    case 'hockey': L(12, 4, 22, 28, 3.5, col); RR(16, 27, 18, 6, 3, dk); break;
    case 'chainsaw': RR(5, 15, 15, 13, 3, col); L(9, 15, 15, 9, 3, dk); RR(18, 18, 18, 7, 3, '#b9c1c8'); for (let i = 0; i < 6; i++) R(19 + i * 3, 17, 1.5, 9, dk); break;
    case 'revolver': R(14, 13, 20, 5, col); C(16, 16, 5, sh(col, 0.8)); RR(7, 16, 8, 14, 2, '#5e3f22'); break;
    case 'smg': R(6, 13, 26, 8, col); R(15, 21, 6, 13, col); R(9, 21, 5, 8, dk); R(31, 15, 5, 3, dk); break;
    case 'sawnoff': L(6, 24, 15, 20, 7, '#6b4a2b'); L(15, 19, 32, 13, 4, dk); L(15, 22, 32, 16, 4, dk); break;
    case 'crossbow': L(6, 28, 30, 12, 5, col); g.strokeStyle = dk; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 3); g.quadraticCurveTo(34, 12, 36, 28); g.stroke(); L(20, 4, 24, 20, 1, '#ddd'); L(36, 27, 24, 20, 1, '#ddd'); break;
    case 'bolt': for (let i = 0; i < 3; i++) { L(8 + i * 6, 32, 20 + i * 6, 8, 2, col); PG([[18 + i * 6, 6], [22 + i * 6, 6], [20 + i * 6, 1]], '#b9c1c8'); } break;
    case 'grenade': C(20, 23, 11, col); R(16, 8, 8, 6, '#5d646b'); L(24, 10, 30, 6, 2, '#b9c1c8'); for (let i = 0; i < 3; i++) R(11, 18 + i * 5, 18, 1.2, sh(col, 0.7)); break;
    case 'pipebomb': RR(8, 15, 24, 11, 2, col); R(8, 14, 4, 13, dk); R(28, 14, 4, 13, dk); L(32, 20, 37, 14, 1.5, '#cdbb94'); break;
    case 'flare': g.save(); g.translate(20, 20); g.rotate(-0.7); RR(-14, -4, 26, 8, 2, col); R(10, -4, 4, 8, '#eee'); g.restore(); PG([[29, 9], [34, 3], [36, 10]], '#f6d743'); break;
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
