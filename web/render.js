// Último Refugio — render isométrico del mundo (sprites 3D prerenderizados).
'use strict';

const SHIRTS = CH.SHIRTS;
const SKINS = CH.SKINS;
const VR = 26, VS = 2 * VR + 1;
// lados de una casilla: 0 oeste, 1 este, 2 norte, 3 sur
const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const HIP_ROOF = new Set(['casa', 'granja', 'cabana', 'pesca', 'granero', 'restaurante', 'bar', 'caza']);
const HOUSE_LIKE = new Set(['casa', 'granja', 'cabana', 'pesca']);
// dirección de las sombras del sol en el suelo por unidad de altura
const SHX = -R3.LX / R3.LZ, SHY = -R3.LY / R3.LZ;

const RN = {
  vis: new Uint8Array(VS * VS), visOx: 0, visOy: 0,
  lc: new Float32Array(121 * 121 * 3), lcOk: new Uint8Array(121 * 121), lcOx: 0, lcOy: 0,
  lights: [], ambOut: 1, ambIn: 1, myBld: 0, fx: 0, fy: 0, df: 1,
  shCv: null, lmCv: null, scratch: null, looks: new Map(),
};

function tileOpaque(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return true; return !!S.objs[S.obj[y * S.W + x]].o; }
function wallKey(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return ''; return S.objs[S.obj[y * S.W + x]].k; }
function isWallish(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return false; return !!S.objs[S.obj[y * S.W + x]].w; }
function isFenceish(x, y) { if (x < 0 || y < 0 || x >= S.W || y >= S.H) return false; const d = S.objs[S.obj[y * S.W + x]]; return !!d.w || d.k.startsWith('fence'); }

// ------------------------------------------------------------------ visión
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

