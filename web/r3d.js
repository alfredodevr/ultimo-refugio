// Último Refugio — mini motor de sprites 3D prerenderizados.
// Cada objeto o personaje se describe con primitivas (cajas, elipsoides,
// cápsulas, cilindros) y se "fotografía" con trazado de rayos ortográfico en
// la proyección isométrica del juego, con texturas procedurales e iluminación.
'use strict';

const R3 = (() => {
  const SC = 2;                       // píxeles de sprite por píxel de mundo
  const KZ = 30 / 16;
  const vl = Math.hypot(0.9375, 0.9375, 1);
  const VX = 0.9375 / vl, VY = 0.9375 / vl, VZ = 1 / vl;   // hacia la cámara
  const RX = -VX, RY = -VY, RZ = -VZ;                       // dirección de los rayos
  const ll = Math.hypot(0.6, 0.42, 0.68);
  const LX = 0.6 / ll, LY = 0.42 / ll, LZ = 0.68 / ll;      // sol
  let hx = LX + VX, hy = LY + VY, hz = LZ + VZ; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
  const ZT = 14;

  // ------------------------------------------------------------ ruido
  function h3(x, y, z) {
    let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return (n >>> 0) / 4294967296;
  }
  function vn3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let fx = x - xi, fy = y - yi, fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const a = h3(xi, yi, zi), b = h3(xi + 1, yi, zi), c = h3(xi, yi + 1, zi), d = h3(xi + 1, yi + 1, zi);
    const e = h3(xi, yi, zi + 1), f = h3(xi + 1, yi, zi + 1), g = h3(xi, yi + 1, zi + 1), h = h3(xi + 1, yi + 1, zi + 1);
    const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx, x3 = e + (f - e) * fx, x4 = g + (h - g) * fx;
    const y1 = x1 + (x2 - x1) * fy, y2 = x3 + (x4 - x3) * fy;
    return y1 + (y2 - y1) * fz;
  }
  function fbm3(x, y, z) { return (vn3(x, y, z) * 0.5 + vn3(x * 2.03 + 17, y * 2.03, z * 2.03) * 0.3 + vn3(x * 4.1, y * 4.1 + 31, z * 4.1) * 0.2); }
  // ruido 2D periódico (para suelos sin costuras)
  function pm(a, p) { return ((a % p) + p) % p; }
  function vn2p(x, y, p, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h3(pm(xi, p), pm(yi, p), s), b = h3(pm(xi + 1, p), pm(yi, p), s), c = h3(pm(xi, p), pm(yi + 1, p), s), d = h3(pm(xi + 1, p), pm(yi + 1, p), s);
    const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx;
    return x1 + (x2 - x1) * fy;
  }
  function fbm2p(x, y, p, s, oct = 4) {
    let v = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) { v += vn2p(x, y, p, s + o * 7) * amp; tot += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5; }
    return v / tot;
  }

  // ------------------------------------------------------------ materiales
  function hexc(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  const MCACHE = new Map();
  // mat(tipo, color, extras) → material compartido
  function mat(k, col, ex) {
    const key = k + col + (ex ? JSON.stringify(ex) : '');
    let m = MCACHE.get(key);
    if (m) return m;
    m = Object.assign({ k, c: hexc(col || '#888888'), s: 0, sh: 16, a: 1 }, ex || {});
    if (ex && ex.c2) m.c2 = hexc(ex.c2);
    if (ex && ex.c3) m.c3 = hexc(ex.c3);
    MCACHE.set(key, m);
    return m;
  }

  // ------------------------------------------------------------ escena
  function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  // base ortonormal a partir de un eje principal w
  function basis(w) {
    w = norm3(w);
    const t = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = norm3(cross(t, w)), v = cross(w, u);
    return [u, v, w];
  }
  class Scene {
    constructor() { this.p = []; }
    _add(p) { this.p.push(p); return p; }
    // caja alineada a los ejes
    box(x0, y0, z0, x1, y1, z1, m, bev = 0.02) {
      return this._add({ t: 1, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], h: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], m, bev });
    }
    // caja orientada: centro, ejes u v w (unitarios) y semitamaños
    obox(c, u, v, w, hu, hv, hw, m, bev = 0.015) { return this._add({ t: 1, c, u: norm3(u), v: norm3(v), w: norm3(w), h: [hu, hv, hw], m, bev }); }
    ell(cx, cy, cz, rx, ry, rz, m, clip) { return this._add({ t: 2, c: [cx, cy, cz], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], h: [rx, ry, rz], m, clip }); }
    oell(c, u, v, w, ru, rv, rw, m, clip) { return this._add({ t: 2, c, u: norm3(u), v: norm3(v), w: norm3(w), h: [ru, rv, rw], m, clip }); }
    cap(a, b, r, m) { return this._add({ t: 3, a, b, r, m }); }
    cyl(a, b, r, m) { return this._add({ t: 4, a, b, r, m }); }
    // poliedro convexo: planos [nx,ny,nz,d] con n·p <= d dentro; bb = [x0,y0,z0,x1,y1,z1]
    poly(planes, bb, m) { return this._add({ t: 5, pl: planes.map((q) => { const l = Math.hypot(q[0], q[1], q[2]); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }), bb, m }); }
    // elipsoide a lo largo de un segmento (para extremidades)
    seg(a, b, r1, r2, m) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]) || 0.001;
      const [u, v, w] = basis(d);
      return this.oell([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, v, w, r1, r2, len / 2 + Math.min(r1, r2) * 0.35, m);
    }
  }

  // ------------------------------------------------------------ preparación de primitivas
  function prep(p) {
    let ex, ey, ez, cx, cy, cz;
    if (p.t === 5) {
      const b = p.bb; cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; ex = (b[3] - b[0]) / 2; ey = (b[4] - b[1]) / 2; ez = (b[5] - b[2]) / 2;
      p.dn = p.pl.map((q) => q[0] * RX + q[1] * RY + q[2] * RZ);
    } else if (p.t === 1 || p.t === 2) {
      const [u, v, w] = [p.u, p.v, p.w], [a, b, c] = p.h;
      ex = Math.abs(u[0]) * a + Math.abs(v[0]) * b + Math.abs(w[0]) * c;
      ey = Math.abs(u[1]) * a + Math.abs(v[1]) * b + Math.abs(w[1]) * c;
      ez = Math.abs(u[2]) * a + Math.abs(v[2]) * b + Math.abs(w[2]) * c;
      [cx, cy, cz] = p.c;
      p.du = RX * u[0] + RY * u[1] + RZ * u[2];
      p.dv = RX * v[0] + RY * v[1] + RZ * v[2];
      p.dw = RX * w[0] + RY * w[1] + RZ * w[2];
      if (p.t === 2) {
        p.eu = p.du / a; p.ev = p.dv / b; p.ew = p.dw / c;
        p.qa = p.eu * p.eu + p.ev * p.ev + p.ew * p.ew;
      }
    } else {
      const a = p.a, b = p.b, r = p.r;
      cx = (a[0] + b[0]) / 2; cy = (a[1] + b[1]) / 2; cz = (a[2] + b[2]) / 2;
      ex = Math.abs(a[0] - b[0]) / 2 + r; ey = Math.abs(a[1] - b[1]) / 2 + r; ez = Math.abs(a[2] - b[2]) / 2 + r;
      p.ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      p.baba = p.ba[0] * p.ba[0] + p.ba[1] * p.ba[1] + p.ba[2] * p.ba[2] || 1e-6;
      p.bard = p.ba[0] * RX + p.ba[1] * RY + p.ba[2] * RZ;
    }
    // caja de pantalla (en píxeles de mundo)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const x = cx + (i & 1 ? ex : -ex), y = cy + (i & 2 ? ey : -ey), z = cz + (i & 4 ? ez : -ez);
      const sx = (x - y) * 32, sy = (x + y) * 16 - z * 30;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    p.sb = [x0, y0, x1, y1];
  }

  // resultados de la intersección
  let HS = 0, HNX = 0, HNY = 0, HNZ = 0, HL0 = 0, HL1 = 0, HL2 = 0;

  function hitEll(p, ox, oy, oz) {
    const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2];
    const u = p.u, v = p.v, w = p.w, h = p.h;
    const lu = (qx * u[0] + qy * u[1] + qz * u[2]) / h[0], lv = (qx * v[0] + qy * v[1] + qz * v[2]) / h[1], lw = (qx * w[0] + qy * w[1] + qz * w[2]) / h[2];
    const b = lu * p.eu + lv * p.ev + lw * p.ew, c = lu * lu + lv * lv + lw * lw - 1;
    const disc = b * b - p.qa * c;
    if (disc < 0) return false;
    const sq = Math.sqrt(disc);
    for (let k = 0; k < 2; k++) {
      const t = (-b + (k ? sq : -sq)) / p.qa;
      if (t < 0) continue;
      const a0 = lu + t * p.eu, a1 = lv + t * p.ev, a2 = lw + t * p.ew;
      if (p.clip) {
        let ok = true;
        for (const cp of p.clip) if (a0 * cp[0] + a1 * cp[1] + a2 * cp[2] < cp[3]) { ok = false; break; }
        if (!ok) continue;
      }
      let nx = a0 / h[0] * u[0] + a1 / h[1] * v[0] + a2 / h[2] * w[0];
      let ny = a0 / h[0] * u[1] + a1 / h[1] * v[1] + a2 / h[2] * w[1];
      let nz = a0 / h[0] * u[2] + a1 / h[1] * v[2] + a2 / h[2] * w[2];
      const nl = Math.hypot(nx, ny, nz) || 1;
      const sg = k ? -1 : 1;
      HS = t; HNX = sg * nx / nl; HNY = sg * ny / nl; HNZ = sg * nz / nl; HL0 = a0; HL1 = a1; HL2 = a2;
      return true;
    }
    return false;
  }
  function hitBox(p, ox, oy, oz) {
    const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2];
    const u = p.u, v = p.v, w = p.w, h = p.h;
    const o0 = qx * u[0] + qy * u[1] + qz * u[2], o1 = qx * v[0] + qy * v[1] + qz * v[2], o2 = qx * w[0] + qy * w[1] + qz * w[2];
    const d0 = p.du, d1 = p.dv, d2 = p.dw;
    let tn = -1e9, tf = 1e9, ax = 0;
    if (Math.abs(d0) < 1e-9) { if (Math.abs(o0) > h[0]) return false; } else {
      let t1 = (-h[0] - o0) / d0, t2 = (h[0] - o0) / d0; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) { tn = t1; ax = 0; } if (t2 < tf) tf = t2;
    }
    if (Math.abs(d1) < 1e-9) { if (Math.abs(o1) > h[1]) return false; } else {
      let t1 = (-h[1] - o1) / d1, t2 = (h[1] - o1) / d1; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) { tn = t1; ax = 1; } if (t2 < tf) tf = t2;
    }
    if (Math.abs(d2) < 1e-9) { if (Math.abs(o2) > h[2]) return false; } else {
      let t1 = (-h[2] - o2) / d2, t2 = (h[2] - o2) / d2; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
      if (t1 > tn) { tn = t1; ax = 2; } if (t2 < tf) tf = t2;
    }
    if (tn > tf || tf < 0) return false;
    const l0 = o0 + tn * d0, l1 = o1 + tn * d1, l2 = o2 + tn * d2;
    let n0 = 0, n1 = 0, n2 = 0;
    if (ax === 0) n0 = d0 > 0 ? -1 : 1; else if (ax === 1) n1 = d1 > 0 ? -1 : 1; else n2 = d2 > 0 ? -1 : 1;
    // bisel: redondea las aristas
    const bv = p.bev;
    if (bv > 0) {
      const e0 = h[0] - Math.abs(l0), e1 = h[1] - Math.abs(l1), e2 = h[2] - Math.abs(l2);
      if (ax !== 0 && e0 < bv) n0 += Math.sign(l0) * (1 - e0 / bv) * 0.9;
      if (ax !== 1 && e1 < bv) n1 += Math.sign(l1) * (1 - e1 / bv) * 0.9;
      if (ax !== 2 && e2 < bv) n2 += Math.sign(l2) * (1 - e2 / bv) * 0.9;
    }
    let nx = n0 * u[0] + n1 * v[0] + n2 * w[0], ny = n0 * u[1] + n1 * v[1] + n2 * w[1], nz = n0 * u[2] + n1 * v[2] + n2 * w[2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    HS = tn; HNX = nx / nl; HNY = ny / nl; HNZ = nz / nl; HL0 = l0; HL1 = l1; HL2 = l2;
    return true;
  }
  function hitCap(p, ox, oy, oz) {
    const a = p.a, ba = p.ba, baba = p.baba, bard = p.bard, r = p.r;
    const oax = ox - a[0], oay = oy - a[1], oaz = oz - a[2];
    const baoa = ba[0] * oax + ba[1] * oay + ba[2] * oaz;
    const rdoa = RX * oax + RY * oay + RZ * oaz;
    const oaoa = oax * oax + oay * oay + oaz * oaz;
    const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
    let h = B * B - A * C, t = -1;
    if (h >= 0 && A > 1e-12) {
      t = (-B - Math.sqrt(h)) / A;
      const y = baoa + t * bard;
      if (!(y > 0 && y < baba)) {
        let cx = oax, cy = oay, cz = oaz;
        if (y >= baba) { cx = ox - p.b[0]; cy = oy - p.b[1]; cz = oz - p.b[2]; }
        const B2 = RX * cx + RY * cy + RZ * cz, C2 = cx * cx + cy * cy + cz * cz - r * r;
        const h2 = B2 * B2 - C2;
        if (h2 <= 0) return false;
        t = -B2 - Math.sqrt(h2);
      }
    } else {
      // rayo paralelo al eje: prueba las semiesferas
      let best = -1;
      for (const e of [a, p.b]) {
        const cx = ox - e[0], cy = oy - e[1], cz = oz - e[2];
        const B2 = RX * cx + RY * cy + RZ * cz, C2 = cx * cx + cy * cy + cz * cz - r * r, h2 = B2 * B2 - C2;
        if (h2 > 0) { const tt = -B2 - Math.sqrt(h2); if (best < 0 || tt < best) best = tt; }
      }
      if (best < 0) return false;
      t = best;
    }
    if (t < 0) return false;
    const px = ox + RX * t, py = oy + RY * t, pz = oz + RZ * t;
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    let hh = (pax * ba[0] + pay * ba[1] + paz * ba[2]) / baba; hh = hh < 0 ? 0 : hh > 1 ? 1 : hh;
    const nx = (pax - ba[0] * hh) / r, ny = (pay - ba[1] * hh) / r, nz = (paz - ba[2] * hh) / r;
    HS = t; HNX = nx; HNY = ny; HNZ = nz; HL0 = hh; HL1 = Math.atan2(ny, nx); HL2 = nz;
    return true;
  }
  function hitCyl(p, ox, oy, oz) {
    const a = p.a, ba = p.ba, baba = p.baba, bard = p.bard, r = p.r;
    const ocx = ox - a[0], ocy = oy - a[1], ocz = oz - a[2];
    const baoc = ba[0] * ocx + ba[1] * ocy + ba[2] * ocz;
    const k2 = baba - bard * bard;
    const k1 = baba * (ocx * RX + ocy * RY + ocz * RZ) - baoc * bard;
    const k0 = baba * (ocx * ocx + ocy * ocy + ocz * ocz) - baoc * baoc - r * r * baba;
    let h = k1 * k1 - k2 * k0;
    if (h < 0) return false;
    h = Math.sqrt(h);
    let t = k2 > 1e-12 ? (-k1 - h) / k2 : -1;
    const y = baoc + t * bard;
    if (k2 > 1e-12 && y > 0 && y < baba && t > 0) {
      const nx = (ocx + t * RX - ba[0] * y / baba) / r, ny = (ocy + t * RY - ba[1] * y / baba) / r, nz = (ocz + t * RZ - ba[2] * y / baba) / r;
      HS = t; HNX = nx; HNY = ny; HNZ = nz; HL0 = y / baba; HL1 = Math.atan2(ny, nx); HL2 = 0;
      return true;
    }
    if (Math.abs(bard) < 1e-9) return false;
    t = ((y < 0 ? 0 : baba) - baoc) / bard;
    if (t > 0 && Math.abs(k1 + k2 * t) < h) {
      const s = (y < 0 ? -1 : 1) / Math.sqrt(baba);
      HS = t; HNX = ba[0] * s; HNY = ba[1] * s; HNZ = ba[2] * s; HL0 = y < 0 ? 0 : 1; HL1 = 0; HL2 = 1;
      return true;
    }
    return false;
  }
  function hitPoly(p, ox, oy, oz) {
    let tE = -1e9, tX = 1e9, ei = -1;
    const pl = p.pl, dn = p.dn;
    for (let i = 0; i < pl.length; i++) {
      const q = pl[i], den = dn[i], num = q[3] - (q[0] * ox + q[1] * oy + q[2] * oz);
      if (Math.abs(den) < 1e-12) { if (num < 0) return false; continue; }
      const t = num / den;
      if (den < 0) { if (t > tE) { tE = t; ei = i; } } else if (t < tX) tX = t;
      if (tE > tX) return false;
    }
    if (ei < 0 || tE < 0) return false;
    const q = pl[ei];
    HS = tE; HNX = q[0]; HNY = q[1]; HNZ = q[2]; HL0 = ei; HL1 = 0; HL2 = 0;
    return true;
  }
  const HIT = [null, hitBox, hitEll, hitCap, hitCyl, hitPoly];

  // ------------------------------------------------------------ sombreado de materiales
  const OC = [0, 0, 0, 1, 0, 16];   // r g b a spec shin
  const BLOOD = [0.32, 0.02, 0.02];
  function shadeMat(m, wx, wy, wz, nx, ny, nz, l0, l1, l2, p) {
    const c = m.c;
    let r = c[0], g = c[1], b = c[2], a = m.a, sp = m.s, sh = m.sh, f = 1;
    switch (m.k) {
      case 'paint': f = 0.95 + 0.08 * vn3(wx * 14, wy * 14, wz * 14); break;
      case 'flat': break;
      case 'wood': {
        const ax = m.ax || 'x';
        const along = ax === 'x' ? wx : ax === 'y' ? wy : wz;
        const ac = ax === 'x' ? wy + wz * 0.7 : ax === 'y' ? wx + wz * 0.7 : wx + wy;
        const grain = Math.sin((ac * 70 + vn3(along * 3, ac * 6, 0) * 9)) * 0.5 + 0.5;
        f = 0.82 + 0.16 * grain + 0.08 * (vn3(along * 2, ac * 20, 3) - 0.5);
        if (m.pw) { const q = (ac / m.pw) % 1; if (q < 0.06 || q > 0.97) f *= 0.7; }
        sp = 0.08; sh = 12;
        break;
      }
      case 'fabric': f = 0.9 + 0.08 * vn3(wx * 60, wy * 60, wz * 60) + 0.06 * (vn3(wx * 5, wy * 5, wz * 5) - 0.5); break;
      case 'leather': f = 0.88 + 0.14 * vn3(wx * 30, wy * 30, wz * 30); sp = 0.25; sh = 18; break;
      case 'metal': f = 0.92 + 0.08 * vn3(wx * 3, wy * 3, wz * 40); sp = m.s || 0.55; sh = m.sh || 28; break;
      case 'glass': {
        const ref = 0.12 + 0.35 * Math.max(0, wz - 0.9) * 0.4 + 0.2 * vn3(wx * 2, wy * 2, wz * 2);
        r = r * 0.6 + ref; g = g * 0.6 + ref; b = b * 0.65 + ref * 1.1; a = m.a !== 1 ? m.a : 0.5; sp = 1.2; sh = 60;
        break;
      }
      case 'rubber': f = 0.9 + 0.1 * vn3(wx * 20, wy * 20, wz * 20); sp = 0.12; sh = 10; break;
      case 'plastic': f = 0.97 + 0.04 * vn3(wx * 9, wy * 9, wz * 9); sp = 0.35; sh = 30; break;
      case 'brick': {
        if (nz > 0.7) { f = 0.85 + 0.15 * vn3(wx * 20, wy * 20, 0); r = 0.55; g = 0.53; b = 0.5; break; }
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy, v = wz;
        const row = Math.floor(v / 0.085), off = (row & 1) * 0.125;
        const col = Math.floor((u + off) / 0.25);
        const fv = v / 0.085 - row, fu = (u + off) / 0.25 - col;
        if (fv < 0.14 || fu < 0.06) { r = 0.6; g = 0.58; b = 0.54; f = 0.85 + 0.15 * vn3(u * 50, v * 50, 1); }
        else {
          const hb = h3(row, col, 7);
          f = 0.78 + 0.32 * hb + 0.12 * (vn3(u * 30, v * 30, 2) - 0.5);
          r = c[0] * (0.92 + 0.16 * h3(row, col, 9)); g = c[1]; b = c[2] * (0.9 + 0.2 * h3(row, col, 11));
          if (fv > 0.86) f *= 0.82;
        }
        break;
      }
      case 'siding': {
        if (nz > 0.7) { r = 0.5; g = 0.48; b = 0.45; f = 0.9; break; }
        const q = (wz / 0.16) % 1;
        f = q < 0.1 ? 0.62 : 0.86 + q * 0.16;
        f *= 0.95 + 0.07 * vn3(wx * 6 + wy * 6, wz * 40, 4);
        if (wz < 0.06) { r *= 0.6; g *= 0.6; b *= 0.6; }
        break;
      }
      case 'plaster': {
        if (nz > 0.7) { r = 0.52; g = 0.5; b = 0.47; f = 0.9; break; }
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        f = 0.96 + 0.05 * fbm3(wx * 3, wy * 3, wz * 3);
        if (m.wp === 1) { if ((u * 10) % 1 < 0.5) f *= 0.92; }
        else if (m.wp === 2) { const q1 = (u * 8) % 1, q2 = (wz * 8) % 1; if (Math.hypot(q1 - 0.5, q2 - 0.5) < 0.16) f *= 0.86; }
        else if (m.wp === 3) { if (Math.abs(((u * 6 + wz * 6) % 1) - 0.5) < 0.08 || Math.abs(((u * 6 - wz * 6) % 1 + 1) % 1 - 0.5) < 0.08) f *= 0.9; }
        if (wz < 0.1) { r = 0.42; g = 0.3; b = 0.2; f = 0.95; sp = 0.1; }
        else if (wz < 0.115) f *= 0.7;
        break;
      }
      case 'concrete': {
        f = 0.86 + 0.16 * fbm3(wx * 4, wy * 4, wz * 4) + 0.05 * (vn3(wx * 40, wy * 40, wz * 40) - 0.5);
        if (m.blocks && nz < 0.7) { const u = Math.abs(ny) > Math.abs(nx) ? wx : wy; const row = Math.floor(wz / 0.2); const q1 = (wz / 0.2) % 1, q2 = ((u + (row & 1) * 0.2) / 0.4) % 1; if (q1 < 0.05 || q2 < 0.03) f *= 0.72; }
        break;
      }
      case 'corrugated': {
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        f = 0.82 + 0.22 * (Math.sin(u * 62) * 0.5 + 0.5) + 0.06 * vn3(u * 4, wz * 4, 5);
        sp = 0.4; sh = 20;
        if (nz > 0.7) f = 0.8;
        break;
      }
      case 'logwall': {
        const q = (wz / 0.2) % 1;
        f = 0.6 + 0.45 * Math.sin(q * Math.PI) + 0.1 * (vn3(wx * 8 + wy * 8, wz * 30, 6) - 0.5);
        break;
      }
      case 'leaves': {
        const n1 = vn3(wx * 16, wy * 16, wz * 16), n2 = vn3(wx * 5, wy * 5, wz * 5);
        f = 0.55 + 0.55 * n1 * (0.6 + 0.6 * n2);
        if (n1 > 0.78) { r = r * 1.25 + 0.03; g = g * 1.2 + 0.05; }
        if (n1 < 0.22) f *= 0.65;
        break;
      }
      case 'bark': f = 0.68 + 0.4 * vn3(wx * 26, wy * 26, wz * 5); break;
      case 'rock': f = 0.72 + 0.4 * fbm3(wx * 7, wy * 7, wz * 7); break;
      case 'hay': f = 0.75 + 0.35 * vn3(wx * 40, wy * 8, wz * 40); break;
      case 'soil': f = 0.7 + 0.35 * fbm3(wx * 18, wy * 18, wz * 18); break;
      case 'skin': {
        // l0..l2 = coordenadas locales de la primitiva (estables durante la animación)
        f = 0.95 + 0.07 * vn3(l0 * 9 + 3, l1 * 9, l2 * 9);
        if (m.zomb) { const v = vn3(l0 * 7 + m.seed, l1 * 7, l2 * 7); if (v > 0.72) { r *= 0.78; g *= 0.82; b *= 0.86; } }
        sp = 0.12; sh = 12;
        if (m.bl) { const bl = vn3(l0 * 5 + m.seed * 3, l1 * 5, l2 * 5 + m.seed); if (bl > 1 - m.bl) { const k = Math.min(1, (bl - (1 - m.bl)) * 6); r += (BLOOD[0] - r) * k; g += (BLOOD[1] - g) * k; b += (BLOOD[2] - b) * k; sp = 0.4; } }
        break;
      }
      case 'cloth': {
        f = 0.9 + 0.08 * vn3(l0 * 40, l1 * 40, l2 * 40) + 0.1 * (vn3(l0 * 3 + 9, l1 * 3, l2 * 3) - 0.5);
        if (m.camo) { const cm = vn3(l0 * 2.5 + 40, l1 * 2.5, l2 * 2.5); if (cm > 0.62) { r = m.c2[0]; g = m.c2[1]; b = m.c2[2]; } else if (cm < 0.36) { r = m.c3[0]; g = m.c3[1]; b = m.c3[2]; } }
        if (m.torn) { const t = vn3(l0 * 6 + m.seed, l1 * 6, l2 * 6 + 2); if (t > 1 - m.torn) { const sk = m.sk; r = sk[0] * 0.9; g = sk[1] * 0.9; b = sk[2] * 0.9; f = 0.9; } }
        if (m.bl) {
          const bl = vn3(l0 * 4 + m.seed * 3, l1 * 4 + 5, l2 * 4 + m.seed);
          if (bl > 1 - m.bl) { const k = Math.min(1, (bl - (1 - m.bl)) * 5); r += (BLOOD[0] - r) * k; g += (BLOOD[1] - g) * k; b += (BLOOD[2] - b) * k; sp = 0.3 * k; }
        }
        break;
      }
      case 'hair': f = 0.75 + 0.35 * vn3(l0 * 30, l1 * 30, l2 * 4); sp = 0.15; sh = 20; break;
      case 'head': return shadeHead(m, nx, ny, nz, l0, l1, l2);
      case 'multi': {
        const sm = nz > 0.6 ? m.top : (Math.abs(nx) >= Math.abs(ny) ? m.px : m.py);
        return shadeMat(sm, wx, wy, wz, nx, ny, nz, l0, l1, l2, p);
      }
      case 'shingle': {
        if (Math.abs(nz) < 0.35) { r = 0.32; g = 0.25; b = 0.18; f = 0.9 + 0.1 * vn3(wx * 20, wy * 20, wz * 20); break; }
        const hl = Math.hypot(nx, ny) || 1, cx = -ny / hl, cy = nx / hl;
        const along = wx * cx + wy * cy, row = Math.floor(wz / 0.075), fr = wz / 0.075 - row;
        const tab = Math.floor(along / 0.16 + (row & 1) * 0.5), ft = along / 0.16 + (row & 1) * 0.5 - tab;
        const hv = h3(row, tab, 21);
        f = 0.72 + 0.32 * hv + 0.08 * (vn3(wx * 40, wy * 40, wz * 40) - 0.5);
        if (fr < 0.16) f *= 0.55; else if (ft < 0.05) f *= 0.75;
        f *= 0.9 + 0.15 * fr;
        if (hv > 0.93) { r *= 0.8; g *= 0.85; }
        break;
      }
      case 'gravel': {
        if (nz < 0.6) { r = 0.55; g = 0.55; b = 0.53; f = 0.85 + 0.15 * vn3(wx * 20, wy * 20, wz * 20); break; }
        f = 0.75 + 0.3 * vn3(wx * 70, wy * 70, 1) + 0.12 * (fbm3(wx * 3, wy * 3, 0) - 0.5);
        break;
      }
      case 'mesh': {
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        const q1 = ((u + wz) / 0.07) % 1, q2 = ((u - wz + 10) / 0.07) % 1;
        if (!(q1 < 0.18 || q2 < 0.18)) { a = 0; }
        sp = 0.5; sh = 20;
        break;
      }
      case 'stone': f = 0.8 + 0.25 * vn3(wx * 50, wy * 50, wz * 50); sp = 0.35; sh = 30; break;
      case 'cardboard': f = 0.88 + 0.12 * vn3(wx * 20, wy * 20, wz * 20); break;
      case 'porcelain': f = 0.97 + 0.03 * vn3(wx * 10, wy * 10, wz * 10); sp = 0.7; sh = 45; break;
      case 'emit': OC[0] = r; OC[1] = g; OC[2] = b; OC[3] = a; OC[4] = -1; return OC;
      case 'screen': f = 0.9 + 0.1 * vn3(wx * 3, wy * 3, wz * 9); sp = 0.9; sh = 50; break;
    }
    OC[0] = r * f; OC[1] = g * f; OC[2] = b * f; OC[3] = a; OC[4] = sp; OC[5] = sh;
    return OC;
  }

  // cara y pelo sobre la cabeza (coordenadas de esfera unidad: l0 adelante, l1 izquierda, l2 arriba)
  function shadeHead(m, nx, ny, nz, f0, s0, u0) {
    const sk = m.c, hc = m.c2;
    let r = sk[0], g = sk[1], b = sk[2], sp = 0.1, sh = 12;
    let f = 0.96 + 0.06 * vn3(f0 * 8, s0 * 8, u0 * 8);
    const st = m.hs || 0;   // estilo de pelo: 0 corto, 1 largo, 2 calvo, 3 rapado
    let hair = false;
    if (st === 0) hair = u0 > 0.28 - 0.55 * Math.max(0, -f0) || (f0 < -0.2 && u0 > -0.35);
    else if (st === 1) hair = u0 > 0.22 - 0.4 * Math.max(0, -f0) || (f0 < 0.1 && u0 > -0.75) || (Math.abs(s0) > 0.82 && u0 > -0.6 && f0 < 0.45);
    else if (st === 3) hair = u0 > 0.45 || (f0 < -0.4 && u0 > 0.0);
    if (hair && hc) { r = hc[0]; g = hc[1]; b = hc[2]; f = 0.72 + 0.4 * vn3(f0 * 25, s0 * 25, u0 * 5); sp = 0.18; sh = 22; }
    else if (f0 > 0.55) {
      // rasgos de la cara
      const ey = u0 - 0.12, es = Math.abs(s0) - 0.36;
      const de = Math.hypot(ey * 1.4, es);
      if (m.zomb) {
        if (de < 0.2) { r = 0.08; g = 0.04; b = 0.04; f = 1; if (de < 0.08) { r = 0.75; g = 0.7; b = 0.45; } }
        else if (u0 < -0.28 && u0 > -0.55 && Math.abs(s0) < 0.3) { r = 0.18; g = 0.02; b = 0.02; f = 1; sp = 0.5; }
      } else {
        if (de < 0.11) { r = 0.95; g = 0.93; b = 0.9; f = 1; if (de < 0.07) { r = 0.12; g = 0.09; b = 0.07; } sp = 0.6; sh = 40; }
        else if (u0 > 0.25 && u0 < 0.34 && es > -0.14 && es < 0.14) { const hcc = hc || [0.2, 0.15, 0.1]; r = hcc[0] * 0.8; g = hcc[1] * 0.8; b = hcc[2] * 0.8; f = 1; }
        else if (u0 < -0.36 && u0 > -0.46 && Math.abs(s0) < 0.22) { r *= 0.62; g *= 0.45; b *= 0.45; }
        else if (Math.abs(s0) < 0.1 && u0 < 0.05 && u0 > -0.25) f *= 1.06;
      }
      if (m.beard && u0 < -0.2 && hc) { r = hc[0]; g = hc[1]; b = hc[2]; f = 0.75 + 0.3 * vn3(f0 * 30, s0 * 30, u0 * 30); }
    }
    if (m.bl) {
      const bl = vn3(f0 * 4 + m.seed, s0 * 4, u0 * 4 + 3) + (u0 < -0.25 && f0 > 0.4 ? 0.25 : 0);
      if (bl > 1 - m.bl) { const k = Math.min(1, (bl - (1 - m.bl)) * 5); r += (BLOOD[0] - r) * k; g += (BLOOD[1] - g) * k; b += (BLOOD[2] - b) * k; sp = 0.4; }
    }
    OC[0] = r * f; OC[1] = g * f; OC[2] = b * f; OC[3] = 1; OC[4] = sp; OC[5] = sh;
    return OC;
  }

  // ------------------------------------------------------------ render
  let BUF = null, BW = 0, BH = 0;
  function bufs(w, h) {
    if (!BUF || w * h > BW * BH) {
      const n = Math.max(w * h, BW * BH);
      BUF = { d: new Float32Array(n), id: new Int16Array(n), n: new Float32Array(n * 3), l: new Float32Array(n * 3) };
      BW = w; BH = h;
    }
    return BUF;
  }

  // opts: { scale, outline, ao, rim, pad, minZ }
  function render(scene, opts = {}) {
    const S = opts.scale || SC;
    const prims = scene.p;
    if (!prims.length) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of prims) { prep(p); const b = p.sb; if (b[0] < x0) x0 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > y1) y1 = b[3]; }
    const pad = opts.pad ?? 2;
    const ax = Math.ceil(-x0 * S) + pad, ay = Math.ceil(-y0 * S) + pad;
    const W = Math.ceil((x1 - x0) * S) + pad * 2 + 1, H = Math.ceil((y1 - y0) * S) + pad * 2 + 1;
    if (W > 2048 || H > 2048 || W <= 0 || H <= 0) return null;
    const B = bufs(W, H), N = W * H;
    const D = B.d, ID = B.id, NR = B.n, LC = B.l;
    for (let i = 0; i < N; i++) { D[i] = 1e9; ID[i] = -1; }
    const s32 = 32 * S, s16 = 16 * S, kzz = KZ * ZT;
    for (let pi = 0; pi < prims.length; pi++) {
      const p = prims[pi], hit = HIT[p.t], sb = p.sb;
      const px0 = Math.max(0, Math.floor(sb[0] * S + ax)), px1 = Math.min(W - 1, Math.ceil(sb[2] * S + ax));
      const py0 = Math.max(0, Math.floor(sb[1] * S + ay)), py1 = Math.min(H - 1, Math.ceil(sb[3] * S + ay));
      for (let py = py0; py <= py1; py++) {
        const bb = (py + 0.5 - ay) / s16;
        for (let px = px0; px <= px1; px++) {
          const aa = (px + 0.5 - ax) / s32;
          const ox = (aa + bb + kzz) / 2, oy = (bb + kzz - aa) / 2;
          if (!hit(p, ox, oy, ZT)) continue;
          const i = py * W + px;
          if (HS >= D[i]) continue;
          if (opts.minZ !== undefined && ZT + RZ * HS < opts.minZ) continue;
          D[i] = HS; ID[i] = pi;
          NR[i * 3] = HNX; NR[i * 3 + 1] = HNY; NR[i * 3 + 2] = HNZ;
          LC[i * 3] = HL0; LC[i * 3 + 1] = HL1; LC[i * 3 + 2] = HL2;
        }
      }
    }
    // sombreado
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(W, H), P = img.data;
    const aoOn = opts.ao !== false, rim = opts.rim || 0, amb = opts.amb ?? 0.3;
    for (let py = 0; py < H; py++) {
      const bb = (py + 0.5 - ay) / s16;
      for (let px = 0; px < W; px++) {
        const i = py * W + px, pid = ID[i];
        if (pid < 0) continue;
        const aa = (px + 0.5 - ax) / s32, t = D[i];
        const wx = (aa + bb + kzz) / 2 + RX * t, wy = (bb + kzz - aa) / 2 + RY * t, wz = ZT + RZ * t;
        const nx = NR[i * 3], ny = NR[i * 3 + 1], nz = NR[i * 3 + 2];
        const p = prims[pid];
        const o = shadeMat(p.m, wx, wy, wz, nx, ny, nz, LC[i * 3], LC[i * 3 + 1], LC[i * 3 + 2], p);
        let r = o[0], g = o[1], b = o[2];
        if (o[4] >= 0) {
          const ndl = nx * LX + ny * LY + nz * LZ;
          const diff = Math.max(0, ndl * 0.8 + 0.2);
          const sky = 0.55 + 0.45 * nz;
          let lum = (amb * sky + 0.75 * diff) * 1.1;
          if (aoOn && wz < 0.4) lum *= 0.7 + 0.75 * Math.max(0, wz);
          let add = 0;
          if (o[4] > 0) { const nh = nx * hx + ny * hy + nz * hz; if (nh > 0) add = Math.pow(nh, o[5]) * o[4] * 0.6; }
          if (rim) { const nv = nx * VX + ny * VY + nz * VZ; add += Math.pow(1 - Math.max(0, nv), 3) * rim; }
          r = r * lum + add; g = g * lum + add; b = b * lum + add;
        }
        const q = i * 4;
        P[q] = r > 1 ? 255 : r * 255; P[q + 1] = g > 1 ? 255 : g * 255; P[q + 2] = b > 1 ? 255 : b * 255; P[q + 3] = o[3] * 255;
      }
    }
    // contornos
    if (opts.outline !== false) {
      const ol = opts.outline || 0.5;
      for (let py = 1; py < H - 1; py++) for (let px = 1; px < W - 1; px++) {
        const i = py * W + px; if (ID[i] < 0) continue;
        const d = D[i];
        let edge = 0;
        if (ID[i - 1] < 0 || ID[i + 1] < 0 || ID[i - W] < 0 || ID[i + W] < 0) edge = ol;
        else {
          const dd = Math.max(Math.abs(D[i - 1] - d), Math.abs(D[i + 1] - d), Math.abs(D[i - W] - d), Math.abs(D[i + W] - d));
          if (dd > 0.12) edge = Math.min(0.35, dd * 0.6) * ol * 1.4;
        }
        if (edge) { const q = i * 4, k = 1 - edge; P[q] *= k; P[q + 1] *= k; P[q + 2] *= k; }
      }
    }
    ctx.putImageData(img, 0, 0);
    return { c: cv, ax, ay, w: W, h: H, S, l: [] };
  }

  // sombra proyectada en el suelo (z = 0) por el sol, como capa aparte
  function shadow(scene, opts = {}) {
    const S = opts.scale || 1;
    const prims = scene.p;
    for (const p of prims) prep(p);
    // región: huella del objeto desplazada en la dirección de la sombra
    let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9, mz = 0;
    for (const p of prims) {
      let cx, cy, cz, ex, ey, ez;
      if (p.t === 5) { const b = p.bb; cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; ex = (b[3] - b[0]) / 2; ey = (b[4] - b[1]) / 2; ez = (b[5] - b[2]) / 2; }
      else if (p.t === 1 || p.t === 2) { [cx, cy, cz] = p.c; const { u, v, w, h } = p; ex = Math.abs(u[0]) * h[0] + Math.abs(v[0]) * h[1] + Math.abs(w[0]) * h[2]; ey = Math.abs(u[1]) * h[0] + Math.abs(v[1]) * h[1] + Math.abs(w[1]) * h[2]; ez = Math.abs(u[2]) * h[0] + Math.abs(v[2]) * h[1] + Math.abs(w[2]) * h[2]; }
      else { cx = (p.a[0] + p.b[0]) / 2; cy = (p.a[1] + p.b[1]) / 2; cz = (p.a[2] + p.b[2]) / 2; ex = Math.abs(p.a[0] - p.b[0]) / 2 + p.r; ey = Math.abs(p.a[1] - p.b[1]) / 2 + p.r; ez = Math.abs(p.a[2] - p.b[2]) / 2 + p.r; }
      mx0 = Math.min(mx0, cx - ex); mx1 = Math.max(mx1, cx + ex); my0 = Math.min(my0, cy - ey); my1 = Math.max(my1, cy + ey); mz = Math.max(mz, cz + ez);
    }
    const kx = -LX / LZ, ky = -LY / LZ;   // desplazamiento en el suelo por unidad de altura
    const gx0 = Math.min(mx0, mx0 + kx * mz) - 0.1, gx1 = Math.max(mx1, mx1 + kx * mz) + 0.1;
    const gy0 = Math.min(my0, my0 + ky * mz) - 0.1, gy1 = Math.max(my1, my1 + ky * mz) + 0.1;
    let sx0 = 1e9, sy0 = 1e9, sx1 = -1e9, sy1 = -1e9;
    for (const [x, y] of [[gx0, gy0], [gx1, gy0], [gx0, gy1], [gx1, gy1]]) { const sx = (x - y) * 32, sy = (x + y) * 16; sx0 = Math.min(sx0, sx); sx1 = Math.max(sx1, sx); sy0 = Math.min(sy0, sy); sy1 = Math.max(sy1, sy); }
    const ax = Math.ceil(-sx0 * S) + 1, ay = Math.ceil(-sy0 * S) + 1;
    const W = Math.ceil((sx1 - sx0) * S) + 3, H = Math.ceil((sy1 - sy0) * S) + 3;
    if (W > 1500 || H > 1500) return null;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), P = img.data;
    // rayo desde el punto del suelo hacia el sol: usamos la misma rutina con dirección fija → invertimos:
    // un punto del suelo está en sombra si el rayo que llega desde el sol (dirección -L) choca antes.
    const save = [RX, RY, RZ];
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const a = (px + 0.5 - ax) / (32 * S), b = (py + 0.5 - ay) / (16 * S);
      const gx = (a + b) / 2, gy = (b - a) / 2;
      if (gx < gx0 || gx > gx1 || gy < gy0 || gy > gy1) continue;
      // punto alto sobre la línea de luz
      const T = mz + 0.5, ox = gx + LX / LZ * T, oy = gy + LY / LZ * T, oz = T;
      let hitAny = false;
      for (const p of prims) {
        if (shadowHit(p, ox, oy, oz)) { hitAny = true; break; }
      }
      if (hitAny) P[(py * W + px) * 4 + 3] = 255;
    }
    void save;
    ctx.putImageData(img, 0, 0);
    return { c: cv, ax, ay, w: W, h: H, S };
  }
  // intersección con dirección -L (sólo booleana)
  const SLX = -LX, SLY = -LY, SLZ = -LZ;
  function shadowHit(p, ox, oy, oz) {
    if (p.t === 5) {
      let tE = -1e9, tX = 1e9;
      for (const q of p.pl) {
        const den = q[0] * SLX + q[1] * SLY + q[2] * SLZ, num = q[3] - (q[0] * ox + q[1] * oy + q[2] * oz);
        if (Math.abs(den) < 1e-12) { if (num < 0) return false; continue; }
        const t = num / den; if (den < 0) tE = Math.max(tE, t); else tX = Math.min(tX, t);
      }
      return tE <= tX && tX > 0;
    }
    if (p.t === 2) {
      const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2], { u, v, w, h } = p;
      const lu = (qx * u[0] + qy * u[1] + qz * u[2]) / h[0], lv = (qx * v[0] + qy * v[1] + qz * v[2]) / h[1], lw = (qx * w[0] + qy * w[1] + qz * w[2]) / h[2];
      const du = (SLX * u[0] + SLY * u[1] + SLZ * u[2]) / h[0], dv = (SLX * v[0] + SLY * v[1] + SLZ * v[2]) / h[1], dw = (SLX * w[0] + SLY * w[1] + SLZ * w[2]) / h[2];
      const a = du * du + dv * dv + dw * dw, b = lu * du + lv * dv + lw * dw, c = lu * lu + lv * lv + lw * lw - 1;
      return b * b - a * c >= 0 && (-b + Math.sqrt(Math.max(0, b * b - a * c))) > 0;
    }
    if (p.t === 1) {
      const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2], { u, v, w, h } = p;
      const o = [qx * u[0] + qy * u[1] + qz * u[2], qx * v[0] + qy * v[1] + qz * v[2], qx * w[0] + qy * w[1] + qz * w[2]];
      const d = [SLX * u[0] + SLY * u[1] + SLZ * u[2], SLX * v[0] + SLY * v[1] + SLZ * v[2], SLX * w[0] + SLY * w[1] + SLZ * w[2]];
      let tn = -1e9, tf = 1e9;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(d[k]) < 1e-9) { if (Math.abs(o[k]) > h[k]) return false; continue; }
        let t1 = (-h[k] - o[k]) / d[k], t2 = (h[k] - o[k]) / d[k]; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
        if (t1 > tn) tn = t1; if (t2 < tf) tf = t2;
      }
      return tn <= tf && tf > 0;
    }
    // cápsulas y cilindros: distancia del segmento a la recta de luz
    const a = p.a, b = p.b;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = a[0] - ox, wy = a[1] - oy, wz = a[2] - oz;
    const A = ux * ux + uy * uy + uz * uz, Bv = ux * SLX + uy * SLY + uz * SLZ, C = 1;
    const Dv = ux * wx + uy * wy + uz * wz, E = SLX * wx + SLY * wy + SLZ * wz;
    const den = A * C - Bv * Bv;
    let s = den > 1e-9 ? (Bv * E - C * Dv) / den : 0; s = Math.max(0, Math.min(1, s));
    const t = Bv * s + E;
    const dx = wx + ux * s - SLX * t, dy = wy + uy * s - SLY * t, dz = wz + uz * s - SLZ * t;
    return Math.hypot(dx, dy, dz) < p.r;
  }

  return { SC, Scene, render, shadow, mat, vn3, fbm3, vn2p, fbm2p, h3, hexc, basis, norm3, cross, LX, LY, LZ };
})();
