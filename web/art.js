// Último Refugio — arte del escenario (v2).
// Suelos con relieve y bordes naturales, paredes con detalles, puertas y ventanas,
// tejados, muebles, vegetación, coches y detalles sueltos (matas, flores, hojas,
// basura). Todo se genera con el motor R3: en hilos de trabajo (worker.js) o, si
// no los hay, en el hilo principal.
'use strict';

const ART = (() => {
  const { Scene, renderBuf, shadowBuf, toCanvas, mat, fbm2p, vn2p, h3, LX, LY, LZ } = R3;
  const WH = 2.4, LOWH = 0.55, SG = R3.SC;
  // opciones de render por familia de objetos
  const O_OBJ = { outline: 0.16, inner: 0.3, ssao: 0.5 };
  const O_WALL = { outline: 0, inner: 0.25, ssao: 0.45 };
  const O_FENCE = { outline: 0.1, inner: 0.25, ssao: 0.45 };
  const O_ROOF = { outline: 0, inner: 0.2, ssao: 0.3, ao: false };
  const O_TREE = { outline: 0.12, inner: 0.15, ssao: 0.6 };
  const O_CAR = { outline: 0.15, inner: 0.3, ssao: 0.5 };
  const O_DECO = { outline: 0.1, inner: 0.15, ssao: 0.35, pad: 1 };
  const pmod = (a, p) => ((a % p) + p) % p;
  const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
  function rnd(seed) { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280; }; }

  // ------------------------------------------------------------ materiales
  const M = {
    wood: mat('wood', '#8f6439', { ax: 'x' }), woodY: mat('wood', '#8f6439', { ax: 'y' }), woodZ: mat('wood', '#8f6439', { ax: 'z' }),
    dwood: mat('wood', '#5e3f22', { ax: 'x' }), dwoodY: mat('wood', '#5e3f22', { ax: 'y' }), dwoodZ: mat('wood', '#5e3f22', { ax: 'z' }),
    lwood: mat('wood', '#b98f5d', { ax: 'x' }), lwoodY: mat('wood', '#b98f5d', { ax: 'y' }),
    plank: mat('wood', '#a57b48', { ax: 'x', pw: 0.18 }), plankY: mat('wood', '#a57b48', { ax: 'y', pw: 0.18 }), plankZ: mat('wood', '#7c5a33', { ax: 'z', pw: 0.25 }),
    white: mat('plastic', '#e4e7e9'), enamel: mat('plastic', '#eef0f1'), porcelain: mat('porcelain', '#f2f2ef'),
    steel: mat('metal', '#a8b0b7'), dsteel: mat('metal', '#5d646b'), chrome: mat('metal', '#d4dade', { s: 1, sh: 60 }), black: mat('plastic', '#202225'),
    counterTop: mat('stone', '#cfc8bb'), granite: mat('stone', '#6f6a66'), glass: mat('glass', '#93b3c6', { a: 0.58 }), dglass: mat('glass', '#2b3a44', { a: 0.85 }),
    fabricW: mat('fabric', '#ece8de'), pillow: mat('fabric', '#f6f4ee'), rubber: mat('rubber', '#1d1e20'), tire: mat('rubber', '#18191b'),
    leaves: [mat('leaves', '#3e7330'), mat('leaves', '#4a8235'), mat('leaves', '#36652a'), mat('leaves', '#577f2e')],
    needles: [mat('leaves', '#1f4a2c'), mat('leaves', '#26553a'), mat('leaves', '#2c6040'), mat('leaves', '#1a3f26')],
    bark: mat('bark', '#4f3824'), pbark: mat('bark', '#5d4129'), rock: mat('rock', '#8a8a83'), rock2: mat('rock', '#76766f'),
    brickExt: mat('brick', '#9a4a38'), conc: mat('concrete', '#8e8f8a'), concB: mat('concrete', '#8e8f8a', { blocks: 1 }), corr: mat('corrugated', '#8a96a0'),
    gravel: mat('gravel', '#7e7c76'), hay: mat('hay', '#d2b24c'), soil: mat('soil', '#4d3826'), cardboard: mat('cardboard', '#bf9a66'),
    tape: mat('fabric', '#d9caa0'), olive: mat('paint', '#4f5a33'), red: mat('paint', '#b52d25'), blue: mat('paint', '#3f6f9a'),
    green: mat('paint', '#3f6b45'), yellow: mat('paint', '#d9b33a'), lockerBlue: mat('metal', '#5f7fa0', { s: 0.3 }), gunGreen: mat('metal', '#3a4a38', { s: 0.3 }),
    screen: mat('screen', '#1b2630'), brass: mat('metal', '#c9a227', { s: 0.9 }), emitW: mat('emit', '#fff6d0'), emitR: mat('emit', '#d23a2a'),
    fascia: mat('paint', '#5d5045'), curtain: [mat('fabric', '#8a3d3d'), mat('fabric', '#3d5a8a'), mat('fabric', '#c9b27a'), mat('fabric', '#5f7d54'), mat('fabric', '#d8d2c4'), mat('fabric', '#6b4f6b')],
    berry: mat('plastic', '#7b2fa8'), straw: mat('hay', '#c9a65a'), canvas: mat('fabric', '#c0602e'), canvasD: mat('fabric', '#8e4520'), sleep: mat('fabric', '#3f8a6a'),
    frame: mat('paint', '#ecebe6'), frameD: mat('paint', '#3c3a37'), sillC: mat('concrete', '#b9b6ad'), stool: mat('wood', '#e6e1d6', { ax: 'x' }),
    trim: mat('paint', '#f0ede6'), rod: mat('metal', '#8c8170', { s: 0.4 }), blind: mat('plastic', '#d8d4c8'), wired: mat('glass', '#9ab0bd', { a: 0.6 }),
    logw: mat('logwall', '#8a6238'), seat: mat('fabric', '#3a3836'), trimC: mat('plastic', '#1c1d20'), plate: mat('paper', '#e9e6da'),
    lamp: mat('glass', '#e8eef2', { a: 0.9 }), tailL: mat('plastic', '#8f1d17'), gut: mat('metal', '#8a8d8c', { s: 0.5 }), nail: mat('metal', '#3a3a3a', { s: 0.4 }),
    shard: mat('glass', '#a9c4d2', { a: 0.55 }), frameW: mat('wood', '#4a3020', { ax: 'z' }),
  };
  M.shingleR = mat('shingle', '#7a3b32');
  // copas de los árboles: verde, verde oscuro, amarillento y otoñal
  const TREEPAL = [
    ['#3e6e2c', '#4b7f33', '#2f5a24', '#57863a'],
    ['#2f5a26', '#3b6a2c', '#244a1e', '#46723a'],
    ['#5d7a2e', '#6b8a35', '#465f24', '#7a9440'],
    ['#6f6a2a', '#8a6a28', '#4f5224', '#9a7d34'],
  ].map((p) => p.map((c) => mat('leaves', c)));
  const SIDING = ['#cbb894', '#a9bccb', '#b9c9a5', '#e2dfd5', '#d4b7a1'];
  const WALLPAPER = ['#d8cfb8', '#b9c7b0', '#c9b9a6', '#aebfcc', '#d6c2c2'];
  function wallMat(key, side, opt) {
    if (key === 'wall_metal') return M.corr;
    if (key === 'wall_concrete') return M.concB;
    if (key === 'wall_log') return M.logw;
    if (side === 'int') return opt.house ? mat('plaster', WALLPAPER[opt.wp % 5], { wp: opt.wp % 4, int: 1 }) : mat('plaster', '#e2dfd6', { wp: 0, int: 1 });
    if (key === 'wall_brick') return M.brickExt;
    if (key === 'wall_wood') return mat('siding', SIDING[(opt.vs || 0) % SIDING.length]);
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
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

  // ------------------------------------------------------------ suelos
  const GR = 4;                 // periodo de las texturas, en casillas
  const GC = [0, 0, 0];
  let GH = 0;                   // altura del relieve en el último punto
  function gcol(key, X, Y, x, y, fr) {
    let r, g, b, h = 0;
    switch (key) {
      case 'grass': case 'forest': {
        const n1 = fbm2p(X * 2, Y * 2, GR * 2, 1, 3), n2 = vn2p(X * 22, Y * 22, GR * 22, 2);
        const n3 = vn2p(X * 64, Y * 64, GR * 64, 3), n4 = vn2p(X * 120, Y * 120, GR * 120, 40);
        const dry = fbm2p(X * 1.25, Y * 1.25, 5, 9, 2);
        r = 0.19 + 0.08 * n1; g = 0.31 + 0.11 * n1; b = 0.11 + 0.045 * n1;
        if (dry > 0.56) { const k = Math.min(1, (dry - 0.56) * 3.2); r += 0.15 * k; g += 0.06 * k; b += 0.025 * k; }
        const blade = n3 * 0.55 + n4 * 0.45;
        let f = 0.72 + 0.42 * blade * (0.55 + 0.6 * n2);
        if (n4 > 0.8 && n3 > 0.55) { f *= 1.1; g *= 1.04; }
        h = 0.02 * n2 + 0.012 * n3 + 0.004 * n4;
        if (key === 'grass') {
          // calvas de tierra pisada
          const bare = fbm2p(X * 0.75, Y * 0.75, 3, 42, 3);
          if (bare > 0.64) { const k = Math.min(1, (bare - 0.64) * 6) * (0.55 + 0.45 * n3); r += (0.37 - r) * k; g += (0.3 - g) * k; b += (0.2 - b) * k; h *= 1 - 0.6 * k; f += (0.9 + 0.1 * n4 - f) * k; }
        } else {
          r *= 0.8; g *= 0.8; b *= 0.82;
          // hojarasca
          const lit = fbm2p(X * 3, Y * 3, GR * 3, 4, 3), lc = vn2p(X * 30, Y * 30, GR * 30, 43);
          const k = clamp01((lit - 0.42) * 3) * (lc > 0.4 ? 1 : 0.45);
          if (k > 0) { const t = vn2p(X * 12, Y * 12, GR * 12, 45); r += (0.34 + 0.16 * t - r) * k; g += (0.23 + 0.07 * t - g) * k; b += (0.11 - b) * k; h += 0.012 * k * lc; }
          const sun = fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 46, 2);
          if (sun > 0.6) f *= 1 + (sun - 0.6) * 0.8;
        }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'dirt': case 'field': {
        const n = fbm2p(X * 3, Y * 3, GR * 3, 5, 4), n2 = vn2p(X * 40, Y * 40, GR * 40, 6), n3 = vn2p(X * 100, Y * 100, GR * 100, 47);
        r = 0.4 + 0.11 * n; g = 0.31 + 0.09 * n; b = 0.21 + 0.06 * n;
        let f = 0.84 + 0.22 * n2 + 0.1 * (n3 - 0.5);
        h = 0.02 * n + 0.01 * n2 + 0.004 * n3;
        if (key === 'field') {
          // surcos
          const fu = Math.sin(X * Math.PI * 8) * 0.5 + 0.5;
          r = 0.31 + 0.08 * n; g = 0.22 + 0.06 * n; b = 0.15 + 0.04 * n;
          h = 0.045 * fu + 0.008 * n2;
          f *= 0.84 + 0.22 * fu;
        } else {
          // piedrecitas
          const cx = Math.floor(X * 12), cy = Math.floor(Y * 12), hx = pmod(cx, 48), hy = pmod(cy, 48), ph = h3(hx, hy, 33);
          if (ph > 0.84) {
            const dx = X * 12 - cx - 0.3 - 0.4 * h3(hx, hy, 34), dy = Y * 12 - cy - 0.3 - 0.4 * h3(hx, hy, 35), d2 = dx * dx + dy * dy, rr = 0.03 + 0.06 * (ph - 0.84) / 0.16;
            if (d2 < rr) { const k = 1 - d2 / rr, gv = 0.42 + 0.14 * h3(hx, hy, 36); r = gv * 1.02; g = gv; b = gv * 0.94; f = 0.9 + 0.2 * k; h += 0.025 * Math.sqrt(k); }
          }
          const tr = fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 48, 3);
          if (tr > 0.62) { f *= 0.92; h -= 0.05 * (tr - 0.62); }
        }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'sand': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 7, 3), n2 = vn2p(X * 70, Y * 70, GR * 70, 8);
        const rip = Math.sin((X * 5 + Y * 1.25) * 6.2832 + n * 5) * 0.5 + 0.5;
        r = 0.72 + 0.08 * n; g = 0.64 + 0.07 * n; b = 0.46 + 0.05 * n;
        const f = 0.92 + 0.12 * n2;
        h = 0.012 * rip + 0.004 * n2;
        r *= f; g *= f; b *= f;
        break;
      }
      case 'road': case 'roadlv': case 'roadlh': case 'parking': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 10, 3), n2 = vn2p(X * 90, Y * 90, GR * 90, 11), n3 = vn2p(X * 160, Y * 160, GR * 160, 49);
        const base = key === 'parking' ? 0.27 : 0.22;
        r = g = b = base + 0.05 * n; b += 0.008;
        let f = 0.86 + 0.18 * n2 + 0.12 * (n3 - 0.5);
        if (n3 > 0.88 && n2 > 0.4) f = 1.28;              // áridos claros
        h = 0.006 * n2 + 0.003 * n3;
        const ck = Math.abs(fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 12, 4) - 0.5);
        if (ck < 0.011) { const k = 1 - ck / 0.011; f *= 1 - 0.5 * k; h -= 0.012 * k; }   // grietas
        const patch = fbm2p(X * 0.75, Y * 0.75, 3, 13, 2);
        if (patch > 0.66) { f *= 0.8; h += 0.003; }      // parches de reasfaltado
        const oil = fbm2p(X * 2.5, Y * 2.5, 10, 50, 3);
        if (oil > 0.7) f *= 1 - Math.min(0.32, (oil - 0.7) * 3);
        let line = false;
        const wear = vn2p(X * 30, Y * 30, GR * 30, 14);
        if (key === 'roadlv' && x > 0.88 && x < 0.99) line = wear > 0.25;
        if (key === 'roadlh' && y > 0.88 && y < 0.99) line = wear > 0.25;
        if (key === 'parking' && pmod(X, 2) < 0.05 && y > 0.05) line = wear > 0.3;
        r *= f; g *= f; b *= f;
        if (line) { const lf = 0.82 + 0.18 * n2; if (key === 'parking') { r = g = b = 0.8 * lf; } else { r = 0.84 * lf; g = 0.7 * lf; b = 0.25 * lf; } h += 0.003; }
        break;
      }
      case 'sidewalk': {
        const sx = Math.floor(X * 2), sy = Math.floor(Y * 2), hx = pmod(sx, 8), hy = pmod(sy, 8);
        const hv = h3(hx, hy, 15), hv2 = h3(hx, hy, 51);
        const n = fbm2p(X * 4, Y * 4, GR * 4, 16, 3), n2 = vn2p(X * 60, Y * 60, GR * 60, 17), n3 = vn2p(X * 150, Y * 150, GR * 150, 52);
        r = g = b = 0.57 + 0.06 * hv + 0.05 * n; r += 0.012; b -= 0.006;
        let f = 0.9 + 0.12 * n2 + 0.08 * (n3 - 0.5);
        const fx = X * 2 - sx, fy = Y * 2 - sy;
        h = 0.008 * (hv - 0.5) * (fx - 0.5) + 0.008 * (hv2 - 0.5) * (fy - 0.5) + 0.002 * n3;   // losas algo inclinadas
        const ed = Math.min(fx, fy, 1 - fx, 1 - fy);
        if (ed < 0.022) { f *= 0.6; h -= 0.012; }
        else if (ed < 0.06) h -= 0.005 * (1 - (ed - 0.022) / 0.038);
        if (fbm2p(X * 1.5, Y * 1.5, 6, 18, 3) > 0.66) f *= 0.86;
        if (hv > 0.82) { const c = Math.abs(fx * 0.7 + fy * 0.3 - 0.5 + 0.1 * (vn2p(X * 20, Y * 20, GR * 20, 53) - 0.5)); if (c < 0.012) { f *= 0.6; h -= 0.008; } }
        r *= f; g *= f; b *= f;
        if (ed < 0.03 && vn2p(X * 8, Y * 8, GR * 8, 54) > 0.68) { const k = 0.8 + 0.3 * n3; r = 0.2 * k; g = 0.3 * k; b = 0.12 * k; h += 0.008; }   // hierbajos en las juntas
        break;
      }
      case 'wood': {
        const row = Math.floor(Y * 5), hr = pmod(row, 20), off = h3(hr, 0, 21) * 1.333;
        const seg = Math.floor((X + off) * 0.75), pv = h3(hr, pmod(seg, 3), 22);
        const fy = Y * 5 - row, fx = (X + off) * 0.75 - seg;
        r = 0.5 + 0.12 * pv; g = 0.34 + 0.08 * pv; b = 0.2 + 0.04 * pv;
        const grain = Math.sin(Y * 6.2832 * 55 + vn2p(X * 4, Y * 40, GR * 4, 23) * 8 + pv * 9) * 0.5 + 0.5;
        let f = 0.84 + 0.12 * grain + 0.06 * vn2p(X * 30, Y * 30, GR * 30, 24);
        h = 0.0015 * grain;
        if (fy < 0.05 || fx < 0.008) { f *= 0.5; h -= 0.01; }
        else if (fy < 0.1) h -= 0.002 * (1 - (fy - 0.05) / 0.05);
        if (vn2p(X * 9, Y * 9, GR * 9, 55) > 0.86) f *= 0.82;              // nudos
        const wear = fbm2p(X * 2, Y * 2, GR * 2, 56, 3);
        if (wear > 0.62) { const k = (wear - 0.62) * 1.5; r += 0.05 * k; g += 0.04 * k; b += 0.03 * k; }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'carpet': {
        const n = vn2p(X * 90, Y * 90, GR * 90, 19), n2 = fbm2p(X * 3, Y * 3, GR * 3, 20, 2), n3 = vn2p(X * 180, Y * 180, GR * 180, 57);
        r = 0.44 + 0.05 * n2; g = 0.24 + 0.02 * n2; b = 0.23 + 0.02 * n2;
        const f = 0.84 + 0.14 * n + 0.08 * (n3 - 0.5);
        h = 0.004 * n + 0.003 * n3;
        r *= f; g *= f; b *= f;
        const st = fbm2p(X * 1.5, Y * 1.5, 6, 58, 3);
        if (st > 0.64) { const k = Math.min(0.3, (st - 0.64) * 1.5); r *= 1 - k; g *= 1 - k * 0.8; b *= 1 - k * 0.7; }
        break;
      }
      case 'tile': {
        const tx = Math.floor(X * 2), ty = Math.floor(Y * 2), hv = h3(pmod(tx, 8), pmod(ty, 8), 25);
        const fx = X * 2 - tx, fy = Y * 2 - ty;
        r = 0.8 + 0.04 * hv; g = 0.81 + 0.04 * hv; b = 0.78 + 0.04 * hv;
        let f = 0.96 + 0.05 * vn2p(X * 16, Y * 16, GR * 16, 26);
        const ed = Math.min(fx, fy, 1 - fx, 1 - fy);
        if (ed < 0.02) { r = 0.55; g = 0.54; b = 0.5; f = 0.85 + 0.1 * vn2p(X * 80, Y * 80, GR * 80, 59); h = -0.008; }
        else { h = -0.003 * Math.max(0, 1 - ed / 0.05); f *= 1 + 0.06 * Math.max(0, 0.5 - Math.hypot(fx - 0.35, fy - 0.35)); }
        if (fbm2p(X * 2, Y * 2, GR * 2, 27, 3) > 0.7) f *= 0.9;
        if (hv > 0.9 && ed >= 0.02 && Math.abs(fx - fy * 0.6 - 0.2) < 0.01) { f *= 0.7; h -= 0.004; }
        r *= f; g *= f; b *= f;
        break;
      }
      case 'concrete': {
        const n = fbm2p(X * 2, Y * 2, GR * 2, 28, 4), n2 = vn2p(X * 50, Y * 50, GR * 50, 29), n3 = vn2p(X * 140, Y * 140, GR * 140, 60);
        r = g = b = 0.5 + 0.08 * n; b += 0.01;
        let f = 0.9 + 0.1 * n2 + 0.07 * (n3 - 0.5);
        h = 0.003 * n2 + 0.002 * n3;
        if (Math.abs(fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 30, 4) - 0.5) < 0.007) { f *= 0.6; h -= 0.008; }
        if (pmod(X * 0.5, 1) < 0.008 || pmod(Y * 0.5, 1) < 0.008) { f *= 0.68; h -= 0.01; }
        const st = fbm2p(X * 1.25, Y * 1.25, 5, 61, 3);
        if (st > 0.64) f *= 1 - Math.min(0.25, (st - 0.64) * 1.2);
        r *= f; g *= f; b *= f;
        break;
      }
      case 'water': {
        const t = fr / 3;
        const n = fbm2p(X * 1.5, Y * 1.5, GR * 1.5, 31, 3);
        const w1 = Math.sin((X * 1.5 + Y * 0.75) * 6.2832 + t * 6.2832 + n * 5), w2 = Math.sin((X * 0.75 - Y * 1.75) * 6.2832 - t * 6.2832 + n * 3);
        r = 0.1 + 0.05 * n; g = 0.25 + 0.08 * n; b = 0.33 + 0.08 * n;
        h = 0.01 * (w1 + w2);
        break;
      }
      case 'curb': {   // bordillo (lo usa la capa de bordillos)
        const n2 = vn2p(X * 60, Y * 60, GR * 60, 62);
        r = g = b = 0.66 + 0.05 * n2; r += 0.01;
        h = 0.01;
        break;
      }
      default: r = 1; g = 0; b = 1;
    }
    GC[0] = r; GC[1] = g; GC[2] = b; GH = h;
    return GC;
  }

  // rombo de una casilla con relieve; alphaFn(x, y) opcional para capas parciales
  function tileBuf(tex, alphaFn, water) {
    const S = SG, W = 64 * S + 4, H = 32 * S + 4, ax = 32 * S + 2, ay = 2, N = W * H;
    const col = new Float32Array(N * 3), hg = new Float32Array(N), msk = new Uint8Array(N), al = alphaFn ? new Float32Array(N) : null;
    const ia = 1 / (32 * S), ib = 1 / (16 * S);
    for (let py = 0; py < H; py++) {
      const bb = (py + 0.5 - ay) * ib;
      for (let px = 0; px < W; px++) {
        const aa = (px + 0.5 - ax) * ia, x = (aa + bb) * 0.5, y = (bb - aa) * 0.5;
        if (x < -0.06 || y < -0.06 || x > 1.06 || y > 1.06) continue;
        const i = py * W + px;
        const inner = x >= -0.03 && y >= -0.03 && x <= 1.03 && y <= 1.03;
        if (al) { const A = alphaFn(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))); al[i] = A; }
        const c = tex(x, y);
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; hg[i] = GH;
        msk[i] = inner ? 1 : 2;
      }
    }
    const P = new Uint8ClampedArray(N * 4);
    const A0 = 0.62, K0 = 0.38, flat = A0 + K0 * LZ, kx = 32 * S, ky = 16 * S, lum = 0.93;
    const vl = Math.hypot(0.9375, 0.9375, 1), VX = 0.9375 / vl, VY = 0.9375 / vl, VZ = 1 / vl;
    let hx = LX + VX, hy = LY + VY, hz = LZ + VZ; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
    for (let py = 1; py < H - 1; py++) for (let px = 1; px < W - 1; px++) {
      const i = py * W + px;
      if (msk[i] !== 1) continue;
      const A = al ? al[i] : 1;
      if (A <= 0) continue;
      const hc = hg[i];
      const h1 = msk[i - 1] ? hg[i - 1] : hc, h2 = msk[i + 1] ? hg[i + 1] : hc, h3_ = msk[i - W] ? hg[i - W] : hc, h4 = msk[i + W] ? hg[i + W] : hc;
      const hpx = (h2 - h1) * 0.5, hpy = (h4 - h3_) * 0.5;
      const gx = hpx * kx + hpy * ky, gy = hpy * ky - hpx * kx;
      const nl = Math.sqrt(gx * gx + gy * gy + 1), nx = -gx / nl, ny = -gy / nl, nz = 1 / nl;
      const ndl = Math.max(0, nx * LX + ny * LY + nz * LZ);
      let shd = (A0 * (0.75 + 0.25 * nz) + K0 * ndl) / flat;
      const cav = hc - (h1 + h2 + h3_ + h4) * 0.25;
      shd *= 1 + Math.max(-0.3, Math.min(0.12, cav * 25));
      let r = col[i * 3] * shd, g = col[i * 3 + 1] * shd, b = col[i * 3 + 2] * shd;
      if (water) {
        // reflejo del cielo según la inclinación y brillos del sol en las crestas
        const fres = 1 - nz; r += 0.25 * fres; g += 0.3 * fres; b += 0.34 * fres;
        const nh = Math.max(0, nx * hx + ny * hy + nz * hz), sp = Math.pow(nh, 90) * 1.4;
        r += sp; g += sp; b += sp * 0.95;
      }
      const q = i * 4;
      P[q] = r * lum * 255; P[q + 1] = g * lum * 255; P[q + 2] = b * lum * 255; P[q + 3] = A >= 1 ? 255 : A * 255;
    }
    return { buf: P, w: W, h: H, ax, ay, S };
  }
  function groundBuf(k, vx, vy, fr = 0) { return tileBuf((x, y) => gcol(k, vx + x, vy + y, x, y, fr), null, k === 'water'); }
  // distancia al lado de la casilla: 0 oeste (x=0), 1 este (x=1), 2 norte (y=0), 3 sur (y=1)
  const sideD = (side, x, y) => side === 0 ? x : side === 1 ? 1 - x : side === 2 ? y : 1 - y;
  // borde irregular de un suelo que invade la casilla vecina (césped sobre acera, arena sobre agua...)
  function edgeBuf(k, side, vx, vy) {
    return tileBuf((x, y) => gcol(k, vx + x, vy + y, x, y, 0), (x, y) => {
      const d = sideD(side, x, y), t = side < 2 ? vy + y : vx + x;
      const n = fbm2p(t * 3, side * 2 + 1, GR * 3, 70, 3), n2 = vn2p(t * 24, side * 5 + 2, GR * 24, 72);
      const reach = 0.05 + 0.3 * n + 0.07 * n2;
      if (d >= reach) return 0;
      return Math.min(1, (reach - d) / 0.05);
    }, false);
  }
  // capa plana con transparencia (sombras de contacto); rectángulo del mundo relativo a la casilla
  function flatBuf(wx0, wy0, wx1, wy1, fn) {
    const S = SG;
    const sx0 = (wx0 - wy1) * 32, sx1 = (wx1 - wy0) * 32, sy0 = (wx0 + wy0) * 16, sy1 = (wx1 + wy1) * 16;
    const ax = Math.ceil(-sx0 * S) + 2, ay = Math.ceil(-sy0 * S) + 2;
    const W = Math.ceil((sx1 - sx0) * S) + 4, H = Math.ceil((sy1 - sy0) * S) + 4;
    const P = new Uint8ClampedArray(W * H * 4);
    const ia = 1 / (32 * S), ib = 1 / (16 * S);
    for (let py = 0; py < H; py++) {
      const bb = (py + 0.5 - ay) * ib;
      for (let px = 0; px < W; px++) {
        const aa = (px + 0.5 - ax) * ia, x = (aa + bb) * 0.5, y = (bb - aa) * 0.5;
        if (x < wx0 || y < wy0 || x > wx1 || y > wy1) continue;
        const A = fn(x, y);
        if (A > 0) P[(py * W + px) * 4 + 3] = A >= 1 ? 255 : A * 255;
      }
    }
    return { buf: P, w: W, h: H, ax, ay, S };
  }
  // oclusión suave de un rectángulo (huella de un mueble o coche)
  function footA(x, y, x0, y0, x1, y1, s, fall) {
    const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1), d = Math.hypot(dx, dy);
    if (d >= fall) return 0;
    const t = 1 - d / fall;
    return s * t * t;
  }
  // capas: 'ao' (pie de los muros), 'curb' (bordillo), 'foot' (huella de muebles), 'car' (bajo los coches)
  function ovBuf(k, side) {
    switch (k) {
      case 'ao': return flatBuf(0, 0, 1, 1, (x, y) => { const d = sideD(side, x, y); if (d > 0.42) return 0; const t = 1 - d / 0.42; return 0.4 * t * t; });
      case 'aoS': return flatBuf(0, 0, 1, 1, (x, y) => { const d = sideD(side, x, y); if (d > 0.2) return 0; const t = 1 - d / 0.2; return 0.35 * t * t; });
      case 'curb': return tileBuf((x, y) => { gcol('curb', x, y, x, y, 0); if (sideD(side, x, y) < 0.012) { GC[0] *= 0.55; GC[1] *= 0.55; GC[2] *= 0.55; GH = -0.01; } return GC; }, (x, y) => sideD(side, x, y) < 0.075 ? 1 : 0, false);
      case 'foot': return side === 'c' ? flatBuf(0, 0, 1, 1, (x, y) => { const d = Math.hypot(x - 0.5, y - 0.5); return d < 0.25 ? 0.45 : d < 0.45 ? 0.45 * Math.pow(1 - (d - 0.25) / 0.2, 2) : 0; })
        : flatBuf(0, 0, 1, 1, (x, y) => footA(x, y, 0.14, 0.16, 0.86, 0.84, 0.42, 0.16));
      case 'car': return side === 'b' ? flatBuf(0, 0, 1, 2, (x, y) => footA(x, y, 0.12, 0.08, 0.88, 1.92, 0.55, 0.22))
        : flatBuf(0, 0, 2, 1, (x, y) => footA(x, y, 0.08, 0.12, 1.92, 0.88, 0.55, 0.22));
    }
    return null;
  }

  // ------------------------------------------------------------ paredes
  // o: { or:'x'|'y', wall: tipo de pared contigua, low, ix, iy, house, wp, vs, v }
  // detalle de la cara visible: 1 cuadro, 2 enchufe (interior); 3 bajante, 4 rejilla (exterior)
  function wallDetail(key, o) {
    const intVis = o.or === 'x' ? o.iy : o.ix;
    const v = o.v || 0;
    if (intVis) {
      if (o.house && (v === 0 || v === 7)) return o.low ? 0 : 1;
      if (v === 3 || v === 10) return 2;
      return 0;
    }
    if (o.low) return 0;
    if ((key === 'wall_brick' || key === 'wall_white' || key === 'wall_wood') && v === 5) return 3;
    if (!o.house && key !== 'wall_log' && v === 9) return 4;
    return 0;
  }
  function wallScene(key, o) {
    const s = scn(o.low ? LOWH : WH);
    s.B(0, 0, 0, 1, 1, WH, faceMat(key, o, o.low), 0.004);
    const det = wallDetail(key, o);
    if (!det) return s;
    const X = o.or === 'x';
    // (a a lo largo del muro, b hacia la cara visible: 1 = la cara que ve la cámara)
    const B2 = (a0, b0, z0, a1, b1, z1, m, bev = 0.01) => X ? s.B(a0, b0, z0, a1, b1, z1, m, bev) : s.B(b0, a0, z0, b1, a1, z1, m, bev);
    const P2 = (a, b, z) => X ? [a, b, z] : [b, a, z];
    const v = o.v || 0;
    if (det === 1) {
      const wide = v === 0, a0 = wide ? 0.22 : 0.34, a1 = wide ? 0.78 : 0.66, z0 = wide ? 1.2 : 1.12, z1 = wide ? 1.62 : 1.7;
      B2(a0, 1.0, z0, a1, 1.03, z1, mat('wood', ['#4a3020', '#c9a227', '#2a2a2a', '#8a6a44'][(o.wp + v) % 4], { ax: 'z' }), 0.008);
      B2(a0 + 0.035, 1.025, z0 + 0.035, a1 - 0.035, 1.034, z1 - 0.035, mat('painting', '#888888', { seed: (o.wp || 0) * 7 + v, hz: z0 + (z1 - z0) * (0.35 + 0.1 * ((o.wp || 0) % 3)) }), 0.002);
    } else if (det === 2) {
      B2(0.62, 1.0, 0.2, 0.7, 1.012, 0.31, M.white, 0.004);
      B2(0.64, 1.011, 0.27, 0.646, 1.014, 0.29, M.black, 0); B2(0.674, 1.011, 0.27, 0.68, 1.014, 0.29, M.black, 0);
      B2(0.64, 1.011, 0.22, 0.646, 1.014, 0.24, M.black, 0); B2(0.674, 1.011, 0.22, 0.68, 1.014, 0.24, M.black, 0);
    } else if (det === 3) {
      const pm = mat('metal', '#c9c4b8', { s: 0.4 });
      s.cyl(P2(0.86, 1.05, 0.12), P2(0.86, 1.05, WH + 0.05), 0.035, pm);
      s.cap(P2(0.86, 1.05, 0.12), P2(0.86, 1.2, 0.03), 0.035, pm);
      for (const z of [0.6, 1.4, 2.1]) B2(0.82, 1.0, z, 0.9, 1.09, z + 0.03, pm, 0.004);
    } else if (det === 4) {
      B2(0.38, 1.0, 1.8, 0.62, 1.02, 2.04, mat('metal', '#9aa0a3', { s: 0.3 }), 0.006);
      for (let z = 1.84; z < 2.0; z += 0.045) B2(0.4, 1.019, z, 0.6, 1.03, z + 0.018, M.dsteel, 0.002);
    }
    return s;
  }

  // ------------------------------------------------------------ puertas y ventanas
  function openingScene(key, o) {
    const low = !!o.low, maxZ = low ? LOWH : WH;
    const s = scn(maxZ);
    const fm = faceMat(o.wall || 'wall_white', o, low);
    const X = o.or === 'x';
    const B2 = (a0, b0, z0, a1, b1, z1, m, bev = 0.02) => X ? s.B(Math.min(a0, a1), Math.min(b0, b1), z0, Math.max(a0, a1), Math.max(b0, b1), z1, m, bev) : s.B(Math.min(b0, b1), Math.min(a0, a1), z0, Math.max(b0, b1), Math.max(a0, a1), z1, m, bev);
    const P2 = (a, b, z) => X ? [a, b, z] : [b, a, z];
    const inS = X ? (o.iy ? 1 : -1) : (o.ix ? 1 : -1);    // +1: el interior queda hacia la cámara
    const bI = (d) => 0.5 + inS * d;                         // b a "d" del centro, hacia el interior
    const v = o.v || 0;
    const R = rnd(v * 5 + 17);
    // tabla clavada (barricadas): centro en (a, b, z), inclinación tl
    const plankAt = (a, b, z, tl, len) => {
      const u = P2(Math.cos(tl), 0, Math.sin(tl)), w = P2(-Math.sin(tl), 0, Math.cos(tl));
      s.obox(P2(a, b, z), u, P2(0, 1, 0), w, len, 0.022, 0.065, M.plank, 0.012);
      for (const sg of [-1, 1]) { const c = P2(a + Math.cos(tl) * (len - 0.06) * sg, b + inS * 0.024, z + Math.sin(tl) * (len - 0.06) * sg); s.ell(c[0], c[1], c[2], 0.012, 0.012, 0.012, M.nail); }
    };
    if (key.startsWith('window')) {
      const sill = 0.85, head = 1.95, a0 = 0.12, a1 = 0.88;
      B2(0, 0, 0, 1, 1, sill, fm, 0.004);
      B2(0, 0, head, 1, 1, WH, fm, 0.004);
      B2(0, 0, sill, a0, 1, head, fm, 0.004); B2(a1, 0, sill, 1, 1, head, fm, 0.004);
      if (key === 'window_broken') {
        // cristales rotos por el suelo, a los dos lados
        for (let k = 0; k < 9; k++) {
          const side = k % 2 ? 1 : -1, a = 0.15 + R() * 0.7, b = 0.5 + side * (0.56 + R() * 0.3), rot = R() * 3.1;
          s.obox([...P2(a, b, 0.004)], [Math.cos(rot), Math.sin(rot), 0], [-Math.sin(rot), Math.cos(rot), 0], [0, 0, 1], 0.02 + R() * 0.03, 0.012 + R() * 0.02, 0.003, M.shard, 0.001);
        }
      }
      if (low) return s;
      const fr = M.frame;
      B2(a0, 0.44, sill, a1, 0.56, sill + 0.06, fr, 0.01); B2(a0, 0.44, head - 0.06, a1, 0.56, head, fr, 0.01);
      B2(a0, 0.44, sill, a0 + 0.06, 0.56, head, fr, 0.01); B2(a1 - 0.06, 0.44, sill, a1, 0.56, head, fr, 0.01);
      // repisa exterior de hormigón y alféizar interior
      B2(0.08, bI(-0.43), sill - 0.07, 0.92, bI(-0.57), sill, M.sillC, 0.012);
      B2(0.1, bI(0.06), sill - 0.03, 0.9, bI(0.55), sill + 0.005, M.stool, 0.01);
      if (key === 'window' || key === 'window_barr') {
        B2(a0 + 0.06, 0.495, sill + 0.06, a1 - 0.06, 0.505, head - 0.06, M.glass, 0);
        B2(a0 + 0.04, 0.47, (sill + head) / 2 - 0.025, a1 - 0.04, 0.53, (sill + head) / 2 + 0.025, fr, 0.006);
        B2(0.488, 0.48, sill + 0.06, 0.512, 0.52, head - 0.06, fr, 0.004);
      } else {
        // dientes de cristal que quedan en el marco
        const tri = (p, q, r2) => {
          const pts = [p, q, r2], pl = [];
          for (let k = 0; k < 3; k++) {
            const A = pts[k], B = pts[(k + 1) % 3], C = pts[(k + 2) % 3];
            let na = B[1] - A[1], nz = -(B[0] - A[0]);
            const l = Math.hypot(na, nz) || 1; na /= l; nz /= l;
            if (na * (C[0] - A[0]) + nz * (C[1] - A[1]) > 0) { na = -na; nz = -nz; }
            pl.push(X ? [na, 0, nz, na * A[0] + nz * A[1]] : [0, na, nz, na * A[0] + nz * A[1]]);
          }
          pl.push(X ? [0, -1, 0, -0.494] : [-1, 0, 0, -0.494]); pl.push(X ? [0, 1, 0, 0.506] : [1, 0, 0, 0.506]);
          const amin = Math.min(p[0], q[0], r2[0]), amax = Math.max(p[0], q[0], r2[0]), zmin = Math.min(p[1], q[1], r2[1]), zmax = Math.max(p[1], q[1], r2[1]);
          s.poly(pl, X ? [amin, 0.494, zmin, amax, 0.506, zmax] : [0.494, amin, zmin, 0.506, amax, zmax], M.shard);
        };
        const g0 = a0 + 0.06, g1 = a1 - 0.06, zb = sill + 0.06, zt = head - 0.06;
        for (let k = 0; k < 4; k++) { const a = g0 + R() * (g1 - g0 - 0.14), w = 0.06 + R() * 0.1; tri([a, zb], [a + w, zb], [a + w * R(), zb + 0.1 + R() * 0.3]); }
        for (let k = 0; k < 3; k++) { const a = g0 + R() * (g1 - g0 - 0.14), w = 0.06 + R() * 0.12; tri([a, zt], [a + w, zt], [a + w * R(), zt - 0.08 - R() * 0.25]); }
        tri([g0, zb + 0.2], [g0, zb + 0.5], [g0 + 0.08 + R() * 0.12, zb + 0.3 + R() * 0.2]);
        tri([g1, zt - 0.4], [g1, zt - 0.1], [g1 - 0.08 - R() * 0.1, zt - 0.3]);
      }
      if (o.house) {
        // cortinas con pliegues y barra
        const cm = M.curtain[((o.wp || 0) + v) % M.curtain.length], bc = bI(0.56), rodB = bI(0.6);
        s.cyl(P2(-0.02, rodB, head + 0.12), P2(1.02, rodB, head + 0.12), 0.014, M.rod);
        const panel = (p0, p1, z0) => {
          const n = 5, w = (p1 - p0) / n;
          for (let k = 0; k < n; k++) {
            const a = p0 + (k + 0.5) * w, bb = bc + inS * (k % 2 ? 0.016 : -0.01);
            s.cap(P2(a, bb, z0 + w * 0.6), P2(a, bb, head + 0.1), w * 0.62, cm);
          }
        };
        panel(0.0, 0.28, sill - 0.12);
        panel(0.72, 1.0, key === 'window_broken' ? sill + 0.3 : sill - 0.12);
      } else if (key === 'window' && ((o.wp || 0) + v) % 3 === 0) {
        // persiana veneciana medio bajada
        const bb = bI(0.1), zb = sill + 0.3 + (v % 3) * 0.18, tl = 0.55;
        B2(a0 + 0.06, bb - 0.03, head - 0.1, a1 - 0.06, bb + 0.03, head - 0.06, M.blind, 0.008);
        for (let z = head - 0.13; z > zb; z -= 0.042) s.obox(P2(0.5, bb, z), P2(1, 0, 0), P2(0, Math.cos(tl), Math.sin(tl)), P2(0, -Math.sin(tl), Math.cos(tl)), (a1 - a0) / 2 - 0.07, 0.022, 0.003, M.blind, 0.002);
        B2(a0 + 0.07, bb - 0.022, zb - 0.02, a1 - 0.07, bb + 0.022, zb + 0.005, M.blind, 0.006);
      }
      if (key === 'window_barr') {
        const pb = bI(0.1);
        plankAt(0.5, pb, sill + 0.2, 0.1, 0.48);
        plankAt(0.5, pb, sill + 0.56, -0.13, 0.48);
        plankAt(0.5, pb, sill + 0.9, 0.06, 0.48);
      }
    } else {
      // puertas
      const top = 2.12, da0 = 0.12, da1 = 0.88;
      B2(0, 0, top, 1, 1, WH, fm, 0.004);
      B2(0, 0, 0, da0, 1, top, fm, 0.004); B2(da1, 0, 0, 1, 1, top, fm, 0.004);
      const metal = key === 'door_metal', house = !!o.house;
      const frameM = house ? M.trim : mat('paint', '#7f878d');
      // forro del hueco y tapajuntas en las dos caras
      B2(da0, 0, 0, da0 + 0.035, 1, top, frameM, 0.004); B2(da1 - 0.035, 0, 0, da1, 1, top, frameM, 0.004); B2(da0, 0, top - 0.035, da1, 1, top, frameM, 0.004);
      for (const [b0, b1] of [[-0.016, 0.0], [1.0, 1.016]]) {
        B2(da0 - 0.07, b0, 0, da0 + 0.005, b1, top + 0.07, frameM, 0.006);
        B2(da1 - 0.005, b0, 0, da1 + 0.07, b1, top + 0.07, frameM, 0.006);
        B2(da0 - 0.07, b0, top - 0.005, da1 + 0.07, b1, top + 0.07, frameM, 0.006);
      }
      B2(da0, 0.3, 0, da1, 0.7, 0.025, M.dwood, 0.005);   // umbral
      if (low) return s;   // vista recortada: sólo el hueco, sin la hoja
      const leafCol = metal ? '#5d6b78' : house ? ['#7b5232', '#6a4426', '#8a5f3a', '#5e3f22', '#94704a'][(o.vs || 0) % 5] : '#857c70';
      const leafM = metal ? mat('metal', leafCol, { s: 0.35, rust: 0.1 }) : house ? mat('wood', leafCol, { ax: 'z' }) : mat('paint', leafCol);
      if (key === 'door_open') {
        const b0 = 0.5, b1 = 0.5 + inS * 0.76;
        B2(da0 + 0.035, b0, 0.01, da0 + 0.085, b1, top - 0.04, leafM, 0.008);
        if (house) for (const [z0, z1] of [[0.12, 0.72], [0.82, 1.42], [1.52, 1.98]]) B2(da0 + 0.083, 0.5 + inS * 0.1, z0, da0 + 0.095, 0.5 + inS * 0.66, z1, leafM, 0.01);
        if (!low) { const k = P2(da0 + 0.12, 0.5 + inS * 0.66, 0.98); s.ell(k[0], k[1], k[2], 0.028, 0.028, 0.028, M.brass); B2(da0 + 0.083, 0.5 + inS * 0.63, 0.94, da0 + 0.098, 0.5 + inS * 0.69, 1.02, M.brass, 0.008); }
      } else {
        B2(da0 + 0.035, 0.47, 0.01, da1 - 0.035, 0.53, top - 0.035, leafM, 0.008);
        if (metal) {
          B2(0.38, 0.528, 1.25, 0.62, 0.537, 1.75, M.frameD, 0.004);
          B2(0.4, 0.534, 1.27, 0.6, 0.539, 1.73, M.wired, 0.002);
          B2(da0 + 0.06, 0.53, 0.04, da1 - 0.06, 0.537, 0.3, M.steel, 0.003);
        } else if (house) {
          for (const [z0, z1] of [[0.12, 0.72], [0.82, 1.42], [1.52, 1.98]]) for (const [p0, p1] of [[da0 + 0.09, 0.485], [0.515, da1 - 0.09]]) B2(p0, 0.53, z0, p1, 0.542, z1, leafM, 0.012);
        } else {
          B2(0.24, 0.528, 0.95, 0.76, 0.537, 1.9, M.frameD, 0.004);
          B2(0.26, 0.534, 0.97, 0.74, 0.539, 1.88, M.glass, 0);
          if (!low) B2(0.2, 0.545, 0.93, 0.8, 0.575, 0.98, M.chrome, 0.012);
        }
        if (!low) {
          const k = P2(da1 - 0.1, 0.57, 0.98);
          s.ell(k[0], k[1], k[2], 0.028, 0.028, 0.028, metal ? M.chrome : M.brass);
          B2(da1 - 0.13, 0.53, 0.94, da1 - 0.07, 0.546, 1.02, metal ? M.chrome : M.brass, 0.008);
          if (key === 'door_locked') B2(da1 - 0.125, 0.53, 1.16, da1 - 0.075, 0.55, 1.21, M.brass, 0.008);
        }
        if (key === 'door_barr') {
          const pb = bI(0.1);
          plankAt(0.5, pb, 0.35, 0.12, 0.46); plankAt(0.5, pb, 0.85, -0.1, 0.46); plankAt(0.5, pb, 1.35, 0.08, 0.46); plankAt(0.5, pb, 1.8, -0.06, 0.46);
        }
      }
    }
    return s;
  }

  // ------------------------------------------------------------ vallas
  function fenceScene(key, o) {
    const s = scn();
    const X = o.or === 'x';
    const B2 = (a0, b0, z0, a1, b1, z1, m, bev = 0.015) => X ? s.B(a0, b0, z0, a1, b1, z1, m, bev) : s.B(b0, a0, z0, b1, a1, z1, m, bev);
    const P2 = (a, b, z) => X ? [a, b, z] : [b, a, z];
    const N2 = (na, nb, nz, d) => X ? [na, nb, nz, d] : [nb, na, nz, d];
    if (key === 'fence_wood') {
      const pm = mat('wood', '#8a7556', { ax: 'z' }), rm = mat('wood', '#7f6a4c', { ax: X ? 'x' : 'y' });
      B2(0, 0.44, 0, 0.09, 0.56, 1.12, pm); B2(0.91, 0.44, 0, 1, 0.56, 1.12, pm);
      s.ell(...P2(0.045, 0.5, 1.12), 0.05, 0.05, 0.03, pm);
      B2(0, 0.56, 0.24, 1, 0.6, 0.33, rm); B2(0, 0.56, 0.74, 1, 0.6, 0.83, rm);
      // tablas terminadas en punta
      for (let k = 0; k < 6; k++) {
        const p0 = 0.1 + k * 0.135, p1 = p0 + 0.095, ac = (p0 + p1) / 2, tp = 0.98 + (k % 2) * 0.03, sl = 1.1;
        const pl = [N2(-1, 0, 0, -p0), N2(1, 0, 0, p1), N2(0, -1, 0, -0.6), N2(0, 1, 0, 0.625), [0, 0, -1, -0.03], N2(-sl, 0, 1, tp - sl * ac), N2(sl, 0, 1, tp + sl * ac)];
        s.poly(pl, X ? [p0, 0.6, 0.03, p1, 0.625, tp] : [0.6, p0, 0.03, 0.625, p1, tp], pm);
      }
    } else {
      const pm = mat('metal', '#8f9aa3', { rust: 0.12 });
      s.cyl(P2(0.04, 0.5, 0), P2(0.04, 0.5, 1.75), 0.03, pm); s.cyl(P2(0.96, 0.5, 0), P2(0.96, 0.5, 1.75), 0.03, pm);
      s.ell(...P2(0.04, 0.5, 1.76), 0.035, 0.035, 0.02, pm); s.ell(...P2(0.96, 0.5, 1.76), 0.035, 0.035, 0.02, pm);
      B2(0, 0.495, 0.05, 1, 0.505, 1.65, mat('mesh', '#9aa6ae'), 0);
      s.cyl(add3(P2(0, 0.5, 0), [0, 0, 1.68]), add3(P2(1, 0.5, 0), [0, 0, 1.68]), 0.02, pm);
      s.cyl(add3(P2(0, 0.5, 0), [0, 0, 0.08]), add3(P2(1, 0.5, 0), [0, 0, 0.08]), 0.012, pm);
    }
    return s;
  }

  // ------------------------------------------------------------ vegetación
  const v3add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], v3mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const v3nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const v3crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // dirección desviada un ángulo "ang" de d, girada "rot" alrededor de d
  function deviate(d, ang, rot) {
    const ref = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const e1 = v3nrm(v3crs(d, ref)), e2 = v3crs(d, e1);
    const c = Math.cos(ang), sn = Math.sin(ang);
    return v3nrm(v3add(v3mul(d, c), v3add(v3mul(e1, sn * Math.cos(rot)), v3mul(e2, sn * Math.sin(rot)))));
  }
  // ramas recursivas; devuelve las puntas (para colgar el follaje)
  function branches(s, a, dir, len, r, depth, R, ends, m, up) {
    const b = v3add(a, v3mul(dir, len));
    s.rc(a, b, r, r * 0.72, m);
    if (depth === 0) { ends.push([b, dir]); return; }
    const n = depth > 2 ? 2 + (R() < 0.5 ? 1 : 0) : 2 + (R() < 0.3 ? 1 : 0);
    const rot0 = R() * 6.2832;
    for (let k = 0; k < n; k++) {
      let nd = deviate(dir, 0.38 + R() * 0.5, rot0 + k * 6.2832 / n + R() * 0.6);
      nd = v3nrm(v3add(nd, [0, 0, up]));
      branches(s, b, nd, len * (0.66 + R() * 0.14), r * 0.66, depth - 1, R, ends, m, up);
    }
  }
  // racimo de hojas: muchas bolas pequeñas alrededor de un punto (huecos, luz y sombra entre ellas)
  function leafCluster(s, c, rad, n, pal, R, up) {
    for (let j = 0; j < n; j++) {
      const u = R() * 2 - 1 + up, ph = R() * 6.2832, rh = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u)));
      const d = rad * (0.35 + R() * 0.65), r0 = rad * (0.26 + R() * 0.2);
      s.ell(c[0] + Math.cos(ph) * rh * d, c[1] + Math.sin(ph) * rh * d, c[2] + Math.min(1, u) * d * 0.7, r0, r0, r0 * 0.78, pal[Math.floor(R() * pal.length)]);
    }
  }
  // árboles de hoja: 0-2 verdes de distinta forma, 3 otoñal, 4 seco
  function treeScene(v) {
    const s = scn(), R = rnd(v * 31 + 7), kind = v % 5;
    const bark = kind === 1 ? mat('bark', '#8f8a7f') : M.bark;
    const th = 0.95 + R() * 0.3;
    for (let k = 0; k < 5; k++) { const a = k * 1.2566 + R() * 0.6; s.rc([0.5, 0.5, 0.12], [0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24, -0.01], 0.06, 0.018, bark); }
    const lean = [(R() - 0.5) * 0.12, (R() - 0.5) * 0.12, 1];
    const top = v3add([0.5, 0.5, 0], v3mul(v3nrm(lean), th));
    s.rc([0.5, 0.5, -0.02], top, 0.12, 0.085, bark);
    const ends = [];
    const depth = kind === 4 ? 4 : 3;
    const nb = 3 + (R() < 0.5 ? 1 : 0);
    for (let k = 0; k < nb; k++) {
      const d = v3nrm([Math.cos(k * 6.2832 / nb + R()) * 0.75, Math.sin(k * 6.2832 / nb + R()) * 0.75, 0.75 + R() * 0.35]);
      branches(s, top, d, kind === 1 ? 0.5 : 0.56, 0.075, depth, R, ends, bark, kind === 1 ? 0.35 : 0.18);
    }
    branches(s, top, [0, 0, 1], 0.5, 0.07, depth - 1, R, ends, bark, 0.2);
    if (kind === 4) return s;   // árbol seco: sólo ramas
    const pal = TREEPAL[kind === 3 ? 3 : kind];
    // núcleo de la copa (oscuro) y racimos en cada punta
    let cx = 0, cy = 0, cz = 0;
    for (const [e] of ends) { cx += e[0]; cy += e[1]; cz += e[2]; }
    cx /= ends.length; cy /= ends.length; cz /= ends.length;
    s.ell(cx, cy, cz - 0.05, 0.55, 0.55, 0.42, pal[2]);
    for (const [e] of ends) leafCluster(s, e, 0.28 + R() * 0.08, 7, pal, R, 0.25);
    return s;
  }
  function pineScene(v) {
    const s = scn(), R = rnd(v * 17 + 3);
    const H = 3.2 + R() * 0.5;
    for (let k = 0; k < 4; k++) { const a = k * 1.5708 + R() * 0.5; s.rc([0.5, 0.5, 0.1], [0.5 + Math.cos(a) * 0.17, 0.5 + Math.sin(a) * 0.17, -0.01], 0.05, 0.018, M.pbark); }
    s.rc([0.5, 0.5, -0.02], [0.5, 0.5, H * 0.9], 0.095, 0.025, M.pbark);
    const tiers = 9;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1), z = 0.5 + t * (H - 0.8), rad = 0.9 * (1 - t) + 0.14;
      const nbr = Math.max(4, 8 - Math.floor(t * 5));
      s.ell(0.5, 0.5, z + 0.02, rad * 0.42, rad * 0.42, 0.2, M.needles[3]);
      for (let j = 0; j < nbr; j++) {
        // rama caída con "almohadillas" de agujas a lo largo
        const a = j / nbr * 6.2832 + R() * 0.5 + k * 0.7, ca = Math.cos(a), sa = Math.sin(a);
        const d = v3nrm([ca, sa, -0.32 - R() * 0.15]), e = v3add([0.5, 0.5, z + 0.04], v3mul(d, rad));
        s.rc([0.5, 0.5, z + 0.04], e, 0.016, 0.006, M.pbark);
        for (let q = 0; q < 3; q++) {
          const f = 0.35 + q * 0.28, c = v3add([0.5, 0.5, z + 0.04], v3mul(d, rad * f));
          s.oell(c, d, [-sa, ca, 0], v3crs(d, [-sa, ca, 0]), rad * 0.2 + 0.05, 0.075 + 0.03 * (1 - f), 0.05, M.needles[Math.floor(R() * 4)]);
        }
      }
    }
    s.ell(0.5, 0.5, H + 0.02, 0.07, 0.07, 0.26, M.needles[1]);
    return s;
  }
  function bushScene(v, berry) {
    const s = scn(), R = rnd(v * 13 + 11), pal = TREEPAL[(v + 1) % 3];
    s.ell(0.5, 0.5, 0.26, 0.27, 0.27, 0.22, pal[2]);
    for (let k = 0; k < 5; k++) { const a = R() * 6.2832, rr = 0.06 + R() * 0.16; leafCluster(s, [0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.22 + R() * 0.26], 0.17, 6, pal, R, 0.2); }
    if (berry) for (let k = 0; k < 22; k++) { const a = R() * 6.2832, rr = 0.24 + R() * 0.14; s.ell(0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.18 + R() * 0.4, 0.03, 0.03, 0.03, M.berry); }
    return s;
  }

  // ------------------------------------------------------------ vehículos
  const CARC = ['#7e2f2a', '#2f4a6c', '#bfc1c2', '#2b2c30', '#a08a4a', '#3d5a43', '#5a4766', '#74787c', '#d8d6d0', '#4a3d30', '#6a8094', '#8a5236'];
  function carScene(v, alongY) {
    const s = scn(), R = rnd(v * 53 + 11);
    const rust = v % 3 === 0 ? 0.22 : v % 3 === 1 ? 0.08 : 0.02;
    const body = mat('metal', CARC[v % CARC.length], { s: 0.55, sh: 40, rust, dust: 0.3 + (v % 4) * 0.08, grime: 0.55 });
    const broken = v % 4 === 1;
    const x0 = 0.04, x1 = 1.96, y0 = 0.09, y1 = 0.91;
    // carrocería (redondeada) y bajos
    s.box(x0, y0, 0.19, x1, y1, 0.58, body, 0.13);
    s.box(x0 + 0.15, y0 + 0.06, 0.12, x1 - 0.15, y1 - 0.06, 0.22, M.trimC, 0.02);
    // habitáculo: cristales con parabrisas y luneta inclinados
    const cz0 = 0.56, cz1 = 1.0, xf = 1.42, xr = 0.5, kf = (cz1 - cz0) / 0.34, kr = (cz1 - cz0) / 0.26;
    const yi0 = y0 + 0.06, yi1 = y1 - 0.06;
    s.poly([[0, 0, -1, -cz0], [0, 0, 1, cz1], [0, -1, 0, -yi0], [0, 1, 0, yi1], [kf, 0, 1, cz0 + kf * xf], [-kr, 0, 1, cz0 - kr * xr]], [xr, yi0, cz0, xf, yi1, cz1], broken ? mat('glass', '#2b3a44', { a: 0.38 }) : M.dglass);
    // techo y montantes
    const rf0 = xr + (cz1 - cz0) / kr, rf1 = xf - (cz1 - cz0) / kf;
    s.box(rf0 - 0.03, yi0 - 0.005, cz1 - 0.035, rf1 + 0.03, yi1 + 0.005, cz1 + 0.035, body, 0.035);
    for (const yy of [yi0 - 0.006, yi1 - 0.016]) {
      s.box(0.95, yy, cz0, 1.0, yy + 0.022, cz1, body, 0.006);
      s.obox([(xf + rf1) / 2, yy + 0.011, (cz0 + cz1) / 2], [rf1 - xf, 0, cz1 - cz0], [0, 1, 0], [cz1 - cz0, 0, xf - rf1], Math.hypot(rf1 - xf, cz1 - cz0) / 2, 0.011, 0.025, body, 0.006);
      s.obox([(xr + rf0) / 2, yy + 0.011, (cz0 + cz1) / 2], [rf0 - xr, 0, cz1 - cz0], [0, 1, 0], [-(cz1 - cz0), 0, rf0 - xr], Math.hypot(rf0 - xr, cz1 - cz0) / 2, 0.011, 0.035, body, 0.006);
    }
    // asientos y volante (se ven a través de los cristales)
    for (const [ya, yb] of [[0.2, 0.46], [0.54, 0.8]]) { s.box(0.98, ya, 0.4, 1.2, yb, 0.62, M.seat, 0.04); s.box(0.92, ya, 0.55, 0.99, yb, 0.95, M.seat, 0.04); }
    s.box(0.52, 0.2, 0.4, 0.82, 0.8, 0.6, M.seat, 0.04); s.box(0.5, 0.2, 0.55, 0.57, 0.8, 0.92, M.seat, 0.04);
    // ruedas (neumático, llanta, tapacubos) y pasos de rueda
    for (const x of [0.43, 1.53]) for (const sg of [-1, 1]) {
      const yb = sg < 0 ? y0 : y1, yf = yb + sg * 0.008;     // cara de la carrocería y cara exterior del neumático
      s.cyl([x, yf - sg * 0.138, 0.18], [x, yf, 0.18], 0.175, M.tire);
      s.cyl([x, yf - sg * 0.02, 0.18], [x, yf + sg * 0.004, 0.18], 0.105, M.steel);
      s.cyl([x, yf + sg * 0.004, 0.18], [x, yf + sg * 0.009, 0.18], 0.04, M.dsteel);
      s.ell(x, yb, 0.2, 0.215, 0.005, 0.215, M.trimC, [[0, 0, 1, -0.05]]);
    }
    // paragolpes, rejilla, faros, pilotos y matrículas
    s.box(x1 - 0.05, y0 + 0.01, 0.2, x1 + 0.03, y1 - 0.01, 0.34, M.trimC, 0.03);
    s.box(x0 - 0.03, y0 + 0.01, 0.2, x0 + 0.05, y1 - 0.01, 0.34, M.trimC, 0.03);
    s.box(x1 - 0.02, 0.3, 0.38, x1 + 0.005, 0.7, 0.5, M.trimC, 0.01);
    s.box(x1 - 0.03, y0 + 0.05, 0.42, x1 + 0.006, y0 + 0.2, 0.53, M.lamp, 0.02); s.box(x1 - 0.03, y1 - 0.2, 0.42, x1 + 0.006, y1 - 0.05, 0.53, M.lamp, 0.02);
    s.box(x0 - 0.006, y0 + 0.05, 0.43, x0 + 0.03, y0 + 0.19, 0.54, M.tailL, 0.02); s.box(x0 - 0.006, y1 - 0.19, 0.43, x0 + 0.03, y1 - 0.05, 0.54, M.tailL, 0.02);
    s.box(x1 + 0.03, 0.39, 0.23, x1 + 0.036, 0.61, 0.3, M.plate, 0.004); s.box(x0 - 0.036, 0.39, 0.36, x0 - 0.03, 0.61, 0.43, M.plate, 0.004);
    // retrovisores, juntas de las puertas y tiradores (en los dos lados)
    for (const [ys, sg] of [[y0, -1], [y1, 1]]) {
      s.box(xf - 0.06, ys + sg * 0.005, 0.6, xf + 0.02, ys + sg * 0.075, 0.68, body, 0.02);
      for (const xs of [0.97, 1.4]) s.box(xs, sg < 0 ? ys - 0.003 : ys - 0.002, 0.24, xs + 0.007, sg < 0 ? ys + 0.002 : ys + 0.003, 0.58, M.trimC, 0.001);
      for (const xs of [0.8, 1.22]) s.box(xs, sg < 0 ? ys - 0.008 : ys - 0.002, 0.5, xs + 0.07, sg < 0 ? ys + 0.002 : ys + 0.008, 0.53, M.chrome, 0.005);
    }
    if (broken) for (let k = 0; k < 7; k++) { const rot = R() * 3, a = 0.7 + R() * 0.8, b = R() < 0.5 ? y0 - 0.05 - R() * 0.2 : y1 + 0.05 + R() * 0.2; s.obox([a, b, 0.004], [Math.cos(rot), Math.sin(rot), 0], [-Math.sin(rot), Math.cos(rot), 0], [0, 0, 1], 0.02 + R() * 0.02, 0.012 + R() * 0.015, 0.003, M.shard, 0.001); }
    if (alongY) rotScene(s, 1);   // (x, y) → (1 - y, x): pasa a ocupar y ∈ [0, 2]
    return s;
  }

  // ------------------------------------------------------------ muebles y objetos (frente hacia +y)
  const F = {
    fridge(s) {
      s.B(0.12, 0.14, 0, 0.88, 0.86, 1.9, M.white, 0.06);
      s.B(0.12, 0.855, 1.22, 0.88, 0.87, 1.24, M.dsteel, 0.002);
      s.B(0.74, 0.86, 1.35, 0.78, 0.9, 1.7, M.chrome, 0.012); s.B(0.74, 0.86, 0.6, 0.78, 0.9, 1.1, M.chrome, 0.012);
      s.B(0.14, 0.12, 0, 0.86, 0.2, 0.08, M.black, 0.01);
      s.B(0.3, 0.858, 1.5, 0.4, 0.862, 1.62, mat('paper', '#f2e9c8'), 0.001); s.B(0.42, 0.858, 1.44, 0.5, 0.862, 1.56, mat('paper', '#cfe0f0'), 0.001);
    },
    cupboard(s) { s.B(0.08, 0.12, 0, 0.92, 0.86, 1.8, M.wood, 0.02); for (const [a, b] of [[0.11, 0.49], [0.51, 0.89]]) { s.B(a, 0.855, 0.1, b, 0.875, 1.7, M.woodY, 0.02); s.B(a + 0.05, 0.87, 0.2, b - 0.05, 0.882, 1.6, M.woodY, 0.02); } s.B(0.44, 0.875, 0.85, 0.47, 0.9, 1.0, M.brass, 0.01); s.B(0.53, 0.875, 0.85, 0.56, 0.9, 1.0, M.brass, 0.01); s.B(0.06, 0.1, 1.8, 0.94, 0.88, 1.86, M.dwood, 0.015); },
    counter(s, o) {
      s.B(0.02, 0.06, 0.06, 0.98, 0.92, 0.86, M.lwood, 0.02); s.B(0.0, 0.03, 0.86, 1.0, 0.97, 0.93, M.counterTop, 0.015); s.B(0.04, 0.9, 0, 0.96, 0.92, 0.08, M.dwood, 0.005);
      for (const z of [0.6, 0.32]) { s.B(0.06, 0.915, z, 0.94, 0.93, z + 0.22, M.lwoodY, 0.015); s.B(0.42, 0.93, z + 0.1, 0.58, 0.95, z + 0.13, M.chrome, 0.005); }
      const v = (o && o.v) || 0;
      if (v % 4 === 0) { s.B(0.18, 0.2, 0.93, 0.62, 0.6, 1.2, M.white, 0.02); s.B(0.22, 0.6, 0.97, 0.5, 0.605, 1.16, M.dglass, 0.004); s.B(0.53, 0.6, 0.99, 0.59, 0.606, 1.14, M.dsteel, 0.003); }
      else if (v % 4 === 1) { s.cyl([0.3, 0.45, 0.93], [0.3, 0.45, 1.12], 0.07, M.steel); s.cap([0.36, 0.45, 1.08], [0.42, 0.45, 1.0], 0.012, M.black); s.B(0.5, 0.25, 0.93, 0.85, 0.6, 0.95, mat('wood', '#c9a274', { ax: 'x' }), 0.01); }
      else if (v % 4 === 2) { for (let k = 0; k < 3; k++) s.cyl([0.25 + k * 0.12, 0.35, 0.93], [0.25 + k * 0.12, 0.35, 1.08 + k * 0.03], 0.04, mat('plastic', ['#c9a227', '#b52d25', '#e8e2d0'][k])); }
    },
    stove(s) { s.B(0.06, 0.08, 0, 0.94, 0.92, 0.88, M.enamel, 0.03); s.B(0.06, 0.08, 0.88, 0.94, 0.92, 0.9, M.black, 0.01); for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) { s.cyl([u, v, 0.9], [u, v, 0.92], 0.12, M.dsteel); s.cyl([u, v, 0.92], [u, v, 0.925], 0.06, M.black); } s.B(0.18, 0.915, 0.15, 0.82, 0.93, 0.6, M.dglass, 0.02); s.B(0.2, 0.93, 0.66, 0.8, 0.95, 0.69, M.chrome, 0.005); s.B(0.06, 0.06, 0.9, 0.94, 0.14, 1.1, M.enamel, 0.02); for (const u of [0.2, 0.35, 0.65, 0.8]) s.cyl([u, 0.14, 1.0], [u, 0.17, 1.0], 0.025, M.black); },
    sink(s) { F.counter(s, { v: 3 }); s.B(0.24, 0.24, 0.8, 0.76, 0.76, 0.935, M.steel, 0.03); s.B(0.29, 0.29, 0.78, 0.71, 0.71, 0.95, mat('metal', '#6f7b84'), 0.05); s.cyl([0.5, 0.15, 0.93], [0.5, 0.15, 1.2], 0.025, M.chrome); s.cap([0.5, 0.15, 1.2], [0.5, 0.36, 1.18], 0.022, M.chrome); },
    table(s, o) {
      for (const [u, v] of [[0.12, 0.12], [0.82, 0.12], [0.12, 0.82], [0.82, 0.82]]) s.B(u, v, 0, u + 0.06, v + 0.06, 0.72, M.dwoodZ, 0.01);
      s.B(0.05, 0.05, 0.72, 0.95, 0.95, 0.79, M.wood, 0.02);
      // sillas metidas bajo la mesa
      for (const sg of [-1, 1]) {
        const yb = sg < 0 ? 0.02 : 0.94, ys = sg < 0 ? 0.04 : 0.62, ye = sg < 0 ? 0.38 : 0.96;
        for (const u of [0.32, 0.64]) s.B(u, yb, 0, u + 0.04, yb + 0.04, 1.05, M.dwoodZ, 0.008);
        s.B(0.3, yb, 0.82, 0.7, yb + 0.04, 1.05, M.dwood, 0.01);
        s.B(0.3, ys, 0.44, 0.7, ye, 0.49, M.dwood, 0.01);
      }
      const v = (o && o.v) || 0;
      if (v % 3 === 0) { s.cyl([0.35, 0.4, 0.79], [0.35, 0.4, 0.81], 0.1, M.porcelain); s.cyl([0.65, 0.6, 0.79], [0.65, 0.6, 0.81], 0.1, M.porcelain); s.cyl([0.55, 0.3, 0.79], [0.55, 0.3, 1.02], 0.035, mat('glass', '#4f7a3a', { a: 0.85 })); }
      else if (v % 3 === 1) s.B(0.3, 0.3, 0.79, 0.62, 0.52, 0.8, mat('paper', '#ece8dc'), 0.001);
    },
    sofa(s, o) {
      const c = mat('fabric', ['#6b4f7c', '#7a5a3a', '#3f5a6b', '#7a3f3f', '#5a6b4a'][o.v % 5]);
      for (const [u, v] of [[0.1, 0.12], [0.86, 0.12], [0.1, 0.82], [0.86, 0.82]]) s.B(u, v, 0, u + 0.04, v + 0.04, 0.1, M.dwood, 0.005);
      s.B(0.06, 0.08, 0.08, 0.94, 0.9, 0.4, c, 0.07); s.B(0.06, 0.08, 0.3, 0.94, 0.3, 0.98, c, 0.09);
      s.B(0.03, 0.18, 0.3, 0.17, 0.9, 0.7, c, 0.07); s.B(0.83, 0.18, 0.3, 0.97, 0.9, 0.7, c, 0.07);
      for (const [a, b] of [[0.17, 0.5], [0.5, 0.83]]) { s.B(a, 0.28, 0.4, b, 0.89, 0.56, c, 0.08); s.B(a + 0.01, 0.26, 0.55, b - 0.01, 0.4, 0.92, c, 0.08); }
      if (o.v % 2) s.B(0.62, 0.42, 0.56, 0.8, 0.58, 0.72, mat('fabric', '#c9b27a'), 0.06);
    },
    bed(s, o) {
      const duv = mat('fabric', ['#4a6fa5', '#a54a4a', '#5a8a5a', '#8a7a5a', '#6b5a8a'][o.v % 5]);
      s.B(0.03, 0.03, 0.1, 0.97, 0.97, 0.3, M.dwood, 0.02);
      s.B(0.03, 0.02, 0.0, 0.97, 0.1, 1.05, M.dwoodY, 0.03); s.B(0.08, 0.1, 0.45, 0.92, 0.12, 0.95, M.dwoodY, 0.02);
      for (const u of [0.03, 0.91]) s.B(u, 0.9, 0, u + 0.06, 0.97, 0.4, M.dwoodZ, 0.01);
      s.B(0.06, 0.1, 0.3, 0.94, 0.95, 0.48, M.fabricW, 0.06);
      s.B(0.04, 0.4, 0.4, 0.96, 0.98, 0.56, duv, 0.08);
      for (let k = 0; k < 4; k++) s.cap([0.08, 0.5 + k * 0.12, 0.555], [0.92, 0.52 + k * 0.12, 0.56], 0.025, duv);
      s.B(0.05, 0.36, 0.5, 0.95, 0.46, 0.6, M.fabricW, 0.04);
      s.ell(0.3, 0.22, 0.55, 0.17, 0.1, 0.07, M.pillow); s.ell(0.7, 0.22, 0.55, 0.17, 0.1, 0.07, M.pillow);
    },
    wardrobe(s) { s.B(0.08, 0.16, 0.06, 0.92, 0.84, 2.0, M.dwood, 0.02); for (const [a, b] of [[0.1, 0.49], [0.51, 0.9]]) { s.B(a, 0.835, 0.1, b, 0.855, 1.92, M.dwoodY, 0.02); s.B(a + 0.05, 0.85, 0.2, b - 0.05, 0.862, 1.0, M.dwoodY, 0.02); s.B(a + 0.05, 0.85, 1.1, b - 0.05, 0.862, 1.82, M.dwoodY, 0.02); } s.B(0.44, 0.86, 0.9, 0.47, 0.885, 1.1, M.brass, 0.01); s.B(0.53, 0.86, 0.9, 0.56, 0.885, 1.1, M.brass, 0.01); s.B(0.06, 0.14, 1.98, 0.94, 0.86, 2.06, M.dwood, 0.02); for (const [u, v] of [[0.1, 0.18], [0.85, 0.18], [0.1, 0.78], [0.85, 0.78]]) s.B(u, v, 0, u + 0.05, v + 0.05, 0.07, M.dwood, 0.01); },
    dresser(s, o) {
      s.B(0.1, 0.2, 0.05, 0.9, 0.8, 0.88, M.wood, 0.02); s.B(0.08, 0.18, 0.88, 0.92, 0.82, 0.92, M.dwood, 0.012);
      for (const z of [0.1, 0.37, 0.63]) { s.B(0.13, 0.795, z, 0.87, 0.815, z + 0.23, M.woodY, 0.02); s.B(0.45, 0.815, z + 0.1, 0.55, 0.835, z + 0.14, M.brass, 0.005); }
      for (const [u, v] of [[0.12, 0.22], [0.83, 0.22], [0.12, 0.73], [0.83, 0.73]]) s.B(u, v, 0, u + 0.05, v + 0.05, 0.06, M.dwood, 0.01);
      if ((o && o.v || 0) % 2) { s.cyl([0.3, 0.45, 0.92], [0.3, 0.45, 1.2], 0.025, M.brass); s.cyl([0.3, 0.45, 0.92], [0.3, 0.45, 0.95], 0.08, M.brass); s.cyl([0.3, 0.45, 1.15], [0.3, 0.45, 1.36], 0.12, mat('fabric', '#efe3c4')); }
      else s.B(0.3, 0.3, 0.92, 0.42, 0.42, 1.16, mat('porcelain', '#c9d8e0'), 0.04);
    },
    bookshelf(s, o) { s.B(0.06, 0.26, 0, 0.94, 0.74, 1.9, M.dwood, 0.015); const R = rnd(o.v + 3), cols = ['#a83232', '#32508a', '#3f8a45', '#c9a227', '#7a4a8a', '#d9d9d9', '#b5651d', '#2a2a2a']; for (const z of [0.1, 0.55, 1.0, 1.45]) { s.B(0.1, 0.28, z - 0.04, 0.9, 0.745, z, M.dwood, 0.005); let x = 0.12; while (x < 0.86) { const w = 0.035 + R() * 0.04, h = 0.24 + R() * 0.13; if (R() < 0.08) { x += w + 0.02; continue; } s.B(x, 0.32 + R() * 0.04, z, Math.min(0.88, x + w), 0.72, z + h, mat('paint', cols[Math.floor(R() * cols.length)]), 0.006); x += w + 0.004; } } },
    tv(s) {
      s.B(0.08, 0.3, 0.04, 0.92, 0.72, 0.5, M.dwood, 0.02); s.B(0.12, 0.715, 0.1, 0.48, 0.73, 0.44, M.dwoodY, 0.01); s.B(0.52, 0.715, 0.1, 0.88, 0.73, 0.44, M.dwoodY, 0.01);
      s.B(0.4, 0.45, 0.5, 0.6, 0.58, 0.53, M.black, 0.01); s.B(0.47, 0.5, 0.53, 0.53, 0.54, 0.62, M.black, 0.005);
      s.B(0.04, 0.5, 0.6, 0.96, 0.55, 1.15, M.black, 0.015); s.B(0.07, 0.548, 0.63, 0.93, 0.553, 1.12, M.screen, 0.003);
    },
    toilet(s) { s.B(0.28, 0.08, 0.45, 0.72, 0.28, 0.92, M.porcelain, 0.05); s.B(0.26, 0.07, 0.9, 0.74, 0.29, 0.95, M.porcelain, 0.03); s.cyl([0.5, 0.5, 0], [0.5, 0.45, 0.32], 0.13, M.porcelain); s.ell(0.5, 0.55, 0.36, 0.2, 0.26, 0.1, M.porcelain); s.ell(0.5, 0.55, 0.44, 0.18, 0.24, 0.025, mat('plastic', '#eceeef')); s.B(0.62, 0.27, 0.82, 0.68, 0.3, 0.85, M.chrome, 0.005); },
    medcab(s) { s.B(0.2, 0.3, 0.0, 0.8, 0.7, 1.35, M.white, 0.03); s.B(0.22, 0.695, 0.05, 0.78, 0.705, 1.3, M.white, 0.02); s.B(0.44, 0.705, 0.82, 0.56, 0.715, 1.12, M.red, 0.005); s.B(0.36, 0.705, 0.91, 0.64, 0.715, 1.03, M.red, 0.005); },
    desk(s, o) { s.B(0.62, 0.15, 0, 0.94, 0.85, 0.7, M.wood, 0.015); for (const z of [0.1, 0.4]) { s.B(0.64, 0.845, z, 0.92, 0.86, z + 0.25, M.woodY, 0.015); s.B(0.74, 0.86, z + 0.12, 0.82, 0.875, z + 0.15, M.chrome, 0.004); } s.B(0.08, 0.17, 0, 0.14, 0.23, 0.7, M.dwoodZ, 0.01); s.B(0.08, 0.77, 0, 0.14, 0.83, 0.7, M.dwoodZ, 0.01); s.B(0.05, 0.13, 0.7, 0.96, 0.87, 0.77, M.wood, 0.015); if (o.v % 2) { s.B(0.25, 0.25, 0.77, 0.6, 0.3, 1.05, M.black, 0.02); s.B(0.27, 0.3, 0.8, 0.58, 0.305, 1.03, M.screen, 0.003); s.B(0.38, 0.22, 0.77, 0.47, 0.3, 0.8, M.black, 0.005); s.B(0.24, 0.45, 0.77, 0.56, 0.6, 0.79, M.black, 0.006); } else { s.B(0.2, 0.35, 0.77, 0.45, 0.62, 0.79, M.fabricW, 0.003); s.B(0.24, 0.38, 0.79, 0.5, 0.66, 0.795, mat('paper', '#f4f1e6'), 0.001); } },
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
          if (R() < 0.78) { if (R() < 0.35) s.cyl([x + w / 2, 0.5, z], [x + w / 2, 0.5, z + h], w / 2, c); else s.B(x, 0.28 + R() * 0.1, z, Math.min(0.9, x + w), 0.7, z + h, c, 0.008); }
          x += w + 0.015;
        }
      }
    },
    crate(s) { s.B(0.1, 0.1, 0, 0.9, 0.9, 0.82, M.plank, 0.01); for (const z of [0.02, 0.72]) { s.B(0.08, 0.08, z, 0.92, 0.12, z + 0.09, M.dwood, 0.008); s.B(0.08, 0.88, z, 0.92, 0.92, z + 0.09, M.dwood, 0.008); s.B(0.88, 0.08, z, 0.92, 0.92, z + 0.09, M.dwoodY, 0.008); s.B(0.08, 0.08, z, 0.12, 0.92, z + 0.09, M.dwoodY, 0.008); } },
    cardbox(s) { s.B(0.18, 0.2, 0, 0.82, 0.8, 0.58, M.cardboard, 0.012); s.B(0.46, 0.19, 0.4, 0.54, 0.81, 0.585, M.tape, 0.004); s.B(0.17, 0.47, 0.4, 0.83, 0.53, 0.585, M.tape, 0.004); s.B(0.3, 0.33, 0, 0.62, 0.62, 0.0, M.cardboard, 0); },
    milcrate(s) { s.B(0.06, 0.14, 0, 0.94, 0.86, 0.68, M.olive, 0.03); s.B(0.04, 0.12, 0.6, 0.96, 0.88, 0.72, mat('paint', '#46512d'), 0.03); s.B(0.1, 0.86, 0.22, 0.4, 0.875, 0.42, mat('paint', '#d8d8c8'), 0.003); s.B(0.02, 0.4, 0.4, 0.06, 0.6, 0.48, M.black, 0.01); s.B(0.94, 0.4, 0.4, 0.98, 0.6, 0.48, M.black, 0.01); },
    gunlocker(s) { s.B(0.12, 0.18, 0, 0.88, 0.82, 2.0, M.gunGreen, 0.02); s.B(0.14, 0.815, 0.05, 0.495, 0.83, 1.95, M.gunGreen, 0.01); s.B(0.505, 0.815, 0.05, 0.86, 0.83, 1.95, M.gunGreen, 0.01); s.B(0.53, 0.83, 0.9, 0.6, 0.85, 1.1, M.chrome, 0.01); s.B(0.12, 0.81, 1.6, 0.88, 0.835, 1.7, M.yellow, 0.004); },
    toolbox(s) { s.B(0.14, 0.2, 0.12, 0.86, 0.8, 1.05, M.red, 0.02); for (const z of [0.18, 0.4, 0.62, 0.84]) { s.B(0.16, 0.795, z, 0.84, 0.81, z + 0.19, M.red, 0.01); s.B(0.38, 0.81, z + 0.12, 0.62, 0.825, z + 0.15, M.chrome, 0.004); } s.B(0.12, 0.18, 1.05, 0.88, 0.82, 1.09, M.black, 0.01); for (const [u, v] of [[0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]]) s.cyl([u, v - 0.03, 0.06], [u, v + 0.03, 0.06], 0.06, M.rubber); },
    trash(s) { const c = mat('metal', '#4f5d4f', { s: 0.3, rust: 0.15 }); s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.82], 0.26, c); for (const z of [0.2, 0.5]) s.cyl([0.5, 0.5, z], [0.5, 0.5, z + 0.03], 0.27, c); s.cyl([0.5, 0.5, 0.82], [0.5, 0.5, 0.88], 0.29, c); s.B(0.45, 0.42, 0.88, 0.55, 0.58, 0.94, M.dsteel, 0.01); },
    vending(s, o) { s.B(0.1, 0.16, 0, 0.9, 0.84, 1.95, M.red, 0.03); s.B(0.14, 0.835, 0.55, 0.62, 0.845, 1.85, M.dglass, 0.004); const R = rnd(o.v + 41), cols = ['#e0b13a', '#3d6fa8', '#3f8a45', '#e8e2d0', '#d9702b', '#d12f2f']; for (const z of [0.62, 0.92, 1.22, 1.52]) for (let x = 0.17; x < 0.58; x += 0.08) if (R() < 0.85) s.B(x, 0.7, z, x + 0.06, 0.8, z + 0.2, mat('plastic', cols[Math.floor(R() * 6)]), 0.008); s.B(0.68, 0.835, 1.0, 0.84, 0.85, 1.35, M.steel, 0.005); s.B(0.18, 0.835, 0.12, 0.6, 0.85, 0.38, M.black, 0.01); },
    register(s) { s.B(0.04, 0.1, 0, 0.96, 0.9, 0.92, mat('wood', '#7a6248', { ax: 'x' }), 0.02); s.B(0.02, 0.08, 0.92, 0.98, 0.92, 0.98, M.granite, 0.01); s.B(0.3, 0.32, 0.98, 0.7, 0.68, 1.12, M.black, 0.02); s.B(0.35, 0.4, 1.12, 0.65, 0.48, 1.32, M.black, 0.01); s.B(0.37, 0.48, 1.15, 0.63, 0.485, 1.29, mat('emit', '#5fbf7a'), 0.003); },
    freezer(s) { s.B(0.04, 0.1, 0, 0.96, 0.9, 0.9, M.white, 0.04); s.B(0.08, 0.14, 0.9, 0.92, 0.86, 0.93, M.glass, 0.005); s.B(0.04, 0.88, 0.08, 0.96, 0.905, 0.16, M.blue, 0.004); for (let x = 0.12; x < 0.85; x += 0.12) s.B(x, 0.2, 0.7, x + 0.09, 0.8, 0.86, mat('plastic', ['#c0392b', '#e8e2d0', '#d9a441'][Math.floor(x * 10) % 3]), 0.01); },
    medshelf(s, o) { s.B(0.04, 0.22, 0, 0.96, 0.78, 1.6, M.white, 0.015); const R = rnd(o.v + 23), cols = ['#ffffff', '#7fd1c3', '#d43b3b', '#e6e04a', '#9bd0f0']; for (const z of [0.1, 0.6, 1.1]) { s.B(0.06, 0.24, z - 0.03, 0.94, 0.79, z, M.white, 0.005); for (let x = 0.1; x < 0.86; x += 0.1) if (R() < 0.8) s.B(x, 0.35, z, x + 0.08, 0.7, z + 0.12 + R() * 0.15, mat('plastic', cols[Math.floor(R() * 5)]), 0.008); } s.B(0.44, 0.78, 1.45, 0.56, 0.79, 1.55, M.red, 0.003); },
    hospbed(s) { for (const [u, v] of [[0.1, 0.06], [0.84, 0.06], [0.1, 0.88], [0.84, 0.88]]) { s.cyl([u + 0.03, v + 0.03, 0.06], [u + 0.03, v + 0.03, 0.5], 0.025, M.chrome); s.ell(u + 0.03, v + 0.03, 0.04, 0.04, 0.04, 0.04, M.black); } s.B(0.08, 0.04, 0.48, 0.92, 0.96, 0.54, M.steel, 0.01); s.B(0.1, 0.06, 0.54, 0.9, 0.94, 0.68, M.fabricW, 0.05); s.B(0.1, 0.45, 0.66, 0.9, 0.94, 0.72, mat('fabric', '#9bd0c8'), 0.04); s.ell(0.5, 0.2, 0.72, 0.22, 0.1, 0.06, M.pillow); s.B(0.08, 0.02, 0.54, 0.92, 0.06, 1.0, M.steel, 0.01); s.cyl([0.06, 0.04, 0.54], [0.06, 0.96, 0.54], 0.015, M.chrome); },
    workbench(s) { for (const [u, v] of [[0.06, 0.18], [0.88, 0.18], [0.06, 0.76], [0.88, 0.76]]) s.B(u, v, 0, u + 0.07, v + 0.07, 0.82, M.dwoodZ, 0.01); s.B(0.02, 0.14, 0.82, 0.98, 0.86, 0.92, M.plank, 0.015); s.B(0.04, 0.16, 0.25, 0.96, 0.84, 0.29, M.dwood, 0.01); s.B(0.15, 0.3, 0.92, 0.4, 0.4, 1.0, M.red, 0.02); s.B(0.55, 0.5, 0.92, 0.82, 0.56, 0.97, M.steel, 0.01); s.cap([0.7, 0.3, 0.95], [0.9, 0.36, 0.95], 0.02, M.wood); s.B(0.1, 0.18, 0.92, 0.18, 0.14, 1.6, M.plankZ, 0.01); },
    barrel(s, o) { const c = mat('metal', ['#3f6f8f', '#7a4a2a', '#4a5a3a', '#8a3a2a'][o.v % 4], { s: 0.35, rust: 0.15 }); s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.95], 0.27, c); for (const z of [0.05, 0.32, 0.62, 0.9]) s.cyl([0.5, 0.5, z], [0.5, 0.5, z + 0.04], 0.285, mat('metal', '#3a3a3a', { s: 0.3 })); s.cyl([0.58, 0.42, 0.95], [0.58, 0.42, 0.97], 0.04, M.dsteel); },
    gaspump(s) { s.B(0.26, 0.3, 0, 0.74, 0.7, 0.12, M.conc, 0.02); s.B(0.3, 0.33, 0.12, 0.7, 0.67, 1.6, M.red, 0.04); s.B(0.32, 0.665, 0.95, 0.68, 0.675, 1.45, mat('plastic', '#e8eef2'), 0.005); s.B(0.36, 0.675, 1.08, 0.64, 0.68, 1.32, M.screen, 0.003); s.B(0.28, 0.31, 1.6, 0.72, 0.69, 1.72, mat('plastic', '#f0f0f0'), 0.02); s.cap([0.7, 0.5, 1.1], [0.78, 0.5, 0.5], 0.025, M.black); s.B(0.7, 0.42, 0.95, 0.78, 0.58, 1.12, M.black, 0.02); },
    tent(s, o) {
      const c = o.v % 2 ? M.canvas : mat('fabric', '#3f6f5a');
      s.poly([[0, 0, -1, 0], [-1, 0, 0, -0.04], [1, 0, 0, 0.96], [0, -2.5, 1, -0.15], [0, 2.5, 1, 2.35]], [0.04, 0.06, 0, 0.96, 0.94, 1.1], c);
      s.B(0.94, 0.38, 0, 0.97, 0.62, 0.62, mat('fabric', '#2a1a10'), 0);
      s.cyl([0.04, 0.5, 0], [0.04, 0.5, 1.12], 0.015, M.dwood); s.cyl([0.96, 0.5, 0], [0.96, 0.5, 1.12], 0.015, M.dwood);
      s.cap([0.96, 0.5, 1.12], [1.2, 0.5, 0.0], 0.005, M.straw); s.cap([0.04, 0.5, 1.12], [-0.2, 0.5, 0.0], 0.005, M.straw);
    },
    sleepbag(s) { s.B(0.15, 0.25, 0, 0.88, 0.75, 0.12, M.sleep, 0.05); s.ell(0.22, 0.5, 0.12, 0.08, 0.2, 0.06, M.pillow); for (let k = 0; k < 4; k++) s.cap([0.35 + k * 0.13, 0.26, 0.1], [0.35 + k * 0.13, 0.74, 0.1], 0.025, M.sleep); },
    chest(s) { s.B(0.14, 0.2, 0, 0.86, 0.8, 0.56, M.plank, 0.02); s.B(0.12, 0.18, 0.56, 0.88, 0.82, 0.7, M.dwood, 0.03); for (const x of [0.2, 0.75]) s.B(x, 0.17, 0, x + 0.05, 0.83, 0.72, M.dsteel, 0.005); s.B(0.45, 0.82, 0.42, 0.55, 0.84, 0.6, M.brass, 0.005); },
    fire_off(s) { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; s.ell(0.5 + Math.cos(a) * 0.33, 0.5 + Math.sin(a) * 0.33, 0.06, 0.08, 0.07, 0.07, k % 2 ? M.rock : M.rock2); } s.cyl([0.28, 0.5, 0.07], [0.72, 0.5, 0.1], 0.05, M.bark); s.cyl([0.5, 0.28, 0.12], [0.5, 0.72, 0.09], 0.05, M.bark); s.ell(0.5, 0.5, 0.02, 0.22, 0.22, 0.02, mat('soil', '#2a2420')); },
    fire_on(s) { F.fire_off(s); s.ell(0.5, 0.5, 0.1, 0.12, 0.12, 0.05, mat('emit', '#ff8a2a')); },
    collector(s) { s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.85], 0.24, mat('plastic', '#3f6f8f')); s.cyl([0.5, 0.5, 0.85], [0.5, 0.5, 1.02], 0.36, mat('plastic', '#8fa3b3')); s.cyl([0.5, 0.5, 1.02], [0.5, 0.5, 1.03], 0.3, mat('glass', '#3d8fc0', { a: 0.9 })); for (const z of [0.2, 0.55]) s.cyl([0.5, 0.5, z], [0.5, 0.5, z + 0.04], 0.25, M.dsteel); },
    soil(s) { s.B(0.04, 0.04, 0, 0.96, 0.96, 0.07, M.soil, 0.02); for (let u = 0.15; u < 0.9; u += 0.2) s.B(u, 0.06, 0.07, u + 0.08, 0.94, 0.1, M.soil, 0.02); },
    crop(s, h, fruit) { F.soil(s); const R = rnd(Math.floor(h * 100)); for (const u of [0.25, 0.65]) for (const v of [0.22, 0.5, 0.78]) { s.cap([u, v, 0.07], [u, v, 0.07 + h], 0.012, M.leaves[1]); for (let k = 0; k < 3; k++) { const a = R() * 6.28; s.oell([u + Math.cos(a) * 0.05, v + Math.sin(a) * 0.05, 0.07 + h * (0.4 + k * 0.25)], [Math.cos(a), Math.sin(a), 0.3], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], 0.07 + h * 0.08, 0.035, 0.012, M.leaves[k % 4]); } if (fruit) s.ell(u + 0.03, v, 0.07 + h * 0.5, 0.035, 0.035, 0.035, mat('plastic', '#d9452b')); } },
    crop1(s) { F.crop(s, 0.12, false); }, crop2(s) { F.crop(s, 0.32, false); }, crop3(s) { F.crop(s, 0.5, true); },
    spikes(s) { const R = rnd(9); for (let u = 0.15; u < 0.9; u += 0.18) for (let v = 0.15; v < 0.9; v += 0.18) { const h = 0.32 + R() * 0.25; s.cap([u, v, 0], [u + (R() - 0.5) * 0.1, v + (R() - 0.5) * 0.1, h], 0.022, M.dwood); } s.B(0.08, 0.08, 0, 0.92, 0.92, 0.04, M.plank, 0.01); },
    pile(s) { s.ell(0.42, 0.45, 0.12, 0.2, 0.17, 0.14, mat('fabric', '#6a5a3a')); s.B(0.5, 0.42, 0, 0.78, 0.7, 0.18, M.cardboard, 0.02); s.cyl([0.3, 0.7, 0], [0.3, 0.7, 0.2], 0.05, mat('plastic', '#58a6e0')); s.ell(0.62, 0.3, 0.05, 0.08, 0.06, 0.05, mat('paper', '#d9d4c4')); },
    hay(s) { s.B(0.06, 0.08, 0, 0.94, 0.92, 0.85, M.hay, 0.08); for (const x of [0.28, 0.7]) s.B(x, 0.06, 0, x + 0.03, 0.94, 0.87, M.straw, 0.01); },
    well(s) { s.cyl([0.5, 0.5, 0], [0.5, 0.5, 0.65], 0.38, mat('rock', '#8b8d89')); s.cyl([0.5, 0.5, 0.6], [0.5, 0.5, 0.66], 0.3, mat('glass', '#1f4f70', { a: 1 })); s.B(0.1, 0.46, 0.6, 0.16, 0.54, 1.75, M.dwoodZ, 0.01); s.B(0.84, 0.46, 0.6, 0.9, 0.54, 1.75, M.dwoodZ, 0.01); s.poly([[0, 0, -1, -1.7], [0, -1.1667, 1, 1.4667], [0, 1.1667, 1, 2.6333], [-1, 0, 0, -0.04], [1, 0, 0, 0.96]], [0.04, 0.2, 1.7, 0.96, 0.8, 2.05], M.shingleR); s.cyl([0.2, 0.5, 1.4], [0.8, 0.5, 1.4], 0.04, M.dwood); s.cap([0.5, 0.5, 1.4], [0.5, 0.5, 0.9], 0.008, M.straw); s.cyl([0.5, 0.5, 0.8], [0.5, 0.5, 0.95], 0.06, M.dsteel); },
    rock(s, o) { const R = rnd(o.v + 5); for (let k = 0; k < 3; k++) { const a = R() * 6.28; s.oell([0.5 + Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15, 0.12], [Math.cos(a), Math.sin(a), 0.2], [-Math.sin(a), Math.cos(a), 0], [0, 0.2, 1], 0.22 + R() * 0.1, 0.17 + R() * 0.08, 0.16 + R() * 0.12, k ? M.rock : M.rock2); } },
  };

  // frente por defecto según el muro contiguo (lo calcula render.js) → f
  const FACED = new Set(['fridge', 'cupboard', 'counter', 'stove', 'sink', 'sofa', 'bed', 'wardrobe', 'dresser', 'bookshelf', 'tv', 'toilet', 'medcab', 'desk', 'filecab', 'locker', 'shelf', 'milcrate', 'gunlocker', 'toolbox', 'vending', 'register', 'freezer', 'medshelf', 'hospbed', 'workbench', 'gaspump', 'chest']);
  const SHADOWED = new Set(['tree', 'pine', 'bush', 'bush_berry', 'rock', 'car_a', 'car_b', 'fence_wood', 'fence_metal', 'trash', 'gaspump', 'tent', 'hay', 'well', 'barrel', 'crate', 'milcrate', 'collector', 'cardbox']);
  // sombra de contacto en el suelo: 'r' rectángulo, 'c' círculo
  const FOOT = { tree: 'c', pine: 'c', bush: 'c', bush_berry: 'c', barrel: 'c', trash: 'c', well: 'c', collector: 'c', rock: 'c', toilet: 'c' };
  for (const k of FACED) if (!FOOT[k]) FOOT[k] = 'r';
  for (const k of ['table', 'crate', 'cardbox', 'hay', 'chest', 'tent', 'sleepbag', 'pile']) FOOT[k] = 'r';

  // variante efectiva: lo que no cambia el dibujo no multiplica los sprites
  function normO(key, o) {
    let v = o.v || 0;
    if (key.startsWith('wall_')) v = wallDetail(key, o) ? v : 0;
    else if (key.startsWith('door')) v = 0;
    else if (key.startsWith('window')) v = key === 'window_broken' ? v % 4 : o.house ? v % 2 : v % 6;
    else if (key.startsWith('fence')) v = 0;
    else if (key === 'tree') v %= 5;
    else if (key === 'pine' || key === 'bush' || key === 'bush_berry') v %= 3;
    if (v === (o.v || 0)) return o;
    return Object.assign({}, o, { v });
  }
  function objScene(key, o) {
    o = normO(key, o);
    if (key.startsWith('wall_')) return wallScene(key, o);
    if (key.startsWith('door') || key.startsWith('window')) return openingScene(key, o);
    if (key.startsWith('fence')) return fenceScene(key, o);
    if (key === 'tree') return treeScene(o.v);
    if (key === 'pine') return pineScene(o.v);
    if (key === 'bush') return bushScene(o.v, false);
    if (key === 'bush_berry') return bushScene(o.v, true);
    if (key === 'car_a') return carScene(o.v || 0, false);
    if (key === 'car_b') return carScene(o.v || 0, true);
    const fn = F[key];
    if (!fn) return null;
    const s = scn();
    fn(s, o);
    return rotScene(s, FACED.has(key) ? (o.f || 0) : 0);
  }
  function objOptsFor(key) {
    if (key.startsWith('wall_') || key.startsWith('door') || key.startsWith('window')) return O_WALL;
    if (key.startsWith('fence')) return O_FENCE;
    if (key === 'tree' || key === 'pine' || key.startsWith('bush')) return O_TREE;
    if (key.startsWith('car_')) return O_CAR;
    return O_OBJ;
  }
  function objKey(key, o) { o = normO(key, o); return key + '|' + (o.or || '') + '|' + (o.wall || '') + '|' + (o.low ? 1 : 0) + '|' + (o.ix ? 1 : 0) + (o.iy ? 1 : 0) + '|' + (o.house ? 1 : 0) + (o.wp ?? '') + '|' + (o.vs ?? '') + '|' + (o.v ?? '') + '|' + (o.f || 0); }
  function objBuf(key, o) { const s = objScene(key, o); return s && s.p.length ? renderBuf(s, objOptsFor(key)) : null; }
  function shadowBufFor(key, o) { const s = objScene(key, Object.assign({}, o, { low: false })); return s && s.p.length ? shadowBuf(s, { scale: 1 }) : null; }

  // ------------------------------------------------------------ tejados
  const ROOFC = ['#5b3a33', '#465a6e', '#8d9296', '#3f4752', '#7a3b2e', '#4f6a44', '#6b4a36', '#3d4f3a', '#6a7078', '#4a5238'];
  function roofScene(style, ci, d0, d1, d2, d3, ac) {
    const s = new Scene(), base = WH;
    if (style === 'h') {
      const SL = 0.62, CAP = base + 0.1 + 1.55;
      const m = mat('shingle', ROOFC[ci % ROOFC.length]);
      // z <= base + 0.1 + SL * (distancia al borde) para cada borde
      const pl = [
        [-SL, 0, 1, base + 0.1 + SL * d0], [SL, 0, 1, base + 0.1 + SL * (d1 + 1)],
        [0, -SL, 1, base + 0.1 + SL * d2], [0, SL, 1, base + 0.1 + SL * (d3 + 1)],
        [0, 0, 1, CAP], [0, 0, -1, -base],
        [-1, 0, 0, 0], [1, 0, 0, 1], [0, -1, 0, 0], [0, 1, 0, 1],
      ];
      s.poly(pl, [0, 0, base, 1, 1, CAP], m);
      // aleros: tabica y canalón en los bordes exteriores
      const fas = M.fascia, gut = M.gut, gz = base + 0.08;
      if (!d0) { s.box(-0.035, 0, base - 0.02, 0.0, 1, base + 0.13, fas, 0.004); s.cyl([-0.065, 0, gz], [-0.065, 1, gz], 0.032, gut); }
      if (!d1) { s.box(1.0, 0, base - 0.02, 1.035, 1, base + 0.13, fas, 0.004); s.cyl([1.065, 0, gz], [1.065, 1, gz], 0.032, gut); }
      if (!d2) { s.box(0, -0.035, base - 0.02, 1, 0.0, base + 0.13, fas, 0.004); s.cyl([0, -0.065, gz], [1, -0.065, gz], 0.032, gut); }
      if (!d3) { s.box(0, 1.0, base - 0.02, 1, 1.035, base + 0.13, fas, 0.004); s.cyl([0, 1.065, gz], [1, 1.065, gz], 0.032, gut); }
      if (ac) {
        // chimenea de ladrillo
        const z1 = Math.min(CAP, base + 0.1 + SL * (Math.min(d0, d1, d2, d3) + 0.5)) + 0.6;
        s.box(0.36, 0.36, base, 0.64, 0.64, z1, M.brickExt, 0.01);
        s.box(0.33, 0.33, z1, 0.67, 0.67, z1 + 0.07, M.conc, 0.01);
        s.cyl([0.5, 0.5, z1 + 0.07], [0.5, 0.5, z1 + 0.12], 0.07, M.dsteel);
      }
    } else {
      const m = M.gravel, pm = mat('concrete', '#9a9890');
      s.box(0, 0, base - 0.05, 1, 1, base + 0.06, m, 0);
      if (!d0) s.box(0, 0, base, 0.12, 1, base + 0.3, pm, 0.01);
      if (!d1) s.box(0.88, 0, base, 1, 1, base + 0.3, pm, 0.01);
      if (!d2) s.box(0, 0, base, 1, 0.12, base + 0.3, pm, 0.01);
      if (!d3) s.box(0, 0.88, base, 1, 1, base + 0.3, pm, 0.01);
      if (ac) {
        s.box(0.2, 0.2, base + 0.06, 0.8, 0.8, base + 0.55, mat('metal', '#b5bcc2', { s: 0.4, rust: 0.08 }), 0.03);
        s.cyl([0.5, 0.5, base + 0.55], [0.5, 0.5, base + 0.57], 0.2, M.dsteel);
        for (let k = 0; k < 5; k++) s.box(0.21, 0.24 + k * 0.11, base + 0.15, 0.2, 0.3 + k * 0.11, base + 0.45, M.dsteel, 0.002);
      } else if (d0 > 0 && d1 > 0 && d2 > 0 && d3 > 0 && (ci + d0 * 3 + d2) % 7 === 0) {
        s.cyl([0.5, 0.5, base + 0.06], [0.5, 0.5, base + 0.32], 0.06, M.steel); s.cyl([0.5, 0.5, base + 0.32], [0.5, 0.5, base + 0.36], 0.1, M.steel);
      }
    }
    return s;
  }
  function roofBuf(style, ci, d0, d1, d2, d3, ac) { return renderBuf(roofScene(style, ci, d0, d1, d2, d3, ac), O_ROOF); }

  // ------------------------------------------------------------ detalles sueltos del suelo
  const TUFT = ['#4d7a33', '#5a8a3a', '#3f6a2a', '#6a8f3c', '#71883d'];
  const TUFTD = ['#8a8a4a', '#9a8f55', '#7a7a42', '#a89a5c'];
  function decoScene(k, v) {
    const s = scn(), R = rnd(v * 97 + 31 * k.length + 5);
    const blades = (n, cols, hmin, hmax, rad) => {
      for (let i = 0; i < n; i++) {
        const a = R() * 6.2832, rr = R() * rad, len = hmin + R() * (hmax - hmin);
        const bx = 0.5 + Math.cos(a) * rr, by = 0.5 + Math.sin(a) * rr;
        const lean = 0.2 + R() * 0.5, dir = a + (R() - 0.5) * 1.2, cx = Math.cos(dir), cy = Math.sin(dir);
        const mid = [bx + cx * len * lean * 0.35, by + cy * len * lean * 0.35, len * 0.55];
        const tip = [bx + cx * len * lean, by + cy * len * lean, len * (1 - lean * 0.3)];
        const m = mat('leaves', cols[Math.floor(R() * cols.length)]);
        s.cap([bx, by, 0], mid, 0.014, m); s.cap(mid, tip, 0.01, m);
      }
    };
    switch (k) {
      case 'tuft': blades(12 + Math.floor(R() * 6), TUFT, 0.12, 0.28, 0.06); break;
      case 'tuftD': blades(10 + Math.floor(R() * 5), TUFTD, 0.1, 0.24, 0.06); break;
      case 'weed': blades(7, ['#4a6a2c', '#5a7a34', '#6b7a3a'], 0.06, 0.15, 0.03); break;
      case 'flower': {
        blades(8, TUFT, 0.1, 0.2, 0.05);
        const fc = ['#f2efe6', '#e8c93a', '#a77ad1', '#d9553f', '#f0a0c0'][v % 5];
        for (let i = 0; i < 4; i++) {
          const a = R() * 6.28, rr = 0.02 + R() * 0.07, z = 0.14 + R() * 0.12, x = 0.5 + Math.cos(a) * rr, y = 0.5 + Math.sin(a) * rr;
          s.cap([x, y, 0], [x, y, z], 0.008, M.leaves[1]);
          s.ell(x, y, z + 0.012, 0.028, 0.028, 0.014, mat('plastic', fc)); s.ell(x, y, z + 0.022, 0.01, 0.01, 0.008, mat('plastic', '#e0b030'));
        }
        break;
      }
      case 'leaves': {
        const lc = ['#8a5a22', '#a8742a', '#6f4a20', '#b8902f', '#7a3a1c'];
        for (let i = 0; i < 7; i++) {
          const a = R() * 6.28, rr = R() * 0.2, rot = R() * 6.28, c = [0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, 0.007];
          s.oell(c, [Math.cos(rot), Math.sin(rot), (R() - 0.5) * 0.3], [-Math.sin(rot), Math.cos(rot), 0], [0, 0, 1], 0.042, 0.025, 0.005, mat('leaves', lc[Math.floor(R() * lc.length)]));
        }
        break;
      }
      case 'twigs':
        for (let i = 0; i < 3; i++) {
          const a = R() * 6.28, l = 0.12 + R() * 0.14, cx = 0.5 + (R() - 0.5) * 0.2, cy = 0.5 + (R() - 0.5) * 0.2, bA = a + 0.7;
          s.cap([cx - Math.cos(a) * l, cy - Math.sin(a) * l, 0.013], [cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.013], 0.013, M.bark);
          s.cap([cx, cy, 0.013], [cx + Math.cos(bA) * l * 0.5, cy + Math.sin(bA) * l * 0.5, 0.01], 0.008, M.bark);
        }
        break;
      case 'deadbush': {
        const ends = [], bm = mat('bark', '#6a5440');
        for (let k = 0; k < 3; k++) branches(s, [0.5, 0.5, 0], v3nrm([Math.cos(k * 2.1 + v) * 0.6, Math.sin(k * 2.1 + v) * 0.6, 1]), 0.12, 0.012, 2, R, ends, bm, 0.25);
        break;
      }
      case 'stones':
        for (let i = 0; i < 3; i++) { const a = R() * 6.28, rr = R() * 0.14, r0 = 0.03 + R() * 0.04; s.oell([0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr, r0 * 0.35], [Math.cos(a), Math.sin(a), 0.1], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], r0 * 1.2, r0, r0 * 0.7, i % 2 ? M.rock : M.rock2); }
        break;
      case 'litter': {
        const t = v % 4;
        if (t === 0 || t === 2) { const rot = R() * 3; s.obox([0.5, 0.5, 0.004], [Math.cos(rot), Math.sin(rot), 0.05], [-Math.sin(rot), Math.cos(rot), 0], [0, 0, 1], 0.08, 0.055, 0.003, mat('paper', '#e8e4d8'), 0.002); }
        if (t === 1 || t === 2) { const a = R() * 6.28; s.cyl([0.42, 0.55, 0.026], [0.42 + Math.cos(a) * 0.1, 0.55 + Math.sin(a) * 0.1, 0.026], 0.026, mat('metal', ['#b52d25', '#2c5b91', '#3a7046', '#d9b33a'][v % 4], { s: 0.6 })); }
        if (t === 3) { s.ell(0.5, 0.5, 0.03, 0.04, 0.035, 0.03, mat('paper', '#d9d4c4')); s.ell(0.6, 0.42, 0.02, 0.028, 0.025, 0.02, mat('paper', '#cfc8b4')); }
        break;
      }
    }
    return s;
  }
  function decoBuf(k, v) { const s = decoScene(k, v); return s.p.length ? renderBuf(s, O_DECO) : null; }
  // detalle del suelo para la casilla (x, y): [tipo, variante, dx, dy] o null; n = 0/1 (hasta dos por casilla)
  function decoFor(gk, x, y, n) {
    const hsh = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(n + 1, 83492791)) >>> 0;
    const r = (hsh % 1000) / 1000, v = (hsh >>> 10) & 3, ox = ((hsh >>> 12) & 255) / 255, oy = ((hsh >>> 20) & 255) / 255;
    let k = null;
    switch (gk) {
      case 'grass': k = r < 0.34 ? 'tuft' : r < 0.42 ? 'tuftD' : r < 0.47 ? 'flower' : r < 0.5 ? 'stones' : r < 0.515 ? 'deadbush' : null; break;
      case 'forest': k = r < 0.32 ? 'leaves' : r < 0.52 ? 'tuft' : r < 0.6 ? 'twigs' : r < 0.63 ? 'stones' : r < 0.68 ? 'deadbush' : null; break;
      case 'dirt': k = r < 0.1 ? 'stones' : r < 0.18 ? 'tuftD' : null; break;
      case 'field': k = r < 0.06 ? 'tuftD' : null; break;
      case 'sand': k = r < 0.05 ? 'stones' : null; break;
      case 'sidewalk': case 'road': case 'roadlv': case 'roadlh': case 'parking': case 'concrete': k = n ? null : r < 0.035 ? 'litter' : r < 0.07 ? 'weed' : null; break;
    }
    return k ? [k, v, 0.18 + ox * 0.64, 0.18 + oy * 0.64] : null;
  }
  // orden de "invasión" entre suelos (el de rango mayor se derrama sobre el menor)
  // (solo los suelos naturales, rango >= 3, invaden a otros)
  const EDGE_RANK = { water: 0, road: 1, roadlv: 1, roadlh: 1, parking: 1, concrete: 1, sidewalk: 2, dirt: 3, field: 3, sand: 3, grass: 4, forest: 5 };
  function edgeFrom(src, dst) { const a = EDGE_RANK[src], b = EDGE_RANK[dst]; return a !== undefined && b !== undefined && a >= 3 && a > b; }

  // ------------------------------------------------------------ hilo principal: cachés
  // cada pedido devuelve el sprite, null (no hay dibujo) o undefined (aún no está listo)
  const cache = new Map();
  let budget = 0, tb = 0;
  function setBudget(ms) { budget = ms; tb = performance.now(); }
  function want(key, job, prio, fn) {
    const sp = cache.get(key);
    if (sp !== undefined) return sp;
    if (typeof SPR !== 'undefined' && SPR.ok) {
      if (SPR.pending(key)) SPR.bump(key, prio);
      else SPR.request(key, job, prio, (r) => cache.set(key, r));
      return undefined;
    }
    if (prio > 1 && !(budget > 0 && performance.now() - tb < budget)) return undefined;
    let r = null;
    try { r = fn(); } catch (e) { console.error(e); }
    const s = r ? toCanvas(r) : null;
    cache.set(key, s);
    return s;
  }
  const ground = (k, vx, vy, fr = 0, prio = 1) => want('g' + k + vx + vy + fr, { t: 'ground', k, vx, vy, fr }, prio, () => groundBuf(k, vx, vy, fr));
  const edge = (k, side, vx, vy, prio = 1) => want('e' + k + side + vx + vy, { t: 'edge', k, side, vx, vy }, prio, () => edgeBuf(k, side, vx, vy));
  const overlay = (k, side, prio = 1) => want('v' + k + side, { t: 'ov', k, side }, prio, () => ovBuf(k, side));
  const obj = (key, o, prio = 1) => want('o' + objKey(key, o), { t: 'obj', k: key, o }, prio, () => objBuf(key, o));
  function objShadow(key, o, prio = 2) {
    if (!SHADOWED.has(key)) return null;
    const on = normO(key, o);
    return want('s' + key + '|' + (on.or || '') + '|' + (on.v ?? ''), { t: 'shadow', k: key, o }, prio, () => shadowBufFor(key, o));
  }
  const roof = (style, ci, d0, d1, d2, d3, ac, prio = 1) => want('r' + style + ci + '|' + d0 + d1 + d2 + d3 + (ac ? 'a' : ''), { t: 'roof', a: [style, ci, d0, d1, d2, d3, ac] }, prio, () => roofBuf(style, ci, d0, d1, d2, d3, ac));
  const deco = (k, v, prio = 2) => want('d' + k + v, { t: 'deco', k, v }, prio, () => decoBuf(k, v));

  return {
    // generación (también en los hilos de trabajo)
    groundBuf, edgeBuf, ovBuf, objBuf, shadowBufFor, roofBuf, decoBuf,
    // hilo principal
    ground, edge, overlay, obj, objShadow, roof, deco, decoFor, setBudget, objKey,
    FACED, SHADOWED, FOOT, EDGE_RANK, edgeFrom, ROOFC, cache, WH, LOWH,
  };
})();
if (typeof self !== 'undefined' && typeof window === 'undefined') self.ART = ART;
