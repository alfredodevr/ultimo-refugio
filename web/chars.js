// Último Refugio — personajes 3D: esqueleto, ropa, armas y animaciones.
'use strict';

const CH = (() => {
  const { Scene, render, mat } = R3;
  const DIRS = 16;

  // ------------------------------------------------------------ matemáticas
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const ease = (t) => t * t * (3 - 2 * t);
  // matriz de rotación yaw (Z) · pitch (Y, + inclina hacia delante) · roll (X)
  function rot(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // Ry(pitch): x' = x cp + z sp; z' = -x sp + z cp
    // Rx(roll):  y' = y cr - z sr; z' = y sr + z cr
    return [
      [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
      [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
      [-sp, cp * sr, cp * cr],
    ];
  }
  const mm = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const mv = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const col = (M, j) => [M[0][j], M[1][j], M[2][j]];

  function ik(S, T, l1, l2, pole) {
    const d0 = sub(T, S), d = len(d0) || 1e-4, n = mul(d0, 1 / d);
    const dc = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.01, d));
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    let p = sub(pole, mul(n, dot(pole, n))); p = nrm(p);
    return [add(add(S, mul(n, a)), mul(p, h)), add(S, mul(n, dc))];
  }

  // ------------------------------------------------------------ armas (modelos)
  // tipo de agarre: 1 = una mano, 2 = dos manos, 'p' pistola, 'r' rifle, 's' apuñalar, 't' lanzar
  const WEAP = {
    cuchillo: { g: 's', m: 'knife' }, cuchillo_caza: { g: 's', m: 'knife', big: 1 }, cuchillo_carnicero: { g: 1, m: 'cleaver' },
    sarten: { g: 1, m: 'pan' }, martillo: { g: 1, m: 'hammer' }, porra: { g: 1, m: 'baton' }, llave_inglesa: { g: 1, m: 'wrench' },
    tubo: { g: 1, m: 'pipe' }, palanca: { g: 1, m: 'crowbar' }, machete: { g: 1, m: 'machete' },
    bate: { g: 2, m: 'bat' }, bate_clavos: { g: 2, m: 'bat', nails: 1 }, bate_aluminio: { g: 2, m: 'bat', alu: 1 },
    pala: { g: 2, m: 'shovel' }, hacha_piedra: { g: 1, m: 'axe', stone: 1 }, hacha: { g: 2, m: 'axe' }, hacha_bombero: { g: 2, m: 'axe', fire: 1 },
    lanza: { g: 's2', m: 'spear' }, mazo: { g: 2, m: 'sledge' }, katana: { g: 2, m: 'katana' }, pico: { g: 2, m: 'pick' },
    palo_golf: { g: 2, m: 'golf' }, palo_hockey: { g: 2, m: 'hockey' }, motosierra: { g: 'c', m: 'chainsaw' },
    pistola: { g: 'p', m: 'pistol' }, revolver: { g: 'p', m: 'revolver' }, subfusil: { g: 'r', m: 'smg' },
    escopeta: { g: 'r', m: 'shotgun' }, escopeta_recortada: { g: 'p2', m: 'sawnoff' }, rifle_caza: { g: 'r', m: 'rifle' },
    fusil: { g: 'r', m: 'ar' }, ballesta: { g: 'r', m: 'crossbow' },
    molotov: { g: 't', m: 'molotov' }, despertador: { g: 't', m: 'clock' }, granada: { g: 't', m: 'grenade' },
    bomba_casera: { g: 't', m: 'pipebomb' }, bengala: { g: 't', m: 'flare' },
  };
  const M_ = {
    steel: mat('metal', '#b9c1c8', { s: 0.8, sh: 40 }), dsteel: mat('metal', '#5b6168', { s: 0.6 }), black: mat('metal', '#24262a', { s: 0.4 }),
    wood: mat('wood', '#9b6b3c', { ax: 'z' }), dwood: mat('wood', '#6b4524', { ax: 'z' }), rubber: mat('rubber', '#1d1e20'),
    red: mat('paint', '#b02a22'), alu: mat('metal', '#c9ccd0', { s: 0.9 }), orange: mat('plastic', '#e06a17'), olive: mat('paint', '#4f5a2e'),
    brass: mat('metal', '#c9a227', { s: 0.9 }), glass: mat('glass', '#6f9a5a', { a: 0.75 }), rag: mat('fabric', '#cdbb94'), stone: mat('rock', '#8a8a82'),
    tape: mat('fabric', '#8f9499'), flare: mat('plastic', '#d8261c'), green: mat('paint', '#3f5a2a'), gold: mat('metal', '#d9b648', { s: 1 }),
  };
  // dibuja el arma: g = punto de agarre, d = dirección (unitaria), u = vector "arriba" del arma
  function weaponPrims(s, id, g, d, u) {
    const w = WEAP[id]; if (!w) return;
    const sd = nrm(crs(d, u));          // lateral
    const P = (a, b = 0, c = 0) => add(add(add(g, mul(d, a)), mul(u, b)), mul(sd, c));
    const bx = (a0, a1, hb, hc, m, b0 = 0, c0 = 0) => s.obox(P((a0 + a1) / 2, b0, c0), d, u, sd, Math.abs(a1 - a0) / 2, hb, hc, m, 0.004);
    switch (w.m) {
      case 'knife': s.cap(P(-0.05), P(0.06), 0.016, M_.black); bx(0.06, w.big ? 0.26 : 0.22, 0.022, 0.004, M_.steel, 0.006); break;
      case 'cleaver': s.cap(P(-0.05), P(0.07), 0.017, M_.dwood); bx(0.07, 0.25, 0.05, 0.004, M_.steel, 0.025); break;
      case 'pan': s.cap(P(-0.08), P(0.14), 0.016, M_.black); s.cyl(P(0.26, -0.015), P(0.26, 0.02), 0.13, M_.black); break;
      case 'hammer': s.cap(P(-0.06), P(0.26), 0.016, M_.wood); bx(0.25, 0.31, 0.07, 0.02, M_.dsteel, 0.01); break;
      case 'baton': s.cap(P(-0.08), P(0.5), 0.022, M_.black); break;
      case 'wrench': s.cap(P(-0.05), P(0.3), 0.017, M_.steel); bx(0.28, 0.36, 0.045, 0.012, M_.steel, 0.02); break;
      case 'pipe': s.cap(P(-0.08), P(0.62), 0.022, M_.dsteel); break;
      case 'crowbar': s.cap(P(-0.08), P(0.6), 0.016, M_.red); s.cap(P(0.6), P(0.66, 0.06), 0.016, M_.red); break;
      case 'machete': s.cap(P(-0.06), P(0.08), 0.018, M_.black); bx(0.08, 0.55, 0.035, 0.004, M_.steel, 0.012); break;
      case 'bat': {
        const m = w.alu ? M_.alu : M_.wood;
        s.cap(P(-0.1), P(0.25), 0.02, w.alu ? M_.rubber : m); s.seg(P(0.2), P(0.72), 0.038, 0.038, m);
        if (w.nails) for (let k = 0; k < 7; k++) { const a = k * 2.4; s.cap(P(0.45 + k * 0.035, Math.cos(a) * 0.035, Math.sin(a) * 0.035), P(0.45 + k * 0.035, Math.cos(a) * 0.075, Math.sin(a) * 0.075), 0.004, M_.steel); }
        break;
      }
      case 'shovel': s.cap(P(-0.15), P(0.62), 0.018, M_.wood); bx(0.62, 0.86, 0.004, 0.08, M_.dsteel); break;
      case 'axe': {
        const L = w.fire ? 0.72 : w.stone ? 0.4 : 0.62;
        s.cap(P(-0.12), P(L), 0.019, w.fire ? M_.red : M_.wood);
        if (w.stone) s.ell(...P(L - 0.02, 0.04), 0.05, 0.05, 0.035, M_.stone);
        else { bx(L - 0.07, L + 0.03, 0.09, 0.012, w.fire ? M_.dsteel : M_.steel, 0.05); if (w.fire) bx(L - 0.05, L + 0.01, 0.05, 0.012, M_.dsteel, -0.06); }
        break;
      }
      case 'spear': s.cap(P(-0.5), P(0.95), 0.016, M_.wood); bx(0.95, 1.15, 0.025, 0.004, M_.steel); s.cap(P(0.9), P(0.97), 0.02, M_.tape); break;
      case 'sledge': s.cap(P(-0.15), P(0.72), 0.02, M_.wood); bx(0.68, 0.82, 0.11, 0.045, M_.dsteel); break;
      case 'katana': s.cap(P(-0.14), P(0.12), 0.019, M_.black); s.cyl(P(0.12), P(0.135), 0.035, M_.gold); bx(0.135, 0.95, 0.018, 0.004, M_.alu, 0.004); break;
      case 'pick': s.cap(P(-0.12), P(0.66), 0.019, M_.wood); s.cap(P(0.66, 0.22), P(0.66, -0.2, 0), 0.022, M_.dsteel); break;
      case 'golf': s.cap(P(-0.1), P(0.85), 0.012, M_.alu); bx(0.84, 0.9, 0.025, 0.05, M_.steel, -0.02, 0.03); break;
      case 'hockey': s.cap(P(-0.1), P(0.8), 0.016, M_.wood); bx(0.8, 0.84, 0.02, 0.14, M_.black, -0.03, 0.09); break;
      case 'chainsaw': bx(-0.12, 0.14, 0.09, 0.07, M_.orange); s.cap(P(-0.1, 0.12), P(0.06, 0.12), 0.015, M_.black); bx(0.14, 0.62, 0.04, 0.008, M_.steel); break;
      case 'pistol': bx(-0.02, 0.17, 0.028, 0.014, M_.black, 0.05); bx(-0.02, 0.04, 0.06, 0.013, M_.black, -0.01); break;
      case 'revolver': s.cyl(P(0.02, 0.05), P(0.24, 0.05), 0.012, M_.steel); s.cyl(P(0.0, 0.04), P(0.06, 0.04), 0.03, M_.steel); bx(-0.03, 0.03, 0.06, 0.014, M_.dwood, -0.02); break;
      case 'sawnoff': s.cyl(P(-0.02, 0.04), P(0.36, 0.04), 0.022, M_.dsteel); bx(-0.18, 0.02, 0.035, 0.02, M_.dwood, 0.0); break;
      case 'smg': bx(-0.1, 0.3, 0.035, 0.02, M_.black, 0.03); bx(0.02, 0.07, 0.11, 0.015, M_.black, -0.07); s.cyl(P(0.3, 0.035), P(0.38, 0.035), 0.01, M_.black); break;
      case 'shotgun': s.cyl(P(0.0, 0.03), P(0.82, 0.03), 0.02, M_.dsteel); bx(-0.45, 0.0, 0.05, 0.022, M_.dwood, -0.01); bx(0.25, 0.45, 0.022, 0.024, M_.dwood, 0.0); break;
      case 'rifle': s.cyl(P(0.0, 0.03), P(0.85, 0.03), 0.014, M_.dsteel); bx(-0.45, 0.35, 0.045, 0.022, M_.wood, -0.005); s.cyl(P(0.05, 0.085), P(0.35, 0.085), 0.025, M_.black); break;
      case 'ar': bx(-0.42, 0.42, 0.04, 0.022, M_.black, 0.02); s.cyl(P(0.4, 0.035), P(0.7, 0.035), 0.011, M_.black); bx(0.05, 0.12, 0.13, 0.017, M_.black, -0.08); bx(-0.12, -0.05, 0.07, 0.018, M_.black, -0.05); break;
      case 'crossbow': bx(-0.35, 0.4, 0.035, 0.03, M_.dwood); s.cap(P(0.38, 0.02, -0.3), P(0.38, 0.02, 0.3), 0.014, M_.black); s.cap(P(0.38, 0.02, -0.3), P(0.0, 0.03), 0.003, M_.rag); s.cap(P(0.38, 0.02, 0.3), P(0.0, 0.03), 0.003, M_.rag); break;
      case 'molotov': s.cyl(P(-0.02), P(0.12), 0.035, M_.glass); s.cyl(P(0.12), P(0.19), 0.013, M_.glass); s.ell(...P(0.21), 0.025, 0.025, 0.04, M_.rag); break;
      case 'clock': s.cyl(P(0.0, 0, -0.025), P(0.0, 0, 0.025), 0.05, M_.red); break;
      case 'grenade': s.ell(...P(0.04), 0.045, 0.04, 0.04, M_.olive); s.cyl(P(0.08), P(0.1), 0.015, M_.dsteel); break;
      case 'pipebomb': s.cyl(P(-0.05), P(0.15), 0.03, M_.dsteel); s.cap(P(0.15), P(0.2, 0.03), 0.004, M_.rag); break;
      case 'flare': s.cyl(P(-0.05), P(0.2), 0.018, M_.flare); break;
    }
  }

  // ------------------------------------------------------------ apariencias
  const SHIRTS = ['#b8352b', '#2f6aa8', '#3f7d45', '#c99c2a', '#6f4785', '#cf6b26', '#2a9488', '#d7d7d2'];
  const PANTS = ['#2f3d59', '#4b4337', '#2a3a2c', '#3a3e4a', '#5b4a35', '#22262e'];
  const SKINS = ['#e3b089', '#c48a5f', '#f0c8a2', '#8a5638'];
  const HAIRS = ['#2a1a0e', '#5a3a1e', '#b8902f', '#121212', '#6e2a12', '#cfcfcf'];
  const ZSKINS = ['#a7b38f', '#9aa88a', '#b2b09a', '#8f9e83', '#a99f8c', '#b8bca4'];
  const ZSHIRT = ['#6b6f5a', '#5a5f6b', '#7a5a4a', '#4f5d4f', '#6a4a5a', '#585858', '#7b7460', '#4a5a6a', '#8a7a68', '#5d4b40', '#6b6b78', '#4d5745'];
  const ZPANTS = ['#3a3d46', '#4a3a2a', '#2e3a2e', '#33333a', '#454036', '#2c2f38'];

  function lookPlayer(lk, armor, bag, weapon) {
    const L = {
      key: `p${lk}|${armor || ''}|${bag || ''}|${weapon || ''}`,
      skin: SKINS[lk % 4], shirt: SHIRTS[lk % 8], pants: PANTS[(lk * 5 + 1) % PANTS.length], hair: HAIRS[(lk * 3 + 1) % HAIRS.length],
      hs: [0, 1, 0, 3, 1, 0, 3, 1][lk % 8], beard: lk % 4 === 2, shoes: '#2a2420', sleeves: lk % 2 === 0 ? 'short' : 'long', weapon, seed: lk * 7 + 1,
    };
    if (armor === 'chaqueta_cuero') { L.jacket = '#3d2a1f'; L.sleeves = 'long'; }
    if (armor === 'chaqueta_bombero') { L.jacket = '#b6912a'; L.sleeves = 'long'; L.stripes = true; }
    if (armor === 'chaleco_policia') L.vest = '#1f2733';
    if (armor === 'chaleco_militar') { L.vest = '#4c5733'; L.helmet = '#4a5632'; }
    if (bag) L.bag = { mochila_improvisada: '#9a917c', mochila_escolar: '#3f7fbf', mochila_grande: '#c0562b', bolso_militar: '#55613a' }[bag] || '#555';
    return L;
  }
  function lookZombie(ty, v) {
    const L = {
      key: `z${ty}|${v % 24}`, zomb: true, skin: ZSKINS[v % ZSKINS.length], shirt: ZSHIRT[(v * 7) % ZSHIRT.length], pants: ZPANTS[(v * 3) % ZPANTS.length],
      hair: HAIRS[v % HAIRS.length], hs: [0, 1, 2, 0, 3, 1][v % 6], beard: v % 7 === 3, shoes: '#2a2420', sleeves: v % 3 === 0 ? 'long' : 'short',
      seed: v * 13 + ty * 101 + 5, blood: 0.28 + (v % 5) * 0.08, torn: 0.18 + (v % 4) * 0.06, limp: v % 3 === 0, tilt: (v % 5 - 2) * 0.12,
      noArm: v % 11 === 7 ? 'L' : '', fat: ty === 2, runner: ty === 1,
    };
    if (ty === 1) { L.shirt = '#7d2f2a'; L.hs = 1; }
    if (ty === 2) { L.shirt = '#7a7460'; L.sleeves = 'short'; }
    if (ty === 3) { L.shirt = '#27406b'; L.pants = '#1c2a44'; L.cap = '#1c2a44'; L.sleeves = 'short'; L.vest = v % 2 ? '#1f2733' : ''; }
    if (ty === 4) { L.shirt = '#5b6640'; L.pants = '#4a5232'; L.camo = true; L.helmet = '#4a5632'; L.sleeves = 'long'; L.vest = '#4c5733'; }
    return L;
  }

  function mats(L) {
    if (L._m) return L._m;
    const sk = R3.hexc(L.skin);
    const blood = L.zomb ? L.blood : 0;
    const cl = (c, ex = {}) => mat('cloth', c, Object.assign({ seed: L.seed % 97, bl: blood, torn: L.zomb ? L.torn : 0, sk }, ex));
    L._m = {
      head: mat('head', L.skin, { c2: L.hs === 2 ? undefined : L.hair, hs: L.hs, zomb: !!L.zomb, bl: L.zomb ? Math.min(0.55, blood + 0.15) : 0, seed: L.seed % 53, beard: L.beard }),
      skin: mat('skin', L.skin, { zomb: !!L.zomb, seed: L.seed % 41, bl: L.zomb ? blood * 0.8 : 0 }),
      shirt: cl(L.shirt, L.camo ? { camo: 1, c2: '#3d4a2a', c3: '#6b6a45' } : {}),
      jacket: L.jacket ? cl(L.jacket, { torn: 0 }) : null,
      pants: cl(L.pants, Object.assign({ torn: L.zomb ? L.torn * 0.6 : 0, bl: blood * 0.6 }, L.camo ? { camo: 1, c2: '#3d4a2a', c3: '#6b6a45' } : {})),
      shoes: mat('leather', L.shoes),
      hair: L.hair ? mat('hair', L.hair) : null,
      vest: L.vest ? mat('fabric', L.vest) : null,
      bag: L.bag ? mat('fabric', L.bag) : null,
      strap: mat('fabric', '#2b2b2b'),
      helmet: L.helmet ? mat('paint', L.helmet) : null,
      cap: L.cap ? mat('fabric', L.cap) : null,
      belt: mat('leather', '#2a1d14'),
      stump: mat('skin', '#7a1a14', { bl: 0.9, seed: 3 }),
      stripe: mat('paint', '#d8d8c8'),
    };
    return L._m;
  }

  // ------------------------------------------------------------ esqueleto → primitivas
  // Pose: { px,py,pz (pelvis), yaw,pitch,roll (pelvis), sy,sp,sr (columna), hy,hp,hr (cabeza),
  //         fL,fR (tobillos), hL,hR (manos) en el marco raíz, wd (dir. arma), two (dos manos), body: {pitch, pivot, lift} }
  function buildScene(L, P, heading) {
    const s = new Scene();
    const M = mats(L);
    const fat = L.fat ? 1.32 : 1;
    const ch = Math.cos(heading), sh = Math.sin(heading);
    // del marco raíz al mundo, aplicando primero la inclinación de todo el cuerpo (caídas)
    let Bp = null, piv = [0, 0, 0], lift = 0;
    if (P.body) { Bp = rot(0, P.body.pitch, P.body.roll || 0); piv = P.body.pivot || [0, 0, 0]; lift = P.body.lift || 0; }
    const W = (p) => {
      let q = p;
      if (Bp) { q = add(mv(Bp, sub(p, piv)), piv); q[2] += lift; }
      return [q[0] * ch - q[1] * sh, q[0] * sh + q[1] * ch, q[2]];
    };
    const Wd = (d) => { let q = d; if (Bp) q = mv(Bp, d); return [q[0] * ch - q[1] * sh, q[0] * sh + q[1] * ch, q[2]]; };

    const Mp = rot(P.yaw || 0, P.pitch || 0, P.roll || 0);
    const Mc = mm(Mp, rot(P.sy || 0, P.sp || 0, P.sr || 0));
    const Mh = mm(Mc, rot(P.hy || 0, P.hp || 0, P.hr || 0));
    const pel = [P.px || 0, P.py || 0, P.pz ?? 0.93];
    const base = add(pel, mv(Mp, [0, 0, 0.06]));
    const C = (v) => add(base, mv(Mc, v));
    const abd = C([0.0, 0, 0.08]), chest = C([0.005, 0, 0.27]);
    const shR = C([0, -0.17 * (L.fat ? 1.12 : 1), 0.4]), shL = C([0, 0.17 * (L.fat ? 1.12 : 1), 0.4]);
    const neck = C([0.0, 0, 0.47]);
    const head = add(neck, mv(Mh, [0.012, 0, 0.12]));
    const hipR = add(pel, mv(Mp, [0, -0.088 * fat, -0.04])), hipL = add(pel, mv(Mp, [0, 0.088 * fat, -0.04]));
    const fwdP = col(Mp, 0), upC = col(Mc, 2), fwdC = col(Mc, 0), leftC = col(Mc, 1);

    // piernas
    const legs = [];
    for (const [hip, ft, sg] of [[hipR, P.fR, -1], [hipL, P.fL, 1]]) {
      const ank = ft || [0, sg * 0.09, 0.075];
      const [knee, ank2] = ik(hip, ank, 0.42, 0.42, add(fwdP, [0, sg * 0.15, 0]));
      legs.push([hip, knee, ank2, sg]);
    }
    // brazos
    const arms = [];
    const relaxR = add(shR, mv(Mc, [0.03, -0.05, -0.52])), relaxL = add(shL, mv(Mc, [0.03, 0.05, -0.52]));
    for (const [sho, hd, sg] of [[shR, P.hR || relaxR, -1], [shL, P.hL || relaxL, 1]]) {
      const pole = add(add(mul(fwdC, -0.7), mul(upC, -0.6)), mul(leftC, sg * 0.5));
      const [elb, hand] = ik(sho, hd, 0.28, 0.27, pole);
      arms.push([sho, elb, hand, sg]);
    }

    // ---- primitivas
    const sleeveM = L.jacket ? M.jacket : M.shirt;
    const ext = (m) => m;
    // pelvis y torso
    s.oell(W(pel), Wd(col(Mp, 0)), Wd(col(Mp, 1)), Wd(col(Mp, 2)), 0.105 * fat, 0.155 * fat, 0.11, M.pants);
    s.oell(W(C([0, 0, 0.005])), Wd(fwdC), Wd(leftC), Wd(upC), 0.112 * fat, 0.162 * fat, 0.04, M.belt);
    s.oell(W(abd), Wd(fwdC), Wd(leftC), Wd(upC), (L.fat ? 0.2 : 0.105), 0.15 * fat, 0.13, ext(L.jacket ? M.jacket : M.shirt));
    s.oell(W(chest), Wd(fwdC), Wd(leftC), Wd(upC), 0.122 * (L.fat ? 1.25 : 1), 0.178 * fat, 0.17, ext(L.jacket ? M.jacket : M.shirt));
    if (L.stripes) { s.oell(W(C([0, 0, 0.12])), Wd(fwdC), Wd(leftC), Wd(upC), 0.118, 0.178, 0.025, M.stripe); }
    if (M.vest) s.oell(W(C([0.005, 0, 0.24])), Wd(fwdC), Wd(leftC), Wd(upC), 0.128 * (L.fat ? 1.25 : 1), 0.185 * fat, 0.17, M.vest, [[0, 0, -1, -0.82]]);
    // hombros
    s.ell(...W(add(shR, mv(Mc, [0, 0.015, -0.01]))), 0.056, 0.05, 0.055, sleeveM); s.ell(...W(add(shL, mv(Mc, [0, -0.015, -0.01]))), 0.056, 0.05, 0.055, sleeveM);
    // cuello y cabeza
    s.cap(W(neck), W(add(neck, mv(Mh, [0.005, 0, 0.07]))), 0.043, M.skin);
    const hf = Wd(col(Mh, 0)), hl = Wd(col(Mh, 1)), hu = Wd(col(Mh, 2)), hw = W(head);
    s.oell(hw, hf, hl, hu, 0.097, 0.086, 0.112, M.head);
    s.ell(...W(add(head, mv(Mh, [-0.005, 0.085, -0.005]))), 0.018, 0.012, 0.028, M.skin);
    s.ell(...W(add(head, mv(Mh, [-0.005, -0.085, -0.005]))), 0.018, 0.012, 0.028, M.skin);
    if (L.hs === 1 && M.hair && !L.helmet && !L.cap) s.seg(W(add(head, mv(Mh, [-0.07, 0, 0.02]))), W(add(head, mv(Mh, [-0.09, 0, -0.17]))), 0.06, 0.08, M.hair);
    if (M.helmet) s.oell(W(add(head, mv(Mh, [0, 0, 0.025]))), hf, hl, hu, 0.118, 0.108, 0.115, M.helmet, [[0, 0, 1, -0.05]]);
    if (M.cap) { s.oell(W(add(head, mv(Mh, [0, 0, 0.03]))), hf, hl, hu, 0.104, 0.094, 0.1, M.cap, [[0, 0, 1, 0.1]]); s.oell(W(add(head, mv(Mh, [0.09, 0, 0.045]))), hf, hl, hu, 0.07, 0.08, 0.008, M.cap); }
    // mochila
    if (M.bag) {
      const bc = C([-0.17, 0, 0.24]);
      s.obox(W(bc), Wd(fwdC), Wd(leftC), Wd(upC), 0.07, 0.13, 0.17, M.bag, 0.05);
      s.obox(W(C([-0.23, 0, 0.12])), Wd(fwdC), Wd(leftC), Wd(upC), 0.035, 0.1, 0.06, M.bag, 0.03);
    }
    // piernas
    for (const [hip, knee, ank, sg] of legs) {
      s.seg(W(hip), W(knee), 0.082 * fat, 0.078 * fat, M.pants);
      s.seg(W(knee), W(ank), 0.064 * fat, 0.06 * fat, M.pants);
      s.ell(...W(knee), 0.06 * fat, 0.06 * fat, 0.06, M.pants);
      const fd = nrm([fwdP[0], fwdP[1], 0]);
      const toe = add(ank, add(mul(fd, 0.13), [0, 0, -0.035]));
      const fc = add(mul(add(ank, toe), 0.5), [0, 0, -0.012]);
      const fdir = nrm(sub(toe, ank));
      const fs = nrm(crs([0, 0, 1], fdir));
      s.oell(W(fc), Wd(fdir), Wd(fs), Wd(nrm(crs(fdir, fs))), 0.105, 0.048, 0.042, M.shoes);
      void sg;
    }
    // brazos
    for (const [sho, elb, hand, sg] of arms) {
      if (L.noArm === (sg > 0 ? 'L' : 'R')) { s.seg(W(sho), W(lerp3(sho, elb, 0.7)), 0.05, 0.05, M.shirt); s.ell(...W(lerp3(sho, elb, 0.72)), 0.04, 0.04, 0.04, M.stump); continue; }
      s.seg(W(sho), W(elb), 0.058 * fat, 0.055 * fat, sleeveM);
      const longS = L.sleeves === 'long' || L.jacket;
      s.seg(W(elb), W(hand), 0.048 * fat, 0.044 * fat, longS ? sleeveM : M.skin);
      if (!longS) s.ell(...W(lerp3(sho, elb, 0.5)), 0.06 * fat, 0.06 * fat, 0.07, sleeveM);
      s.ell(...W(add(hand, mul(nrm(sub(hand, elb)), 0.035))), 0.04, 0.04, 0.045, M.skin);
    }
    // arma
    if (L.weapon && P.wd && !P.noWeapon) {
      const hr = arms[0][2], d = nrm(P.wd);
      const g = add(hr, mul(nrm(sub(hr, arms[0][1])), 0.03));
      let u = P.wu || upC; u = nrm(sub(u, mul(d, dot(u, d)))); if (!isFinite(u[0])) u = [0, 0, 1];
      const gw = W(g), dw = Wd(d), uw = Wd(u);
      weaponPrims(s, L.weapon, gw, dw, uw);
    }
    return s;
  }

  // ------------------------------------------------------------ animaciones
  const TAU = Math.PI * 2;
  function gait(t, stride, lift, wide = 0.095) {
    const ph = t * TAU;
    const fR = [-stride * Math.cos(ph), -wide, 0.075 + Math.max(0, Math.sin(ph)) * lift];
    const fL = [-stride * Math.cos(ph + Math.PI), wide, 0.075 + Math.max(0, Math.sin(ph + Math.PI)) * lift];
    return [fR, fL, ph];
  }
  function key(frames, t) {
    // frames: [[t, valor(es)], ...] interpolación suave
    for (let i = 0; i < frames.length - 1; i++) {
      const [t0, a] = frames[i], [t1, b] = frames[i + 1];
      if (t >= t0 && t <= t1) {
        const k = ease((t - t0) / (t1 - t0 || 1));
        if (Array.isArray(a)) return a.map((v, j) => lerp(v, b[j], k));
        return lerp(a, b, k);
      }
    }
    return frames[frames.length - 1][1];
  }
  // postura de manos con arma (sin atacar)
  function hold(g, P, ph = 0, moving = 0) {
    const sw = Math.sin(ph) * moving;
    switch (g) {
      case 1: case 's': case 't':
        P.hR = [0.17 + sw * 0.05, -0.2, 0.92]; P.wd = [0.55, -0.05, 0.85]; break;
      case 2: case 'c':
        P.hR = [0.2, -0.13, 0.98]; P.hL = [0.28, -0.02, 1.08]; P.wd = [0.45, 0.35, 0.82]; P.two = 1; if (g === 'c') { P.wd = [1, 0.05, -0.1]; P.hR = [0.25, -0.15, 0.95]; P.hL = [0.28, 0.0, 1.02]; } break;
      case 's2':
        P.hR = [0.15, -0.18, 1.0]; P.hL = [0.32, -0.05, 1.08]; P.wd = [0.8, 0.0, 0.6]; break;
      case 'p': case 'p2':
        P.hR = [0.3, -0.12, 0.98]; P.hL = [0.26, -0.02, 0.96]; P.wd = [0.8, 0.1, -0.55]; break;
      case 'r':
        P.hR = [0.12, -0.16, 1.02]; P.hL = [0.38, 0.0, 1.12]; P.wd = [0.75, 0.25, 0.6]; P.wu = [-0.6, 0, 0.8]; break;
    }
  }
  function aimPose(g, P, kick = 0) {
    if (g === 'p' || g === 'p2') {
      P.hR = [0.47 - kick * 0.05, -0.04, 1.33 + kick * 0.04]; P.hL = [0.44 - kick * 0.05, 0.02, 1.3 + kick * 0.04]; P.wd = [1, 0, kick * 0.6]; P.sp = 0.05; P.hp = 0.05;
    } else {
      P.hR = [0.1 - kick * 0.05, -0.13, 1.33]; P.hL = [0.42 - kick * 0.05, -0.03, 1.31 + kick * 0.03]; P.wd = [1, 0.08, kick * 0.5]; P.sy = -0.25; P.hy = 0.2;
    }
  }
  // anim: nombre, t ∈ [0,1)
  function pose(L, anim, t) {
    const P = { pz: 0.93 };
    const g = L.weapon && WEAP[L.weapon] ? WEAP[L.weapon].g : 0;
    const Z = L.zomb;
    switch (anim) {
      case 'idle': {
        const b = Math.sin(t * TAU) * 0.006;
        P.pz += b;
        if (Z) {
          P.sp = 0.12; P.hr = L.tilt; P.hp = 0.15; P.sr = Math.sin(t * TAU) * 0.04;
          P.hR = [0.2, -0.22, 1.0 + b]; P.hL = [0.12, 0.24, 0.92 - b];
        } else if (g) hold(g, P);
        break;
      }
      case 'walk': case 'run': case 'sneak': {
        const run = anim === 'run', sn = anim === 'sneak';
        const [fR, fL, ph] = gait(t, run ? 0.4 : sn ? 0.17 : 0.25, run ? 0.2 : sn ? 0.06 : 0.09);
        P.fR = fR; P.fL = fL;
        P.pz = (sn ? 0.7 : 0.93) - (run ? 0.03 : 0.014) * (Math.cos(2 * ph) * 0.5 + 0.5);
        P.pitch = run ? 0.16 : sn ? 0.32 : 0.03; P.sp = sn ? 0.15 : 0.02;
        P.sy = -Math.cos(ph) * (run ? 0.18 : 0.1); P.yaw = Math.cos(ph) * 0.05;
        const as = run ? 0.24 : sn ? 0.06 : 0.16;
        if (run) { P.hR = [Math.cos(ph) * as + 0.08, -0.22, 1.08 + Math.max(0, Math.cos(ph)) * 0.12]; P.hL = [-Math.cos(ph) * as + 0.08, 0.22, 1.08 + Math.max(0, -Math.cos(ph)) * 0.12]; }
        else if (sn) { P.hR = [0.25, -0.2, 0.78]; P.hL = [0.22, 0.2, 0.76]; }
        else { P.hR = [Math.cos(ph) * as + 0.03, -0.23, 0.87]; P.hL = [-Math.cos(ph) * as + 0.03, 0.23, 0.87]; }
        if (g) { const keepL = P.hL; hold(g, P, ph, 1); if (!P.two && g !== 'r' && g !== 'p' && g !== 'p2' && g !== 's2') P.hL = keepL; if (sn) { P.hR[2] -= 0.15; if (P.hL) P.hL[2] -= 0.15; } }
        break;
      }
      case 'zwalk': case 'zrun': {
        const run = anim === 'zrun';
        const [fR, fL, ph] = gait(t, run ? 0.38 : 0.2, run ? 0.17 : 0.05, 0.11);
        if (L.limp && !run) fL[2] = 0.075 + Math.max(0, Math.sin(ph + Math.PI)) * 0.015;
        P.fR = fR; P.fL = fL;
        P.pz = 0.91 - 0.02 * (Math.cos(2 * ph) * 0.5 + 0.5);
        P.pitch = run ? 0.25 : 0.1; P.roll = Math.sin(ph) * 0.07; P.sp = run ? 0.1 : 0.12;
        P.hr = L.tilt + Math.sin(ph) * 0.05; P.hp = 0.12; P.hy = Math.sin(ph * 0.5) * 0.15;
        if (run) { P.hR = [0.35 + Math.cos(ph) * 0.15, -0.2, 1.25 + Math.sin(ph) * 0.1]; P.hL = [0.35 - Math.cos(ph) * 0.15, 0.2, 1.25 - Math.sin(ph) * 0.1]; }
        else { P.hR = [0.44, -0.17, 1.22 + Math.sin(ph) * 0.04]; P.hL = [0.42, 0.19, 1.15 - Math.sin(ph) * 0.04]; }
        if (L.fat) { P.hR[0] -= 0.06; P.hL[0] -= 0.06; }
        break;
      }
      case 'zattack': {
        const k = key([[0, 0], [0.4, 1], [0.7, 0.85], [1, 0]], t);
        P.pitch = 0.1 + k * 0.25; P.sp = 0.12 + k * 0.1; P.hp = 0.1 + k * 0.25; P.px = k * 0.12; P.hr = L.tilt;
        P.fR = [0.12 * k, -0.11, 0.075]; P.fL = [-0.1, 0.11, 0.075];
        const g2 = key([[0, 0], [0.4, 0], [0.7, 1], [1, 1]], t);
        P.hR = [0.45 + k * 0.15, -0.18 + g2 * 0.1, 1.28 + k * 0.08]; P.hL = [0.43 + k * 0.15, 0.18 - g2 * 0.1, 1.26 + k * 0.08];
        break;
      }
      case 'stagger': {
        const k = Math.sin(t * Math.PI);
        P.pitch = -0.22 * k; P.sp = -0.15 * k; P.hp = -0.25 * k; P.px = -0.1 * k;
        P.fR = [-0.05 - 0.12 * k, -0.11, 0.075]; P.fL = [0.06, 0.11, 0.075 + 0.05 * k];
        P.hR = [0.2, -0.36, 1.25 + 0.2 * k]; P.hL = [0.15, 0.36, 1.3 + 0.15 * k];
        break;
      }
      case 'fall': case 'die': case 'dieF': case 'lie': case 'lieF': case 'getup': case 'sleep': {
        const fwd = anim === 'dieF' || anim === 'lieF';
        let k = anim === 'lie' || anim === 'lieF' || anim === 'sleep' ? 1 : anim === 'getup' ? 1 - t : t;
        const kk = ease(Math.min(1, k * 1.1));
        P.hR = [0.05 + 0.3 * kk, -0.25 - 0.2 * kk, 0.9 + 0.3 * kk]; P.hL = [0.05 + 0.25 * kk, 0.25 + 0.25 * kk, 0.88 + 0.35 * kk];
        if (anim === 'sleep') { P.hR = [0.15, -0.12, 1.12]; P.hL = [0.18, 0.1, 1.1]; }
        P.fR = [0.05 * kk, -0.11 - 0.06 * kk, 0.075]; P.fL = [0.15 * kk, 0.11 + 0.05 * kk, 0.075 + 0.12 * kk];
        P.hp = fwd ? 0.1 : -0.2 * kk; P.hr = (L.tilt || 0.2) * kk * 1.5;
        if (fwd) P.body = { pitch: 1.5 * kk, pivot: [0, 0, 0], lift: 0.1 * kk };
        else P.body = { pitch: -1.5 * kk, pivot: [0, 0, 0], lift: 0.1 * kk };
        P.noWeapon = kk > 0.5;
        break;
      }
      case 'swing1': case 'swing2': case 'stab': case 'shove': case 'throw': case 'stomp': case 'chainsaw': {
        attackPose(anim, g, P, t);
        break;
      }
      case 'aim': case 'shoot': aimPose(g, P, anim === 'shoot' ? Math.sin(t * Math.PI) : 0); break;
    }
    return P;
  }
  function attackPose(anim, g, P, t) {
    P.fR = [0.0, -0.1, 0.075]; P.fL = [0.06, 0.11, 0.075];
    if (anim === 'swing1') {
      const k = [[0, 0], [0.3, 1], [0.55, 2], [1, 3]];
      const hand = [[0.17, -0.2, 0.92], [-0.02, -0.33, 1.5], [0.42, 0.12, 0.98], [0.17, -0.2, 0.92]];
      const wd = [[0.55, -0.05, 0.85], [-0.45, -0.3, 0.85], [0.75, 0.45, -0.35], [0.55, -0.05, 0.85]];
      const i = key(k, t), a = Math.min(2, Math.floor(i)), f = i - a;
      P.hR = lerp3(hand[a], hand[a + 1], f); P.wd = lerp3(wd[a], wd[a + 1], f);
      P.sy = key([[0, 0], [0.3, -0.45], [0.55, 0.35], [1, 0]], t); P.sp = key([[0, 0], [0.55, 0.12], [1, 0]], t);
      P.fL = [key([[0, 0.06], [0.45, 0.2], [1, 0.06]], t), 0.11, 0.075];
    } else if (anim === 'swing2') {
      const k = [[0, 0], [0.32, 1], [0.6, 2], [1, 3]];
      const hand = [[0.2, -0.13, 0.98], [-0.02, -0.26, 1.48], [0.45, 0.16, 0.92], [0.2, -0.13, 0.98]];
      const wd = [[0.45, 0.35, 0.82], [-0.35, -0.45, 0.82], [0.6, 0.6, -0.5], [0.45, 0.35, 0.82]];
      const i = key(k, t), a = Math.min(2, Math.floor(i)), f = i - a;
      P.hR = lerp3(hand[a], hand[a + 1], f); P.wd = lerp3(wd[a], wd[a + 1], f);
      P.hL = add(P.hR, mul(nrm(P.wd), 0.16)); P.two = 1;
      P.sy = key([[0, 0], [0.32, -0.6], [0.6, 0.5], [1, 0]], t); P.sp = key([[0, 0], [0.6, 0.2], [1, 0]], t);
      P.fL = [key([[0, 0.06], [0.5, 0.26], [1, 0.06]], t), 0.12, 0.075]; P.px = key([[0, 0], [0.6, 0.06], [1, 0]], t);
    } else if (anim === 'stab') {
      const k = key([[0, 0], [0.3, -1], [0.55, 1], [1, 0]], t);
      P.hR = [0.25 + k * 0.28, -0.16, 1.08 + k * 0.05]; P.wd = [1, 0, 0.1];
      if (g === 's2') { P.hL = [0.42 + k * 0.28, -0.08, 1.1]; P.hR = [0.12 + k * 0.28, -0.16, 1.05]; }
      P.sy = -k * 0.2; P.pitch = Math.max(0, k) * 0.12; P.fL = [0.06 + Math.max(0, k) * 0.18, 0.11, 0.075];
    } else if (anim === 'shove') {
      const k = key([[0, 0], [0.35, 1], [1, 0]], t);
      P.hR = [0.18 + k * 0.32, -0.15, 1.18]; P.hL = [0.18 + k * 0.32, 0.15, 1.18]; P.pitch = k * 0.15; P.fL = [0.06 + k * 0.2, 0.11, 0.075];
      P.noWeapon = 0;
    } else if (anim === 'throw') {
      const k = [[0, 0], [0.4, 1], [0.7, 2], [1, 3]];
      const hand = [[0.17, -0.2, 0.92], [-0.25, -0.25, 1.45], [0.45, -0.1, 1.38], [0.2, -0.2, 0.95]];
      const i = key(k, t), a = Math.min(2, Math.floor(i)), f = i - a;
      P.hR = lerp3(hand[a], hand[a + 1], f); P.wd = [0.3, 0, 1]; P.sy = key([[0, 0], [0.4, -0.5], [0.7, 0.3], [1, 0]], t);
      P.hL = [0.3, 0.2, 1.15]; P.noWeapon = t > 0.65;
    } else if (anim === 'stomp') {
      const k = key([[0, 0], [0.45, 1], [0.7, -0.2], [1, 0]], t);
      P.fR = [0.25, -0.1, 0.075 + Math.max(0, k) * 0.35]; P.pitch = -0.05 + Math.max(0, k) * 0.05; P.hp = 0.4; P.sp = 0.1;
      P.hR = [0.05, -0.3, 0.95]; P.hL = [0.05, 0.3, 0.95];
      if (g) hold(g, P);
    } else if (anim === 'chainsaw') {
      const k = Math.sin(t * TAU) * 0.04;
      P.hR = [0.3, -0.15, 0.98 + k]; P.hL = [0.32, 0.02, 1.05 + k]; P.wd = [1, 0.05, -0.15 + k]; P.pitch = 0.08;
    }
    if (!P.wd && g) hold(g, P);
  }

  // fotogramas por animación
  const FR = { idle: 4, walk: 8, run: 8, sneak: 8, zwalk: 8, zrun: 8, zattack: 6, stagger: 5, fall: 6, getup: 6, die: 7, dieF: 7, lie: 1, lieF: 1, sleep: 1,
    swing1: 7, swing2: 7, stab: 6, shove: 5, throw: 6, stomp: 6, chainsaw: 2, aim: 1, shoot: 3 };

  // ------------------------------------------------------------ caché LRU
  const cache = new Map();
  const MAXC = 1400;
  let budget = 0;
  function frameIndex(anim, t) { const n = FR[anim] || 1; return Math.min(n - 1, Math.floor(t * n)); }
  function dirIndex(a) { return ((Math.round(a / (TAU / DIRS)) % DIRS) + DIRS) % DIRS; }
  function keyOf(L, anim, fi, di) { return L.key + '|' + anim + fi + '|' + di; }
  function renderFrame(L, anim, fi, di) {
    const n = FR[anim] || 1;
    const P = pose(L, anim, n === 1 ? 0 : fi / n);
    const s = buildScene(L, P, di * TAU / DIRS);
    return render(s, { rim: L.zomb ? 0.12 : 0.18, ao: false, outline: 0.55, amb: 0.34 });
  }
  // obtiene el sprite; si se acabó el presupuesto de este fotograma, devuelve uno parecido ya hecho
  function get(L, anim, t, angle, force) {
    const fi = frameIndex(anim, t), di = dirIndex(angle);
    const k = keyOf(L, anim, fi, di);
    let sp = cache.get(k);
    if (sp) { cache.delete(k); cache.set(k, sp); return sp; }
    if (budget > 0 || force) {
      const t0 = performance.now();
      sp = renderFrame(L, anim, fi, di);
      budget -= performance.now() - t0;
      cache.set(k, sp);
      if (cache.size > MAXC) cache.delete(cache.keys().next().value);
      return sp;
    }
    // alternativas: otro fotograma de la misma animación, u otra dirección cercana
    const n = FR[anim] || 1;
    for (let d = 1; d < n; d++) { const s2 = cache.get(keyOf(L, anim, (fi + d) % n, di)); if (s2) return s2; }
    for (const dd of [1, -1, 2, -2]) { const s2 = cache.get(keyOf(L, anim, fi, (di + dd + DIRS) % DIRS)); if (s2) return s2; }
    for (const a2 of ['idle', 'walk', 'zwalk']) { const s2 = cache.get(keyOf(L, a2, 0, di)); if (s2) return s2; }
    // nada parecido: se dibuja ya (un personaje nunca debe desaparecer)
    return get(L, anim, t, angle, true);
  }
  function setBudget(ms) { budget = ms; }
  function prewarm(L, anims, cb) {
    const jobs = [];
    for (const a of anims) for (let d = 0; d < DIRS; d++) for (let f = 0; f < (FR[a] || 1); f++) jobs.push([a, f, d]);
    let i = 0;
    function step() {
      const t0 = performance.now();
      while (i < jobs.length && performance.now() - t0 < 30) {
        const [a, f, d] = jobs[i++];
        const k = keyOf(L, a, f, d);
        if (!cache.has(k)) cache.set(k, renderFrame(L, a, f, d));
      }
      if (cb) cb(i / jobs.length);
      if (i < jobs.length) setTimeout(step, 0);
    }
    step();
  }

  return { lookPlayer, lookZombie, get, setBudget, prewarm, WEAP, FR, dirIndex, weaponPrims, pose, buildScene, SHIRTS, SKINS };
})();
