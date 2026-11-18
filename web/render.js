// Último Refugio — render isométrico del mundo.
'use strict';

const SHIRTS = ['#c0392b', '#2f6fb0', '#3f8a45', '#c9a227', '#7a4a8a', '#d9702b', '#2aa198', '#d9d9d9'];
const SKINS = ['#e8b98f', '#c98e63', '#f1cba6', '#8d5a3a'];
const HAIRS = ['#2b1d12', '#5a3d22', '#c9a227', '#111111', '#7a2b12', '#d8d8d8'];
const ZSHIRT = ['#6b6f5a', '#5a5f6b', '#7a5a4a', '#4f5d4f', '#6a4a5a', '#585858', '#7b7460', '#4a5a6a'];
const ZPANTS = ['#3a3d46', '#4a3a2a', '#2e3a2e', '#33333a'];
const VR = 26, VS = 2 * VR + 1;

const RN = {
  vis: new Uint8Array(VS * VS), visOx: 0, visOy: 0, visKey: '',
  lightCache: new Int8Array(101 * 101), lcOx: 0, lcOy: 0,
  lights: [], ambOut: 1, ambIn: 1, myBld: 0, fx: 0, fy: 0,
  plain: [], wallS: [],
};

function tileOpaque(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return true; return !!S.objs[S.obj[y * S.W + x]].o; }
function isWallish(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return false; const d = S.objs[S.obj[y * S.W + x]]; return !!d.w; }
function isFenceish(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return false; const d = S.objs[S.obj[y * S.W + x]]; return !!d.w || d.k.startsWith('fence'); }

// --- línea de visión -------------------------------------------------------
function computeVis() {
  const fx = RN.fx, fy = RN.fy, px = Math.floor(fx), py = Math.floor(fy);
  const vis = RN.vis; vis.fill(0);
  RN.visOx = px - VR; RN.visOy = py - VR;
  const mark = (x, y) => { vis[(y - RN.visOy) * VS + (x - RN.visOx)] = 1; };
  mark(px, py);
  const ray = (ex, ey) => {
    const dx = ex + 0.5 - fx, dy = ey + 0.5 - fy, n = Math.ceil(Math.hypot(dx, dy) * 2.2);
    for (let k = 1; k <= n; k++) {
      const x = Math.floor(fx + dx * k / n), y = Math.floor(fy + dy * k / n);
      if (x < 0 || y < 0 || x >= S.W || y >= S.H) return;
      mark(x, y);
      if ((x !== px || y !== py) && tileOpaque(x, y)) return;
    }
  };
  for (let k = -VR; k <= VR; k++) { ray(px + k, py - VR); ray(px + k, py + VR); ray(px - VR, py + k); ray(px + VR, py + k); }
  // rellenar huecos y mostrar las paredes contiguas a casillas vistas
  for (let ly = 1; ly < VS - 1; ly++) for (let lx = 1; lx < VS - 1; lx++) {
    const i = ly * VS + lx; if (vis[i]) continue;
    const x = lx + RN.visOx, y = ly + RN.visOy;
    if (x < 0 || y < 0 || x >= S.W || y >= S.H) continue;
    const op = tileOpaque(x, y);
    let n = 0;
    if (vis[i - 1] === 1 && !tileOpaque(x - 1, y)) n++;
    if (vis[i + 1] === 1 && !tileOpaque(x + 1, y)) n++;
    if (vis[i - VS] === 1 && !tileOpaque(x, y - 1)) n++;
    if (vis[i + VS] === 1 && !tileOpaque(x, y + 1)) n++;
    if ((op && n >= 1) || (!op && n >= 3)) vis[i] = 2;
  }
  // explorar
  for (let ly = 0; ly < VS; ly++) for (let lx = 0; lx < VS; lx++) {
    if (!vis[ly * VS + lx]) continue;
    const x = lx + RN.visOx, y = ly + RN.visOy;
    if (x < 0 || y < 0 || x >= S.W || y >= S.H) continue;
    if (Math.abs(x - px) > 20 || Math.abs(y - py) > 20) continue;
    const i = y * S.W + x;
    if (!S.explored[i]) { S.explored[i] = 1; S.mapDirty.push(i); }
  }
}
function isVis(x, y) {
  const lx = x - RN.visOx, ly = y - RN.visOy;
  if (lx < 0 || ly < 0 || lx >= VS || ly >= VS) return false;
  return RN.vis[ly * VS + lx] > 0;
}

