// Último Refugio — motor de sprites 3D prerenderizados (v2).
// Cada objeto o personaje se describe con primitivas (cajas, elipsoides,
// cápsulas, cilindros, conos redondeados y poliedros) y se "fotografía" con
// trazado de rayos ortográfico en la proyección isométrica del juego:
// texturas procedurales con relieve, luz en espacio lineal (gamma 2), cielo y
// suelo como luz ambiental, oclusión ambiental en pantalla y contornos suaves.
// No usa el DOM salvo en toCanvas(), así que también funciona en Web Workers.
'use strict';

const R3 = (() => {
  const SC = 2;                       // píxeles de sprite por píxel de mundo (escenario)
  const KZ = 30 / 16;
  const vl = Math.hypot(0.9375, 0.9375, 1);
  const VX = 0.9375 / vl, VY = 0.9375 / vl, VZ = 1 / vl;   // hacia la cámara
  const RX = -VX, RY = -VY, RZ = -VZ;                       // dirección de los rayos
  const ll = Math.hypot(0.6, 0.42, 0.68);
  const LX = 0.6 / ll, LY = 0.42 / ll, LZ = 0.68 / ll;      // sol
  const fl = Math.hypot(-0.55, -0.62, 0.3);
  const FX = -0.55 / fl, FY = -0.62 / fl, FZ = 0.3 / fl;    // luz de relleno (contraluz frío)
  let HX = LX + VX, HY = LY + VY, HZ = LZ + VZ; { const h = Math.hypot(HX, HY, HZ); HX /= h; HY /= h; HZ /= h; }
  const ZT = 14;
  // luces en espacio lineal
  const KEY = [1.3, 1.22, 1.08], SKY = [0.40, 0.45, 0.55], GND = [0.26, 0.23, 0.19], FILL = [0.14, 0.16, 0.21];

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
  function mat(k, col, ex) {
    const key = k + col + (ex ? JSON.stringify(ex) : '');
    let m = MCACHE.get(key);
    if (m) return m;
    m = Object.assign({ k, c: hexc(col || '#888888'), s: 0, sh: 16, a: 1 }, ex || {});
    for (const f of ['c2', 'c3', 'sk']) if (ex && typeof ex[f] === 'string') m[f] = hexc(ex[f]);
    MCACHE.set(key, m);
    return m;
  }

  // ------------------------------------------------------------ escena
  function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function basis(w, ref) {
    w = norm3(w);
    let t = ref ? ref : (Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
    let u = cross(t, w); if (Math.hypot(u[0], u[1], u[2]) < 1e-6) { t = [1, 0, 0]; u = cross(t, w); }
    u = norm3(u);
    const v = cross(w, u);
    return [u, v, w];
  }
  class Scene {
    constructor() { this.p = []; }
    _add(p) { this.p.push(p); return p; }
    box(x0, y0, z0, x1, y1, z1, m, bev = 0.02) {
      return this._add({ t: 1, c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], h: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], m, bev });
    }
    obox(c, u, v, w, hu, hv, hw, m, bev = 0.015) { return this._add({ t: 1, c, u: norm3(u), v: norm3(v), w: norm3(w), h: [hu, hv, hw], m, bev }); }
    ell(cx, cy, cz, rx, ry, rz, m, clip) { return this._add({ t: 2, c: [cx, cy, cz], u: [1, 0, 0], v: [0, 1, 0], w: [0, 0, 1], h: [rx, ry, rz], m, clip }); }
    oell(c, u, v, w, ru, rv, rw, m, clip) { return this._add({ t: 2, c, u: norm3(u), v: norm3(v), w: norm3(w), h: [ru, rv, rw], m, clip }); }
    cap(a, b, r, m) { return this._add({ t: 3, a, b, r, m }); }
    cyl(a, b, r, m) { return this._add({ t: 4, a, b, r, m }); }
    poly(planes, bb, m) { return this._add({ t: 5, pl: planes.map((q) => { const l = Math.hypot(q[0], q[1], q[2]); return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }), bb, m }); }
    // cono redondeado (extremidades): radio ra en a, rb en b; ref = vector de referencia para las texturas
    rc(a, b, ra, rb, m, ref) { return this._add({ t: 6, a, b, ra, rb, m, ref }); }
    // caja redondeada (y opcionalmente estrechada hacia +w): torsos, caderas, manos, calzado
    // c centro; u, v, w ejes; hu, hv, hw semiejes; r radio del redondeo; tu, tv estrechamiento (tamaño en +w = h * (1 + t))
    rbox(c, u, v, w, hu, hv, hw, r, m, tu = 0, tv = 0) {
      u = norm3(u); w = norm3(w); v = norm3(cross(w, u));
      u = norm3(cross(v, w));
      return this._add({ t: 7, c, u, v, w, h: [hu, hv, hw], r: Math.min(r, hu, hv, hw), tu, tv, m });
    }
    seg(a, b, r1, r2, m) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]) || 0.001;
      const [u, v, w] = basis(d);
      return this.oell([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, v, w, r1, r2, len / 2 + Math.min(r1, r2) * 0.35, m);
    }
  }

  // ------------------------------------------------------------ preparación
  function prep(p) {
    let ex, ey, ez, cx, cy, cz;
    if (p.t === 5) {
      const b = p.bb; cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; ex = (b[3] - b[0]) / 2; ey = (b[4] - b[1]) / 2; ez = (b[5] - b[2]) / 2;
      p.dn = p.pl.map((q) => q[0] * RX + q[1] * RY + q[2] * RZ);
    } else if (p.t === 7) {
      const u = p.u, v = p.v, w = p.w, [a0, b0, c] = p.h;
      const a = a0 * (1 + Math.abs(p.tu)), b = b0 * (1 + Math.abs(p.tv));
      p.e = [a, b, c];
      ex = Math.abs(u[0]) * a + Math.abs(v[0]) * b + Math.abs(w[0]) * c;
      ey = Math.abs(u[1]) * a + Math.abs(v[1]) * b + Math.abs(w[1]) * c;
      ez = Math.abs(u[2]) * a + Math.abs(v[2]) * b + Math.abs(w[2]) * c;
      [cx, cy, cz] = p.c;
      p.du = RX * u[0] + RY * u[1] + RZ * u[2];
      p.dv = RX * v[0] + RY * v[1] + RZ * v[2];
      p.dw = RX * w[0] + RY * w[1] + RZ * w[2];
      p.k = 0.85 / (1 + Math.abs(a0 * p.tu / c) + Math.abs(b0 * p.tv / c));
    } else if (p.t === 1 || p.t === 2) {
      const u = p.u, v = p.v, w = p.w, [a, b, c] = p.h;
      ex = Math.abs(u[0]) * a + Math.abs(v[0]) * b + Math.abs(w[0]) * c;
      ey = Math.abs(u[1]) * a + Math.abs(v[1]) * b + Math.abs(w[1]) * c;
      ez = Math.abs(u[2]) * a + Math.abs(v[2]) * b + Math.abs(w[2]) * c;
      [cx, cy, cz] = p.c;
      p.du = RX * u[0] + RY * u[1] + RZ * u[2];
      p.dv = RX * v[0] + RY * v[1] + RZ * v[2];
      p.dw = RX * w[0] + RY * w[1] + RZ * w[2];
      if (p.t === 2) { p.eu = p.du / a; p.ev = p.dv / b; p.ew = p.dw / c; p.qa = p.eu * p.eu + p.ev * p.ev + p.ew * p.ew; }
    } else {
      const a = p.a, b = p.b, r = p.t === 6 ? Math.max(p.ra, p.rb) : p.r;
      if (p.t === 6) {
        ex = Math.max(Math.abs(a[0] - b[0]) / 2 + r, 0); ey = Math.abs(a[1] - b[1]) / 2 + r; ez = Math.abs(a[2] - b[2]) / 2 + r;
        // caja exacta: unión de las dos esferas
        const x0 = Math.min(a[0] - p.ra, b[0] - p.rb), x1 = Math.max(a[0] + p.ra, b[0] + p.rb);
        const y0 = Math.min(a[1] - p.ra, b[1] - p.rb), y1 = Math.max(a[1] + p.ra, b[1] + p.rb);
        const z0 = Math.min(a[2] - p.ra, b[2] - p.rb), z1 = Math.max(a[2] + p.ra, b[2] + p.rb);
        cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; cz = (z0 + z1) / 2; ex = (x1 - x0) / 2; ey = (y1 - y0) / 2; ez = (z1 - z0) / 2;
      } else {
        cx = (a[0] + b[0]) / 2; cy = (a[1] + b[1]) / 2; cz = (a[2] + b[2]) / 2;
        ex = Math.abs(a[0] - b[0]) / 2 + r; ey = Math.abs(a[1] - b[1]) / 2 + r; ez = Math.abs(a[2] - b[2]) / 2 + r;
      }
      p.ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      p.baba = p.ba[0] * p.ba[0] + p.ba[1] * p.ba[1] + p.ba[2] * p.ba[2] || 1e-8;
      p.bard = p.ba[0] * RX + p.ba[1] * RY + p.ba[2] * RZ;
      const [e1, e2] = basis(p.ba, p.ref);
      p.e1 = e1; p.e2 = e2; p.len = Math.sqrt(p.baba);
      if (p.t === 6) { p.rr = p.ra - p.rb; p.m0 = p.baba; p.d2 = p.m0 - p.rr * p.rr; }
    }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      const x = cx + (i & 1 ? ex : -ex), y = cy + (i & 2 ? ey : -ey), z = cz + (i & 4 ? ez : -ez);
      const sx = (x - y) * 32, sy = (x + y) * 16 - z * 30;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    p.sb = [x0, y0, x1, y1];
  }

  // ------------------------------------------------------------ intersecciones
  let HS = 0, HNX = 0, HNY = 0, HNZ = 0;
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
      const nl = Math.hypot(nx, ny, nz) || 1, sg = k ? -1 : 1;
      HS = t; HNX = sg * nx / nl; HNY = sg * ny / nl; HNZ = sg * nz / nl;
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
    const bv = p.bev;
    if (bv > 0) {
      const e0 = h[0] - Math.abs(l0), e1 = h[1] - Math.abs(l1), e2 = h[2] - Math.abs(l2);
      if (ax !== 0 && e0 < bv) n0 += Math.sign(l0) * (1 - e0 / bv) * 0.9;
      if (ax !== 1 && e1 < bv) n1 += Math.sign(l1) * (1 - e1 / bv) * 0.9;
      if (ax !== 2 && e2 < bv) n2 += Math.sign(l2) * (1 - e2 / bv) * 0.9;
    }
    const nx = n0 * u[0] + n1 * v[0] + n2 * w[0], ny = n0 * u[1] + n1 * v[1] + n2 * w[1], nz = n0 * u[2] + n1 * v[2] + n2 * w[2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    HS = tn; HNX = nx / nl; HNY = ny / nl; HNZ = nz / nl;
    return true;
  }
  function sphereHit(cx, cy, cz, r, ox, oy, oz) {
    const qx = ox - cx, qy = oy - cy, qz = oz - cz;
    const B = RX * qx + RY * qy + RZ * qz, C = qx * qx + qy * qy + qz * qz - r * r, h = B * B - C;
    if (h < 0) return -1;
    return -B - Math.sqrt(h);
  }
  function hitCap(p, ox, oy, oz) {
    const a = p.a, ba = p.ba, baba = p.baba, bard = p.bard, r = p.r;
    const oax = ox - a[0], oay = oy - a[1], oaz = oz - a[2];
    const baoa = ba[0] * oax + ba[1] * oay + ba[2] * oaz;
    const rdoa = RX * oax + RY * oay + RZ * oaz;
    const oaoa = oax * oax + oay * oay + oaz * oaz;
    const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
    let t = -1;
    const h = B * B - A * C;
    if (h >= 0 && A > 1e-12) {
      t = (-B - Math.sqrt(h)) / A;
      const y = baoa + t * bard;
      if (!(y > 0 && y < baba)) {
        const e = y >= baba ? p.b : a;
        t = sphereHit(e[0], e[1], e[2], r, ox, oy, oz);
      }
    } else {
      const t1 = sphereHit(a[0], a[1], a[2], r, ox, oy, oz), t2 = sphereHit(p.b[0], p.b[1], p.b[2], r, ox, oy, oz);
      t = t1 < 0 ? t2 : t2 < 0 ? t1 : Math.min(t1, t2);
    }
    if (!(t > 0)) return false;
    const px = ox + RX * t, py = oy + RY * t, pz = oz + RZ * t;
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    let hh = (pax * ba[0] + pay * ba[1] + paz * ba[2]) / baba; hh = hh < 0 ? 0 : hh > 1 ? 1 : hh;
    HS = t; HNX = (pax - ba[0] * hh) / r; HNY = (pay - ba[1] * hh) / r; HNZ = (paz - ba[2] * hh) / r;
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
      HS = t; HNX = (ocx + t * RX - ba[0] * y / baba) / r; HNY = (ocy + t * RY - ba[1] * y / baba) / r; HNZ = (ocz + t * RZ - ba[2] * y / baba) / r;
      return true;
    }
    if (Math.abs(bard) < 1e-9) return false;
    t = ((y < 0 ? 0 : baba) - baoc) / bard;
    if (t > 0 && Math.abs(k1 + k2 * t) < h) {
      const s = (y < 0 ? -1 : 1) / Math.sqrt(baba);
      HS = t; HNX = ba[0] * s; HNY = ba[1] * s; HNZ = ba[2] * s;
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
    HS = tE; HNX = q[0]; HNY = q[1]; HNZ = q[2];
    return true;
  }
  // cono redondeado (Íñigo Quílez)
  function hitRC(p, ox, oy, oz) {
    const a = p.a, b = p.b, ba = p.ba, ra = p.ra, rb = p.rb, rr = p.rr, m0 = p.m0, m2 = p.bard, d2 = p.d2;
    const oax = ox - a[0], oay = oy - a[1], oaz = oz - a[2];
    const m1 = ba[0] * oax + ba[1] * oay + ba[2] * oaz, m3 = RX * oax + RY * oay + RZ * oaz, m5 = oax * oax + oay * oay + oaz * oaz;
    const k2 = d2 - m2 * m2, k1 = d2 * m3 - m1 * m2 + m2 * rr * ra, k0 = d2 * m5 - m1 * m1 + m1 * rr * ra * 2 - m0 * ra * ra;
    const h = k1 * k1 - k0 * k2;
    if (h < 0) return false;
    let t = (-Math.sqrt(h) - k1) / k2;
    const y = m1 - ra * rr + t * m2;
    if (y > 0 && y < d2 && t > 0) {
      const nx = d2 * (oax + t * RX) - ba[0] * y, ny = d2 * (oay + t * RY) - ba[1] * y, nz = d2 * (oaz + t * RZ) - ba[2] * y;
      const nl = Math.hypot(nx, ny, nz) || 1;
      HS = t; HNX = nx / nl; HNY = ny / nl; HNZ = nz / nl;
      return true;
    }
    const t1 = sphereHit(a[0], a[1], a[2], ra, ox, oy, oz), t2 = sphereHit(b[0], b[1], b[2], rb, ox, oy, oz);
    let best = -1, e = a, r = ra;
    if (t1 > 0) best = t1;
    if (t2 > 0 && (best < 0 || t2 < best)) { best = t2; e = b; r = rb; }
    if (best < 0) return false;
    HS = best;
    HNX = (ox + RX * best - e[0]) / r; HNY = (oy + RY * best - e[1]) / r; HNZ = (oz + RZ * best - e[2]) / r;
    return true;
  }
  // caja redondeada y estrechada: distancia con signo y avance por esferas
  function sdRB(p, a, b, c) {
    const s = c / p.h[2], r = p.r;
    const qu = Math.abs(a) - p.h[0] * (1 + p.tu * s) + r, qv = Math.abs(b) - p.h[1] * (1 + p.tv * s) + r, qw = Math.abs(c) - p.h[2] + r;
    const mu = qu > 0 ? qu : 0, mb = qv > 0 ? qv : 0, mw = qw > 0 ? qw : 0;
    const mx = qu > qv ? (qu > qw ? qu : qw) : (qv > qw ? qv : qw);
    return Math.sqrt(mu * mu + mb * mb + mw * mw) + (mx < 0 ? mx : 0) - r;
  }
  function hitRBox(p, ox, oy, oz) {
    const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2];
    const u = p.u, v = p.v, w = p.w, e = p.e;
    const o0 = qx * u[0] + qy * u[1] + qz * u[2], o1 = qx * v[0] + qy * v[1] + qz * v[2], o2 = qx * w[0] + qy * w[1] + qz * w[2];
    const d0 = p.du, d1 = p.dv, d2 = p.dw;
    let tn = -1e9, tf = 1e9;
    if (Math.abs(d0) < 1e-9) { if (Math.abs(o0) > e[0]) return false; } else { let t1 = (-e[0] - o0) / d0, t2 = (e[0] - o0) / d0; if (t1 > t2) { const k = t1; t1 = t2; t2 = k; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; }
    if (Math.abs(d1) < 1e-9) { if (Math.abs(o1) > e[1]) return false; } else { let t1 = (-e[1] - o1) / d1, t2 = (e[1] - o1) / d1; if (t1 > t2) { const k = t1; t1 = t2; t2 = k; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; }
    if (Math.abs(d2) < 1e-9) { if (Math.abs(o2) > e[2]) return false; } else { let t1 = (-e[2] - o2) / d2, t2 = (e[2] - o2) / d2; if (t1 > t2) { const k = t1; t1 = t2; t2 = k; } if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; }
    if (tn > tf || tf < 0) return false;
    let t = tn > 0 ? tn : 0;
    const k = p.k;
    for (let i = 0; i < 72; i++) {
      const a = o0 + d0 * t, b = o1 + d1 * t, c = o2 + d2 * t;
      const d = sdRB(p, a, b, c);
      if (d < 0.0005) {
        const h = 0.0012;
        const gx = sdRB(p, a + h, b, c) - sdRB(p, a - h, b, c), gy = sdRB(p, a, b + h, c) - sdRB(p, a, b - h, c), gz = sdRB(p, a, b, c + h) - sdRB(p, a, b, c - h);
        const nx = gx * u[0] + gy * v[0] + gz * w[0], ny = gx * u[1] + gy * v[1] + gz * w[1], nz = gx * u[2] + gy * v[2] + gz * w[2];
        const nl = Math.hypot(nx, ny, nz) || 1;
        HS = t; HNX = nx / nl; HNY = ny / nl; HNZ = nz / nl;
        return true;
      }
      t += d * k;
      if (t > tf) return false;
    }
    return false;
  }
  const HIT = [null, hitBox, hitEll, hitCap, hitCyl, hitPoly, hitRC, hitRBox];

  // coordenadas locales de un punto del mundo para la primitiva (texturas estables al animar)
  const LOC = [0, 0, 0];
  function toLocal(p, x, y, z) {
    switch (p.t) {
      case 1: { const qx = x - p.c[0], qy = y - p.c[1], qz = z - p.c[2]; LOC[0] = qx * p.u[0] + qy * p.u[1] + qz * p.u[2]; LOC[1] = qx * p.v[0] + qy * p.v[1] + qz * p.v[2]; LOC[2] = qx * p.w[0] + qy * p.w[1] + qz * p.w[2]; break; }
      case 2: { const qx = x - p.c[0], qy = y - p.c[1], qz = z - p.c[2]; LOC[0] = (qx * p.u[0] + qy * p.u[1] + qz * p.u[2]) / p.h[0]; LOC[1] = (qx * p.v[0] + qy * p.v[1] + qz * p.v[2]) / p.h[1]; LOC[2] = (qx * p.w[0] + qy * p.w[1] + qz * p.w[2]) / p.h[2]; break; }
      case 7: { const qx = x - p.c[0], qy = y - p.c[1], qz = z - p.c[2]; LOC[0] = (qx * p.u[0] + qy * p.u[1] + qz * p.u[2]) * 8; LOC[1] = (qx * p.v[0] + qy * p.v[1] + qz * p.v[2]) * 8; LOC[2] = (qx * p.w[0] + qy * p.w[1] + qz * p.w[2]) * 8; break; }
      case 3: case 4: case 6: {
        const qx = x - p.a[0], qy = y - p.a[1], qz = z - p.a[2];
        const hh = (qx * p.ba[0] + qy * p.ba[1] + qz * p.ba[2]) / p.baba;
        const rx = qx - p.ba[0] * hh, ry = qy - p.ba[1] * hh, rz = qz - p.ba[2] * hh;
        LOC[0] = hh; LOC[1] = Math.atan2(rx * p.e2[0] + ry * p.e2[1] + rz * p.e2[2], rx * p.e1[0] + ry * p.e1[1] + rz * p.e1[2]); LOC[2] = Math.hypot(rx, ry, rz);
        break;
      }
      default: LOC[0] = x; LOC[1] = y; LOC[2] = z;
    }
    return LOC;
  }

  // ------------------------------------------------------------ relieve (bump)
  let CP = null, CWX = 0, CWY = 0, CWZ = 0, CNX = 0, CNY = 0, CNZ = 1;
  let BNX = 0, BNY = 0, BNZ = 0;
  function tang() {
    // dos tangentes a la normal actual
    let tx = -CNY, ty = CNX, tz = 0;
    if (Math.abs(CNZ) > 0.9) { tx = 1; ty = 0; tz = -CNX; }
    let l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    const sx = CNY * tz - CNZ * ty, sy = CNZ * tx - CNX * tz, sz = CNX * ty - CNY * tx;
    return [tx, ty, tz, sx, sy, sz];
  }
  // fn(l0, l1, l2, m) en coordenadas locales de la primitiva actual
  function bumpL(fn, m, amp, eps = 0.006) {
    const T = tang();
    const L0 = toLocal(CP, CWX, CWY, CWZ); const a0 = L0[0], a1 = L0[1], a2 = L0[2];
    const f0 = fn(a0, a1, a2, m);
    const L1 = toLocal(CP, CWX + T[0] * eps, CWY + T[1] * eps, CWZ + T[2] * eps); const f1 = fn(L1[0], L1[1], L1[2], m);
    const L2 = toLocal(CP, CWX + T[3] * eps, CWY + T[4] * eps, CWZ + T[5] * eps); const f2 = fn(L2[0], L2[1], L2[2], m);
    const g1 = (f1 - f0) / eps, g2 = (f2 - f0) / eps;
    BNX -= amp * (g1 * T[0] + g2 * T[3]); BNY -= amp * (g1 * T[1] + g2 * T[4]); BNZ -= amp * (g1 * T[2] + g2 * T[5]);
    toLocal(CP, CWX, CWY, CWZ);
    return f0;
  }
  // fn(x, y, z, m) en coordenadas del mundo (objetos estáticos)
  function bumpW(fn, m, amp, eps = 0.006) {
    const T = tang();
    const f0 = fn(CWX, CWY, CWZ, m);
    const f1 = fn(CWX + T[0] * eps, CWY + T[1] * eps, CWZ + T[2] * eps, m);
    const f2 = fn(CWX + T[3] * eps, CWY + T[4] * eps, CWZ + T[5] * eps, m);
    const g1 = (f1 - f0) / eps, g2 = (f2 - f0) / eps;
    BNX -= amp * (g1 * T[0] + g2 * T[3]); BNY -= amp * (g1 * T[1] + g2 * T[4]); BNZ -= amp * (g1 * T[2] + g2 * T[5]);
    return f0;
  }
  // campos de altura usados por varios materiales
  const HF = {
    fine: (x, y, z) => vn3(x * 90, y * 90, z * 90) * 0.004,
    weave: (x, y, z) => (vn3(x * 160, y * 160, z * 160) * 0.5 + vn3(x * 18, y * 18, z * 18) * 1.5) * 0.004,
    folds: (a, b, c) => vn3(a * 4.5 + 7, b * 4.5, c * 4.5) * 0.02 + vn3(a * 14, b * 14, c * 14) * 0.004,
    foldsRC: (h, th, r, m) => vn3(h * (m._len || 1) * 9 + 3, Math.cos(th) * 2.2, Math.sin(th) * 2.2) * 0.012 + vn3(h * 40, th * 3, 1) * 0.002,
    bark: (x, y, z) => vn3(x * 30, y * 30, z * 4) * 0.02,
    rock: (x, y, z) => fbm3(x * 8, y * 8, z * 8) * 0.05,
    leaves: (x, y, z) => vn3(x * 22, y * 22, z * 22) * 0.045,
    hair: (h, th, r) => vn3(h * 3, th * 9, r * 9) * 0.01,
    brick(x, y, z, m) {
      const nyx = m._ny ? x : y;
      const row = Math.floor(z / 0.085), off = (row & 1) * 0.125, fv = z / 0.085 - row, fu = (nyx + off) / 0.25 - Math.floor((nyx + off) / 0.25);
      const mort = fv < 0.13 || fu < 0.055 ? -0.006 : 0;
      return mort + vn3(x * 40, y * 40, z * 40) * 0.0025;
    },
  };

  // ------------------------------------------------------------ sombreado de materiales
  const OC = [0, 0, 0, 1, 0, 16, 0];   // r g b a spec shin envoltura (albedo sRGB)
  // luz envolvente (dispersión bajo la superficie): piel y telas no pasan a la sombra de golpe
  const WRAP = { skin: 0.45, jaw: 0.45, cloth: 0.3, fabric: 0.25, hair: 0.3, leaves: 0.35, leather: 0.15 };
  const BLOOD = [0.36, 0.02, 0.02];
  // sangre: manchas grandes de borde irregular, mezcla de sangre seca (parda) y fresca, con salpicaduras alrededor
  function addBlood(m, l0, l1, l2, r, g, b, bias) {
    const big = vn3(l0 * 1.5 + m.seed * 3, l1 * 1.5 + 5, l2 * 1.1 + m.seed);
    const edge = vn3(l0 * 7 + 11, l1 * 7, l2 * 5);
    const th = 1 - m.bl;
    let bl = big * 0.78 + edge * 0.22 + (bias || 0);
    // gotas sueltas cerca de las manchas
    if (bl < th && bl > th - 0.12 && vn3(l0 * 26 + 3, l1 * 26, l2 * 26) > 0.82) bl = th + 0.05;
    if (bl <= th) return null;
    const k = Math.min(1, (bl - th) * 7);
    const dry = vn3(l0 * 2.4 + 7, l1 * 2.4, l2 * 2.4), dk = 0.72 + 0.28 * vn3(l0 * 16, l1 * 16, l2 * 16);
    const br = (0.36 - 0.1 * dry) * dk, bg = (0.03 + 0.05 * dry) * dk, bb = (0.025 + 0.025 * dry) * dk;
    return [r + (br - r) * k, g + (bg - g) * k, b + (bb - b) * k, k * (1 - 0.6 * dry)];
  }
  function shadeMat(m, wx, wy, wz, nx, ny, nz, p) {
    const c = m.c;
    let r = c[0], g = c[1], b = c[2], a = m.a, sp = m.s, sh = m.sh, f = 1;
    switch (m.k) {
      case 'paint': f = 0.95 + 0.08 * vn3(wx * 14, wy * 14, wz * 14); bumpW(HF.fine, m, 0.5); sp = sp || 0.08; sh = 20; break;
      case 'flat': break;
      case 'wood': {
        const ax = m.ax || 'x';
        const along = ax === 'x' ? wx : ax === 'y' ? wy : wz;
        const ac = ax === 'x' ? wy + wz * 0.7 : ax === 'y' ? wx + wz * 0.7 : wx + wy;
        const grain = Math.sin((ac * 70 + vn3(along * 3, ac * 6, 0) * 9)) * 0.5 + 0.5;
        f = 0.8 + 0.18 * grain + 0.1 * (vn3(along * 2, ac * 20, 3) - 0.5);
        if (m.pw) { const q = (ac / m.pw) % 1; if (q < 0.06 || q > 0.97) f *= 0.62; }
        bumpW(HF.fine, m, 0.6);
        sp = 0.1; sh = 14;
        break;
      }
      case 'fabric': f = 0.88 + 0.08 * vn3(wx * 60, wy * 60, wz * 60) + 0.08 * (vn3(wx * 5, wy * 5, wz * 5) - 0.5); bumpW(HF.weave, m, 1); break;
      case 'leather': f = 0.86 + 0.16 * vn3(wx * 30, wy * 30, wz * 30); bumpW(HF.fine, m, 1.4); sp = 0.3; sh = 22; break;
      case 'metal': {
        f = 0.9 + 0.1 * vn3(wx * 3, wy * 3, wz * 40); sp = m.s || 0.6; sh = m.sh || 30;
        if (m.rust) { const ru = fbm3(wx * 6, wy * 6, wz * 6); if (ru > 1 - m.rust) { r = 0.42; g = 0.24; b = 0.13; sp = 0.05; f = 0.8 + 0.3 * vn3(wx * 40, wy * 40, wz * 40); } }
        // polvo en las superficies de arriba y barro cerca del suelo (coches abandonados)
        if (m.dust && nz > 0.35) { const k = m.dust * Math.min(1, (nz - 0.35) * 2) * (0.55 + 0.45 * fbm3(wx * 5, wy * 5, wz * 5)); r += (0.62 - r) * k; g += (0.58 - g) * k; b += (0.5 - b) * k; sp *= 1 - k; }
        if (m.grime) { const k = Math.max(0, 0.55 - wz) * 1.8 * (0.6 + 0.4 * vn3(wx * 9, wy * 9, wz * 9)); f *= 1 - m.grime * k; sp *= 1 - Math.min(0.8, k); }
        break;
      }
      case 'glass': {
        const ref = 0.1 + 0.3 * Math.max(0, Math.min(1, wz - 0.9)) * 0.4 + 0.22 * vn3(wx * 2, wy * 2, wz * 2);
        r = r * 0.55 + ref; g = g * 0.55 + ref; b = b * 0.6 + ref * 1.1; a = m.a !== 1 ? m.a : 0.5; sp = 1.4; sh = 70;
        break;
      }
      case 'rubber': f = 0.9 + 0.1 * vn3(wx * 20, wy * 20, wz * 20); sp = 0.1; sh = 10; break;
      case 'plastic': f = 0.97 + 0.04 * vn3(wx * 9, wy * 9, wz * 9); sp = 0.35; sh = 32; break;
      case 'porcelain': f = 0.97 + 0.03 * vn3(wx * 10, wy * 10, wz * 10); sp = 0.7; sh = 50; break;
      case 'stone': f = 0.8 + 0.25 * vn3(wx * 50, wy * 50, wz * 50); sp = 0.4; sh = 34; break;
      case 'cardboard': f = 0.86 + 0.14 * vn3(wx * 20, wy * 20, wz * 20); bumpW(HF.fine, m, 0.6); break;
      case 'brick': {
        if (nz > 0.7) { f = 0.85 + 0.15 * vn3(wx * 20, wy * 20, 0); r = 0.5; g = 0.48; b = 0.45; break; }
        const isY = Math.abs(ny) > Math.abs(nx), u = isY ? wx : wy, v = wz;
        const row = Math.floor(v / 0.085), off = (row & 1) * 0.125;
        const col = Math.floor((u + off) / 0.25);
        const fv = v / 0.085 - row, fu = (u + off) / 0.25 - col;
        if (fv < 0.13 || fu < 0.055) { r = 0.56; g = 0.54; b = 0.5; f = 0.82 + 0.15 * vn3(u * 50, v * 50, 1); }
        else {
          const hb = h3(row, col, 7);
          f = 0.78 + 0.3 * hb + 0.12 * (vn3(u * 30, v * 30, 2) - 0.5);
          r = c[0] * (0.9 + 0.18 * h3(row, col, 9)); g = c[1] * (0.95 + 0.1 * h3(row, col, 3)); b = c[2] * (0.9 + 0.2 * h3(row, col, 11));
        }
        m._ny = isY; bumpW(HF.brick, m, 1.2);
        // suciedad cerca del suelo y churretes
        f *= 0.78 + 0.22 * Math.min(1, wz / 0.6) * (0.85 + 0.15 * vn3(u * 3, 0, 9));
        f *= 1 - 0.08 * Math.max(0, vn3(u * 9, wz * 0.6, 4) - 0.6);
        break;
      }
      case 'siding': {
        if (nz > 0.7) { r = 0.46; g = 0.44; b = 0.41; f = 0.9; break; }
        const q = (wz / 0.16) % 1;
        f = q < 0.1 ? 0.6 : 0.84 + q * 0.18;
        f *= 0.95 + 0.07 * vn3(wx * 6 + wy * 6, wz * 40, 4);
        if (wz < 0.06) { r *= 0.55; g *= 0.55; b *= 0.55; }
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        f *= 0.8 + 0.2 * Math.min(1, wz / 0.5) * (0.8 + 0.2 * vn3(u * 4, 0, 2));
        f *= 1 - 0.1 * Math.max(0, vn3(u * 7, wz * 0.5, 8) - 0.55) * 2;
        break;
      }
      case 'plaster': {
        if (nz > 0.7) { r = 0.5; g = 0.48; b = 0.45; f = 0.9; break; }
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        f = 0.95 + 0.05 * fbm3(wx * 3, wy * 3, wz * 3);
        if (m.wp === 1) { if ((u * 10) % 1 < 0.5) f *= 0.93; }
        else if (m.wp === 2) { const q1 = (u * 8) % 1, q2 = (wz * 8) % 1; if (Math.hypot(q1 - 0.5, q2 - 0.5) < 0.16) f *= 0.87; }
        else if (m.wp === 3) { if (Math.abs(((u * 6 + wz * 6) % 1) - 0.5) < 0.08 || Math.abs(((u * 6 - wz * 6) % 1 + 1) % 1 - 0.5) < 0.08) f *= 0.91; }
        if (wz < 0.1) { r = 0.4; g = 0.28; b = 0.18; f = 0.95; sp = 0.12; }
        else if (wz < 0.115) f *= 0.7;
        else if (m.int && wz > 2.3) { r = 0.93; g = 0.92; b = 0.89; f = 0.95 - (wz > 2.36 ? 0.1 : 0); }
        if (!m.int) f *= 0.82 + 0.18 * Math.min(1, wz / 0.6) * (0.85 + 0.15 * vn3(u * 3, 0, 3));
        bumpW(HF.fine, m, 0.25);
        break;
      }
      case 'concrete': {
        f = 0.85 + 0.17 * fbm3(wx * 4, wy * 4, wz * 4) + 0.05 * (vn3(wx * 40, wy * 40, wz * 40) - 0.5);
        if (m.blocks && nz < 0.7) { const u = Math.abs(ny) > Math.abs(nx) ? wx : wy; const row = Math.floor(wz / 0.2); const q1 = (wz / 0.2) % 1, q2 = ((u + (row & 1) * 0.2) / 0.4) % 1; if (q1 < 0.05 || q2 < 0.03) f *= 0.7; }
        if (nz < 0.7) f *= 0.82 + 0.18 * Math.min(1, wz / 0.5);
        bumpW(HF.fine, m, 0.7);
        break;
      }
      case 'corrugated': {
        const isY = Math.abs(ny) > Math.abs(nx), u = isY ? wx : wy;
        f = 0.84 + 0.16 * vn3(u * 4, wz * 4, 5);
        if (nz < 0.7) {
          const s = Math.cos(u * 62) * 0.5;
          if (isY) BNX += s; else BNY += s;
          if (m.rust !== 0 && fbm3(u * 3, wz * 3, 7) > 0.66) { r = 0.45; g = 0.3; b = 0.2; }
          f *= 0.8 + 0.2 * Math.min(1, wz / 0.5);
        }
        sp = 0.4; sh = 22;
        break;
      }
      case 'logwall': { const q = (wz / 0.2) % 1; f = 0.6 + 0.45 * Math.sin(q * Math.PI) + 0.1 * (vn3(wx * 8 + wy * 8, wz * 30, 6) - 0.5); break; }
      case 'leaves': {
        // hojas pequeñas: ruido fino con huecos oscuros y algunas hojas a contraluz
        const n1 = vn3(wx * 30, wy * 30, wz * 30), n2 = vn3(wx * 7, wy * 7, wz * 7), n3 = vn3(wx * 70, wy * 70, wz * 70);
        f = 0.62 + 0.42 * n1 * (0.65 + 0.5 * n2) + 0.12 * (n3 - 0.5);
        if (n1 > 0.8) { r = r * 1.16 + 0.025; g = g * 1.14 + 0.04; b *= 1.04; }
        if (n1 < 0.22) f *= 0.7;
        if (m.depth && p.t === 2) { const L = toLocal(p, wx, wy, wz); f *= 0.75 + 0.25 * Math.min(1, Math.hypot(L[0], L[1], L[2])); }
        bumpW(HF.leaves, m, 1.4);
        sp = 0.12; sh = 18;
        break;
      }
      case 'bark': f = 0.62 + 0.45 * vn3(wx * 26, wy * 26, wz * 5); bumpW(HF.bark, m, 1.2); break;
      case 'rock': f = 0.7 + 0.42 * fbm3(wx * 7, wy * 7, wz * 7); bumpW(HF.rock, m, 1); break;
      case 'hay': f = 0.72 + 0.36 * vn3(wx * 40, wy * 8, wz * 40); bumpW(HF.fine, m, 1); break;
      case 'soil': f = 0.68 + 0.36 * fbm3(wx * 18, wy * 18, wz * 18); bumpW(HF.fine, m, 1.5); break;
      case 'skin': {
        const L = toLocal(p, wx, wy, wz);
        f = 0.95 + 0.07 * vn3(L[0] * 9 + 3, L[1] * 3, L[2] * 9);
        if (m.zomb) {
          const v = vn3(L[0] * 7 + m.seed, L[1] * 2.5, L[2] * 7);
          if (v > 0.7) { r *= 0.8; g *= 0.85; b *= 0.9; }
          const vein = Math.abs(vn3(L[0] * 14 + 9, L[1] * 4, L[2] * 14) - 0.5);
          if (vein < 0.025) { r *= 0.78; g *= 0.8; b *= 0.95; }
          // heridas abiertas
          const w = vn3(L[0] * 5 + m.seed * 2, L[1] * 1.6 + 2, L[2] * 5);
          if (w > 0.8 - (m.wounds || 0)) { const k = Math.min(1, (w - 0.8 + (m.wounds || 0)) * 8); r += (0.5 - r) * k; g += (0.08 - g) * k; b += (0.07 - b) * k; sp = 0.5 * k; sh = 30; }
        }
        sp = sp || 0.12; sh = sh || 12;
        if (m.bl) { const o = addBlood(m, L[0], L[1], L[2], r, g, b); if (o) { [r, g, b] = o; sp = Math.max(sp, 0.45 * o[3]); sh = 35; } }
        break;
      }
      case 'cloth': {
        const L = toLocal(p, wx, wy, wz);
        const l0 = L[0], l1 = L[1], l2 = L[2];
        const isRC = p.t === 6 || p.t === 3;
        // coordenadas de "tela": a lo largo y alrededor
        const ua = isRC ? l0 * p.len * 8 : l0 * 1.4, ub = isRC ? Math.cos(l1) * 0.6 : l1 * 1.4, uc = isRC ? Math.sin(l1) * 0.6 : l2 * 1.4;
        f = 0.9 + 0.07 * vn3(ua * 40, ub * 40, uc * 40) + 0.08 * (vn3(ua * 3 + 9, ub * 3, uc * 3) - 0.5);
        switch (m.pat || 0) {
          case 1: { // vaquero: sarga diagonal y desgaste
            const tw = Math.sin((ua * 70 + (isRC ? l1 * 6 : ub * 60)) * 1.0);
            f *= 0.92 + 0.08 * tw;
            f *= 0.95 + 0.12 * Math.max(0, vn3(ua * 2.5, ub * 2.5, uc * 2.5) - 0.55);
            break;
          }
          case 2: { // cuadros
            const gx = (ua * 4) % 1, gy = ((isRC ? l1 / 6.283 * 8 : ub * 4) % 1 + 1) % 1;
            const bandA = gx < 0.28, bandB = gy < 0.28;
            if (bandA && bandB) { r = m.c2[0] * 0.8; g = m.c2[1] * 0.8; b = m.c2[2] * 0.8; }
            else if (bandA || bandB) { r = (r + m.c2[0]) / 2; g = (g + m.c2[1]) / 2; b = (b + m.c2[2]) / 2; }
            if (gx > 0.6 && gx < 0.64) f *= 1.15;
            break;
          }
          case 3: { const cm = vn3(ua * 1.8 + 40, ub * 1.8, uc * 1.8); if (cm > 0.62) { r = m.c2[0]; g = m.c2[1]; b = m.c2[2]; } else if (cm < 0.36) { r = m.c3[0]; g = m.c3[1]; b = m.c3[2]; } break; }
          case 4: f *= 0.93 + 0.07 * Math.sin(ua * 90) ; break;   // punto (sudadera)
          case 5: { // bandas reflectantes (chaleco alta visibilidad / bombero)
            const bz = isRC ? l0 : l2;
            if (Math.abs(bz - (m.band || 0)) < 0.07 || Math.abs(bz - (m.band2 ?? 9)) < 0.07) { r = 0.82; g = 0.84; b = 0.8; sp = 0.6; sh = 30; }
            break;
          }
          case 6: { const q = ((isRC ? l1 / 6.283 * 14 : ub * 7) % 1 + 1) % 1; if (q < 0.18) { r *= 0.85; g *= 0.85; b *= 0.85; } break; }   // rayas
        }
        if (m.torn) { const t = vn3(l0 * 6 + m.seed, l1 * 2 + 3, l2 * 6 + 2); if (t > 1 - m.torn) { const sk = m.sk; r = sk[0] * 0.85; g = sk[1] * 0.85; b = sk[2] * 0.85; if (t > 1 - m.torn * 0.4) { r = 0.42; g = 0.06; b = 0.05; } } }
        if (m.dirt) f *= 1 - m.dirt * Math.max(0, vn3(ua * 2, ub * 2, uc * 2) - 0.4);
        if (m.bl) { const o = addBlood(m, l0, isRC ? l1 / 3 : l1, l2, r, g, b); if (o) { [r, g, b] = o; sp = 0.3 * o[3]; sh = 30; } }
        m._len = p.len;
        if (isRC) bumpL(HF.foldsRC, m, 0.9); else bumpL(HF.folds, m, 1.0);
        break;
      }
      case 'jaw': {
        // mandíbula: labios / boca (zombis: boca abierta con dientes y sangre) y barba incipiente
        const L = toLocal(p, wx, wy, wz), f0 = L[0], s0 = L[1], u0 = L[2];
        f = 0.95 + 0.06 * vn3(f0 * 8, s0 * 8, u0 * 8);
        if (f0 > 0.55 && Math.abs(s0) < 0.5) {
          if (m.zomb) {
            if (u0 > 0.05 && u0 < 0.72 - Math.abs(s0) * 0.6) { r = 0.14; g = 0.02; b = 0.02; sp = 0.5; sh = 30; if (u0 > 0.52 && ((s0 * 9) % 1 + 1) % 1 < 0.62) { r = 0.72; g = 0.66; b = 0.5; } }
          } else if (u0 > 0.4 && u0 < 0.62 - Math.abs(s0) * 0.3 && Math.abs(s0) < 0.42) { r *= 0.74; g *= 0.5; b *= 0.5; if (Math.abs(u0 - 0.5) < 0.03) { r *= 0.5; g *= 0.5; b *= 0.5; } }
        }
        if (m.stub && u0 < 0.55 && m.c2) { const k = 0.25 * vn3(f0 * 70, s0 * 70, u0 * 70); r += (m.c2[0] - r) * k; g += (m.c2[1] - g) * k; b += (m.c2[2] - b) * k; }
        if (m.zomb) { const v = vn3(f0 * 6 + m.seed, s0 * 6, u0 * 6); if (v > 0.7) { r *= 0.8; g *= 0.85; b *= 0.9; } }
        if (m.bl) { const o = addBlood(m, f0, s0, u0, r, g, b, u0 > 0.2 && f0 > 0.4 ? 0.35 : 0); if (o) { [r, g, b] = o; sp = Math.max(sp, 0.45 * o[3]); sh = 35; } }
        break;
      }
      case 'hair': {
        // mechones: ruido estirado en el sentido del pelo, con huecos oscuros y brillo amplio
        const L = toLocal(p, wx, wy, wz);
        const st = vn3(L[0] * 34, L[1] * 34, L[2] * 3), cl = vn3(L[0] * 7 + 3, L[1] * 7, L[2] * 2);
        f = 0.58 + 0.62 * st * (0.7 + 0.4 * cl);
        if (st < 0.25) f *= 0.75;
        bumpW(HF.fine, m, 1.6);
        sp = 0.3 * (0.6 + 0.6 * st); sh = 16;
        break;
      }
      case 'head': { const L = toLocal(p, wx, wy, wz); return shadeHead(m, nx, ny, nz, L[0], L[1], L[2]); }
      case 'multi': {
        const sm = nz > 0.6 ? m.top : (Math.abs(nx) >= Math.abs(ny) ? m.px : m.py);
        return shadeMat(sm, wx, wy, wz, nx, ny, nz, p);
      }
      case 'shingle': {
        if (Math.abs(nz) < 0.35) { r = 0.3; g = 0.24; b = 0.18; f = 0.9 + 0.1 * vn3(wx * 20, wy * 20, wz * 20); break; }
        const hl = Math.hypot(nx, ny) || 1, cx = -ny / hl, cy = nx / hl;
        const along = wx * cx + wy * cy, row = Math.floor(wz / 0.075), fr = wz / 0.075 - row;
        const tab = Math.floor(along / 0.16 + (row & 1) * 0.5), ft = along / 0.16 + (row & 1) * 0.5 - tab;
        const hv = h3(row, tab, 21);
        f = 0.72 + 0.3 * hv + 0.08 * (vn3(wx * 40, wy * 40, wz * 40) - 0.5);
        if (fr < 0.16) f *= 0.5; else if (ft < 0.05) f *= 0.72;
        f *= 0.9 + 0.14 * fr;
        const moss = fbm3(wx * 2.5, wy * 2.5, wz * 2.5);
        if (moss > 0.62) { const k = Math.min(1, (moss - 0.62) * 4); r += (0.3 - r) * k * 0.6; g += (0.34 - g) * k * 0.6; b += (0.18 - b) * k * 0.6; }
        bumpW(HF.fine, m, 1.2);
        break;
      }
      case 'gravel': {
        if (nz < 0.6) { r = 0.55; g = 0.55; b = 0.53; f = 0.85 + 0.15 * vn3(wx * 20, wy * 20, wz * 20); break; }
        f = 0.72 + 0.32 * vn3(wx * 70, wy * 70, 1) + 0.12 * (fbm3(wx * 3, wy * 3, 0) - 0.5);
        bumpW(HF.fine, m, 2);
        break;
      }
      case 'mesh': {
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        const q1 = ((u + wz) / 0.07) % 1, q2 = ((u - wz + 10) / 0.07) % 1;
        if (!(q1 < 0.18 || q2 < 0.18)) a = 0;
        sp = 0.5; sh = 20;
        break;
      }
      case 'emit': OC[0] = r; OC[1] = g; OC[2] = b; OC[3] = a; OC[4] = -1; return OC;
      case 'screen': f = 0.9 + 0.1 * vn3(wx * 3, wy * 3, wz * 9); sp = 0.9; sh = 50; break;
      case 'paper': f = 0.95 + 0.05 * vn3(wx * 30, wy * 30, wz * 30); break;
      case 'painting': {
        const u = Math.abs(ny) > Math.abs(nx) ? wx : wy;
        const n1 = fbm3(u * 6 + m.seed, wz * 6, 3);
        const sky = wz > m.hz;
        r = sky ? 0.55 + 0.2 * n1 : 0.25 + 0.3 * n1; g = sky ? 0.62 + 0.15 * n1 : 0.38 + 0.25 * n1; b = sky ? 0.75 : 0.2 + 0.15 * n1;
        break;
      }
    }
    OC[0] = r * f; OC[1] = g * f; OC[2] = b * f; OC[3] = a; OC[4] = sp; OC[5] = sh; OC[6] = WRAP[m.k] || 0;
    return OC;
  }

  // cara y pelo sobre la cabeza (coordenadas de esfera unidad: f adelante, s izquierda, u arriba)
  function shadeHead(m, nx, ny, nz, f0, s0, u0) {
    const sk = m.c, hc = m.c2;
    let r = sk[0], g = sk[1], b = sk[2], sp = 0.12, sh = 14;
    let f = 0.95 + 0.07 * vn3(f0 * 8, s0 * 8, u0 * 8);
    if (m.buzz && hc && (u0 > 0.15 - 0.6 * Math.max(0, -f0) || f0 < -0.3)) { const k = 0.55; r += (hc[0] - r) * k; g += (hc[1] - g) * k; b += (hc[2] - b) * k; f = 0.85 + 0.2 * vn3(f0 * 60, s0 * 60, u0 * 60); }
    if (f0 > 0.5) {
      const ey = u0 - 0.1, es = Math.abs(s0) - 0.38;
      const de = Math.hypot(ey * 1.5, es);
      if (m.zomb) {
        if (de < 0.22) { r *= 0.35; g *= 0.3; b *= 0.32; if (de < 0.09) { r = 0.82; g = 0.78; b = 0.55; } }
        else if (u0 < -0.32 && u0 > -0.6 && Math.abs(s0) < 0.3) { r = 0.16; g = 0.02; b = 0.02; sp = 0.5; if (u0 > -0.4 && Math.abs(s0) < 0.24 && ((s0 * 30) % 1 + 1) % 1 < 0.6) { r = 0.75; g = 0.7; b = 0.55; } }
      } else {
        if (de < 0.12) {
          r = 0.93; g = 0.92; b = 0.89; f = 1; sp = 0.7; sh = 50;
          if (de < 0.08) { const ic = m.eye || [0.32, 0.2, 0.12]; r = ic[0]; g = ic[1]; b = ic[2]; if (de < 0.045) { r = g = b = 0.05; } }
        } else if (u0 > 0.25 && u0 < 0.35 && es > -0.16 && es < 0.15) { const hcc = hc || [0.2, 0.15, 0.1]; r = hcc[0] * 0.85; g = hcc[1] * 0.85; b = hcc[2] * 0.85; f = 1; }
        else if (u0 < -0.38 && u0 > -0.48 && Math.abs(s0) < 0.22) { r *= 0.7; g *= 0.48; b *= 0.48; }
        else if (de < 0.2 && ey < 0) f *= 0.9;
        if (Math.abs(s0) < 0.55 && u0 < -0.05) { r *= 1.02; g *= 0.98; }
      }
      if (m.beard && u0 < -0.25 && hc) { r = hc[0]; g = hc[1]; b = hc[2]; f = 0.72 + 0.32 * vn3(f0 * 30, s0 * 30, u0 * 30); }
    }
    if (m.stub && hc && u0 < -0.2 && f0 > 0.2 && !m.beard) { r = r * 0.82 + hc[0] * 0.18; g = g * 0.82 + hc[1] * 0.18; b = b * 0.82 + hc[2] * 0.18; }
    if (m.zomb) { const v = vn3(f0 * 6 + m.seed, s0 * 6, u0 * 6); if (v > 0.7) { r *= 0.8; g *= 0.85; b *= 0.9; } }
    if (m.bl) {
      const bl = vn3(f0 * 4 + m.seed, s0 * 4, u0 * 4 + 3) + (u0 < -0.25 && f0 > 0.4 ? 0.3 : 0);
      if (bl > 1 - m.bl) { const k = Math.min(1, (bl - (1 - m.bl)) * 5); r += (BLOOD[0] - r) * k; g += (BLOOD[1] - g) * k; b += (BLOOD[2] - b) * k; sp = 0.45; sh = 35; }
    }
    OC[0] = r * f; OC[1] = g * f; OC[2] = b * f; OC[3] = 1; OC[4] = sp; OC[5] = sh; OC[6] = 0.45;
    return OC;
  }

  // ------------------------------------------------------------ render a búfer
  let BUF = null, BCAP = 0;
  function bufs(n) {
    if (!BUF || n > BCAP) { BCAP = Math.max(n, BCAP * 1.5 | 0); BUF = { d: new Float32Array(BCAP), id: new Int16Array(BCAP), n: new Float32Array(BCAP * 3), ao: new Float32Array(BCAP) }; }
    return BUF;
  }
  // muestras del disco para la oclusión ambiental
  const AOS = [];
  for (let k = 0; k < 12; k++) { const a = k * 2.39996, r = Math.sqrt((k + 0.5) / 12); AOS.push([Math.cos(a) * r, Math.sin(a) * r]); }

  // sombreado completo de un punto visto → SHO (r, g, b, a en sRGB 0..1)
  const SHO = [0, 0, 0, 0];
  const SOPT = { aoOn: true, rim: 0, amb: 1, key: 1, ssao: true, lx: LX, ly: LY, lz: LZ, hx: HX, hy: HY, hz: HZ };
  // luz principal opcional por sprite (los personajes la reciben más de lado para que se lea su volumen)
  function setLight(L) {
    let lx = LX, ly = LY, lz = LZ;
    if (L) { const l = Math.hypot(L[0], L[1], L[2]); lx = L[0] / l; ly = L[1] / l; lz = L[2] / l; }
    let hx = lx + VX, hy = ly + VY, hz = lz + VZ; const h = Math.hypot(hx, hy, hz);
    SOPT.lx = lx; SOPT.ly = ly; SOPT.lz = lz; SOPT.hx = hx / h; SOPT.hy = hy / h; SOPT.hz = hz / h;
  }
  // muestras: [0..1] junto al centro (píxel cubierto); [2..4] para el borde exterior
  const AAS = [-0.28, 0.22, 0.28, -0.22, -0.25, -0.25, 0.3, 0.05, -0.05, 0.3];
  const CAND = new Int32Array(9);
  function shadePt(prims, pid, t, nx, ny, nz, aa, bb, aoS) {
    const kzz = KZ * ZT;
    const wx = (aa + bb + kzz) / 2 + RX * t, wy = (bb + kzz - aa) / 2 + RY * t, wz = ZT + RZ * t;
    const p = prims[pid];
    CP = p; CWX = wx; CWY = wy; CWZ = wz; CNX = nx; CNY = ny; CNZ = nz; BNX = BNY = BNZ = 0;
    const o = shadeMat(p.m, wx, wy, wz, nx, ny, nz, p);
    if (BNX || BNY || BNZ) {
      nx += BNX; ny += BNY; nz += BNZ;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    }
    let r = o[0], g = o[1], b = o[2];
    if (o[4] >= 0) {
      // espacio lineal (gamma 2)
      r *= r; g *= g; b *= b;
      const ndl = nx * SOPT.lx + ny * SOPT.ly + nz * SOPT.lz;
      const key = Math.max(0, ndl) * SOPT.key;
      const hk = 0.5 + 0.5 * nz, ambK = SOPT.amb;
      let ar = (GND[0] + (SKY[0] - GND[0]) * hk) * ambK, ag = (GND[1] + (SKY[1] - GND[1]) * hk) * ambK, ab = (GND[2] + (SKY[2] - GND[2]) * hk) * ambK;
      const fd = Math.max(0, nx * FX + ny * FY + nz * FZ);
      ar += FILL[0] * fd; ag += FILL[1] * fd; ab += FILL[2] * fd;
      let ao = SOPT.ssao ? aoS : 1;
      if (SOPT.aoOn && wz < 0.45) ao *= 0.62 + 0.84 * Math.max(0, wz);
      const ks = 0.55 + 0.45 * ao;
      // envoltura suave de la luz (piel y tela no cortan en seco a la sombra)
      const wrap = o[6] || 0;
      const keyW = wrap ? Math.max(0, (ndl + wrap) / (1 + wrap)) * SOPT.key : key;
      let lr = KEY[0] * keyW * ks + ar * ao, lg = KEY[1] * keyW * ks + ag * ao, lb = KEY[2] * keyW * ks + ab * ao;
      r *= lr; g *= lg; b *= lb;
      if (o[4] > 0 && ndl > 0) { const nh = nx * SOPT.hx + ny * SOPT.hy + nz * SOPT.hz; if (nh > 0) { const sp = Math.pow(nh, o[5]) * o[4] * 0.9 * ks; r += sp * KEY[0]; g += sp * KEY[1]; b += sp * KEY[2]; } }
      if (SOPT.rim) { const nv = nx * VX + ny * VY + nz * VZ; const rr = Math.pow(1 - Math.max(0, nv), 3) * SOPT.rim * ao; r += rr * 0.7; g += rr * 0.78; b += rr * 0.9; }
      r = Math.sqrt(r); g = Math.sqrt(g); b = Math.sqrt(b);
    }
    SHO[0] = r > 1 ? 1 : r; SHO[1] = g > 1 ? 1 : g; SHO[2] = b > 1 ? 1 : b; SHO[3] = o[3];
  }

  // opts: { scale, outline, inner, ssao, ao, rim, amb, key, pad, minZ, aa }
  function renderBuf(scene, opts = {}) {
    const S = opts.scale || SC;
    const prims = scene.p;
    if (!prims.length) return null;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of prims) { prep(p); const b = p.sb; if (b[0] < x0) x0 = b[0]; if (b[1] < y0) y0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > y1) y1 = b[3]; }
    const pad = opts.pad ?? 2;
    const ax = Math.ceil(-x0 * S) + pad, ay = Math.ceil(-y0 * S) + pad;
    const W = Math.ceil((x1 - x0) * S) + pad * 2 + 1, H = Math.ceil((y1 - y0) * S) + pad * 2 + 1;
    if (W > 2600 || H > 2600 || W <= 0 || H <= 0) return null;
    const N = W * H, B = bufs(N);
    const D = B.d, ID = B.id, NR = B.n;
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
          if (!hit(p, (aa + bb + kzz) / 2, (bb + kzz - aa) / 2, ZT)) continue;
          const i = py * W + px;
          if (HS >= D[i]) continue;
          if (opts.minZ !== undefined && ZT + RZ * HS < opts.minZ) continue;
          D[i] = HS; ID[i] = pi;
          NR[i * 3] = HNX; NR[i * 3 + 1] = HNY; NR[i * 3 + 2] = HNZ;
        }
      }
    }
    // oclusión ambiental en pantalla
    const AO = B.ao, ssao = opts.ssao ?? 0.5;
    if (ssao > 0) {
      const rad = Math.max(3, 4.5 * S);
      const ox = new Int32Array(12), oy = new Int32Array(12);
      for (let k = 0; k < 12; k++) { ox[k] = Math.round(AOS[k][0] * rad); oy[k] = Math.round(AOS[k][1] * rad); }
      const R = Math.ceil(rad), kf = ssao / 12;
      for (let py = 0; py < H; py++) {
        const inY = py >= R && py < H - R;
        for (let px = 0; px < W; px++) {
          const i = py * W + px; if (ID[i] < 0) { AO[i] = 1; continue; }
          const d = D[i]; let occ = 0;
          const inside = inY && px >= R && px < W - R;
          for (let k = 0; k < 12; k++) {
            let j;
            if (inside) j = i + oy[k] * W + ox[k];
            else { const sx = px + ox[k], sy = py + oy[k]; if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue; j = sy * W + sx; }
            if (ID[j] < 0) continue;
            const dd = d - D[j];
            if (dd > 0.015) occ += dd < 0.5 ? (dd < 0.115 ? (dd - 0.015) * 10 : 1) : 0.25;
          }
          AO[i] = 1 - kf * occ;
        }
      }
    }
    // sombreado (centro de cada píxel)
    const P = new Uint8ClampedArray(N * 4);
    SOPT.aoOn = opts.ao !== false; SOPT.rim = opts.rim || 0; SOPT.amb = opts.amb ?? 1; SOPT.key = opts.key ?? 1; SOPT.ssao = ssao > 0;
    setLight(opts.light);
    for (let py = 0; py < H; py++) {
      const bb = (py + 0.5 - ay) / s16;
      for (let px = 0; px < W; px++) {
        const i = py * W + px, pid = ID[i];
        if (pid < 0) continue;
        const aa = (px + 0.5 - ax) / s32;
        shadePt(prims, pid, D[i], NR[i * 3], NR[i * 3 + 1], NR[i * 3 + 2], aa, bb, AO[i]);
        const q = i * 4;
        P[q] = SHO[0] * 255; P[q + 1] = SHO[1] * 255; P[q + 2] = SHO[2] * 255; P[q + 3] = SHO[3] * 255;
      }
    }
    // antialiasing: los píxeles de borde (entre primitivas o con el fondo) se recalculan con 4 muestras
    if (opts.aa !== false) {
      const NP = prims.length, SB = new Float32Array(NP * 4);
      for (let k = 0; k < NP; k++) { const sb = prims[k].sb; SB[k * 4] = sb[0] * S + ax; SB[k * 4 + 1] = sb[1] * S + ay; SB[k * 4 + 2] = sb[2] * S + ax; SB[k * 4 + 3] = sb[3] * S + ay; }
      const minZ = opts.minZ, outer = [];
      for (let py = 1; py < H - 1; py++) for (let px = 1; px < W - 1; px++) {
        const i = py * W + px, id = ID[i];
        if (id === ID[i - 1] && id === ID[i + 1] && id === ID[i - W] && id === ID[i + W]) continue;
        // sólo bordes reales: contra el fondo o donde una pieza tapa a otra que está detrás
        if (id >= 0) {
          const d = D[i];
          let real = false;
          for (const j of [i - 1, i + 1, i - W, i + W]) { const o = ID[j]; if (o !== id && (o < 0 || Math.abs(D[j] - d) > 0.035)) { real = true; break; } }
          if (!real) continue;
        }
        let cr = 0, cg = 0, cb = 0, ca = 0;
        const aoV = id >= 0 ? AO[i] : 1;
        // candidatas: sólo las piezas que se ven en los 9 píxeles de alrededor
        let nc = 0;
        for (let oy2 = -W; oy2 <= W; oy2 += W) for (let ox2 = -1; ox2 <= 1; ox2++) {
          const c = ID[i + oy2 + ox2];
          if (c < 0) continue;
          let dup = false; for (let q = 0; q < nc; q++) if (CAND[q] === c) { dup = true; break; }
          if (!dup) CAND[nc++] = c;
        }
        // el centro ya está calculado: se reutiliza y se añaden dos muestras (tres en el borde exterior)
        const q0 = i * 4;
        if (id >= 0) { const al = P[q0 + 3] / 255; cr = P[q0] / 255 * al; cg = P[q0 + 1] / 255 * al; cb = P[q0 + 2] / 255 * al; ca = al; }
        const k0 = id >= 0 ? 0 : 2, k1 = id >= 0 ? 2 : 5;
        for (let k = k0; k < k1; k++) {
          const sx = px + 0.5 + AAS[k * 2], sy = py + 0.5 + AAS[k * 2 + 1];
          const aa = (sx - ax) / s32, bb = (sy - ay) / s16;
          const ox = (aa + bb + kzz) / 2, oy = (bb + kzz - aa) / 2;
          let best = 1e9, bp = -1, bx = 0, by = 0, bz = 0;
          for (let q = 0; q < nc; q++) {
            const pi = CAND[q], o4 = pi * 4;
            if (sx < SB[o4] || sx > SB[o4 + 2] || sy < SB[o4 + 1] || sy > SB[o4 + 3]) continue;
            const pp = prims[pi];
            if (!HIT[pp.t](pp, ox, oy, ZT) || HS >= best) continue;
            if (minZ !== undefined && ZT + RZ * HS < minZ) continue;
            best = HS; bp = pi; bx = HNX; by = HNY; bz = HNZ;
          }
          if (bp < 0) continue;
          shadePt(prims, bp, best, bx, by, bz, aa, bb, aoV);
          const al = SHO[3];
          cr += SHO[0] * al; cg += SHO[1] * al; cb += SHO[2] * al; ca += al;
        }
        const q = i * 4;
        if (ca <= 0) { P[q + 3] = 0; continue; }
        P[q] = cr / ca * 255; P[q + 1] = cg / ca * 255; P[q + 2] = cb / ca * 255; P[q + 3] = ca / 3 * 255;
        if (id < 0) outer.push(i);   // borde exterior con cobertura parcial
      }
      for (const i of outer) ID[i] = -2;
    }
    // contornos suaves
    const ol = opts.outline ?? 0.35, inner = opts.inner ?? 0.5;
    if (ol > 0 || inner > 0) {
      for (let py = 1; py < H - 1; py++) for (let px = 1; px < W - 1; px++) {
        const i = py * W + px; if (ID[i] < 0) continue;
        const d = D[i];
        let edge = 0;
        if (ID[i - 1] < 0 || ID[i + 1] < 0 || ID[i - W] < 0 || ID[i + W] < 0) edge = ol;
        else if (inner > 0) {
          const dd = Math.max(Math.abs(D[i - 1] - d), Math.abs(D[i + 1] - d), Math.abs(D[i - W] - d), Math.abs(D[i + W] - d));
          if (dd > 0.1) edge = Math.min(0.3, dd * 0.5) * inner;
        }
        if (edge) { const q = i * 4, k = 1 - edge; P[q] *= k; P[q + 1] *= k; P[q + 2] *= k; }
      }
    }
    return { buf: P, w: W, h: H, ax, ay, S };
  }

  function toCanvas(res) {
    if (!res) return null;
    const cv = document.createElement('canvas'); cv.width = res.w; cv.height = res.h;
    const ctx = cv.getContext('2d');
    const buf = res.buf instanceof Uint8ClampedArray ? res.buf : new Uint8ClampedArray(res.buf);
    ctx.putImageData(new ImageData(buf, res.w, res.h), 0, 0);
    return { c: cv, ax: res.ax, ay: res.ay, w: res.w, h: res.h, S: res.S, l: [] };
  }
  function render(scene, opts) { return toCanvas(renderBuf(scene, opts)); }

  // ------------------------------------------------------------ sombras proyectadas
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
    if (p.t === 1 || p.t === 7) {
      const qx = ox - p.c[0], qy = oy - p.c[1], qz = oz - p.c[2], { u, v, w } = p, h = p.e || p.h;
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
    const a = p.a, b = p.b, r = p.t === 6 ? Math.max(p.ra, p.rb) : p.r;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const wx = a[0] - ox, wy = a[1] - oy, wz = a[2] - oz;
    const A = ux * ux + uy * uy + uz * uz, Bv = ux * SLX + uy * SLY + uz * SLZ;
    const Dv = ux * wx + uy * wy + uz * wz, E = SLX * wx + SLY * wy + SLZ * wz;
    const den = A - Bv * Bv;
    let s = den > 1e-9 ? (Bv * E - Dv) / den : 0; s = Math.max(0, Math.min(1, s));
    const t = Bv * s + E;
    const dx = wx + ux * s - SLX * t, dy = wy + uy * s - SLY * t, dz = wz + uz * s - SLZ * t;
    return Math.hypot(dx, dy, dz) < r;
  }
  function shadowBuf(scene, opts = {}) {
    const S = opts.scale || 1;
    const prims = scene.p;
    for (const p of prims) prep(p);
    let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9, mz = 0;
    for (const p of prims) {
      let cx, cy, cz, ex, ey, ez;
      if (p.t === 5) { const b = p.bb; cx = (b[0] + b[3]) / 2; cy = (b[1] + b[4]) / 2; cz = (b[2] + b[5]) / 2; ex = (b[3] - b[0]) / 2; ey = (b[4] - b[1]) / 2; ez = (b[5] - b[2]) / 2; }
      else if (p.t === 1 || p.t === 2 || p.t === 7) { [cx, cy, cz] = p.c; const { u, v, w } = p, h = p.e || p.h; ex = Math.abs(u[0]) * h[0] + Math.abs(v[0]) * h[1] + Math.abs(w[0]) * h[2]; ey = Math.abs(u[1]) * h[0] + Math.abs(v[1]) * h[1] + Math.abs(w[1]) * h[2]; ez = Math.abs(u[2]) * h[0] + Math.abs(v[2]) * h[1] + Math.abs(w[2]) * h[2]; }
      else { const r = p.t === 6 ? Math.max(p.ra, p.rb) : p.r; cx = (p.a[0] + p.b[0]) / 2; cy = (p.a[1] + p.b[1]) / 2; cz = (p.a[2] + p.b[2]) / 2; ex = Math.abs(p.a[0] - p.b[0]) / 2 + r; ey = Math.abs(p.a[1] - p.b[1]) / 2 + r; ez = Math.abs(p.a[2] - p.b[2]) / 2 + r; }
      mx0 = Math.min(mx0, cx - ex); mx1 = Math.max(mx1, cx + ex); my0 = Math.min(my0, cy - ey); my1 = Math.max(my1, cy + ey); mz = Math.max(mz, cz + ez);
    }
    const kx = -LX / LZ, ky = -LY / LZ;
    const gx0 = Math.min(mx0, mx0 + kx * mz) - 0.1, gx1 = Math.max(mx1, mx1 + kx * mz) + 0.1;
    const gy0 = Math.min(my0, my0 + ky * mz) - 0.1, gy1 = Math.max(my1, my1 + ky * mz) + 0.1;
    let sx0 = 1e9, sy0 = 1e9, sx1 = -1e9, sy1 = -1e9;
    for (const [x, y] of [[gx0, gy0], [gx1, gy0], [gx0, gy1], [gx1, gy1]]) { const sx = (x - y) * 32, sy = (x + y) * 16; sx0 = Math.min(sx0, sx); sx1 = Math.max(sx1, sx); sy0 = Math.min(sy0, sy); sy1 = Math.max(sy1, sy); }
    const ax = Math.ceil(-sx0 * S) + 1, ay = Math.ceil(-sy0 * S) + 1;
    const W = Math.ceil((sx1 - sx0) * S) + 3, H = Math.ceil((sy1 - sy0) * S) + 3;
    if (W > 1500 || H > 1500) return null;
    const P = new Uint8ClampedArray(W * H * 4);
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const a = (px + 0.5 - ax) / (32 * S), b = (py + 0.5 - ay) / (16 * S);
      const gx = (a + b) / 2, gy = (b - a) / 2;
      if (gx < gx0 || gx > gx1 || gy < gy0 || gy > gy1) continue;
      const T = mz + 0.5, ox = gx + LX / LZ * T, oy = gy + LY / LZ * T, oz = T;
      for (const p of prims) if (shadowHit(p, ox, oy, oz)) { P[(py * W + px) * 4 + 3] = 255; break; }
    }
    return { buf: P, w: W, h: H, ax, ay, S };
  }
  function shadow(scene, opts) { return toCanvas(shadowBuf(scene, opts)); }

  return { SC, Scene, renderBuf, render, toCanvas, shadowBuf, shadow, mat, vn3, fbm3, vn2p, fbm2p, h3, hexc, basis, norm3, cross, LX, LY, LZ, KEY, SKY, GND };
})();
if (typeof self !== 'undefined' && typeof window === 'undefined') self.R3 = R3;