// ------------------------------------------------------------------ iluminación
function dayFactor() {
  const h = (S.time / 60) % 24;
  let f;
  if (h >= 6.5 && h < 19.5) f = 1;
  else if (h >= 5 && h < 6.5) f = 0.12 + (h - 5) / 1.5 * 0.88;
  else if (h >= 19.5 && h < 21) f = 1 - (h - 19.5) / 1.5 * 0.88;
  else f = 0.12;
  if (S.world.rain) f *= 0.82;
  return f;
}
function setupLights(now) {
  const df = dayFactor();
  RN.df = df;
  RN.ambOut = df;
  RN.ambIn = Math.max(df * 0.82, S.world.pw ? 0.66 : 0);
  const L = RN.lights; L.length = 0;
  for (const p of S.players.values()) {
    if (!p.alive || !p.on || p.rx === undefined) continue;
    L.push({ x: p.rx, y: p.ry, r: 2.6, i: 0.35, c: [0.9, 0.95, 1] });
    if (p.fl) L.push({ x: p.rx, y: p.ry, r: 12, i: 1.05, a: p.ra, cone: 0.5, me: p.id === S.myId, c: [1, 0.96, 0.86] });
  }
  const cx = Math.floor(RN.fx), cy = Math.floor(RN.fy), fo = S.objId.fire_on;
  for (let y = Math.max(0, cy - 34); y < Math.min(S.H, cy + 34); y++) for (let x = Math.max(0, cx - 34); x < Math.min(S.W, cx + 34); x++) {
    if (S.obj[y * S.W + x] === fo) L.push({ x: x + 0.5, y: y + 0.5, r: 7.5 + Math.sin(now / 90 + x) * 0.5, i: 1.1, c: [1, 0.68, 0.38] });
  }
  for (const f of S.fires) L.push({ x: f[0] + 0.5, y: f[1] + 0.5, r: 5, i: 1, c: [1, 0.62, 0.3] });
  for (const e of S.effects) {
    if (e.k === 'flash') L.push({ x: e.x, y: e.y, r: 8, i: 1.3 * (1 - e.t / e.life), c: [1, 0.85, 0.55] });
    if (e.k === 'boom') L.push({ x: e.x, y: e.y, r: 12, i: 2 * (1 - e.t / e.life), c: [1, 0.7, 0.35] });
    if (e.k === 'flare') L.push({ x: e.x, y: e.y, r: 9 + Math.sin(now / 40) * 0.6, i: 1.2, c: [1, 0.35, 0.3] });
  }
  RN.lcOx = cx - 60; RN.lcOy = cy - 60; RN.lcOk.fill(0);
}
// color de la luz de una casilla (r, g, b) con caché por fotograma
function lightRGB(x, y) {
  const lx = x - RN.lcOx, ly = y - RN.lcOy;
  const ok = lx >= 0 && ly >= 0 && lx < 121 && ly < 121;
  const ci = (ly * 121 + lx);
  if (ok && RN.lcOk[ci]) return ci;
  const out = ok ? ci : -1;
  const i = (x >= 0 && y >= 0 && x < S.W && y < S.H) ? y * S.W + x : 0;
  const inside = !!S.bld[i];
  const a = inside ? RN.ambIn : RN.ambOut;
  const n = 1 - RN.df;
  let r = a * (1 - 0.45 * n), g = a * (1 - 0.32 * n), b = a;
  if (!inside && n > 0) { r += 0.02 * n; g += 0.03 * n; b += 0.07 * n; }
  const cx = x + 0.5, cy = y + 0.5;
  for (const li of RN.lights) {
    const dx = cx - li.x, dy = cy - li.y;
    if (Math.abs(dx) > li.r || Math.abs(dy) > li.r) continue;
    const d = Math.hypot(dx, dy); if (d >= li.r) continue;
    let v = li.i * Math.pow(1 - d / li.r, 0.8);
    if (li.cone) {
      if (d > 0.8) {
        const da = Math.abs(((Math.atan2(dy, dx) - li.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (da > li.cone + 0.25) continue;
        if (da > li.cone) v *= 1 - (da - li.cone) / 0.25;
      }
      if (li.me && !isVis(x, y)) continue;
    }
    r += v * li.c[0]; g += v * li.c[1]; b += v * li.c[2];
  }
  if (!isVis(x, y)) { r = Math.min(r * 0.5, 0.42); g = Math.min(g * 0.5, 0.44); b = Math.min(b * 0.5, 0.5); }
  if (out < 0) { TMP_L[0] = r; TMP_L[1] = g; TMP_L[2] = b; return -1; }
  RN.lc[out * 3] = r; RN.lc[out * 3 + 1] = g; RN.lc[out * 3 + 2] = b; RN.lcOk[out] = 1;
  return out;
}
const TMP_L = [0, 0, 0];
function lightLevel(x, y) {
  const ci = lightRGB(x, y);
  const r = ci < 0 ? TMP_L[0] : RN.lc[ci * 3], g = ci < 0 ? TMP_L[1] : RN.lc[ci * 3 + 1], b = ci < 0 ? TMP_L[2] : RN.lc[ci * 3 + 2];
  const l = Math.max(r, g, b * 0.9);
  return Math.max(0, Math.min(NLIGHT - 1, Math.round(l * (NLIGHT - 1))));
}

// ------------------------------------------------------------------ utilidades de dibujo
function drawSp(g, sp, sx, sy, L) {
  const c = L === undefined || L >= NLIGHT - 1 ? sp.c : lit(sp, L);
  const k = 1 / sp.S;
  g.drawImage(c, sx - sp.ax * k, sy - sp.ay * k, sp.w * k, sp.h * k);
}
// capa sin iluminación propia (suelo, bordes, detalles: luego los oscurece el mapa de luz)
function drawRaw(g, sp, sx, sy) { const k = 1 / sp.S; g.drawImage(sp.c, sx - sp.ax * k, sy - sp.ay * k, sp.w * k, sp.h * k); }
// rombo de color mientras se genera el suelo de verdad
function fillDiamond(g, sx, sy, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(sx, sy - 0.5); g.lineTo(sx + 32.5, sy + 16); g.lineTo(sx, sy + 32.5); g.lineTo(sx - 32.5, sy + 16); g.closePath(); g.fill();
}
// prisma sencillo (muro o tejado provisional mientras llega el sprite)
function drawPrism(g, sx, sy, h, col, L) {
  const f = L === undefined ? 1 : LIGHT_F[Math.max(0, Math.min(NLIGHT - 1, L))];
  const H = h * 30;
  g.fillStyle = sh(col, 0.62 * f); g.beginPath(); g.moveTo(sx + 32, sy + 16); g.lineTo(sx, sy + 32); g.lineTo(sx, sy + 32 - H); g.lineTo(sx + 32, sy + 16 - H); g.closePath(); g.fill();
  g.fillStyle = sh(col, 0.8 * f); g.beginPath(); g.moveTo(sx - 32, sy + 16); g.lineTo(sx, sy + 32); g.lineTo(sx, sy + 32 - H); g.lineTo(sx - 32, sy + 16 - H); g.closePath(); g.fill();
  g.fillStyle = sh(col, 0.95 * f); g.beginPath(); g.moveTo(sx, sy - H); g.lineTo(sx + 32, sy + 16 - H); g.lineTo(sx, sy + 32 - H); g.lineTo(sx - 32, sy + 16 - H); g.closePath(); g.fill();
}
// sprites dinámicos (personajes): oscurece con un lienzo auxiliar en vez de guardar copias
function drawDyn(g, sp, sx, sy, L, flash) {
  const k = 1 / sp.S;
  if ((L === undefined || L >= NLIGHT - 1) && !flash) { g.drawImage(sp.c, sx - sp.ax * k, sy - sp.ay * k, sp.w * k, sp.h * k); return; }
  let sc = RN.scratch;
  if (!sc || sc.width < sp.w || sc.height < sp.h) { sc = RN.scratch = document.createElement('canvas'); sc.width = Math.max(256, sp.w); sc.height = Math.max(256, sp.h); }
  const c = sc.getContext('2d');
  c.globalCompositeOperation = 'copy';
  c.drawImage(sp.c, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  if (flash) { c.fillStyle = `rgba(255,255,255,${flash})`; c.fillRect(0, 0, sp.w, sp.h); }
  if (L !== undefined && L < NLIGHT - 1) { c.fillStyle = `rgba(6,9,26,${1 - LIGHT_F[Math.max(0, L)]})`; c.fillRect(0, 0, sp.w, sp.h); }
  c.globalCompositeOperation = 'source-over';
  g.drawImage(sc, 0, 0, sp.w, sp.h, sx - sp.ax * k, sy - sp.ay * k, sp.w * k, sp.h * k);
}

// apariencia de jugadores y zombis (cacheadas)
function playerLook(p) {
  const k = `p${p.id}|${p.look}|${p.a || ''}|${p.b || ''}|${p.w || ''}`;
  let L = RN.looks.get(k);
  if (!L) { L = CH.lookPlayer(p.look || 0, p.a, p.b, p.w); RN.looks.set(k, L); }
  return L;
}
function zombieLook(ty, v) {
  const cat = Math.floor(v / 1000), vv = (v % 1000) % 16;
  const k = `z${ty}|${cat}|${vv}`;
  let L = RN.looks.get(k);
  if (!L) { L = CH.lookZombie(ty, cat * 1000 + vv); RN.looks.set(k, L); }
  return L;
}
// paso por una ventana rota: avance (0..1) en el sentido de la marcha y orientación
function windowCross(x, y, m) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= S.W || ty >= S.H || S.obj[ty * S.W + tx] !== S.objId.window_broken) { m.cpx = x; m.cpy = y; return null; }
  const alongX = isWallish(tx - 1, ty) || isWallish(tx + 1, ty);   // el muro va a lo largo de x: se cruza en y
  const cur = alongX ? y : x, prev = alongX ? m.cpy : m.cpx;
  if (prev !== undefined && Math.abs(cur - prev) > 0.001) m.cdir = cur > prev ? 1 : -1;
  if (!m.cdir) m.cdir = 1;
  m.cpx = x; m.cpy = y;
  const f = alongX ? y - ty : x - tx;
  const t = Math.min(0.999, Math.max(0, m.cdir > 0 ? f : 1 - f));
  const a = alongX ? (m.cdir > 0 ? Math.PI / 2 : -Math.PI / 2) : (m.cdir > 0 ? 0 : Math.PI);
  return [t, a];
}
// animación del jugador: [nombre, avance 0..1, orientación forzada?]
function playerAnim(p, now) {
  if (!p.alive) { const dt = (now - (p.diedAt || 0)) / 1000; return dt < 0.9 ? ['die', dt / 0.9] : ['lie', 0]; }
  if (p.sleeping) return ['sleep', 0];
  const wc = windowCross(p.rx, p.ry, p);
  if (wc) return ['climb', wc[0], wc[1]];
  if (p.act && p.act.t > 0) return [p.act.a, Math.min(0.999, Math.max(0, 1 - p.act.t / p.act.d))];
  if (p.hurt > 0) return ['hurt', Math.min(0.999, 1 - p.hurt / 0.22)];
  const aim = CH.aimAnim(p.w);
  if (aim && p.aimT > 0) return [aim, 0];
  if ((p.spd || 0) > 0.15) {
    if (p.m === 2) return ['run', (p.walk / CH.CYCLE.run) % 1];
    if (p.m === 3) return ['sneak', (p.walk / CH.CYCLE.sneak) % 1];
    return ['walk', (p.walk / CH.CYCLE.walk) % 1];
  }
  if (p.m === 3) return ['sneak', 0.25];
  return ['idle', (now / 3000) % 1];
}
function zombieAnim(z, now) {
  if (z.st === 6) return [z.fallF ? 'lieF' : 'lie', 0];
  if (z.st === 7) return [z.fallF ? 'getupF' : 'getup', Math.min(0.999, z.stT / (z.upD || 1.4))];
  if (z.st === 8) { const wc = windowCross(z.rx, z.ry, z); if (wc) return ['zcrawl', wc[0], wc[1]]; }
  else windowCross(z.rx, z.ry, z);
  if (z.st === 5) return ['stagger', Math.min(0.999, z.stT / 0.5)];
  if (z.atk > 0) return ['zattack', Math.min(0.999, 1 - z.atk / 0.5)];
  if ((z.spd || 0) > 0.15) {
    if (z.ty === 1 || z.spd > 2.6) return ['zrun', (z.walk / CH.CYCLE.zrun) % 1];
    return ['zwalk', (z.walk / CH.CYCLE.zwalk) % 1];
  }
  return ['idle', ((now / 2600) + (z.v % 1000) * 0.13) % 1];
}

// ------------------------------------------------------------------ objetos del mapa
function objOpts(x, y, o) {
  const def = S.objs[o], key = def.k, i = y * S.W + x;
  const op = { v: (x * 7 + y * 13) % 12 };
  const b = S.bld[i];
  if (def.w || key.startsWith('fence')) {
    const fn = key.startsWith('fence') ? isFenceish : isWallish;
    op.or = (fn(x - 1, y) || fn(x + 1, y)) ? 'x' : 'y';
    if (!WALL_COL[key]) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const nk = wallKey(x + dx, y + dy); if (WALL_COL[nk]) { op.wall = nk; break; } }
    }
    if (b) {
      const B = S.blds[b - 1];
      const inB = (xx, yy) => xx >= B.x && yy >= B.y && xx < B.x + B.w && yy < B.y + B.h && !isWallish(xx, yy);
      op.ix = inB(x + 1, y); op.iy = inB(x, y + 1);
      op.house = HOUSE_LIKE.has(B.t); op.wp = B.id % 5; op.vs = B.id % 5;
    }
  } else if (ART.FACED.has(key)) {
    op.f = isWallish(x, y - 1) ? 0 : isWallish(x - 1, y) ? 3 : isWallish(x, y + 1) ? 2 : isWallish(x + 1, y) ? 1 : 0;
  }
  return op;
}
function roofSprite(x, y, b, prio) {
  const B = S.blds[b - 1];
  const hip = HIP_ROOF.has(B.t);
  const d0 = x - B.x, d1 = B.x + B.w - 1 - x, d2 = y - B.y, d3 = B.y + B.h - 1 - y;
  if (hip) {
    // una chimenea por casa, en una casilla interior fija
    const ch = HOUSE_LIKE.has(B.t) && B.w > 3 && B.h > 3 && x === B.x + 1 + (B.id % Math.max(1, B.w - 2)) && y === B.y + 1 + ((B.id >> 2) % Math.max(1, B.h - 2));
    return ART.roof('h', B.r, Math.min(d0, 3), Math.min(d1, 3), Math.min(d2, 3), Math.min(d3, 3), ch, prio);
  }
  const ac = d0 > 1 && d1 > 1 && d2 > 1 && d3 > 1 && ((x * 31 + y * 17) % 23 === 0);
  return ART.roof('f', B.r, Math.min(d0, 1), Math.min(d1, 1), Math.min(d2, 1), Math.min(d3, 1), ac, prio);
}
const isRoad = (k) => k === 'road' || k === 'roadlv' || k === 'roadlh' || k === 'parking';
// capas del suelo de una casilla: bordes naturales, bordillos, sombra al pie de muros y muebles, detalles
function groundExtras(g, x, y, i, gk, sx, sy, outside) {
  for (let s = 0; s < 4; s++) {
    const nx = x + NB[s][0], ny = y + NB[s][1];
    if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) continue;
    const ni = ny * S.W + nx;
    if (S.objs[S.obj[ni]].w) { const ov = ART.overlay('ao', s); if (ov) drawRaw(g, ov, sx, sy); else if (ov === undefined) RN.miss = true; continue; }
    if (!outside || S.bld[ni]) continue;
    const nk = S.grounds[S.ground[ni]];
    if (nk === gk) continue;
    let ov = null;
    if (ART.edgeFrom(nk, gk)) ov = ART.edge(nk, s, x & 3, y & 3);
    else if (gk === 'sidewalk' && isRoad(nk)) ov = ART.overlay('curb', s);
    else if (isRoad(gk) && nk === 'sidewalk') ov = ART.overlay('aoS', s);
    if (ov) drawRaw(g, ov, sx, sy); else if (ov === undefined) RN.miss = true;
  }
  const o = S.obj[i];
  if (o) {
    const k = S.objs[o].k, f = ART.FOOT[k];
    let ov = null;
    if (f) ov = ART.overlay('foot', f);
    else if (k === 'car_a') ov = ART.overlay('car', 'a');
    else if (k === 'car_b') ov = ART.overlay('car', 'b');
    if (ov) drawRaw(g, ov, sx, sy); else if (ov === undefined) RN.miss = true;
  } else if (outside) {
    for (let n = 0; n < 2; n++) {
      const dd = ART.decoFor(gk, x, y, n);
      if (!dd) continue;
      const sp = ART.deco(dd[0], dd[1]);
      if (sp) drawRaw(g, sp, sx + (dd[2] - dd[3]) * 32, sy + (dd[2] + dd[3] - 1) * 16); else if (sp === undefined) RN.miss = true;
    }
  }
}
// encarga por adelantado los sprites de una zona (los hilos los van generando)
function prefetchArea(cx, cy, R, prio) {
  for (let y = Math.max(0, cy - R); y <= Math.min(S.H - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(S.W - 1, cx + R); x++) {
    const i = y * S.W + x, gk = S.grounds[S.ground[i]], b = S.bld[i];
    ART.ground(gk, x & 3, y & 3, 0, prio);
    if (gk === 'water') { ART.ground(gk, x & 3, y & 3, 1, prio + 1); ART.ground(gk, x & 3, y & 3, 2, prio + 1); }
    const o = S.obj[i];
    if (o && o !== S.objId.corpse) {
      const def = S.objs[o];
      if (def.k !== 'car_part') {
        const op = objOpts(x, y, o);
        ART.obj(def.k, op, prio);
        if (def.w && b) { const B = S.blds[b - 1]; if (!(x === B.x || y === B.y)) ART.obj(def.k, Object.assign({}, op, { low: true }), prio + 1); }
        if (!b && ART.SHADOWED.has(def.k)) ART.objShadow(def.k, op, prio + 1);
        const f = ART.FOOT[def.k]; if (f) ART.overlay('foot', f, prio);
      }
    }
    if (b) { roofSprite(x, y, b, prio); continue; }
    for (let s = 0; s < 4; s++) {
      const nx = x + NB[s][0], ny = y + NB[s][1];
      if (nx < 0 || ny < 0 || nx >= S.W || ny >= S.H) continue;
      const ni = ny * S.W + nx, nk = S.grounds[S.ground[ni]];
      if (S.objs[S.obj[ni]].w) ART.overlay('ao', s, prio);
      else if (!S.bld[ni] && nk !== gk && ART.edgeFrom(nk, gk)) ART.edge(nk, s, x & 3, y & 3, prio + 1);
    }
    if (!o) for (let n = 0; n < 2; n++) { const dd = ART.decoFor(gk, x, y, n); if (dd) ART.deco(dd[0], dd[1], prio + 1); }
  }
}
// ------------------------------------------------------------------ suelo cacheado por trozos
// El suelo (con bordes, sombras de contacto y detalles) casi nunca cambia: se dibuja una vez por
// trozo de 8×8 casillas en un lienzo propio y cada fotograma sólo se pegan unos pocos lienzos.
const GCN = 8, GC_MAX = 110;
const GCH = new Map();
function chunkKey(cx, cy) { return cx * 4096 + cy; }
function groundDirty(i) {
  const x = i % S.W, y = Math.floor(i / S.W);
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const cx = Math.floor((x + dx) / GCN), cy = Math.floor((y + dy) / GCN), c = GCH.get(chunkKey(cx, cy));
    if (c) c.dirty = true;
  }
}
function renderChunk(c, wt) {
  const sc = c.sc, x0 = c.cx * GCN, y0 = c.cy * GCN;
  const left = (x0 - y0 - GCN) * 32 - 36, top = (x0 + y0) * 16 - 30;
  const W = (GCN * 64 + 72) * sc, H = (GCN * 32 + 64) * sc;
  if (!c.cv || c.cv.width !== W || c.cv.height !== H) { c.cv = document.createElement('canvas'); c.cv.width = W; c.cv.height = H; }
  const g = c.cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.setTransform(sc, 0, 0, sc, -left * sc, -top * sc);
  g.imageSmoothingEnabled = true;
  RN.miss = false;
  let water = false;
  for (let d = 0; d <= 2 * (GCN - 1); d++) for (let x = x0 + Math.max(0, d - GCN + 1); x <= x0 + Math.min(d, GCN - 1); x++) {
    const y = y0 + d - (x - x0);
    if (x >= S.W || y >= S.H) continue;
    const i = y * S.W + x, gk = S.grounds[S.ground[i]];
    const sx = (x - y) * 32, sy = (x + y) * 16;
    if (gk === 'water') water = true;
    const sp = ART.ground(gk, x & 3, y & 3, gk === 'water' ? wt : 0);
    if (sp) drawRaw(g, sp, sx, sy); else { fillDiamond(g, sx, sy, GROUND_COL[gk] || '#555'); RN.miss = true; }
    groundExtras(g, x, y, i, gk, sx, sy, !S.bld[i]);
  }
  c.left = left; c.top = top; c.water = water; c.wt = wt; c.dirty = false; c.miss = RN.miss; c.t = performance.now();
}
function drawGroundChunks(g, d0, d1, e0, e1, wt, now) {
  const sc = Math.min(2, Math.max(1, Math.ceil(S.zoom * S.dpr - 0.15)));
  // casillas visibles → trozos visibles
  const xs = [], ys = [];
  for (const [d, e] of [[d0, e0], [d0, e1], [d1, e0], [d1, e1]]) { xs.push((d + e) / 2); ys.push((d - e) / 2); }
  const cx0 = Math.floor((Math.min(...xs) - 1) / GCN), cx1 = Math.floor((Math.max(...xs) + 1) / GCN);
  const cy0 = Math.floor((Math.min(...ys) - 1) / GCN), cy1 = Math.floor((Math.max(...ys) + 1) / GCN);
  let budget = 6;   // trozos que se pueden (re)dibujar en este fotograma
  const list = [];
  for (let cy = Math.max(0, cy0); cy <= Math.min(Math.floor((S.H - 1) / GCN), cy1); cy++) for (let cx = Math.max(0, cx0); cx <= Math.min(Math.floor((S.W - 1) / GCN), cx1); cx++) {
    // descartar los trozos que caen fuera de la pantalla
    const x0 = cx * GCN, y0 = cy * GCN;
    const dmin = x0 + y0, dmax = x0 + y0 + 2 * GCN, emin = x0 - y0 - GCN, emax = x0 - y0 + GCN;
    if (dmax < d0 || dmin > d1 || emax < e0 || emin > e1) continue;
    list.push([cx, cy]);
  }
  // los más cercanos al centro primero
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  list.sort((a, b) => Math.hypot(a[0] * GCN - mx, a[1] * GCN - my) - Math.hypot(b[0] * GCN - mx, b[1] * GCN - my));
  for (const [cx, cy] of list) {
    const k = chunkKey(cx, cy);
    let c = GCH.get(k);
    const stale = c && (c.dirty || c.sc !== sc || (c.water && c.wt !== wt) || (c.miss && now - c.t > 250));
    if ((!c || stale) && (budget > 0 || !c)) {
      if (!c) { c = { cx, cy }; GCH.set(k, c); }
      c.sc = sc; renderChunk(c, wt); budget--;
    }
  }
  // se pegan de atrás hacia delante (los detalles que sobresalen quedan bien superpuestos)
  list.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]);
  for (const [cx, cy] of list) {
    const c = GCH.get(chunkKey(cx, cy));
    if (!c || !c.cv) continue;
    c.used = now;
    g.drawImage(c.cv, c.left, c.top, c.cv.width / c.sc, c.cv.height / c.sc);
  }
  if (GCH.size > GC_MAX) {
    const arr = [...GCH.entries()].sort((a, b) => (a[1].used || 0) - (b[1].used || 0));
    for (let k = 0; k < arr.length - GC_MAX; k++) GCH.delete(arr[k][0]);
  }
}