// --- iluminación -------------------------------------------------------------
function dayFactor() {
  const h = (S.time / 60) % 24;
  let f;
  if (h >= 6.5 && h < 19.5) f = 1;
  else if (h >= 5 && h < 6.5) f = 0.13 + (h - 5) / 1.5 * 0.87;
  else if (h >= 19.5 && h < 21) f = 1 - (h - 19.5) / 1.5 * 0.87;
  else f = 0.13;
  if (S.world.rain) f *= 0.85;
  return f;
}
function setupLights(now) {
  const df = dayFactor();
  RN.ambOut = df;
  RN.ambIn = Math.max(df * 0.85, S.world.pw ? 0.7 : 0);
  const L = RN.lights; L.length = 0;
  for (const p of S.players.values()) {
    if (!p.alive || !p.on) continue;
    L.push({ x: p.rx, y: p.ry, r: 2.4, i: 0.4 });
    if (p.fl) L.push({ x: p.rx, y: p.ry, r: 12, i: 1, a: p.ra, cone: 0.52, me: p.id === S.myId });
  }
  const cx = Math.floor(RN.fx), cy = Math.floor(RN.fy), fo = S.objId.fire_on;
  for (let y = Math.max(0, cy - 30); y < Math.min(S.H, cy + 30); y++) for (let x = Math.max(0, cx - 30); x < Math.min(S.W, cx + 30); x++) {
    if (S.obj[y * S.W + x] === fo) L.push({ x: x + 0.5, y: y + 0.5, r: 7.5 + Math.sin(now / 90 + x) * 0.4, i: 1 });
  }
  for (const f of S.fires) L.push({ x: f[0] + 0.5, y: f[1] + 0.5, r: 4.5, i: 0.9 });
  for (const e of S.effects) if (e.k === 'flash') L.push({ x: e.x, y: e.y, r: 7, i: 1 });
  RN.lcOx = cx - 50; RN.lcOy = cy - 50; RN.lightCache.fill(-1);
}
// nivel de luz (0..7) de una casilla, con caché por fotograma
function lightLevel(x, y) {
  const lx = x - RN.lcOx, ly = y - RN.lcOy;
  const cached = lx >= 0 && ly >= 0 && lx < 101 && ly < 101;
  if (cached) { const v = RN.lightCache[ly * 101 + lx]; if (v >= 0) return v; }
  const i = y * S.W + x;
  let l = S.bld[i] ? RN.ambIn : RN.ambOut;
  const cxx = x + 0.5, cyy = y + 0.5;
  for (const li of RN.lights) {
    const dx = cxx - li.x, dy = cyy - li.y;
    if (Math.abs(dx) > li.r || Math.abs(dy) > li.r) continue;
    const d = Math.hypot(dx, dy); if (d >= li.r) continue;
    let v = li.i * Math.pow(1 - d / li.r, 0.7);
    if (li.cone) {
      if (d > 0.8) {
        let da = Math.abs(((Math.atan2(dy, dx) - li.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (da > li.cone + 0.25) continue;
        if (da > li.cone) v *= 1 - (da - li.cone) / 0.25;
      }
      if (li.me && !isVis(x, y)) continue;
    }
    if (v > l) l = Math.min(1, l + (v - l) * 0.95);
  }
  let lv = Math.round(l * 7);
  if (!isVis(x, y)) lv = Math.max(0, Math.min(lv - 2, 3));
  if (lv > 7) lv = 7;
  if (cached) RN.lightCache[ly * 101 + lx] = lv;
  return lv;
}

// --- personajes ---------------------------------------------------------------
function drawHuman(g, sx, sy, o) {
  const L = o.L, C = (h) => litCol(h, L);
  const a = o.dir;
  let fx = Math.cos(a) - Math.sin(a), fy = (Math.cos(a) + Math.sin(a)) / 2;
  const fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
  const px = -fy, py = fx; // perpendicular en pantalla
  const sc = o.fat ? 1.25 : 1;
  const walk = o.walk || 0, sw = Math.sin(walk), bob = Math.abs(Math.sin(walk)) * 1.2;
  let crouch = o.sneak ? 5 : 0;
  g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.ellipse(sx, sy, 9 * sc, 4.5 * sc, 0, 0, 7); g.fill();
  if (o.sleeping) {
    g.fillStyle = C(o.shirt); g.fillRect(sx - 12, sy - 8, 16, 7); g.fillStyle = C(o.pants); g.fillRect(sx + 4, sy - 8, 10, 6);
    g.fillStyle = C(o.skin); g.beginPath(); g.arc(sx - 15, sy - 5, 5, 0, 7); g.fill();
    return;
  }
  const y0 = sy - bob + crouch * 0.4;
  const lean = o.runner ? 4 : (o.zombie ? 1.5 : 0);
  // piernas
  g.fillStyle = C(o.pants);
  const lw = 4.5 * sc, lh = 12 - crouch * 0.6;
  g.fillRect(sx - 5 * sc + fx * sw * 2.5, sy - lh + Math.min(0, sw) * 1.5, lw, lh);
  g.fillRect(sx + 0.5 * sc - fx * sw * 2.5, sy - lh + Math.min(0, -sw) * 1.5, lw, lh);
  const ty = y0 - lh - 15 * sc + crouch;   // parte alta del torso
  const tx = sx + fx * lean * 0.5;
  const armsFirst = fy < -0.15;
  const drawArms = () => {
    g.lineCap = 'round'; g.lineWidth = 3.6 * sc;
    const sh1 = [tx + px * 6 * sc, ty + 3 + py * 2], sh2 = [tx - px * 6 * sc, ty + 3 - py * 2];
    let h1, h2;
    if (o.zombie) {
      const up = o.atk > 0 ? -5 : 0, ext = o.atk > 0 ? 14 : 11;
      h1 = [sh1[0] + fx * ext, sh1[1] + fy * ext * 0.6 + 1 + up + Math.sin(walk * 0.5) * 1.5];
      h2 = [sh2[0] + fx * ext, sh2[1] + fy * ext * 0.6 + 2 + up - Math.sin(walk * 0.5) * 1.5];
    } else if (o.weapon) {
      h1 = [sh1[0] + fx * 8, sh1[1] + fy * 5 + 5];
      h2 = [sh2[0] + fx * 6 + px * 3, sh2[1] + fy * 4 + 6];
    } else {
      h1 = [sh1[0] + fx * sw * 3, sh1[1] + 10]; h2 = [sh2[0] - fx * sw * 3, sh2[1] + 10];
    }
    g.strokeStyle = C(o.zombie ? o.skin : o.sleeve || o.shirt);
    g.beginPath(); g.moveTo(sh1[0], sh1[1]); g.lineTo(h1[0], h1[1]); g.moveTo(sh2[0], sh2[1]); g.lineTo(h2[0], h2[1]); g.stroke();
    g.fillStyle = C(o.skin); g.fillRect(h1[0] - 1.5, h1[1] - 1.5, 3, 3); g.fillRect(h2[0] - 1.5, h2[1] - 1.5, 3, 3);
    if (o.weapon) {
      const w = o.weapon;
      let ang = Math.atan2(fy, fx);
      if (o.swing > 0) ang += (o.swing / 0.22 - 0.5) * 2.2; else if (!w.gun) ang -= 0.7;
      const len = w.len, ex = h1[0] + Math.cos(ang) * len, ey = h1[1] + Math.sin(ang) * len * 0.7 - (w.gun ? 0 : 3);
      g.strokeStyle = C(w.col); g.lineWidth = w.gun ? 2.6 : 2.4;
      g.beginPath(); g.moveTo(h1[0] - Math.cos(ang) * 2, h1[1] - Math.sin(ang) * 2); g.lineTo(ex, ey); g.stroke();
      if (w.head) { g.fillStyle = C(w.head); g.fillRect(ex - 2.5, ey - 2.5, 5, 5); }
    }
  };
  if (armsFirst) drawArms();
  // mochila (a la espalda)
  if (o.bag && fy > -0.3) { g.fillStyle = C(o.bag); g.fillRect(tx - fx * 5 - 4, ty + 2, 8, 10); }
  // torso
  const tw = 12 * sc;
  g.fillStyle = C(o.shirt); g.fillRect(tx - tw / 2, ty, tw, 15 * sc);
  g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(tx + (fx > 0 ? -tw / 2 : tw / 2 - tw * 0.4), ty, tw * 0.4, 15 * sc);
  if (o.blood) { g.fillStyle = C('#7a1515'); g.fillRect(tx - 3 + (o.v % 5) - 2, ty + 4 + (o.v % 4), 5, 6); }
  if (o.vest) { g.fillStyle = C(o.vest); g.fillRect(tx - tw / 2, ty + 1, tw, 9); }
  if (o.bag && fy <= -0.3) { g.fillStyle = C(o.bag); g.fillRect(tx - 4.5, ty + 2, 9, 11); }
  // cabeza
  const hx = tx + fx * (1.5 + lean), hy = ty - 5 + (o.zombie ? 1 : 0);
  g.fillStyle = C(o.skin); g.beginPath(); g.arc(hx, hy, 6 * (o.fat ? 1.1 : 1), 0, 7); g.fill();
  if (o.hat) { g.fillStyle = C(o.hat); g.beginPath(); g.arc(hx, hy - 1, 6.4, Math.PI, 0); g.fill(); g.fillRect(hx - 6.4, hy - 2, 12.8, 2); }
  else if (o.hair) {
    g.fillStyle = C(o.hair); g.beginPath();
    if (fy > 0.1) g.arc(hx, hy - 1, 6.2, Math.PI * 1.05, -0.05 * Math.PI); else g.arc(hx - fx * 1.5, hy - 0.5, 6.2, 0, 7);
    g.fill();
  }
  if (fy > -0.25) {
    g.fillStyle = o.zombie ? C('#d83a2a') : C('#1b1b1b');
    g.fillRect(hx + fx * 3 + px * 2.2 - 1, hy + fy * 1.5 - 0.5, 1.8, 1.8);
    g.fillRect(hx + fx * 3 - px * 2.2 - 1, hy + fy * 1.5 - 0.5, 1.8, 1.8);
    if (o.zombie) { g.fillStyle = C('#3a1010'); g.fillRect(hx + fx * 3 - 1.5, hy + 2.6, 3, 1.4); }
  }
  if (!armsFirst) drawArms();
  if (o.flash) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(tx - tw / 2 - 1, ty - 11, tw + 2, 15 * sc + lh + 11); }
}

function weaponLook(id) {
  const d = S.items[id]; if (!d) return null;
  const [shape, col] = d.i.split(':');
  if (d.c === 'gun') return { gun: true, len: shape === 'pistol' ? 7 : 15, col: '#26282c' };
  if (d.c === 'throw') return { len: 3, col: col, head: col };
  const len = 6 + (d.rg || 1) * 7;
  const o = { len, col: ['bat', 'spear', 'shovel', 'axe', 'hammer'].includes(shape) ? '#8a6238' : col };
  if (shape === 'axe' || shape === 'hammer' || shape === 'shovel') o.head = shape === 'axe' ? col : '#aab2b9';
  if (shape === 'bat') o.col = col;
  return o;
}
function playerLook(p, L) {
  const lk = p.look || 0;
  const o = { dir: p.ra, walk: p.walk, L, shirt: SHIRTS[lk % 8], pants: '#39445a', skin: SKINS[lk % 4], hair: HAIRS[(lk * 3 + 1) % 6],
    sneak: p.m === 3, sleeping: p.sleeping, swing: p.swing || 0, flash: p.hurt > 0 };
  if (p.w) o.weapon = weaponLook(p.w);
  if (p.a) { const d = S.items[p.a]; if (d) o.vest = d.i.split(':')[1]; }
  if (p.b) { const d = S.items[p.b]; if (d) o.bag = d.i.split(':')[1]; }
  return o;
}
function zombieLook(z, L) {
  const o = { zombie: true, dir: z.rd, walk: z.walk, L, v: z.v, skin: ['#7f9a6c', '#8aa07a', '#6f8a66', '#93a183'][z.v % 4],
    shirt: ZSHIRT[z.v % ZSHIRT.length], pants: ZPANTS[z.v % ZPANTS.length], hair: z.v % 3 ? HAIRS[z.v % 6] : null, blood: z.v % 2 === 0,
    atk: z.atk, flash: z.flash > 0 };
  if (z.ty === 1) { o.runner = true; o.shirt = '#8a3a3a'; }
  if (z.ty === 2) { o.fat = true; o.shirt = '#7a7460'; }
  if (z.ty === 3) { o.shirt = '#27406b'; o.pants = '#1c2a44'; o.hat = '#1c2a44'; }
  if (z.ty === 4) { o.shirt = '#55613a'; o.pants = '#3f4a2c'; o.hat = '#4a5632'; }
  return o;
}

// --- sprites de objetos con caché rápido --------------------------------------
function objSpriteAt(x, y, o, low) {
  const def = S.objs[o], key = def.k;
  if (WALL_COL[key]) {
    const k = o * 2 + (low ? 1 : 0);
    return RN.wallS[k] || (RN.wallS[k] = getObjSprite(key, { low }));
  }
  if (def.w || key.startsWith('fence')) {
    const fn = key.startsWith('fence') ? isFenceish : isWallish;
    const or = (fn(x - 1, y) || fn(x + 1, y)) ? 'x' : 'y';
    let wall = '';
    if (def.w) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) continue;
      const nk = S.objs[S.obj[ny * S.W + nx]].k;
      if (WALL_COL[nk]) { wall = nk; break; }
    }
    return getObjSprite(key, { or, wall, low });
  }
  if (key === 'car_a' || key === 'car_b') return getObjSprite(key, { v: (x * 7 + y * 13) % 7 });
  if (key === 'shelf') return getObjSprite(key, { v: (x * 3 + y * 5) % 3 });
  return RN.plain[o] !== undefined ? RN.plain[o] : (RN.plain[o] = getObjSprite(key, {}));
}

