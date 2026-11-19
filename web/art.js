// Último Refugio — arte del escenario: suelos, paredes, aberturas, tejados,
// muebles, vegetación y vehículos, todo generado con el motor R3.
'use strict';

const ART = (() => {
  const { Scene, render, shadow, mat, vn3, fbm2p, vn2p, h3 } = R3;
  const WH = 2.4, LOWH = 0.55;
  const cache = new Map();

  // ------------------------------------------------------------ materiales
  const M = {
    wood: mat('wood', '#8f6439', { ax: 'x' }), woodY: mat('wood', '#8f6439', { ax: 'y' }), woodZ: mat('wood', '#8f6439', { ax: 'z' }),
    dwood: mat('wood', '#5e3f22', { ax: 'x' }), dwoodY: mat('wood', '#5e3f22', { ax: 'y' }), dwoodZ: mat('wood', '#5e3f22', { ax: 'z' }),
    lwood: mat('wood', '#b98f5d', { ax: 'x' }), lwoodY: mat('wood', '#b98f5d', { ax: 'y' }),
    plank: mat('wood', '#a57b48', { ax: 'x', pw: 0.18 }), plankY: mat('wood', '#a57b48', { ax: 'y', pw: 0.18 }), plankZ: mat('wood', '#7c5a33', { ax: 'z', pw: 0.25 }),
    white: mat('plastic', '#e4e7e9'), enamel: mat('plastic', '#eef0f1'), porcelain: mat('porcelain', '#f2f2ef'),
    steel: mat('metal', '#a8b0b7'), dsteel: mat('metal', '#5d646b'), chrome: mat('metal', '#d4dade', { s: 1, sh: 60 }), black: mat('plastic', '#202225'),
    counterTop: mat('stone', '#cfc8bb'), granite: mat('stone', '#6f6a66'), glass: mat('glass', '#7fa6bd', { a: 0.42 }), dglass: mat('glass', '#2b3a44', { a: 0.85 }),
    fabricW: mat('fabric', '#ece8de'), pillow: mat('fabric', '#f6f4ee'), rubber: mat('rubber', '#1d1e20'), tire: mat('rubber', '#18191b'),
    leaves: [mat('leaves', '#3e7330'), mat('leaves', '#4a8235'), mat('leaves', '#36652a'), mat('leaves', '#577f2e')],
    needles: [mat('leaves', '#1f4a2c'), mat('leaves', '#26553a'), mat('leaves', '#2c6040')],
    bark: mat('bark', '#4f3824'), pbark: mat('bark', '#5d4129'), rock: mat('rock', '#8a8a83'), rock2: mat('rock', '#76766f'),
    brickExt: mat('brick', '#9a4a38'), conc: mat('concrete', '#8e8f8a'), concB: mat('concrete', '#8e8f8a', { blocks: 1 }), corr: mat('corrugated', '#8a96a0'),
    gravel: mat('gravel', '#7e7c76'), hay: mat('hay', '#d2b24c'), soil: mat('soil', '#4d3826'), cardboard: mat('cardboard', '#bf9a66'),
    tape: mat('fabric', '#d9caa0'), olive: mat('paint', '#4f5a33'), red: mat('paint', '#b52d25'), blue: mat('paint', '#3f6f9a'),
    green: mat('paint', '#3f6b45'), yellow: mat('paint', '#d9b33a'), lockerBlue: mat('metal', '#5f7fa0', { s: 0.3 }), gunGreen: mat('metal', '#3a4a38', { s: 0.3 }),
    screen: mat('screen', '#1b2630'), brass: mat('metal', '#c9a227', { s: 0.9 }), emitW: mat('emit', '#fff6d0'), emitR: mat('emit', '#d23a2a'),
    fascia: mat('paint', '#e8e4da'), curtain: [mat('fabric', '#8a3d3d'), mat('fabric', '#3d5a8a'), mat('fabric', '#c9b27a'), mat('fabric', '#5f7d54')],
    berry: mat('plastic', '#7b2fa8'), straw: mat('hay', '#c9a65a'), canvas: mat('fabric', '#c0602e'), canvasD: mat('fabric', '#8e4520'), sleep: mat('fabric', '#3f8a6a'),
  };
  const SIDING = ['#cbb894', '#a9bccb', '#b9c9a5', '#e2dfd5', '#d4b7a1'];
  const WALLPAPER = ['#d8cfb8', '#b9c7b0', '#c9b9a6', '#aebfcc', '#d6c2c2'];
  function wallMat(key, side, opt) {
    // side: 'ext' | 'int'
    if (key === 'wall_metal') return M.corr;
    if (key === 'wall_concrete') return M.concB;
    if (key === 'wall_log') return M.plankZ;
    if (side === 'int') return opt.house ? mat('plaster', WALLPAPER[opt.wp % 5], { wp: opt.wp % 4 }) : mat('plaster', '#e2dfd6', { wp: 0 });
    if (key === 'wall_brick') return M.brickExt;
    if (key === 'wall_wood') return mat('siding', SIDING[opt.vs % SIDING.length]);
    return mat('plaster', '#d9d5ca', { wp: 0 });
  }
  const CUT = mat('paint', '#4a4038');
  function faceMat(key, opt, low) {
    return mat('multi', '#888888', { px: wallMat(key, opt.ix ? 'int' : 'ext', opt), py: wallMat(key, opt.iy ? 'int' : 'ext', opt), top: low ? CUT : mat('paint', '#5a544c') });
  }

  // ------------------------------------------------------------ utilidades de escena
  function scn(maxZ = 99) {
    const s = new Scene();
    s.B = (x0, y0, z0, x1, y1, z1, m, bev = 0.02) => { if (z0 >= maxZ) return; s.box(x0, y0, z0, x1, y1, Math.min(z1, maxZ), m, bev); };
    s.maxZ = maxZ;
    return s;
  }
  // gira toda la escena alrededor del centro de la casilla (f = cuartos de vuelta)
  function rotScene(s, f) {
    if (!f) return s;
    const a = f * Math.PI / 2, c = Math.round(Math.cos(a)), sn = Math.round(Math.sin(a));
    const RP = (p) => [0.5 + (p[0] - 0.5) * c - (p[1] - 0.5) * sn, 0.5 + (p[0] - 0.5) * sn + (p[1] - 0.5) * c, p[2]];
    const RV = (v) => [v[0] * c - v[1] * sn, v[0] * sn + v[1] * c, v[2]];
    for (const p of s.p) {
      if (p.c) p.c = RP(p.c);
      if (p.u) { p.u = RV(p.u); p.v = RV(p.v); p.w = RV(p.w); }
      if (p.a) { p.a = RP(p.a); p.b = RP(p.b); }
      if (p.pl) {
        p.pl = p.pl.map((q) => { const n = RV(q); const d = q[3] + (n[0] * 0.5 + n[1] * 0.5) - (q[0] * 0.5 + q[1] * 0.5); return [n[0], n[1], n[2], d]; });
        const [x0, y0, z0, x1, y1, z1] = p.bb; const A = RP([x0, y0, 0]), Bp = RP([x1, y1, 0]);
        p.bb = [Math.min(A[0], Bp[0]), Math.min(A[1], Bp[1]), z0, Math.max(A[0], Bp[0]), Math.max(A[1], Bp[1]), z1];
      }
    }
    return s;
  }
  function rnd(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

  // ------------------------------------------------------------ suelos
  const GR = 4;  // periodo de las texturas en casillas
  function gcol(key, X, Y, x, y, fr) {
    let r, g, b;
    switch (key) {
      case 'grass': case 'forest': {
        const n1 = fbm2p(X * 2, Y * 2, GR * 2, 1, 3), n2 = vn2p(X * 22, Y * 22, GR * 22, 2), n3 = vn2p(X * 64, Y * 64, GR * 64, 3);
        const dry = fbm2p(X * 1.25, Y * 1.25, 5, 9, 2);
        r = 0.2 + 0.1 * n1; g = 0.36 + 0.12 * n1; b = 0.13 + 0.05 * n1;
        if (dry > 0.6) { const k = Math.min(1, (dry - 0.6) * 3); r += 0.12 * k; g += 0.03 * k; b += 0.02 * k; }
        let f = 0.78 + 0.3 * n3 * (0.6 + 0.6 * n2);
        if (n3 > 0.8) f *= 1.15;
        if (key === 'forest') {
          r *= 0.78; g *= 0.8; b *= 0.82;
          const lit = fbm2p(X * 3, Y * 3, GR * 3, 4, 3);
          if (lit > 0.55) { const k = Math.min(1, (lit - 0.55) * 4) * (0.6 + 0.4 * n3); r += (0.36 - r) * k; g += (0.26 - g) * k; b += (0.14 - b) * k; }
        }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'dirt': case 'field': {
        const n = fbm2p(X * 3, Y * 3, GR * 3, 5, 4), n2 = vn2p(X * 40, Y * 40, GR * 40, 6);
        r = 0.42 + 0.12 * n; g = 0.32 + 0.1 * n; b = 0.21 + 0.07 * n;
        let f = 0.82 + 0.3 * n2;
        const cx = Math.floor(X * 10), cy = Math.floor(Y * 10), ph = h3(((cx % 40) + 40) % 40, ((cy % 40) + 40) % 40, 33);
        if (ph > 0.88) { const dx = X * 10 - cx - 0.5, dy = Y * 10 - cy - 0.5; if (dx * dx + dy * dy < 0.06) { f = 1.25 + 0.1 * ph; } }
        if (key === 'field') { r = 0.33 + 0.08 * n; g = 0.24 + 0.06 * n; b = 0.16 + 0.04 * n; f *= 0.75 + 0.35 * (Math.sin(x * Math.PI * 8) * 0.5 + 0.5); }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'sand': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 7, 3), n2 = vn2p(X * 70, Y * 70, GR * 70, 8);
        r = 0.74 + 0.08 * n; g = 0.66 + 0.07 * n; b = 0.47 + 0.05 * n;
        const f = 0.9 + 0.14 * n2 + 0.04 * Math.sin((X + Y * 0.3) * 30 + n * 6);
        r *= f; g *= f; b *= f;
        break;
      }
      case 'road': case 'roadlv': case 'roadlh': case 'parking': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 10, 3), n2 = vn2p(X * 90, Y * 90, GR * 90, 11);
        const base = key === 'parking' ? 0.27 : 0.22;
        r = g = b = base + 0.05 * n; b += 0.01;
        let f = 0.82 + 0.3 * n2;
        if (n2 > 0.86) f = 1.45;
        const ck = Math.abs(fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 12, 4) - 0.5);
        if (ck < 0.008) f *= 0.55;
        const patch = fbm2p(X * 0.75, Y * 0.75, 3, 13, 2);
        if (patch > 0.68) f *= 0.82;
        r *= f; g *= f; b *= f;
        let line = false;
        const wear = vn2p(X * 30, Y * 30, GR * 30, 14);
        if (key === 'roadlv' && x > 0.88 && x < 0.99) line = wear > 0.25;
        if (key === 'roadlh' && y > 0.88 && y < 0.99) line = wear > 0.25;
        if (key === 'parking' && ((X % 2) + 2) % 2 < 0.05 && y > 0.05) line = wear > 0.3;
        if (line) { if (key === 'parking') { r = g = b = 0.82; } else { r = 0.86; g = 0.72; b = 0.25; } const lf = 0.85 + 0.15 * n2; r *= lf; g *= lf; b *= lf; }
        break;
      }
      case 'sidewalk': {
        const sx = Math.floor(X * 2), sy = Math.floor(Y * 2), hv = h3(((sx % 8) + 8) % 8, ((sy % 8) + 8) % 8, 15);
        const n = fbm2p(X * 4, Y * 4, GR * 4, 16, 3), n2 = vn2p(X * 60, Y * 60, GR * 60, 17);
        r = g = b = 0.6 + 0.06 * hv + 0.05 * n; r += 0.01;
        let f = 0.9 + 0.14 * n2;
        const fx = X * 2 - sx, fy = Y * 2 - sy;
        if (fx < 0.03 || fy < 0.03) f *= 0.68;
        else if (fx > 0.96 || fy > 0.96) f *= 1.06;
        if (fbm2p(X * 1.5, Y * 1.5, 6, 18, 3) > 0.66) f *= 0.86;
        r *= f; g *= f; b *= f;
        break;
      }
      case 'wood': case 'carpet': {
        if (key === 'carpet') { const n = vn2p(X * 80, Y * 80, GR * 80, 19), n2 = fbm2p(X * 3, Y * 3, GR * 3, 20, 2); r = 0.46 + 0.05 * n2; g = 0.24; b = 0.23; const f = 0.85 + 0.2 * n; r *= f; g *= f; b *= f; break; }
        const row = Math.floor(Y * 5), off = h3(((row % 20) + 20) % 20, 0, 21) * 3;
        const seg = Math.floor((X + off) / 1.3), pv = h3(((row % 20) + 20) % 20, ((seg % 9) + 9) % 9, 22);
        const fy = Y * 5 - row, fx = (X + off) / 1.3 - seg;
        r = 0.5 + 0.12 * pv; g = 0.34 + 0.08 * pv; b = 0.2 + 0.04 * pv;
        const grain = Math.sin(Y * 380 + vn2p(X * 4, Y * 40, GR * 4, 23) * 8) * 0.5 + 0.5;
        let f = 0.84 + 0.14 * grain + 0.06 * vn2p(X * 30, Y * 30, GR * 30, 24);
        if (fy < 0.06 || fx < 0.012) f *= 0.55;
        r *= f; g *= f; b *= f;
        break;
      }
      case 'tile': {
        const tx = Math.floor(X * 2), ty = Math.floor(Y * 2), hv = h3(((tx % 8) + 8) % 8, ((ty % 8) + 8) % 8, 25);
        const fx = X * 2 - tx, fy = Y * 2 - ty;
        r = 0.82 + 0.04 * hv; g = 0.83 + 0.04 * hv; b = 0.8 + 0.04 * hv;
        let f = 0.96 + 0.05 * vn2p(X * 16, Y * 16, GR * 16, 26);
        if (fx < 0.035 || fy < 0.035) { r = 0.62; g = 0.62; b = 0.58; f = 0.9; }
        else f *= 1 + 0.08 * Math.max(0, 0.5 - Math.hypot(fx - 0.35, fy - 0.35));
        if (fbm2p(X * 2, Y * 2, GR * 2, 27, 3) > 0.7) f *= 0.9;
        r *= f; g *= f; b *= f;
        break;
      }
      case 'concrete': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 28, 4), n2 = vn2p(X * 50, Y * 50, GR * 50, 29);
        r = g = b = 0.5 + 0.08 * n; b += 0.01;
        let f = 0.9 + 0.12 * n2;
        if (Math.abs(fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 30, 4) - 0.5) < 0.006) f *= 0.6;
        if (((X * 0.5) % 1) < 0.008 || ((Y * 0.5) % 1) < 0.008) f *= 0.7;
        r *= f; g *= f; b *= f;
        break;
      }
      case 'water': {
        const t = fr * 0.33;
        const n = fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 31, 3);
        const w1 = Math.sin((X * 9 + Y * 5) + t * 6.283 + n * 5) * 0.5 + 0.5, w2 = Math.sin((X * 4 - Y * 11) - t * 6.283 + n * 3) * 0.5 + 0.5;
        r = 0.1 + 0.05 * n; g = 0.27 + 0.08 * n; b = 0.36 + 0.08 * n;
        const f = 0.85 + 0.25 * w1 * w2;
        r *= f; g *= f; b *= f;
        if (w1 * w2 > 0.88) { r += 0.25; g += 0.28; b += 0.3; }
        break;
      }
      default: r = 1; g = 0; b = 1;
    }
    return [r, g, b];
  }
  // sprite de suelo (un rombo con 1 px de solape para que no se vean costuras)
  function ground(key, vx, vy, fr = 0) {
    const ck = 'g' + key + vx + '_' + vy + '_' + fr;
    let sp = cache.get(ck); if (sp) return sp;
    const S = R3.SC, W = 64 * S + 4, H = 32 * S + 4, ax = 32 * S + 2, ay = 2;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), P = img.data;
    const lum = 0.93;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const a = (px + 0.5 - ax) / (32 * S), b = (py + 0.5 - ay) / (16 * S);
      const x = (a + b) / 2, y = (b - a) / 2;
      const m = 0.03;
      if (x < -m || y < -m || x > 1 + m || y > 1 + m) continue;
      const X = vx + x, Y = vy + y;
      const c = gcol(key, X, Y, x, y, fr);
      const q = (py * W + px) * 4;
      P[q] = Math.min(255, c[0] * lum * 255); P[q + 1] = Math.min(255, c[1] * lum * 255); P[q + 2] = Math.min(255, c[2] * lum * 255); P[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    sp = { c: cv, ax, ay, w: W, h: H, S, l: [] };
    cache.set(ck, sp);
    return sp;
  }

  // ------------------------------------------------------------ paredes y aberturas
  // o: { or:'x'|'y', wall: tipo de pared contigua, low, ix, iy, house, wp, vs }
  function wallScene(key, o) {
    const s = scn(o.low ? LOWH : WH);
    const fm = faceMat(key, o, o.low);
    s.B(0, 0, 0, 1, 1, WH, fm, 0.004);
    return s;
  }
  function openingScene(key, o) {
    const low = o.low, maxZ = low ? LOWH : WH;
    const s = scn(maxZ);
    const wk = o.wall || 'wall_white';
    const fm = faceMat(wk, o, low);
    const X = o.or === 'x';
    // B2: caja en coordenadas (a = a lo largo del muro, b = grosor)
    const B2 = (a0, b0, z0, a1, b1, z1, m, bev = 0.02) => X ? s.B(a0, b0, z0, a1, b1, z1, m, bev) : s.B(b0, a0, z0, b1, a1, z1, m, bev);
    const inSide = X ? (o.iy ? 1 : -1) : (o.ix ? 1 : -1);   // hacia dónde queda el interior (+1 = hacia la cámara)
    const frameM = mat('paint', '#ece9e1'), frameW = mat('wood', '#6b4a2b', { ax: X ? 'x' : 'y' });
    if (key.startsWith('window')) {
      const sill = 0.85, head = 1.95;
      B2(0, 0, 0, 1, 1, sill, fm, 0.004);
      B2(0, 0, head, 1, 1, WH, fm, 0.004);
      B2(0, 0, sill, 0.1, 1, head, fm, 0.004); B2(0.9, 0, sill, 1, 1, head, fm, 0.004);
      // marco
      B2(0.1, 0.42, sill, 0.9, 0.58, sill + 0.05, frameM, 0.01); B2(0.1, 0.42, head - 0.05, 0.9, 0.58, head, frameM, 0.01);
      B2(0.1, 0.42, sill, 0.15, 0.58, head, frameM, 0.01); B2(0.85, 0.42, sill, 0.9, 0.58, head, frameM, 0.01);
      // repisa exterior
      const ex = inSide > 0 ? [-0.08, 0.04] : [0.96, 1.08];
      B2(0.06, ex[0], sill - 0.06, 0.94, ex[1], sill, mat('concrete', '#b9b6ad'), 0.01);
      if (key === 'window') {
        B2(0.15, 0.495, sill + 0.05, 0.85, 0.505, head - 0.05, M.glass, 0);
        B2(0.48, 0.47, sill, 0.52, 0.53, head, frameM, 0.005);
        B2(0.15, 0.47, (sill + head) / 2 - 0.02, 0.85, 0.53, (sill + head) / 2 + 0.02, frameM, 0.005);
      } else if (key === 'window_broken') {
        for (const [a, zb, h, tl] of [[0.2, sill + 0.05, 0.38, 0.35], [0.72, sill + 0.05, 0.25, -0.3], [0.3, head - 0.3, 0.25, 2.8], [0.8, head - 0.25, 0.2, 3.3]]) {
          if (zb > maxZ) continue;
          const c = X ? [a, 0.5, zb + h / 2] : [0.5, a, zb + h / 2];
          const u = X ? [Math.cos(tl), 0, Math.sin(tl)] : [0, Math.cos(tl), Math.sin(tl)];
          const w = X ? [-Math.sin(tl), 0, Math.cos(tl)] : [0, -Math.sin(tl), Math.cos(tl)];
          s.obox(c, u, X ? [0, 1, 0] : [1, 0, 0], w, 0.06, 0.006, h / 2, M.glass, 0);
        }
      }
      // cortinas por dentro
      if (o.house) {
        const cm = M.curtain[o.wp % 4], cb = inSide > 0 ? [0.62, 0.7] : [0.3, 0.38];
        B2(0.1, cb[0], sill - 0.1, 0.24, cb[1], head + 0.05, cm, 0.03); B2(0.76, cb[0], sill - 0.1, 0.9, cb[1], head + 0.05, cm, 0.03);
      }
      if (key === 'window_barr') {
        const pb = inSide > 0 ? 0.62 : 0.3;
        for (let k = 0; k < 3; k++) {
          const z = sill + 0.15 + k * 0.38, tilt = (k - 1) * 0.12;
          if (z > maxZ) continue;
          const c = X ? [0.5, pb + 0.04, z] : [pb + 0.04, 0.5, z];
          const u = X ? [Math.cos(tilt), 0, Math.sin(tilt)] : [0, Math.cos(tilt), Math.sin(tilt)];
          s.obox(c, u, X ? [0, 1, 0] : [1, 0, 0], X ? [-Math.sin(tilt), 0, Math.cos(tilt)] : [0, -Math.sin(tilt), Math.cos(tilt)], 0.55, 0.03, 0.1, M.plank, 0.015);
        }
      }
    } else {
      // puertas
      const top = 2.12;
      B2(0, 0, top, 1, 1, WH, fm, 0.004);
      B2(0, 0, 0, 0.1, 1, top, fm, 0.004); B2(0.9, 0, 0, 1, 1, top, fm, 0.004);
      B2(0.1, 0.38, 0, 0.15, 0.62, top, frameW, 0.01); B2(0.85, 0.38, 0, 0.9, 0.62, top, frameW, 0.01); B2(0.1, 0.38, top - 0.05, 0.9, 0.62, top, frameW, 0.01);
      const metal = key === 'door_metal';
      const leafM = metal ? mat('metal', '#59636e', { s: 0.4 }) : mat('wood', key === 'door_locked' ? '#6a4224' : '#80532c', { ax: 'z' });
      if (key === 'door_open') {
        // hoja abierta hacia el interior, pegada al marco
        const b0 = inSide > 0 ? 0.62 : -0.38, b1 = inSide > 0 ? 1.38 : 0.38;
        B2(0.15, b0, 0.01, 0.2, b1, top - 0.06, leafM, 0.01);
        B2(0.2, inSide > 0 ? 1.25 : -0.25, 0.95, 0.24, inSide > 0 ? 1.29 : -0.21, 1.0, M.brass, 0.01);
      } else {
        B2(0.15, 0.47, 0.01, 0.85, 0.53, top - 0.05, leafM, 0.01);
        if (!metal) {
          for (const [z0, z1] of [[0.15, 0.95], [1.1, 1.95]]) {
            B2(0.22, 0.455, z0, 0.47, 0.545, z1, leafM, 0.02); B2(0.53, 0.455, z0, 0.78, 0.545, z1, leafM, 0.02);
          }
        } else {
          B2(0.15, 0.455, 0.6, 0.85, 0.545, 0.7, M.yellow, 0.01); B2(0.15, 0.455, 1.45, 0.85, 0.545, 1.55, M.yellow, 0.01);
        }
        B2(0.74, 0.42, 0.95, 0.79, 0.58, 1.0, M.brass, 0.01);
        if (key === 'door_barr') {
          const pb = inSide > 0 ? 0.6 : 0.34;
          for (let k = 0; k < 4; k++) {
            const z = 0.3 + k * 0.48, tilt = (k % 2 ? 1 : -1) * 0.1;
            if (z > maxZ) continue;
            const c = X ? [0.5, pb + 0.04, z] : [pb + 0.04, 0.5, z];
            const u = X ? [Math.cos(tilt), 0, Math.sin(tilt)] : [0, Math.cos(tilt), Math.sin(tilt)];
            s.obox(c, u, X ? [0, 1, 0] : [1, 0, 0], X ? [-Math.sin(tilt), 0, Math.cos(tilt)] : [0, -Math.sin(tilt), Math.cos(tilt)], 0.55, 0.03, 0.1, M.plank, 0.015);
          }
        }
      }
    }
    return s;
  }
  function fenceScene(key, o) {
    const s = scn();
    const X = o.or === 'x';
    const B2 = (a0, b0, z0, a1, b1, z1, m, bev = 0.015) => X ? s.B(a0, b0, z0, a1, b1, z1, m, bev) : s.B(b0, a0, z0, b1, a1, z1, m, bev);
    if (key === 'fence_wood') {
      const pm = mat('wood', '#8a6a44', { ax: 'z' }), rm = mat('wood', '#9a7a52', { ax: X ? 'x' : 'y' });
      B2(0, 0.44, 0, 0.1, 0.56, 1.05, pm); B2(0.9, 0.44, 0, 1, 0.56, 1.05, pm);
      for (let k = 0; k < 5; k++) B2(0.12 + k * 0.155, 0.48, 0.05, 0.24 + k * 0.155, 0.52, 0.95 + (k % 2) * 0.05, pm, 0.01);
      B2(0, 0.52, 0.28, 1, 0.56, 0.38, rm); B2(0, 0.52, 0.72, 1, 0.56, 0.82, rm);
    } else {
      const pm = mat('metal', '#8f9aa3');
      const P2 = (a, b) => X ? [a, b, 0] : [b, a, 0];
      s.cyl(P2(0.04, 0.5), add3(P2(0.04, 0.5), [0, 0, 1.75]), 0.03, pm); s.cyl(P2(0.96, 0.5), add3(P2(0.96, 0.5), [0, 0, 1.75]), 0.03, pm);
      B2(0, 0.495, 0.05, 1, 0.505, 1.65, mat('mesh', '#9aa6ae'), 0);
      s.cyl(add3(P2(0, 0.5), [0, 0, 1.68]), add3(P2(1, 0.5), [0, 0, 1.68]), 0.02, pm);
    }
    return s;
  }
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  // ------------------------------------------------------------ vegetación
  function treeScene(v) {
    const s = scn(), R = rnd(v * 31 + 7);
    const h = 1.0 + R() * 0.4;
    s.seg([0.5, 0.5, 0], [0.5 + (R() - 0.5) * 0.1, 0.5 + (R() - 0.5) * 0.1, h + 0.6], 0.085, 0.085, M.bark);
    for (let k = 0; k < 3; k++) { const a = R() * 6.28; s.cap([0.5, 0.5, h * 0.8], [0.5 + Math.cos(a) * 0.45, 0.5 + Math.sin(a) * 0.45, h + 0.5 + R() * 0.4], 0.035, M.bark); }
    const n = 14 + Math.floor(R() * 5);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, rr = Math.sqrt(R()) * 0.62, z = h + 0.35 + R() * 1.25 - rr * 0.4;
      const rad = 0.28 + R() * 0.24;
      s.ell(0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, z, rad, rad, rad * 0.86, M.leaves[Math.floor(R() * 4)]);
    }
    return s;
  }
  function pineScene(v) {
    const s = scn(), R = rnd(v * 17 + 3);
    s.seg([0.5, 0.5, 0], [0.5, 0.5, 2.6], 0.07, 0.07, M.pbark);
    const tiers = 6;
    for (let k = 0; k < tiers; k++) {
      const z = 0.55 + k * 0.5, rad = 0.78 - k * 0.11 + R() * 0.05;
      for (let j = 0; j < 6; j++) {
        const a = j / 6 * 6.28 + R() * 0.5, rr = rad * 0.55;
        s.oell([0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, z - 0.08], [Math.cos(a), Math.sin(a), -0.35], [-Math.sin(a), Math.cos(a), 0], [0.3, 0, 1], rad * 0.6, rad * 0.45, 0.14, M.needles[Math.floor(R() * 3)]);
      }
      s.ell(0.5, 0.5, z, rad * 0.6, rad * 0.6, 0.22, M.needles[k % 3]);
    }
    s.ell(0.5, 0.5, 3.45, 0.14, 0.14, 0.3, M.needles[1]);
    return s;
  }
  function bushScene(v, berry) {
    const s = scn(), R = rnd(v * 13 + 11);
    for (let k = 0; k < 7; k++) {
      const a = R() * 6.28, rr = R() * 0.22, rad = 0.17 + R() * 0.12;
      s.ell(0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.2 + R() * 0.3, rad, rad, rad * 0.85, M.leaves[Math.floor(R() * 4)]);
    }
    if (berry) for (let k = 0; k < 18; k++) { const a = R() * 6.28, rr = 0.25 + R() * 0.12; s.ell(0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.2 + R() * 0.38, 0.035, 0.035, 0.035, M.berry); }
    return s;
  }

  // ------------------------------------------------------------ vehículos
  const CARC = ['#9e2b26', '#2c5b91', '#d0d2d4', '#2b2c30', '#c39a26', '#3a7046', '#6e4282', '#8a8d90'];
  function carScene(v, alongY) {
    const s = scn();
    const body = mat('metal', CARC[v % CARC.length], { s: 0.6, sh: 35 });
    const L = 1.9, Wd = 0.84, y0 = 0.5 - Wd / 2, y1 = 0.5 + Wd / 2;
    s.box(0.04, y0, 0.22, L - 0.04, y1, 0.66, body, 0.11);
    s.box(0.02, y0 + 0.02, 0.18, 0.12, y1 - 0.02, 0.36, M.black, 0.04);
    s.box(L - 0.12, y0 + 0.02, 0.18, L - 0.02, y1 - 0.02, 0.36, M.black, 0.04);
    // cabina: cristales y techo
    s.poly([[0, 0, -1, -0.64], [0, 0, 1, 1.12], [0, -1, 0, -(y0 + 0.07)], [0, 1, 0, y1 - 0.07], [-1, 0, 0.458, -0.187], [1, 0, 0.52, 1.833]],
      [0.45, y0, 0.64, 1.52, y1, 1.12], M.dglass);
    s.box(0.68, y0 + 0.06, 1.1, 1.27, y1 - 0.06, 1.16, body, 0.04);
    // ruedas
    for (const x of [0.4, L - 0.42]) for (const [ya, yb] of [[y0 - 0.02, y0 + 0.12], [y1 - 0.12, y1 + 0.02]]) {
      s.cyl([x, ya, 0.18], [x, yb, 0.18], 0.18, M.tire);
      s.cyl([x, ya - 0.004, 0.18], [x, yb + 0.004, 0.18], 0.1, M.steel);
    }
    s.box(L - 0.05, y0 + 0.08, 0.46, L, y0 + 0.24, 0.54, M.emitW, 0.02); s.box(L - 0.05, y1 - 0.24, 0.46, L, y1 - 0.08, 0.54, M.emitW, 0.02);
    s.box(0.0, y0 + 0.08, 0.46, 0.05, y0 + 0.22, 0.54, M.emitR, 0.02); s.box(0.0, y1 - 0.22, 0.46, 0.05, y1 - 0.08, 0.54, M.emitR, 0.02);
    if (alongY) {
      // gira 90º alrededor del punto (0.5,0.5) y desplaza para ocupar (x, y..y+2)
      rotScene(s, 1);   // (x, y) → (1 - y, x): la carrocería pasa a ocupar y ∈ [0, 2]
    }
    return s;
  }

  // ------------------------------------------------------------ muebles y objetos (frente hacia +y)
  const F = {
    fridge(s) { s.B(0.12, 0.14, 0, 0.88, 0.86, 1.9, M.white, 0.05); s.B(0.12, 0.855, 1.22, 0.88, 0.87, 1.24, M.dsteel, 0.002); s.B(0.74, 0.86, 1.35, 0.78, 0.9, 1.7, M.chrome, 0.01); s.B(0.74, 0.86, 0.6, 0.78, 0.9, 1.1, M.chrome, 0.01); },
    cupboard(s) { s.B(0.08, 0.12, 0, 0.92, 0.86, 1.8, M.wood, 0.02); for (const [a, b] of [[0.11, 0.49], [0.51, 0.89]]) s.B(a, 0.855, 0.1, b, 0.875, 1.7, M.woodY, 0.02); s.B(0.44, 0.875, 0.85, 0.47, 0.9, 1.0, M.brass, 0.01); s.B(0.53, 0.875, 0.85, 0.56, 0.9, 1.0, M.brass, 0.01); },
    counter(s) { s.B(0.02, 0.06, 0.06, 0.98, 0.92, 0.86, M.lwood, 0.02); s.B(0.0, 0.03, 0.86, 1.0, 0.97, 0.93, M.counterTop, 0.015); s.B(0.04, 0.9, 0, 0.96, 0.92, 0.08, M.dwood, 0.005); for (const z of [0.6, 0.32]) { s.B(0.06, 0.915, z, 0.94, 0.93, z + 0.22, M.lwoodY, 0.015); s.B(0.42, 0.93, z + 0.1, 0.58, 0.95, z + 0.13, M.chrome, 0.005); } },
    stove(s) { s.B(0.06, 0.08, 0, 0.94, 0.92, 0.88, M.enamel, 0.03); s.B(0.06, 0.08, 0.88, 0.94, 0.92, 0.9, M.black, 0.01); for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) s.cyl([u, v, 0.9], [u, v, 0.92], 0.12, M.dsteel); s.B(0.18, 0.915, 0.15, 0.82, 0.93, 0.6, M.dglass, 0.02); s.B(0.2, 0.93, 0.66, 0.8, 0.95, 0.69, M.chrome, 0.005); s.B(0.06, 0.06, 0.9, 0.94, 0.14, 1.1, M.enamel, 0.02); },
    sink(s) { F.counter(s); s.B(0.24, 0.24, 0.8, 0.76, 0.76, 0.935, M.steel, 0.03); s.B(0.29, 0.29, 0.78, 0.71, 0.71, 0.95, mat('metal', '#6f7b84'), 0.05); s.cyl([0.5, 0.15, 0.93], [0.5, 0.15, 1.2], 0.025, M.chrome); s.cap([0.5, 0.15, 1.2], [0.5, 0.36, 1.18], 0.022, M.chrome); },
    table(s) { for (const [u, v] of [[0.12, 0.12], [0.82, 0.12], [0.12, 0.82], [0.82, 0.82]]) s.B(u, v, 0, u + 0.06, v + 0.06, 0.72, M.dwoodZ, 0.01); s.B(0.05, 0.05, 0.72, 0.95, 0.95, 0.79, M.wood, 0.02); },
    sofa(s, o) { const c = mat('fabric', ['#6b4f7c', '#7a5a3a', '#3f5a6b', '#7a3f3f'][o.v % 4]); s.B(0.06, 0.08, 0.08, 0.94, 0.9, 0.42, c, 0.06); s.B(0.06, 0.08, 0.3, 0.94, 0.28, 0.98, c, 0.08); s.B(0.04, 0.2, 0.3, 0.17, 0.9, 0.68, c, 0.06); s.B(0.83, 0.2, 0.3, 0.96, 0.9, 0.68, c, 0.06); for (const [a, b] of [[0.18, 0.5], [0.5, 0.82]]) s.B(a, 0.28, 0.42, b, 0.88, 0.55, c, 0.07); s.B(0.08, 0.1, 0, 0.92, 0.88, 0.08, M.dwood, 0.01); },
    bed(s, o) { s.B(0.03, 0.03, 0.1, 0.97, 0.97, 0.32, M.dwood, 0.02); s.B(0.03, 0.03, 0.0, 0.97, 0.12, 0.95, M.dwoodY, 0.03); s.B(0.06, 0.1, 0.32, 0.94, 0.95, 0.5, M.fabricW, 0.06); s.B(0.05, 0.42, 0.42, 0.95, 0.97, 0.56, mat('fabric', ['#4a6fa5', '#a54a4a', '#5a8a5a', '#8a7a5a'][o.v % 4]), 0.07); s.ell(0.32, 0.25, 0.56, 0.16, 0.1, 0.06, M.pillow); s.ell(0.68, 0.25, 0.56, 0.16, 0.1, 0.06, M.pillow); },
    wardrobe(s) { s.B(0.08, 0.16, 0, 0.92, 0.84, 2.0, M.dwood, 0.02); for (const [a, b] of [[0.1, 0.49], [0.51, 0.9]]) s.B(a, 0.835, 0.08, b, 0.855, 1.92, M.dwoodY, 0.02); s.B(0.44, 0.855, 0.9, 0.47, 0.88, 1.1, M.brass, 0.01); s.B(0.53, 0.855, 0.9, 0.56, 0.88, 1.1, M.brass, 0.01); s.B(0.06, 0.14, 1.98, 0.94, 0.86, 2.05, M.dwood, 0.02); },
    dresser(s) { s.B(0.1, 0.2, 0, 0.9, 0.8, 0.88, M.wood, 0.02); for (const z of [0.05, 0.33, 0.61]) { s.B(0.13, 0.795, z, 0.87, 0.815, z + 0.24, M.woodY, 0.02); s.B(0.45, 0.815, z + 0.1, 0.55, 0.835, z + 0.14, M.brass, 0.005); } s.B(0.3, 0.3, 0.88, 0.42, 0.42, 1.12, mat('porcelain', '#c9d8e0'), 0.04); },
    bookshelf(s, o) { s.B(0.06, 0.26, 0, 0.94, 0.74, 1.9, M.dwood, 0.015); const R = rnd(o.v + 3), cols = ['#a83232', '#32508a', '#3f8a45', '#c9a227', '#7a4a8a', '#d9d9d9', '#b5651d', '#2a2a2a']; for (const z of [0.1, 0.55, 1.0, 1.45]) { s.B(0.1, 0.28, z - 0.04, 0.9, 0.745, z, M.dwood, 0.005); let x = 0.12; while (x < 0.86) { const w = 0.035 + R() * 0.04, h = 0.24 + R() * 0.13; s.B(x, 0.32, z, Math.min(0.88, x + w), 0.72, z + h, mat('paint', cols[Math.floor(R() * cols.length)]), 0.006); x += w + 0.004; } } },
    tv(s) { s.B(0.12, 0.28, 0, 0.88, 0.72, 0.45, M.dwood, 0.02); s.B(0.45, 0.45, 0.45, 0.55, 0.55, 0.55, M.black, 0.01); s.B(0.06, 0.46, 0.55, 0.94, 0.54, 1.12, M.black, 0.02); s.B(0.1, 0.535, 0.59, 0.9, 0.545, 1.08, M.screen, 0.005); },
    toilet(s) { s.B(0.28, 0.1, 0.4, 0.72, 0.3, 0.92, M.porcelain, 0.05); s.ell(0.5, 0.56, 0.28, 0.2, 0.26, 0.2, M.porcelain); s.cyl([0.5, 0.56, 0.38], [0.5, 0.56, 0.44], 0.19, M.porcelain); s.ell(0.5, 0.56, 0.44, 0.15, 0.2, 0.012, mat('plastic', '#cfd6da')); },
    medcab(s) { s.B(0.2, 0.3, 0.0, 0.8, 0.7, 1.35, M.white, 0.03); s.B(0.22, 0.695, 0.05, 0.78, 0.705, 1.3, M.white, 0.02); s.B(0.44, 0.705, 0.82, 0.56, 0.715, 1.12, M.red, 0.005); s.B(0.36, 0.705, 0.91, 0.64, 0.715, 1.03, M.red, 0.005); },
    desk(s, o) { s.B(0.62, 0.15, 0, 0.94, 0.85, 0.7, M.wood, 0.015); for (const z of [0.1, 0.4]) { s.B(0.64, 0.845, z, 0.92, 0.86, z + 0.25, M.woodY, 0.015); s.B(0.74, 0.86, z + 0.12, 0.82, 0.875, z + 0.15, M.chrome, 0.004); } s.B(0.08, 0.17, 0, 0.14, 0.23, 0.7, M.dwoodZ, 0.01); s.B(0.08, 0.77, 0, 0.14, 0.83, 0.7, M.dwoodZ, 0.01); s.B(0.05, 0.13, 0.7, 0.96, 0.87, 0.77, M.wood, 0.015); if (o.v % 2) { s.B(0.25, 0.25, 0.77, 0.6, 0.3, 1.05, M.black, 0.02); s.B(0.27, 0.3, 0.8, 0.58, 0.305, 1.03, M.screen, 0.003); } else s.B(0.2, 0.35, 0.77, 0.45, 0.62, 0.79, M.fabricW, 0.003); },
    filecab(s) { s.B(0.25, 0.25, 0, 0.75, 0.75, 1.35, mat('metal', '#8d959c', { s: 0.3 }), 0.02); for (const z of [0.05, 0.48, 0.91]) { s.B(0.27, 0.745, z, 0.73, 0.76, z + 0.4, mat('metal', '#9aa2a8', { s: 0.3 }), 0.01); s.B(0.42, 0.76, z + 0.28, 0.58, 0.775, z + 0.31, M.chrome, 0.004); } },
    locker(s) { s.B(0.18, 0.15, 0, 0.82, 0.85, 1.95, M.lockerBlue, 0.015); for (const [a, b] of [[0.19, 0.495], [0.505, 0.81]]) { s.B(a, 0.845, 0.04, b, 0.86, 1.9, M.lockerBlue, 0.01); for (const z of [1.55, 1.63, 1.71]) s.B(a + 0.06, 0.86, z, b - 0.06, 0.865, z + 0.03, M.black, 0.002); } s.B(0.44, 0.86, 0.95, 0.47, 0.875, 1.05, M.chrome, 0.004); },
    shelf(s, o) {
      s.B(0.03, 0.22, 0, 0.07, 0.78, 1.65, M.dsteel, 0.01); s.B(0.93, 0.22, 0, 0.97, 0.78, 1.65, M.dsteel, 0.01);
      const R = rnd(o.v * 7 + 1), cols = ['#c0392b', '#e0b13a', '#3d6fa8', '#3f8a45', '#e8e2d0', '#d9702b', '#8a4fa8', '#2a9488'];
      for (const z of [0.08, 0.6, 1.12]) {
        s.B(0.04, 0.22, z - 0.04, 0.96, 0.78, z, M.steel, 0.005);
        let x = 0.09;
        while (x < 0.88) {
          const w = 0.06 + R() * 0.08, h = 0.14 + R() * 0.24, c = mat(R() < 0.5 ? 'cardboard' : 'plastic', cols[Math.floor(R() * cols.length)]);
          if (R() < 0.82) { if (R() < 0.35) s.cyl([x + w / 2, 0.5, z], [x + w / 2, 0.5, z + h], w / 2, c); else s.B(x, 0.28 + R() * 0.1, z, Math.min(0.9, x + w), 0.7, z + h, c, 0.008); }
          x += w + 0.015;
        }
      }
    },
    crate(s) { s.B(0.1, 0.1, 0, 0.9, 0.9, 0.82, M.plank, 0.01); for (const z of [0.02, 0.72]) { s.B(0.08, 0.08, z, 0.92, 0.12, z + 0.09, M.dwood, 0.008); s.B(0.08, 0.88, z, 0.92, 0.92, z + 0.09, M.dwood, 0.008); s.B(0.88, 0.08, z, 0.92, 0.92, z + 0.09, M.dwoodY, 0.008); s.B(0.08, 0.08, z, 0.12, 0.92, z + 0.09, M.dwoodY, 0.008); } },
    cardbox(s) { s.B(0.18, 0.2, 0, 0.82, 0.8, 0.58, M.cardboard, 0.012); s.B(0.46, 0.19, 0.4, 0.54, 0.81, 0.585, M.tape, 0.004); s.B(0.17, 0.47, 0.4, 0.83, 0.53, 0.585, M.tape, 0.004); },
    milcrate(s) { s.B(0.06, 0.14, 0, 0.94, 0.86, 0.68, M.olive, 0.03); s.B(0.04, 0.12, 0.6, 0.96, 0.88, 0.72, mat('paint', '#46512d'), 0.03); s.B(0.1, 0.86, 0.22, 0.4, 0.875, 0.42, mat('paint', '#d8d8c8'), 0.003); s.B(0.02, 0.4, 0.4, 0.06, 0.6, 0.48, M.black, 0.01); s.B(0.94, 0.4, 0.4, 0.98, 0.6, 0.48, M.black, 0.01); },
    gunlocker(s) { s.B(0.12, 0.18, 0, 0.88, 0.82, 2.0, M.gunGreen, 0.02); s.B(0.14, 0.815, 0.05, 0.495, 0.83, 1.95, M.gunGreen, 0.01); s.B(0.505, 0.815, 0.05, 0.86, 0.83, 1.95, M.gunGreen, 0.01); s.B(0.53, 0.83, 0.9, 0.6, 0.85, 1.1, M.chrome, 0.01); s.B(0.12, 0.81, 1.6, 0.88, 0.835, 1.7, M.yellow, 0.004); },
    toolbox(s) { s.B(0.14, 0.2, 0.12, 0.86, 0.8, 1.05, M.red, 0.02); for (const z of [0.18, 0.4, 0.62, 0.84]) { s.B(0.16, 0.795, z, 0.84, 0.81, z + 0.19, M.red, 0.01); s.B(0.38, 0.81, z + 0.12, 0.62, 0.825, z + 0.15, M.chrome, 0.004); } s.B(0.12, 0.18, 1.05, 0.88, 0.82, 1.09, M.black, 0.01); for (const [u, v] of [[0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]]) s.cyl([u, v - 0.03, 0.06], [u, v + 0.03, 0.06], 0.06, M.rubber); },
    trash(s) { const c = mat('metal', '#4f5d4f', { s: 0.3 }); s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.82], 0.26, c); s.cyl([0.5, 0.5, 0.82], [0.5, 0.5, 0.88], 0.29, c); s.B(0.45, 0.42, 0.88, 0.55, 0.58, 0.94, M.dsteel, 0.01); },
    vending(s, o) { s.B(0.1, 0.16, 0, 0.9, 0.84, 1.95, M.red, 0.03); s.B(0.14, 0.835, 0.55, 0.62, 0.845, 1.85, M.dglass, 0.004); const R = rnd(o.v + 41), cols = ['#e0b13a', '#3d6fa8', '#3f8a45', '#e8e2d0', '#d9702b', '#d12f2f']; for (const z of [0.62, 0.92, 1.22, 1.52]) for (let x = 0.17; x < 0.58; x += 0.08) s.B(x, 0.7, z, x + 0.06, 0.8, z + 0.2, mat('plastic', cols[Math.floor(R() * 6)]), 0.008); s.B(0.68, 0.835, 1.0, 0.84, 0.85, 1.35, M.steel, 0.005); s.B(0.18, 0.835, 0.12, 0.6, 0.85, 0.38, M.black, 0.01); },
    register(s) { s.B(0.04, 0.1, 0, 0.96, 0.9, 0.92, mat('wood', '#7a6248', { ax: 'x' }), 0.02); s.B(0.02, 0.08, 0.92, 0.98, 0.92, 0.98, M.granite, 0.01); s.B(0.3, 0.32, 0.98, 0.7, 0.68, 1.12, M.black, 0.02); s.B(0.35, 0.4, 1.12, 0.65, 0.48, 1.32, M.black, 0.01); s.B(0.37, 0.48, 1.15, 0.63, 0.485, 1.29, mat('emit', '#5fbf7a'), 0.003); },
    freezer(s) { s.B(0.04, 0.1, 0, 0.96, 0.9, 0.9, M.white, 0.04); s.B(0.08, 0.14, 0.9, 0.92, 0.86, 0.93, M.glass, 0.005); s.B(0.04, 0.88, 0.08, 0.96, 0.905, 0.16, M.blue, 0.004); for (let x = 0.12; x < 0.85; x += 0.12) s.B(x, 0.2, 0.7, x + 0.09, 0.8, 0.86, mat('plastic', ['#c0392b', '#e8e2d0', '#d9a441'][Math.floor(x * 10) % 3]), 0.01); },
    medshelf(s, o) { s.B(0.04, 0.22, 0, 0.96, 0.78, 1.6, M.white, 0.015); const R = rnd(o.v + 23), cols = ['#ffffff', '#7fd1c3', '#d43b3b', '#e6e04a', '#9bd0f0']; for (const z of [0.1, 0.6, 1.1]) { s.B(0.06, 0.24, z - 0.03, 0.94, 0.79, z, M.white, 0.005); for (let x = 0.1; x < 0.86; x += 0.1) if (R() < 0.8) s.B(x, 0.35, z, x + 0.08, 0.7, z + 0.12 + R() * 0.15, mat('plastic', cols[Math.floor(R() * 5)]), 0.008); } s.B(0.44, 0.78, 1.45, 0.56, 0.79, 1.55, M.red, 0.003); },
    hospbed(s) { for (const [u, v] of [[0.1, 0.06], [0.84, 0.06], [0.1, 0.88], [0.84, 0.88]]) s.cyl([u + 0.03, v + 0.03, 0.06], [u + 0.03, v + 0.03, 0.5], 0.025, M.chrome); s.B(0.08, 0.04, 0.48, 0.92, 0.96, 0.54, M.steel, 0.01); s.B(0.1, 0.06, 0.54, 0.9, 0.94, 0.68, M.fabricW, 0.05); s.B(0.1, 0.45, 0.66, 0.9, 0.94, 0.72, mat('fabric', '#9bd0c8'), 0.04); s.ell(0.5, 0.2, 0.72, 0.22, 0.1, 0.06, M.pillow); s.B(0.08, 0.02, 0.54, 0.92, 0.06, 1.0, M.steel, 0.01); },
    workbench(s) { for (const [u, v] of [[0.06, 0.18], [0.88, 0.18], [0.06, 0.76], [0.88, 0.76]]) s.B(u, v, 0, u + 0.07, v + 0.07, 0.82, M.dwoodZ, 0.01); s.B(0.02, 0.14, 0.82, 0.98, 0.86, 0.92, M.plank, 0.015); s.B(0.04, 0.16, 0.25, 0.96, 0.84, 0.29, M.dwood, 0.01); s.B(0.15, 0.3, 0.92, 0.4, 0.4, 1.0, M.red, 0.02); s.B(0.55, 0.5, 0.92, 0.82, 0.56, 0.97, M.steel, 0.01); s.cap([0.7, 0.3, 0.95], [0.9, 0.36, 0.95], 0.02, M.wood); },
    barrel(s, o) { const c = mat('metal', ['#3f6f8f', '#7a4a2a', '#4a5a3a', '#8a3a2a'][o.v % 4], { s: 0.35 }); s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.95], 0.27, c); for (const z of [0.05, 0.32, 0.62, 0.9]) s.cyl([0.5, 0.5, z], [0.5, 0.5, z + 0.04], 0.285, mat('metal', '#3a3a3a', { s: 0.3 })); },
    gaspump(s) { s.B(0.26, 0.3, 0, 0.74, 0.7, 0.12, M.conc, 0.02); s.B(0.3, 0.33, 0.12, 0.7, 0.67, 1.6, M.red, 0.04); s.B(0.32, 0.665, 0.95, 0.68, 0.675, 1.45, mat('plastic', '#e8eef2'), 0.005); s.B(0.36, 0.675, 1.08, 0.64, 0.68, 1.32, M.screen, 0.003); s.B(0.28, 0.31, 1.6, 0.72, 0.69, 1.72, mat('plastic', '#f0f0f0'), 0.02); s.cap([0.7, 0.5, 1.1], [0.78, 0.5, 0.5], 0.025, M.black); },
    tent(s, o) {
      const c = o.v % 2 ? M.canvas : mat('fabric', '#3f6f5a');
      s.poly([[0, 0, -1, 0], [-1, 0, 0, -0.04], [1, 0, 0, 0.96], [0, -2.5, 1, -0.15], [0, 2.5, 1, 2.35]], [0.04, 0.06, 0, 0.96, 0.94, 1.1], c);
      s.B(0.94, 0.38, 0, 0.97, 0.62, 0.62, mat('fabric', '#2a1a10'), 0);
      s.cyl([0.04, 0.5, 0], [0.04, 0.5, 1.12], 0.015, M.dwood); s.cyl([0.96, 0.5, 0], [0.96, 0.5, 1.12], 0.015, M.dwood);
    },
    sleepbag(s) { s.B(0.15, 0.25, 0, 0.88, 0.75, 0.12, M.sleep, 0.05); s.ell(0.22, 0.5, 0.12, 0.08, 0.2, 0.06, M.pillow); },
    chest(s) { s.B(0.14, 0.2, 0, 0.86, 0.8, 0.56, M.plank, 0.02); s.B(0.12, 0.18, 0.56, 0.88, 0.82, 0.7, M.dwood, 0.03); for (const x of [0.2, 0.75]) s.B(x, 0.17, 0, x + 0.05, 0.83, 0.72, M.dsteel, 0.005); s.B(0.45, 0.82, 0.42, 0.55, 0.84, 0.6, M.brass, 0.005); },
    fire_off(s) { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; s.ell(0.5 + Math.cos(a) * 0.33, 0.5 + Math.sin(a) * 0.33, 0.06, 0.08, 0.07, 0.07, k % 2 ? M.rock : M.rock2); } s.cyl([0.28, 0.5, 0.07], [0.72, 0.5, 0.1], 0.05, M.bark); s.cyl([0.5, 0.28, 0.12], [0.5, 0.72, 0.09], 0.05, M.bark); s.ell(0.5, 0.5, 0.02, 0.22, 0.22, 0.02, mat('soil', '#2a2420')); },
    fire_on(s) { F.fire_off(s); s.ell(0.5, 0.5, 0.1, 0.12, 0.12, 0.05, mat('emit', '#ff8a2a')); },
    collector(s) { s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.85], 0.24, mat('plastic', '#3f6f8f')); s.cyl([0.5, 0.5, 0.85], [0.5, 0.5, 1.02], 0.36, mat('plastic', '#8fa3b3')); s.cyl([0.5, 0.5, 1.02], [0.5, 0.5, 1.03], 0.3, mat('glass', '#3d8fc0', { a: 0.9 })); for (const z of [0.2, 0.55]) s.cyl([0.5, 0.5, z], [0.5, 0.5, z + 0.04], 0.25, M.dsteel); },
    soil(s) { s.B(0.04, 0.04, 0, 0.96, 0.96, 0.07, M.soil, 0.02); for (let u = 0.15; u < 0.9; u += 0.2) s.B(u, 0.06, 0.07, u + 0.08, 0.94, 0.1, M.soil, 0.02); },
    crop(s, h, fruit) { F.soil(s); const R = rnd(Math.floor(h * 100)); for (const u of [0.25, 0.65]) for (const v of [0.22, 0.5, 0.78]) { s.cap([u, v, 0.07], [u, v, 0.07 + h], 0.012, M.leaves[1]); for (let k = 0; k < 3; k++) { const a = R() * 6.28; s.oell([u + Math.cos(a) * 0.05, v + Math.sin(a) * 0.05, 0.07 + h * (0.4 + k * 0.25)], [Math.cos(a), Math.sin(a), 0.3], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], 0.07 + h * 0.08, 0.035, 0.012, M.leaves[k % 4]); } if (fruit) s.ell(u + 0.03, v, 0.07 + h * 0.5, 0.035, 0.035, 0.035, mat('plastic', '#d9452b')); } },
    crop1(s) { F.crop(s, 0.12, false); }, crop2(s) { F.crop(s, 0.32, false); }, crop3(s) { F.crop(s, 0.5, true); },
    spikes(s) { const R = rnd(9); for (let u = 0.15; u < 0.9; u += 0.18) for (let v = 0.15; v < 0.9; v += 0.18) { const h = 0.32 + R() * 0.25; s.cap([u, v, 0], [u + (R() - 0.5) * 0.1, v + (R() - 0.5) * 0.1, h], 0.022, M.dwood); } s.B(0.08, 0.08, 0, 0.92, 0.92, 0.04, M.plank, 0.01); },
    pile(s) { s.ell(0.42, 0.45, 0.12, 0.2, 0.17, 0.14, mat('fabric', '#6a5a3a')); s.B(0.5, 0.42, 0, 0.78, 0.7, 0.18, M.cardboard, 0.02); s.cyl([0.3, 0.7, 0], [0.3, 0.7, 0.2], 0.05, mat('plastic', '#58a6e0')); },
    hay(s) { s.B(0.06, 0.08, 0, 0.94, 0.92, 0.85, M.hay, 0.08); for (const x of [0.28, 0.7]) s.B(x, 0.06, 0, x + 0.03, 0.94, 0.87, M.straw, 0.01); },
    well(s) { s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.65], 0.38, mat('rock', '#8b8d89')); s.cyl([0.5, 0.5, 0.6], [0.5, 0.5, 0.66], 0.3, mat('glass', '#1f4f70', { a: 1 })); s.B(0.1, 0.46, 0.6, 0.16, 0.54, 1.75, M.dwoodZ, 0.01); s.B(0.84, 0.46, 0.6, 0.9, 0.54, 1.75, M.dwoodZ, 0.01); s.poly([[0, 0, -1, -1.7], [0, -1.1667, 1, 1.4667], [0, 1.1667, 1, 2.6333], [-1, 0, 0, -0.04], [1, 0, 0, 0.96]], [0.04, 0.2, 1.7, 0.96, 0.8, 2.05], M.shingleR); s.cyl([0.2, 0.5, 1.4], [0.8, 0.5, 1.4], 0.04, M.dwood); s.cap([0.5, 0.5, 1.4], [0.5, 0.5, 0.9], 0.008, M.straw); s.cyl([0.5, 0.5, 0.8], [0.5, 0.5, 0.95], 0.06, M.dsteel); },
    rock(s, o) { const R = rnd(o.v + 5); for (let k = 0; k < 3; k++) { const a = R() * 6.28; s.oell([0.5 + Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15, 0.12], [Math.cos(a), Math.sin(a), 0.2], [-Math.sin(a), Math.cos(a), 0], [0, 0.2, 1], 0.22 + R() * 0.1, 0.17 + R() * 0.08, 0.16 + R() * 0.12, k ? M.rock : M.rock2); } },
  };
  M.shingleR = mat('shingle', '#7a3b32');

  // frente por defecto según el muro contiguo (lo calcula render.js) → f
  const FACED = new Set(['fridge', 'cupboard', 'counter', 'stove', 'sink', 'sofa', 'bed', 'wardrobe', 'dresser', 'bookshelf', 'tv', 'toilet', 'medcab', 'desk', 'filecab', 'locker', 'shelf', 'milcrate', 'gunlocker', 'toolbox', 'vending', 'register', 'freezer', 'medshelf', 'hospbed', 'workbench', 'gaspump', 'chest']);
  const SHADOWED = new Set(['tree', 'pine', 'bush', 'bush_berry', 'rock', 'car_a', 'car_b', 'fence_wood', 'fence_metal', 'trash', 'gaspump', 'tent', 'hay', 'well', 'barrel', 'crate', 'milcrate', 'collector', 'cardbox']);

  function objScene(key, o) {
    if (key.startsWith('wall_')) return wallScene(key, o);
    if (key.startsWith('door') || key.startsWith('window')) return openingScene(key, o);
    if (key.startsWith('fence')) return fenceScene(key, o);
    if (key === 'tree') return treeScene(o.v % 4);
    if (key === 'pine') return pineScene(o.v % 3);
    if (key === 'bush') return bushScene(o.v % 3, false);
    if (key === 'bush_berry') return bushScene(o.v % 3, true);
    if (key === 'car_a') return carScene(o.v, false);
    if (key === 'car_b') return carScene(o.v, true);
    const fn = F[key];
    if (!fn) return null;
    const s = scn();
    fn(s, o);
    return rotScene(s, FACED.has(key) ? (o.f || 0) : 0);
  }
  function objKey(key, o) { return key + '|' + (o.or || '') + '|' + (o.wall || '') + '|' + (o.low ? 1 : 0) + '|' + (o.ix ? 1 : 0) + (o.iy ? 1 : 0) + '|' + (o.house ? o.wp : '') + '|' + (o.vs ?? '') + '|' + (o.v ?? '') + '|' + (o.f || 0); }
  function obj(key, o) {
    const k = 'o' + objKey(key, o);
    let sp = cache.get(k);
    if (sp !== undefined) return sp;
    const s = objScene(key, o);
    sp = s ? render(s, { outline: 0.45 }) : null;
    cache.set(k, sp);
    return sp;
  }
  function objShadow(key, o) {
    if (!SHADOWED.has(key)) return null;
    const k = 's' + key + '|' + (o.or || '') + '|' + (o.v ?? '');
    let sp = cache.get(k);
    if (sp !== undefined) return sp;
    const s = objScene(key, Object.assign({}, o, { low: false }));
    sp = s ? shadow(s, { scale: 1 }) : null;
    cache.set(k, sp);
    return sp;
  }

  // ------------------------------------------------------------ tejados
  const ROOFC = ['#5b3a33', '#465a6e', '#8d9296', '#3f4752', '#7a3b2e', '#4f6a44', '#6b4a36', '#3d4f3a', '#6a7078', '#4a5238'];
  function roof(style, ci, d0, d1, d2, d3, ac) {
    const k = 'r' + style + ci + '|' + d0 + d1 + d2 + d3 + (ac ? 'a' : '');
    let sp = cache.get(k);
    if (sp !== undefined) return sp;
    const s = new Scene(), base = WH;
    if (style === 'h') {
      const SL = 0.62, CAP = base + 0.1 + 1.55;
      const m = mat('shingle', ROOFC[ci % ROOFC.length]);
      // z <= base + 0.1 + SL * (distancia al borde) para cada borde
      const pl = [
        [-SL, 0, 1, base + 0.1 + SL * d0],          // borde oeste: dist = d0 + x
        [SL, 0, 1, base + 0.1 + SL * (d1 + 1)],     // este: dist = d1 + 1 - x
        [0, -SL, 1, base + 0.1 + SL * d2],
        [0, SL, 1, base + 0.1 + SL * (d3 + 1)],
        [0, 0, 1, CAP], [0, 0, -1, -base],
        [-1, 0, 0, 0], [1, 0, 0, 1], [0, -1, 0, 0], [0, 1, 0, 1],
      ];
      s.poly(pl, [0, 0, base, 1, 1, CAP], m);
    } else {
      const m = mat('gravel', '#7e7c76'), pm = mat('concrete', '#9a9890');
      s.box(0, 0, base - 0.05, 1, 1, base + 0.06, m, 0);
      if (!d0) s.box(0, 0, base, 0.12, 1, base + 0.3, pm, 0.01);
      if (!d1) s.box(0.88, 0, base, 1, 1, base + 0.3, pm, 0.01);
      if (!d2) s.box(0, 0, base, 1, 0.12, base + 0.3, pm, 0.01);
      if (!d3) s.box(0, 0.88, base, 1, 1, base + 0.3, pm, 0.01);
      if (ac) { s.box(0.2, 0.2, base + 0.06, 0.8, 0.8, base + 0.55, mat('metal', '#b5bcc2', { s: 0.4 }), 0.03); s.cyl([0.5, 0.5, base + 0.55], [0.5, 0.5, base + 0.57], 0.2, M.dsteel); }
    }
    sp = render(s, { outline: 0.25, ao: false });
    cache.set(k, sp);
    return sp;
  }

  return { ground, obj, objShadow, roof, FACED, SHADOWED, ROOFC, cache, WH, LOWH };
})();