let pfT = 0;
function prefetch(now) {
  if (typeof SPR === 'undefined' || !SPR.ok || now - pfT < 900) return;
  pfT = now;
  if (SPR.queued() > 400) return;
  prefetchArea(Math.floor(RN.fx), Math.floor(RN.fy), 28, 3);
}

// ------------------------------------------------------------------ fotograma
function render(now) {
  const cv = S.cv, g = S.g, W = cv.width, H = cv.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#04050a'; g.fillRect(0, 0, W, H);
  if (!S.joined) return;
  CH.setBudget(7); ART.setBudget(5);
  prefetch(now);
  const Z = S.zoom * S.dpr;
  const cpx = (S.cam.x - S.cam.y) * 32, cpy = (S.cam.x + S.cam.y) * 16;
  const ox = Math.round(W / 2 - cpx * Z), oy = Math.round(H / 2 - cpy * Z);
  g.setTransform(Z, 0, 0, Z, ox, oy);
  g.imageSmoothingEnabled = true;
  const left = cpx - W / 2 / Z, right = cpx + W / 2 / Z, top = cpy - H / 2 / Z, bottom = cpy + H / 2 / Z;
  const d0 = Math.floor(top / 16) - 3, d1 = Math.ceil(bottom / 16) + 10, e0 = Math.floor(left / 32) - 3, e1 = Math.ceil(right / 32) + 3;
  const Wd = S.W, Hd = S.H;
  const myB = RN.myBld, B = myB ? S.blds[myB - 1] : null;
  const pfx = RN.fx, pfy = RN.fy, pe = pfx - pfy, pd = pfx + pfy;
  const wt = Math.floor(now / 450) % 3;
  setupLights(now);
  const sun = RN.df > 0.5 ? Math.min(1, (RN.df - 0.5) * 2) : 0;

  // 1) suelo (pre-dibujado por trozos)
  drawGroundChunks(g, d0, d1, e0, e1, wt, now);
  // 2) manchas de sangre en el suelo
  FX.drawDecals(g, (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) return false; const b = S.bld[ty * Wd + tx]; return !(b && b !== myB); });
  // 3) sombras (sol de día + contacto bajo los personajes)
  let shc = RN.shCv;
  if (!shc || shc.width !== W || shc.height !== H) { shc = RN.shCv = document.createElement('canvas'); shc.width = W; shc.height = H; }
  const sg = shc.getContext('2d');
  sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, W, H);
  sg.setTransform(Z, 0, 0, Z, ox, oy); sg.imageSmoothingEnabled = true;
  if (sun > 0) {
    // edificios: huella desplazada en la dirección del sol
    for (const b of S.blds) {
      const bx = b.x, by = b.y, bw = b.w, bh = b.h;
      const sx = (bx - by) * 32, sy = (bx + by) * 16;
      if (sx < left - 1200 || sx > right + 400 || sy < top - 600 || sy > bottom + 400) continue;
      const hgt = HIP_ROOF.has(b.t) ? 2.4 + Math.min(1.5, Math.min(bw, bh) / 2 * 0.62) : 2.75;
      const ddx = SHX * hgt, ddy = SHY * hgt;
      const pts = [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]];
      const all = pts.concat(pts.map(([px, py]) => [px + ddx, py + ddy]));
      const hull = convexHull(all.map(([px, py]) => [(px - py) * 32, (px + py) * 16]));
      sg.fillStyle = '#000'; sg.beginPath(); hull.forEach((p, k) => k ? sg.lineTo(p[0], p[1]) : sg.moveTo(p[0], p[1])); sg.closePath(); sg.fill();
    }
  }
  for (let d = d0 - 4; d <= d1; d++) {
    for (let e = e0 - 4 + ((d + e0 - 4) & 1); e <= e1 + 4; e += 2) {
      const x = (d + e) >> 1, y = (d - e) >> 1;
      if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue;
      const i = y * Wd + x, o = S.obj[i];
      if (!o || S.bld[i] || sun <= 0) continue;
      const key = S.objs[o].k;
      if (!ART.SHADOWED.has(key)) continue;
      const sp = ART.objShadow(key, objOpts(x, y, o));
      if (sp) { const k = 1 / sp.S; sg.drawImage(sp.c, e * 32 - sp.ax * k, d * 16 - sp.ay * k, sp.w * k, sp.h * k); }
    }
  }
  const chars = [];
  for (const p of S.players.values()) if (p.alive && p.on && p.rx !== undefined) chars.push([p.rx, p.ry]);
  for (const z of S.zombies.values()) chars.push([z.rx, z.ry]);
  for (const [x, y] of chars) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx]; if (b && b !== myB) continue;
    const sx = (x - y) * 32, sy = (x + y) * 16;
    sg.fillStyle = '#000';
    sg.globalAlpha = 0.55; sg.beginPath(); sg.ellipse(sx, sy, 10, 5, 0, 0, 7); sg.fill();
    if (sun > 0 && !b) {
      sg.globalAlpha = 0.9;
      const hx = (SHX - SHY) * 32 * 1.5, hy = (SHX + SHY) * 16 * 1.5;
      sg.beginPath(); sg.ellipse(sx + hx * 0.5, sy + hy * 0.5, 11, 6, Math.atan2(hy, hx), 0, 7); sg.fill();
    }
    sg.globalAlpha = 1;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 0.18 + 0.2 * sun;
  g.drawImage(shc, 0, 0);
  g.globalAlpha = 1;
  // 4) mapa de luz suave sobre el suelo
  const LW = 120, LH = 120, lx0 = Math.floor(S.cam.x) - 60, ly0 = Math.floor(S.cam.y) - 60;
  let lm = RN.lmCv;
  if (!lm) { lm = RN.lmCv = document.createElement('canvas'); lm.width = LW; lm.height = LH; RN.lmImg = lm.getContext('2d').createImageData(LW, LH); }
  const LD = RN.lmImg.data;
  for (let v = 0; v < LH; v++) for (let u = 0; u < LW; u++) {
    const ci = lightRGB(lx0 + u, ly0 + v);
    const r = ci < 0 ? TMP_L[0] : RN.lc[ci * 3], gg = ci < 0 ? TMP_L[1] : RN.lc[ci * 3 + 1], bb = ci < 0 ? TMP_L[2] : RN.lc[ci * 3 + 2];
    const q = (v * LW + u) * 4;
    LD[q] = Math.min(255, r * 255); LD[q + 1] = Math.min(255, gg * 255); LD[q + 2] = Math.min(255, bb * 255); LD[q + 3] = 255;
  }
  lm.getContext('2d').putImageData(RN.lmImg, 0, 0);
  g.setTransform(32 * Z, 16 * Z, -32 * Z, 16 * Z, ox + 32 * Z * (lx0 - ly0), oy + 16 * Z * (lx0 + ly0));
  g.globalCompositeOperation = 'multiply';
  g.imageSmoothingEnabled = true;
  g.drawImage(lm, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.setTransform(Z, 0, 0, Z, ox, oy);
  drawTileMarks(g);

  // 5) objetos y entidades por diagonales
  const buckets = new Map();
  const put = (x, y, fn) => { const k = Math.floor(x) + Math.floor(y); let a = buckets.get(k); if (!a) buckets.set(k, a = []); a.push([x + y, fn]); };
  for (const c of S.corpses) {
    const tx = Math.floor(c.x), ty = Math.floor(c.y);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx]; if (b && b !== myB) continue;
    if (!isVis(tx, ty) && c.t > 2) continue;
    put(c.x - 0.3, c.y - 0.3, () => {
      const dt = c.t;
      const anim = dt < 0.85 ? c.anim : (c.anim === 'dieF' ? 'lieF' : 'lie');
      const sp = CH.get(c.look, anim, dt < 0.85 ? dt / 0.85 : 0, c.ang);
      const a = Math.min(1, (c.life - c.t) / 8);
      if (a < 1) g.globalAlpha = Math.max(0, a);
      drawDyn(g, sp, (c.x - c.y) * 32, (c.x + c.y) * 16, lightLevel(tx, ty));
      g.globalAlpha = 1;
    });
  }
  for (const p of S.players.values()) {
    if (!p.on || p.rx === undefined) continue;
    const tx = Math.floor(p.rx), ty = Math.floor(p.ry);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx];
    p.hidden = !!(b && b !== myB);
    if (p.hidden) continue;
    put(p.rx, p.ry, () => {
      const [anim, t, fa] = playerAnim(p, now);
      const sp = CH.get(playerLook(p), anim, t, fa ?? p.ra);
      drawDyn(g, sp, (p.rx - p.ry) * 32, (p.rx + p.ry) * 16, Math.max(lightLevel(tx, ty), 3), p.hurt > 0 ? 0.55 : 0);
    });
  }
  for (const z of S.zombies.values()) {
    const tx = Math.floor(z.rx), ty = Math.floor(z.ry);
    if (tx < 0 || ty < 0 || tx >= Wd || ty >= Hd) continue;
    const b = S.bld[ty * Wd + tx];
    z.seen = !(b && b !== myB) && isVis(tx, ty);
    if (!z.seen) continue;
    put(z.rx, z.ry, () => {
      const [anim, t, fa] = zombieAnim(z, now);
      const sp = CH.get(zombieLook(z.ty, z.v), anim, t, fa ?? z.rd);
      drawDyn(g, sp, (z.rx - z.ry) * 32, (z.rx + z.ry) * 16, lightLevel(tx, ty), z.flash > 0 ? 0.5 : 0);
    });
  }
  for (const f of S.fires) put(f[0] + 0.5, f[1] + 0.5, () => drawFlame(g, (f[0] - f[1]) * 32, (f[0] + f[1] + 1) * 16, now + f[0] * 311 + f[1] * 97, 1.25));
  for (const e of S.effects) {
    if (e.k === 'proj') put(e.x, e.y, () => {
      const sx = (e.x - e.y) * 32, sy = (e.x + e.y) * 16 - 26 - Math.sin(e.t / e.life * Math.PI) * 34;
      g.fillStyle = e.kind === 'molotov' || e.kind === 'flare' ? '#f6a53a' : e.kind === 'grenade' ? '#4f5a33' : '#d8d8d8';
      g.beginPath(); g.arc(sx, sy, 3, 0, 7); g.fill();
      if (e.kind === 'molotov') { g.fillStyle = 'rgba(255,200,80,0.7)'; g.beginPath(); g.arc(sx, sy - 3, 2.2, 0, 7); g.fill(); }
    });
  }
  const fireOn = S.objId.fire_on, corpseO = S.objId.corpse;
  const roofL = Math.max(1, Math.round(RN.ambOut * (NLIGHT - 1)));
  for (let d = d0; d <= d1; d++) {
    for (let e = e0 + ((d + e0) & 1); e <= e1; e += 2) {
      const x = (d + e) >> 1, y = (d - e) >> 1;
      if (x < 0 || y < 0 || x >= Wd || y >= Hd) continue;
      const i = y * Wd + x, o = S.obj[i], b = S.bld[i];
      const roofed = b && (b !== myB || !S.explored[i]);
      if (!o && !roofed) continue;
      const sx = e * 32, sy = d * 16;
      const du = e - pe, dv = d - pd;
      const occ = Math.abs(du) < 2.2 && dv > 0.4 && dv < 8;
      if (roofed) {
        if (occ) g.globalAlpha = 0.28;
        if (o && S.objs[o].w) {
          const k = S.objs[o].k, sp = ART.obj(k, objOpts(x, y, o));
          if (sp) drawSp(g, sp, sx, sy, roofL); else if (sp === undefined) drawPrism(g, sx, sy, ART.WH, WALL_COL[k] || '#8a8a86', roofL);
        }
        const rs = roofSprite(x, y, b);
        if (rs) drawSp(g, rs, sx, sy, roofL);
        else if (rs === undefined) { g.save(); g.translate(0, -ART.WH * 30); drawPrism(g, sx, sy, 0.3, ROOF_COL[S.blds[b - 1].r % ROOF_COL.length], roofL); g.restore(); }
        if (occ) g.globalAlpha = 1;
        continue;
      }
      const def = S.objs[o];
      if (def.k === 'car_part') continue;
      if (o === corpseO) {
        const lk = zombieLook(0, (x * 5 + y * 3) % 16);
        const sp = CH.get(lk, 'lie', 0, (x * 1.7 + y) % 6.28);
        drawDyn(g, sp, sx, sy + 16, lightLevel(x, y));
        continue;
      }
      const op = objOpts(x, y, o);
      op.low = !!(B && def.w && b === myB && !(x === B.x || y === B.y));
      const sp = ART.obj(def.k, op);
      const tall = def.w || def.k === 'tree' || def.k === 'pine';
      const fade = occ && tall && !op.low && Math.abs(du) < (def.w ? 1.9 : 2.4);
      if (fade) g.globalAlpha = 0.3;
      // los muros de mi edificio nunca quedan más oscuros que su interior (las esquinas no siempre las alcanza la vista)
      let L = lightLevel(x, y);
      if (def.w && b && b === myB) L = Math.max(L, Math.round(Math.min(1, RN.ambIn) * (NLIGHT - 1) * 0.85));
      if (sp) drawSp(g, sp, sx, sy, L);
      else if (sp === undefined && def.w) drawPrism(g, sx, sy, op.low ? ART.LOWH : ART.WH, WALL_COL[def.k] || WALL_COL[op.wall] || '#8a8a86', L);
      if (fade) g.globalAlpha = 1;
      if (o === fireOn) drawFlame(g, sx, sy + 16, now + x * 311, 1);
    }
    const a = buckets.get(d);
    if (a) { a.sort((p, q) => p[0] - q[0]); for (const it of a) it[1](); }
  }

  // 6) efectos sobre el mundo
  FX.drawEffects(g, now);
  // helicóptero
  if (S.world.heli) {
    const hx = S.world.heli[0], hy = S.world.heli[1], sx = (hx - hy) * 32, sy = (hx + hy) * 16;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(sx, sy, 70, 26, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 6; const ra = now / 40;
    g.beginPath(); g.moveTo(sx - Math.cos(ra) * 120, sy - Math.sin(ra) * 50); g.lineTo(sx + Math.cos(ra) * 120, sy + Math.sin(ra) * 50); g.stroke();
  }

  // 7) textos en píxeles de pantalla
  g.setTransform(1, 0, 0, 1, 0, 0);
  const toScr = (x, y, z) => [ox + (x - y) * 32 * Z, oy + ((x + y) * 16 - z) * Z];
  g.textAlign = 'center';
  for (const t of S.texts) {
    const [sx, sy] = toScr(t.x, t.y, 52 + t.t * 40);
    g.font = `bold ${(t.crit ? 15 : 12) * S.dpr}px system-ui,sans-serif`;
    g.globalAlpha = 1 - t.t / t.life;
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.strokeText(t.s, sx, sy);
    g.fillStyle = t.col; g.fillText(t.s, sx, sy);
  }
  g.globalAlpha = 1;
  g.font = `600 ${12 * S.dpr}px system-ui,sans-serif`;
  for (const p of S.players.values()) {
    if (!p.alive || !p.on || p.id === S.myId || p.rx === undefined) continue;
    const [sx, sy] = toScr(p.rx, p.ry, 64);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.strokeText(p.name, sx, sy);
    g.fillStyle = p.hidden ? '#9fd0ff' : '#ffffff'; g.fillText(p.name, sx, sy);
    const bw = 34 * S.dpr; g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(sx - bw / 2, sy + 4, bw, 4 * S.dpr);
    g.fillStyle = p.hp > 50 ? '#5fd35f' : p.hp > 25 ? '#e0b13a' : '#e04a3a'; g.fillRect(sx - bw / 2, sy + 4, bw * Math.max(0, p.hp) / 100, 4 * S.dpr);
    if (p.sleeping) { g.fillStyle = '#cfe3ff'; g.fillText('Zzz', sx + 24 * S.dpr, sy - 10); }
  }
  // lluvia
  if (S.world.rain && !myB) {
    g.strokeStyle = 'rgba(170,200,235,0.28)'; g.lineWidth = 1.2 * S.dpr; g.beginPath();
    const n = Math.floor(W * H / 14000), t = now / 1000;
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
  FX.drawScreenBlood(g, W, H);
  if (S.hurtFlash > 0) { g.fillStyle = `rgba(190,0,0,${S.hurtFlash * 0.35})`; g.fillRect(0, 0, W, H); }
}

function convexHull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop();
  return lo.concat(up);
}

function drawFlame(g, sx, sy, t, s) {
  g.globalCompositeOperation = 'lighter';
  const gl = g.createRadialGradient(sx, sy - 10 * s, 0, sx, sy - 10 * s, 26 * s);
  gl.addColorStop(0, 'rgba(255,170,60,0.45)'); gl.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = gl; g.beginPath(); g.arc(sx, sy - 10 * s, 26 * s, 0, 7); g.fill();
  g.globalCompositeOperation = 'source-over';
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