// --- fotograma -------------------------------------------------------------------
function render(now) {
  const cv = S.cv, g = S.g, W = cv.width, H = cv.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#04050a'; g.fillRect(0, 0, W, H);
  if (!S.joined) return;
  const Z = S.zoom * S.dpr;
  const cpx = (S.cam.x - S.cam.y) * 32, cpy = (S.cam.x + S.cam.y) * 16;
  const ox = Math.round(W / 2 - cpx * Z), oy = Math.round(H / 2 - cpy * Z);
  g.setTransform(Z, 0, 0, Z, ox, oy);
  g.imageSmoothingEnabled = false;
  const left = cpx - W / 2 / Z, right = cpx + W / 2 / Z, top = cpy - H / 2 / Z, bottom = cpy + H / 2 / Z;
  const d0 = Math.floor(top / 16) - 2, d1 = Math.ceil(bottom / 16) + 8, e0 = Math.floor(left / 32) - 2, e1 = Math.ceil(right / 32) + 2;
  const Wd = S.W, Hd = S.H;
  const myB = RN.myBld, B = myB ? S.blds[myB - 1] : null;
  const pfx = RN.fx, pfy = RN.fy, pe = pfx - pfy, pd = pfx + pfy;
  const wt = Math.floor(now / 600);
  setupLights(now);

  // 1) suelo
  for (let d = d0; d <= d1; d++) {
    for (let e = e0 + ((d + e0) & 1); e <= e1; e += 2) {
      const x = (d + e) >> 1, y = (d - e) >> 1;
      if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue;
      const i = y * Wd + x, b = S.bld[i];
      if (b && b !== myB) { // lo cubre el techo, salvo si se transparenta cerca del jugador
        const du = e - pe, dv = d - pd;
        if (!(Math.abs(du) < 2.2 && dv > 0 && dv < 7.6)) continue;
      }
      const unexp = b && !S.explored[i];
      const gk = S.grounds[S.ground[i]];
      const v = gk === 'water' ? (x * 7 + y * 13 + wt) % 3 : (x * 7 + y * 13) % 3;
      const sp = groundSprite(gk, v);
      g.drawImage(lit(sp, unexp ? 0 : lightLevel(x, y)), e * 32 - sp.ax, d * 16 - sp.ay);
    }
  }
  // cadáveres y manchas
  for (const c of S.corpses) {
    const cx = Math.floor(c.x), cy = Math.floor(c.y);
    if (cx < 0 || cy < 0 || cx >= Wd || cy >= Hd) continue;
    const b = S.bld[cy * Wd + cx]; if (b && b !== myB) continue;
    if (!isVis(cx, cy)) continue;
    const L = lightLevel(cx, cy), sx = (c.x - c.y) * 32, sy = (c.x + c.y) * 16;
    g.globalAlpha = Math.min(1, (c.life - c.t) / 8);
    g.fillStyle = litCol('#6e1414', L); g.beginPath(); g.ellipse(sx, sy, 13, 6, 0, 0, 7); g.fill();
    const zl = c.look;
    g.fillStyle = litCol(zl.pants, L); g.fillRect(sx - 12, sy - 3, 9, 5);
    g.fillStyle = litCol(zl.shirt, L); g.fillRect(sx - 4, sy - 4, 11, 7);
    g.fillStyle = litCol(zl.skin, L); g.beginPath(); g.arc(sx + 10, sy - 1, 4.5, 0, 7); g.fill();
    g.globalAlpha = 1;
  }
  // casilla objetivo / fantasma de construcción
  drawTileMarks(g);

  // 2) objetos y entidades por diagonales
  const buckets = new Map();
  const put = (x, y, fn) => { const k = Math.floor(x) + Math.floor(y); let a = buckets.get(k); if (!a) buckets.set(k, a = []); a.push([x + y, fn]); };
  for (const p of S.players.values()) {
    if (!p.alive || !p.on) continue;
    const tx = Math.floor(p.rx), ty = Math.floor(p.ry);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx];
    p.hidden = !!(b && b !== myB);
    if (p.hidden) continue;
    put(p.rx, p.ry, () => drawHuman(g, (p.rx - p.ry) * 32, (p.rx + p.ry) * 16, playerLook(p, Math.max(lightLevel(tx, ty), 2))));
  }
  for (const z of S.zombies.values()) {
    const tx = Math.floor(z.rx), ty = Math.floor(z.ry);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx];
    z.seen = !(b && b !== myB) && isVis(tx, ty);
    if (!z.seen) continue;
    put(z.rx, z.ry, () => drawHuman(g, (z.rx - z.ry) * 32, (z.rx + z.ry) * 16, zombieLook(z, lightLevel(tx, ty))));
  }
  for (const f of S.fires) {
    put(f[0] + 0.5, f[1] + 0.5, () => drawFlame(g, (f[0] - f[1]) * 32, (f[0] + f[1] + 1) * 16, now + f[0] * 311 + f[1] * 97, 1.25));
  }
  for (const e of S.effects) {
    if (e.k === 'proj') put(e.x, e.y, () => {
      const sx = (e.x - e.y) * 32, sy = (e.x + e.y) * 16 - 26 - Math.sin(e.t / e.life * Math.PI) * 34;
      g.fillStyle = e.kind === 'molotov' ? '#f6a53a' : '#e8e8e8'; g.beginPath(); g.arc(sx, sy, 3, 0, 7); g.fill();
    });
  }
  const fireOn = S.objId.fire_on;
  const roofL = Math.max(1, Math.round(RN.ambOut * 7));
  for (let d = d0; d <= d1; d++) {
    for (let e = e0 + ((d + e0) & 1); e <= e1; e += 2) {
      const x = (d + e) >> 1, y = (d - e) >> 1;
      if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue;
      const i = y * Wd + x, o = S.obj[i], b = S.bld[i];
      const roofed = b && (b !== myB || !S.explored[i]);
      if (!o && !roofed) continue;
      const sx = e * 32, sy = d * 16;
      const du = e - pe, dv = d - pd;
      const occ = Math.abs(du) < 1.9 && dv > 0.4 && dv < 7.2;
      if (roofed) {
        const L = roofL;
        if (occ) g.globalAlpha = 0.3;
        if (o && S.objs[o].w) { const sp = objSpriteAt(x, y, o, false); if (sp) g.drawImage(lit(sp, L), sx - sp.ax, sy - sp.ay); }
        const rs = roofSprite(S.blds[b - 1].r);
        g.drawImage(lit(rs, L), sx - rs.ax, sy - rs.ay);
        if (occ) g.globalAlpha = 1;
        continue;
      }
      const def = S.objs[o];
      if (def.k === 'car_part') continue;
      const low = !!(B && def.w && !(x === B.x || y === B.y));
      const sp = objSpriteAt(x, y, o, low);
      if (!sp) continue;
      const tall = def.w || def.k === 'tree' || def.k === 'pine';
      const fade = occ && tall && !low;
      if (fade) g.globalAlpha = 0.3;
      g.drawImage(lit(sp, lightLevel(x, y)), sx - sp.ax, sy - sp.ay);
      if (fade) g.globalAlpha = 1;
      if (o === fireOn) drawFlame(g, sx, sy + 16, now + x * 311, 1);
    }
    const a = buckets.get(d);
    if (a) { a.sort((p, q) => p[0] - q[0]); for (const it of a) it[1](); }
  }

  // 3) efectos sobre el mundo
  for (const e of S.effects) {
    if (e.k === 'tracer') {
      g.strokeStyle = `rgba(255,236,150,${0.9 * (1 - e.t / e.life)})`; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo((e.x - e.y) * 32, (e.x + e.y) * 16 - 24); g.lineTo((e.x2 - e.y2) * 32, (e.x2 + e.y2) * 16 - 20); g.stroke();
    } else if (e.k === 'blood') {
      g.fillStyle = '#a01818'; g.fillRect((e.x - e.y) * 32 - 1, (e.x + e.y) * 16 - e.z - 1, 2.5, 2.5);
    } else if (e.k === 'arc') {
      const sx = (e.x - e.y) * 32, sy = (e.x + e.y) * 16 - 20;
      const sa = Math.atan2((Math.cos(e.a) + Math.sin(e.a)) / 2, Math.cos(e.a) - Math.sin(e.a));
      g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - e.t / e.life)})`; g.lineWidth = 2.5;
      g.beginPath(); g.ellipse(sx, sy, e.r * 30, e.r * 15, 0, sa - 0.9, sa + 0.9); g.stroke();
    } else if (e.k === 'ring') {
      const sx = (e.x - e.y) * 32, sy = (e.x + e.y) * 16, r = e.t / e.life;
      g.strokeStyle = `rgba(255,220,120,${0.6 * (1 - r)})`; g.lineWidth = 2;
      g.beginPath(); g.ellipse(sx, sy, r * e.r * 32, r * e.r * 16, 0, 0, 7); g.stroke();
    }
  }
  // helicóptero
  if (S.world.heli) {
    const hx = S.world.heli[0], hy = S.world.heli[1], sx = (hx - hy) * 32, sy = (hx + hy) * 16;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(sx, sy, 70, 26, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 6; const ra = now / 40;
    g.beginPath(); g.moveTo(sx - Math.cos(ra) * 120, sy - Math.sin(ra) * 50); g.lineTo(sx + Math.cos(ra) * 120, sy + Math.sin(ra) * 50); g.stroke();
  }

  // 4) textos (en píxeles de pantalla)
  g.setTransform(1, 0, 0, 1, 0, 0);
  const toScr = (x, y, z) => [ox + (x - y) * 32 * Z, oy + ((x + y) * 16 - z) * Z];
  g.textAlign = 'center';
  for (const t of S.texts) {
    const [sx, sy] = toScr(t.x, t.y, 50 + t.t * 40);
    g.font = `bold ${(t.crit ? 15 : 12) * S.dpr}px system-ui,sans-serif`;
    g.globalAlpha = 1 - t.t / t.life;
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(t.s, sx, sy);
    g.fillStyle = t.col; g.fillText(t.s, sx, sy);
  }
  g.globalAlpha = 1;
  g.font = `600 ${12 * S.dpr}px system-ui,sans-serif`;
  for (const p of S.players.values()) {
    if (!p.alive || !p.on || p.id === S.myId) continue;
    const [sx, sy] = toScr(p.rx, p.ry, 62);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(p.name, sx, sy);
    g.fillStyle = p.hidden ? '#9fd0ff' : '#ffffff'; g.fillText(p.name, sx, sy);
    const bw = 34 * S.dpr; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(sx - bw / 2, sy + 4, bw, 4 * S.dpr);
    g.fillStyle = p.hp > 50 ? '#5fd35f' : p.hp > 25 ? '#e0b13a' : '#e04a3a'; g.fillRect(sx - bw / 2, sy + 4, bw * Math.max(0, p.hp) / 100, 4 * S.dpr);
    if (p.sleeping) { g.fillStyle = '#cfe3ff'; g.fillText('Zzz', sx + 24 * S.dpr, sy - 10); }
  }
  // lluvia
  if (S.world.rain && !myB) {
    g.strokeStyle = 'rgba(170,200,235,0.28)'; g.lineWidth = 1.2 * S.dpr; g.beginPath();
    const n = Math.floor(W * H / 16000), t = now / 1000;
    for (let i = 0; i < n; i++) {
      const rx = (i * 7919 % 1000) / 1000, ry = (i * 104729 % 1000) / 1000;
      const x = ((rx * W + t * 260 * (0.7 + ry * 0.6)) % (W + 80)) - 40, y = ((ry * H + t * 1050 * (0.7 + rx * 0.6)) % (H + 60)) - 30;
      g.moveTo(x, y); g.lineTo(x - 5 * S.dpr, y + 18 * S.dpr);
    }
    g.stroke();
  }
  // viñetas: poca salud, daño
  if (S.me.al && S.me.hp < 35) {
    const a = (35 - S.me.hp) / 35 * (0.35 + 0.1 * Math.sin(now / 250));
    const gr = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    gr.addColorStop(0, 'rgba(120,0,0,0)'); gr.addColorStop(1, `rgba(140,0,0,${a})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  if (S.hurtFlash > 0) { g.fillStyle = `rgba(190,0,0,${S.hurtFlash * 0.45})`; g.fillRect(0, 0, W, H); }
}

function drawFlame(g, sx, sy, t, s) {
  for (let i = 0; i < 4; i++) {
    const ph = t / 110 + i * 1.7, h = (16 + Math.sin(ph) * 5 + i * 3) * s, w = (9 - i * 1.6) * s, x = sx + Math.sin(ph * 1.3) * 2.5 * s;
    g.fillStyle = ['#c0391b', '#e2711d', '#f6a53a', '#fde68a'][i];
    g.beginPath(); g.moveTo(x - w, sy - 4); g.quadraticCurveTo(x - w * 0.6, sy - h * 0.6, x, sy - h - 4); g.quadraticCurveTo(x + w * 0.6, sy - h * 0.6, x + w, sy - 4); g.closePath(); g.fill();
  }
}

function drawTileMarks(g) {
  const dia = (x, y, fill, stroke) => {
    const sx = (x - y) * 32, sy = (x + y) * 16;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 32, sy + 16); g.lineTo(sx, sy + 32); g.lineTo(sx - 32, sy + 16); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.5; g.stroke(); }
  };
  if (S.build) {
    const ok = S.build.ok;
    dia(S.build.x, S.build.y, ok ? 'rgba(90,220,120,0.35)' : 'rgba(230,70,60,0.35)', ok ? '#7dfa9a' : '#ff6a5a');
  } else if (S.target) {
    dia(S.target.x, S.target.y, 'rgba(255,235,140,0.16)', 'rgba(255,235,140,0.85)');
    if (S.target.x2 !== undefined) dia(S.target.x2, S.target.y2, 'rgba(255,235,140,0.16)', 'rgba(255,235,140,0.85)');
  }
}
