// Último Refugio — personajes 3D (v2): anatomía, ropa por conjuntos, armas en
// la mano y animaciones por tipo de arma. Funciona también en Web Workers.
'use strict';

const CH = (() => {
  const IS_MAIN = typeof document !== 'undefined';
  const { Scene, renderBuf, mat } = R3;
  const DIRS = 16, CS = 3.0, TAU = Math.PI * 2;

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
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  function rot(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return [
      [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
      [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
      [-sp, cp * sr, cp * cr],
    ];
  }
  const mm = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const mv = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
  const col = (M, j) => [M[0][j], M[1][j], M[2][j]];
  function rotAxis(v, k, a) { // Rodrigues
    const c = Math.cos(a), s = Math.sin(a), kv = crs(k, v), kd = dot(k, v) * (1 - c);
    return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
  }
  function ik(S, T, l1, l2, pole) {
    const d0 = sub(T, S), d = len(d0) || 1e-4, n = mul(d0, 1 / d);
    const dc = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.01, d));
    const a = (l1 * l1 - l2 * l2 + dc * dc) / (2 * dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    let p = sub(pole, mul(n, dot(pole, n))); p = nrm(p);
    return [add(add(S, mul(n, a)), mul(p, h)), add(S, mul(n, dc))];
  }
  function rngOf(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // ------------------------------------------------------------ armas
  // c = clase de ataque, h = postura al llevarla, m = modelo
  const W_ = (c, h, m, x) => Object.assign({ c, h, m }, x || {});
  const WEAP = {
    cuchillo: W_('knife', 'h1', 'knife'), cuchillo_caza: W_('knife', 'h1', 'knife', { big: 1 }), cuchillo_carnicero: W_('blade1', 'h1', 'cleaver'),
    machete: W_('blade1', 'h1', 'machete'), sarten: W_('blunt1', 'h1', 'pan'), martillo: W_('blunt1', 'h1', 'hammer'), porra: W_('blunt1', 'h1', 'baton'),
    llave_inglesa: W_('blunt1', 'h1', 'wrench'), tubo: W_('blunt1', 'h1', 'pipe'), palanca: W_('blunt1', 'h1', 'crowbar'), hacha_piedra: W_('blunt1', 'h1', 'axe', { stone: 1 }),
    bate: W_('bat', 'h2', 'bat'), bate_clavos: W_('bat', 'h2', 'bat', { nails: 1 }), bate_aluminio: W_('bat', 'h2', 'bat', { alu: 1 }), palo_golf: W_('bat', 'h2', 'golf'), palo_hockey: W_('bat', 'h2', 'hockey'),
    hacha: W_('axe2', 'h2', 'axe'), hacha_bombero: W_('axe2', 'h2', 'axe', { fire: 1 }), pico: W_('axe2', 'h2', 'pick'), pala: W_('axe2', 'h2', 'shovel'),
    mazo: W_('sledge', 'h2', 'sledge'), katana: W_('katana', 'hk', 'katana'), lanza: W_('spear', 'hs', 'spear'), motosierra: W_('chainsaw', 'hc', 'chainsaw'),
    pistola: W_('pistol', 'hp', 'pistol'), revolver: W_('revolver', 'hp', 'revolver'), escopeta_recortada: W_('sawnoff', 'hq', 'sawnoff'),
    escopeta: W_('pump', 'hr', 'shotgun'), rifle_caza: W_('bolt', 'hr', 'rifle'), fusil: W_('rifle', 'hr', 'ar'), subfusil: W_('smg', 'hr', 'smg'), ballesta: W_('crossbow', 'hr', 'crossbow'),
    molotov: W_('throw', 'ht', 'molotov'), despertador: W_('throw', 'ht', 'clock'), granada: W_('throw', 'ht', 'grenade'), bomba_casera: W_('throw', 'ht', 'pipebomb'), bengala: W_('throw', 'ht', 'flare'),
  };
  const ATTACK = { punch: 'punchR', knife: 'knife', blade1: 'slash1', blunt1: 'bash1', bat: 'batswing', axe2: 'chop2', sledge: 'smash', katana: 'katana', spear: 'thrust', chainsaw: 'saw', throw: 'throw',
    pistol: 'shootP', revolver: 'shootRev', sawnoff: 'shootSaw', pump: 'shootPump', bolt: 'shootBolt', rifle: 'shootR', smg: 'shootSMG', crossbow: 'shootX' };
  // animación de ataque para un arma (o puños) y el tipo de acción
  function attackAnim(wid, kind, alt) {
    if (kind === 'shove') return 'shove';
    if (kind === 'stomp') return 'stomp';
    const w = wid && WEAP[wid];
    if (!w) return alt ? 'punchL' : 'punchR';
    return ATTACK[w.c] || 'bash1';
  }
  function aimAnim(wid) { const w = wid && WEAP[wid]; if (!w) return null; return w.h === 'hp' ? 'aimP' : w.h === 'hq' ? 'aimSaw' : w.h === 'hr' ? 'aimR' : null; }
  function reloadAnim(wid) { const w = wid && WEAP[wid]; return w && (w.h === 'hp' || w.h === 'hq') ? 'reloadP' : 'reloadR'; }

  const M_ = {
    steel: mat('metal', '#b9c1c8', { s: 0.8, sh: 40 }), dsteel: mat('metal', '#5b6168', { s: 0.6 }), black: mat('metal', '#2a2c30', { s: 0.45, sh: 30 }),
    wood: mat('wood', '#9b6b3c', { ax: 'z' }), dwood: mat('wood', '#6b4524', { ax: 'z' }), rubber: mat('rubber', '#1d1e20'),
    red: mat('paint', '#a8281f'), alu: mat('metal', '#c9ccd0', { s: 0.9 }), orange: mat('plastic', '#d8641a'), olive: mat('paint', '#4f5a2e'),
    brass: mat('metal', '#c9a227', { s: 0.9 }), glass: mat('glass', '#6f9a5a', { a: 0.75 }), rag: mat('fabric', '#cdbb94'), stone: mat('rock', '#8a8a82'),
    tape: mat('fabric', '#8f9499'), flare: mat('plastic', '#d8261c'), gold: mat('metal', '#d9b648', { s: 1 }), grip: mat('leather', '#2a1d14'),
  };
  function weaponPrims(s, id, g, d, u) {
    const w = WEAP[id]; if (!w) return;
    const sd = nrm(crs(d, u));
    const P = (a, b = 0, c = 0) => add(add(add(g, mul(d, a)), mul(u, b)), mul(sd, c));
    const bx = (a0, a1, hb, hc, m, b0 = 0, c0 = 0) => s.obox(P((a0 + a1) / 2, b0, c0), d, u, sd, Math.abs(a1 - a0) / 2, hb, hc, m, 0.004);
    switch (w.m) {
      case 'knife': s.rc(P(-0.05), P(0.06), 0.016, 0.017, M_.black); bx(0.06, w.big ? 0.27 : 0.22, 0.022, 0.003, M_.steel, 0.006); break;
      case 'cleaver': s.rc(P(-0.05), P(0.07), 0.016, 0.018, M_.dwood); bx(0.07, 0.26, 0.055, 0.003, M_.steel, 0.026); break;
      case 'pan': s.rc(P(-0.08), P(0.14), 0.014, 0.017, M_.black); s.cyl(P(0.27, -0.015), P(0.27, 0.025), 0.13, M_.black); break;
      case 'hammer': s.rc(P(-0.06), P(0.27), 0.017, 0.015, M_.wood); bx(0.25, 0.31, 0.075, 0.02, M_.dsteel, 0.012); break;
      case 'baton': s.rc(P(-0.1), P(0.52), 0.022, 0.02, M_.black); s.cyl(P(0.05, 0.0, 0.02), P(0.05, 0.0, 0.1), 0.012, M_.black); break;
      case 'wrench': s.rc(P(-0.05), P(0.3), 0.016, 0.014, M_.steel); bx(0.28, 0.37, 0.05, 0.012, M_.steel, 0.022); break;
      case 'pipe': s.cap(P(-0.08), P(0.62), 0.021, M_.dsteel); break;
      case 'crowbar': s.cap(P(-0.08), P(0.6), 0.015, M_.red); s.cap(P(0.6), P(0.67, 0.06), 0.015, M_.red); s.cap(P(-0.08), P(-0.12, -0.03), 0.014, M_.red); break;
      case 'machete': s.rc(P(-0.06), P(0.08), 0.017, 0.019, M_.grip); bx(0.08, 0.58, 0.034, 0.003, M_.steel, 0.012); break;
      case 'bat': {
        const m = w.alu ? M_.alu : M_.wood;
        s.rc(P(-0.1), P(0.24), 0.017, 0.022, w.alu ? M_.rubber : M_.wood); s.rc(P(0.22), P(0.74), 0.024, 0.038, m);
        if (w.nails) for (let k = 0; k < 8; k++) { const a = k * 2.4; s.cap(P(0.46 + k * 0.035, Math.cos(a) * 0.033, Math.sin(a) * 0.033), P(0.46 + k * 0.035, Math.cos(a) * 0.075, Math.sin(a) * 0.075), 0.004, M_.steel); }
        break;
      }
      case 'golf': s.cap(P(-0.1), P(0.86), 0.011, M_.alu); s.rc(P(-0.1), P(0.12), 0.016, 0.014, M_.rubber); bx(0.85, 0.9, 0.026, 0.055, M_.steel, -0.02, 0.03); break;
      case 'hockey': s.cap(P(-0.1), P(0.8), 0.016, M_.wood); bx(0.8, 0.84, 0.022, 0.15, M_.black, -0.03, 0.09); break;
      case 'shovel': s.cap(P(-0.18), P(0.64), 0.017, M_.wood); s.cap(P(-0.2, 0, -0.04), P(-0.2, 0, 0.04), 0.012, M_.black); bx(0.64, 0.9, 0.004, 0.085, M_.dsteel); break;
      case 'axe': {
        const L = w.fire ? 0.74 : w.stone ? 0.4 : 0.64;
        s.rc(P(-0.13), P(L), 0.02, 0.017, w.fire ? M_.red : M_.wood);
        if (w.stone) s.ell(...P(L - 0.02, 0.04), 0.05, 0.05, 0.035, M_.stone);
        else {
          bx(L - 0.06, L + 0.03, 0.05, 0.012, w.fire ? M_.dsteel : M_.steel, 0.04);
          bx(L - 0.04, L + 0.015, 0.035, 0.006, M_.steel, 0.1);
          if (w.fire) bx(L - 0.04, L + 0.01, 0.06, 0.012, M_.dsteel, -0.06);
        }
        break;
      }
      case 'spear': s.cap(P(-0.5), P(0.95), 0.015, M_.wood); bx(0.95, 1.16, 0.024, 0.003, M_.steel); s.rc(P(0.9), P(0.97), 0.02, 0.02, M_.tape); break;
      case 'sledge': s.rc(P(-0.15), P(0.73), 0.02, 0.018, M_.wood); bx(0.68, 0.83, 0.12, 0.05, M_.dsteel); break;
      case 'katana': s.rc(P(-0.15), P(0.12), 0.018, 0.019, M_.black); s.cyl(P(0.12), P(0.135), 0.036, M_.gold); bx(0.135, 0.98, 0.017, 0.003, M_.alu, 0.006); break;
      case 'pick': s.rc(P(-0.13), P(0.67), 0.02, 0.018, M_.wood); s.rc(P(0.67, 0.0, 0.0), P(0.64, 0.24, 0), 0.024, 0.008, M_.dsteel); s.rc(P(0.67), P(0.64, -0.2), 0.024, 0.01, M_.dsteel); break;
      case 'chainsaw': bx(-0.12, 0.15, 0.09, 0.075, M_.orange); s.cap(P(-0.1, 0.13), P(0.06, 0.13), 0.014, M_.black); bx(0.15, 0.64, 0.042, 0.007, M_.steel); bx(0.15, 0.64, 0.046, 0.003, M_.black); break;
      case 'pistol': bx(-0.02, 0.17, 0.027, 0.013, M_.black, 0.05); bx(-0.02, 0.045, 0.06, 0.012, M_.black, -0.01); break;
      case 'revolver': s.cyl(P(0.03, 0.05), P(0.26, 0.05), 0.012, M_.steel); s.cyl(P(-0.005, 0.045), P(0.06, 0.045), 0.03, M_.steel); bx(-0.035, 0.03, 0.062, 0.014, M_.dwood, -0.02); break;
      case 'sawnoff': s.cyl(P(-0.02, 0.04, -0.012), P(0.37, 0.04, -0.012), 0.02, M_.dsteel); s.cyl(P(-0.02, 0.04, 0.012), P(0.37, 0.04, 0.012), 0.02, M_.dsteel); bx(-0.2, 0.02, 0.036, 0.022, M_.dwood, 0.0); break;
      case 'smg': bx(-0.1, 0.3, 0.035, 0.02, M_.black, 0.03); bx(0.03, 0.08, 0.12, 0.015, M_.black, -0.08); s.cyl(P(0.3, 0.035), P(0.39, 0.035), 0.01, M_.black); bx(-0.3, -0.1, 0.02, 0.01, M_.black, 0.02); break;
      case 'shotgun': s.cyl(P(0.0, 0.035), P(0.84, 0.035), 0.019, M_.dsteel); s.cyl(P(0.2, 0.0), P(0.72, 0.0), 0.016, M_.dsteel); bx(-0.46, 0.0, 0.05, 0.022, M_.dwood, -0.01); bx(0.26, 0.46, 0.025, 0.026, M_.dwood, -0.005); break;
      case 'rifle': s.cyl(P(0.0, 0.03), P(0.88, 0.03), 0.013, M_.dsteel); bx(-0.46, 0.36, 0.045, 0.022, M_.wood, -0.005); s.cyl(P(0.04, 0.09), P(0.36, 0.09), 0.025, M_.black); s.cap(P(0.05, 0.03, -0.03), P(0.05, 0.03, -0.07), 0.008, M_.dsteel); break;
      case 'ar': bx(-0.42, 0.42, 0.04, 0.022, M_.black, 0.02); s.cyl(P(0.4, 0.035), P(0.72, 0.035), 0.011, M_.black); bx(0.05, 0.12, 0.13, 0.017, M_.black, -0.08); bx(-0.12, -0.05, 0.07, 0.018, M_.black, -0.05); bx(0.0, 0.2, 0.018, 0.012, M_.black, 0.07); break;
      case 'crossbow': bx(-0.36, 0.4, 0.035, 0.03, M_.dwood); s.rc(P(0.38, 0.02, -0.32), P(0.4, 0.02, 0), 0.008, 0.016, M_.black); s.rc(P(0.38, 0.02, 0.32), P(0.4, 0.02, 0), 0.008, 0.016, M_.black); s.cap(P(0.38, 0.02, -0.32), P(0.02, 0.03), 0.003, M_.rag); s.cap(P(0.38, 0.02, 0.32), P(0.02, 0.03), 0.003, M_.rag); break;
      case 'molotov': s.cyl(P(-0.02), P(0.12), 0.034, M_.glass); s.rc(P(0.12), P(0.19), 0.03, 0.013, M_.glass); s.ell(...P(0.21), 0.025, 0.025, 0.04, M_.rag); break;
      case 'clock': s.cyl(P(0.0, 0, -0.025), P(0.0, 0, 0.025), 0.05, M_.red); break;
      case 'grenade': s.ell(...P(0.04), 0.045, 0.04, 0.04, M_.olive); s.cyl(P(0.08), P(0.1), 0.015, M_.dsteel); break;
      case 'pipebomb': s.cyl(P(-0.05), P(0.15), 0.03, M_.dsteel); s.cap(P(0.15), P(0.2, 0.03), 0.004, M_.rag); break;
      case 'flare': s.cyl(P(-0.05), P(0.2), 0.018, M_.flare); break;
    }
  }

  // ------------------------------------------------------------ apariencias
  const SKIN = ['#e6bf9e', '#c4906c', '#f2d2b6', '#8c5b3c', '#6a4128'];
  const ZSKIN = ['#97a08a', '#8b938a', '#a39f8c', '#80897a', '#958b7b', '#727c6e', '#a3a594'];
  const HAIR = ['#3a2614', '#5a3a1e', '#a8823a', '#272220', '#6e2e16', '#a8a7a2', '#4a3220'];
  const EYES = [[0.33, 0.2, 0.12], [0.26, 0.38, 0.52], [0.3, 0.38, 0.22], [0.2, 0.13, 0.08]];
  const PRESETS = [
    { top: { t: 'hoodie', c: '#8e2b26', pat: 4 }, bot: { t: 'jeans', c: '#3b4a63', pat: 1 }, shoes: { t: 'sneakers', c: '#e6e6e2', sole: '#f2f2f0' }, skin: 0, hair: '#3b2716', hs: 'short' },
    { top: { t: 'shirt', c: '#2c5a8c', c2: '#16243a', pat: 2 }, bot: { t: 'pants', c: '#8f8264' }, shoes: { t: 'boots', c: '#5a3d26' }, skin: 1, hair: '#2e2620', hs: 'short', beard: true },
    { top: { t: 'jacket', c: '#4e5c3a', inner: '#7d7d78' }, bot: { t: 'pants', c: '#5a5747' }, shoes: { t: 'boots', c: '#2b2622' }, skin: 3, hair: '#2a2420', hs: 'buzz' },
    { top: { t: 'tee', c: '#c49a32' }, bot: { t: 'jeans', c: '#4a5a78', pat: 1 }, shoes: { t: 'sneakers', c: '#3a3f4a', sole: '#e8e8e4' }, skin: 2, hair: '#c9a45a', hs: 'pony' },
    { top: { t: 'long', c: '#5e3f72' }, bot: { t: 'jeans', c: '#26282e', pat: 1 }, shoes: { t: 'sneakers', c: '#22252b', sole: '#dddddd' }, skin: 1, hair: '#2a1a10', hs: 'long' },
    { top: { t: 'jacket', c: '#b8642a', inner: '#3d3f44' }, bot: { t: 'pants', c: '#3d3f44' }, shoes: { t: 'boots', c: '#3a2a1c' }, skin: 0, hair: '#6b4a2a', hs: 'short', hat: { t: 'cap', c: '#2f3a52' }, stub: true },
    { top: { t: 'long', c: '#257f76' }, bot: { t: 'pants', c: '#5b5d63' }, shoes: { t: 'sneakers', c: '#efefe9', sole: '#ffffff' }, skin: 4, hair: '#262220', hs: 'curly' },
    { top: { t: 'tee', c: '#d6d4cc' }, bot: { t: 'jeans', c: '#38465e', pat: 1 }, shoes: { t: 'boots', c: '#4a3020' }, skin: 2, hair: '#4a3018', hs: 'short', beard: true },
  ];
  const SHIRTS = PRESETS.map((p) => p.top.c);
  const SKINS = PRESETS.map((p) => SKIN[p.skin]);

  function lookPlayer(lk, armor, bag, weapon) {
    const pr = PRESETS[((lk % 8) + 8) % 8];
    const L = {
      key: `p${lk}|${armor || ''}|${bag || ''}|${weapon || ''}`, skin: SKIN[pr.skin], eye: EYES[lk % 4], hair: pr.hair, hs: pr.hs, beard: !!pr.beard, stub: !!pr.stub,
      top: Object.assign({}, pr.top), bot: Object.assign({}, pr.bot), shoes: Object.assign({}, pr.shoes), hat: pr.hat ? Object.assign({}, pr.hat) : null,
      weapon, seed: lk * 7 + 1, wsc: 1, gait: 0,
    };
    if (armor === 'chaqueta_cuero') L.top = { t: 'leather', c: '#2e211a', inner: pr.top.c, innerPat: pr.top.pat, innerC2: pr.top.c2 };
    if (armor === 'chaqueta_bombero') L.top = { t: 'firecoat', c: '#a8862e', inner: '#3b3f48' };
    if (armor === 'chaleco_policia') L.vest = { t: 'police', c: '#1f2733' };
    if (armor === 'chaleco_militar') { L.vest = { t: 'plate', c: '#4c5733' }; L.hat = { t: 'helmet', c: '#4a5632' }; }
    if (bag) L.bag = { c: { mochila_improvisada: '#9a917c', mochila_escolar: '#3f6f9f', mochila_grande: '#a9502a', bolso_militar: '#55613a' }[bag] || '#555555', big: bag === 'mochila_grande' || bag === 'bolso_militar' };
    return L;
  }

  // atuendos de zombi según el lugar donde aparecieron (cat = v / 1000)
  function lookZombie(ty, v) {
    let cat = Math.floor(v / 1000), sub = v % 1000;
    if (ty === 3) cat = 2; else if (ty === 4) cat = 3;
    const vv = sub % 16;
    const R = rngOf(ty * 7919 + cat * 104729 + vv * 31 + 3);
    const pick = (a) => a[Math.floor(R() * a.length)];
    const dull = ['#6b6f5a', '#5a5f6b', '#7a5a4a', '#4f5d4f', '#6a4a5a', '#585858', '#7b7460', '#4a5a6a', '#8a7a68', '#5d4b40', '#6b6b78', '#4d5745', '#8c3a32', '#3d5a7a', '#a89a78', '#2e2e33'];
    const L = {
      key: `z${ty}|${cat}|${vv}`, zomb: true, skin: pick(ZSKIN), hair: pick(HAIR), hs: pick(['short', 'short', 'long', 'bald', 'messy', 'buzz', 'pony', 'messy']),
      beard: R() < 0.15, stub: R() < 0.35, seed: (vv * 13 + ty * 101 + cat * 7) % 97, blood: 0.2 + R() * 0.2, torn: 0.15 + R() * 0.2, wounds: 0.04 + R() * 0.12,
      dirt: 0.4, limp: R() < 0.33, tilt: (R() - 0.5) * 0.5, gait: Math.floor(R() * 3), noArm: R() < 0.07 ? 'L' : '', fat: ty === 2, wsc: 0.94 + R() * 0.14,
      top: { t: pick(['tee', 'tee', 'long', 'hoodie', 'shirt', 'tank', 'jacket', 'long']), c: pick(dull), c2: pick(dull), pat: R() < 0.25 ? 2 : R() < 0.2 ? 6 : 0, inner: pick(dull) },
      bot: { t: pick(['jeans', 'jeans', 'pants', 'pants', 'shorts']), c: pick(['#3b4a63', '#2f3640', '#4b4337', '#5a5747', '#3a3d46', '#6b5f4a']) },
      shoes: { t: pick(['sneakers', 'boots', 'dress', 'sneakers']), c: pick(['#2a2420', '#3a3f4a', '#5a3d26', '#8a8a86']), sole: '#d8d6cf' }, hat: null,
    };
    if (L.bot.t === 'jeans') L.bot.pat = 1;
    if (L.top.t === 'shirt' && L.top.pat !== 2) L.top.pat = 6;
    const ch = R();
    switch (cat) {
      case 1: // hospital
        if (ch < 0.4) { L.top = { t: 'coat', c: '#e8e8e2', inner: '#6fa6b8' }; L.bot = { t: 'pants', c: '#6fa6b8' }; }
        else if (ch < 0.7) { L.top = { t: 'tee', c: '#7fb0a8' }; L.bot = { t: 'pants', c: '#7fb0a8' }; }
        else { L.top = { t: 'gown', c: '#a9c4d6', pat: 6 }; L.bot = { t: 'bare' }; L.shoes = { t: 'bare' }; }
        break;
      case 2: L.top = { t: 'shirt', c: '#2a3d63' }; L.bot = { t: 'pants', c: '#1c2a44' }; L.shoes = { t: 'boots', c: '#151515' }; if (R() < 0.6) L.hat = { t: 'police', c: '#1c2a44' }; if (R() < 0.5) L.vest = { t: 'police', c: '#1f2733' }; break;
      case 3: L.top = { t: 'long', c: '#5b6640', pat: 3, c2: '#3d4a2a', c3: '#7a7550' }; L.bot = { t: 'pants', c: '#4a5232', pat: 3, c2: '#3d4a2a', c3: '#7a7550' }; L.shoes = { t: 'boots', c: '#2b2622' }; L.hat = { t: 'helmet', c: '#4a5632' }; if (R() < 0.7) L.vest = { t: 'plate', c: '#4c5733' }; break;
      case 4: if (ch < 0.6) { L.top = { t: 'firecoat', c: '#a8862e', inner: '#2a2f3a' }; L.bot = { t: 'pants', c: '#a8862e', pat: 5, band: 0.75 }; L.hat = R() < 0.6 ? { t: 'firehelm', c: '#b02a20' } : null; L.shoes = { t: 'boots', c: '#151515' }; } else { L.top = { t: 'tee', c: '#28324a' }; L.bot = { t: 'pants', c: '#28324a' }; } break;
      case 5: L.top = { t: 'tee', c: pick(['#5a5f6b', '#7a5a4a', '#d6d4cc']) }; L.vest = { t: 'hivis', c: '#c8d83a' }; L.bot = { t: 'pants', c: pick(['#3d3f44', '#4b4337', '#2f3d59']) }; L.shoes = { t: 'boots', c: '#3a2a1c' }; if (R() < 0.45) L.hat = { t: 'hardhat', c: pick(['#e0b62a', '#e8e8e2', '#d8641a']) }; if (R() < 0.3) { L.top = { t: 'tee', c: '#6a7a92' }; L.vest = { t: 'overalls', c: '#2f4a7a' }; } break;
      case 6: L.apron = { c: pick(['#2f6b3a', '#a8281f', '#2f4a7a']) }; L.top.t = 'tee'; break;
      case 7: if (ch < 0.5) { L.top = { t: 'long', c: '#ecebe4' }; L.bot = { t: 'pants', c: '#2a2a2a', pat: 2, c2: '#e8e8e8' }; L.apron = { c: '#ecebe4' }; } else { L.top = { t: 'long', c: '#e8e8e2' }; L.vest = { t: 'suit', c: '#1e1e22' }; L.bot = { t: 'pants', c: '#1e1e22' }; L.shoes = { t: 'dress', c: '#151515' }; } break;
      case 8: L.top = { t: pick(['hoodie', 'tee', 'hoodie']), c: pick(['#3f6f9f', '#8e2b26', '#3a3a3a', '#2f6b3a', '#6a4a8a']), pat: 4 }; L.bot = { t: 'jeans', c: '#3b4a63', pat: 1 }; L.bag = { c: pick(['#3f6f9f', '#a9502a', '#2e2e33']) }; L.shoes = { t: 'sneakers', c: '#e6e6e2', sole: '#f2f2f0' }; break;
      case 9: L.top = { t: 'shirt', c: '#8e2b26', c2: '#1a1a1a', pat: 2 }; L.vest = { t: 'overalls', c: '#3b4a63' }; L.bot = { t: 'jeans', c: '#3b4a63', pat: 1 }; L.shoes = { t: 'boots', c: '#4a3020' }; if (R() < 0.5) L.hat = { t: 'cap', c: '#2f6b3a' }; break;
      case 10: L.top = { t: 'jacket', c: '#4d5a32', pat: 3, c2: '#33402a', c3: '#6b6a45', inner: '#5a5f6b' }; L.vest = { t: 'hivis', c: '#e0701a' }; L.bot = { t: 'pants', c: '#4b4337' }; L.shoes = { t: 'boots', c: '#3a2a1c' }; L.hat = { t: 'cap', c: '#e0701a' }; break;
    }
    if (ty === 1) { L.top = { t: pick(['tank', 'tee']), c: pick(['#8c3a32', '#3d5a7a', '#d6d4cc']) }; L.bot = { t: 'shorts', c: pick(['#2e2e33', '#3a3d46']) }; L.shoes = { t: 'sneakers', c: '#d6d4cc', sole: '#fff' }; L.hs = pick(['short', 'pony']); }
    if (ty === 2) { L.top.t = pick(['tee', 'shirt', 'tank']); L.blood += 0.08; }
    return L;
  }

  // ------------------------------------------------------------ materiales de una apariencia
  const MATS = new Map();
  function mats(L) {
    let M = MATS.get(L.key);
    if (M) return M;
    const sk = L.skin, Z = !!L.zomb;
    const bl = Z ? L.blood : 0;
    const cm = (c, ex = {}) => mat('cloth', c, Object.assign({ seed: L.seed % 97, bl, torn: Z ? L.torn : 0, sk, dirt: Z ? 0.35 : 0.08 }, ex));
    const top = L.top || { t: 'tee', c: '#777777' };
    const topEx = { pat: top.pat || 0 };
    if (top.c2) topEx.c2 = top.c2; if (top.c3) topEx.c3 = top.c3;
    if (top.t === 'firecoat') Object.assign(topEx, { pat: 5, band: -0.55, band2: 0.35 });
    const bot = L.bot || { t: 'pants', c: '#444444' };
    const botEx = { pat: bot.pat || 0, torn: Z ? L.torn * 0.6 : 0, bl: bl * 0.6 };
    if (bot.c2) botEx.c2 = bot.c2; if (bot.c3) botEx.c3 = bot.c3; if (bot.band) botEx.band = bot.band;
    M = {
      head: mat('head', sk, { c2: L.hs === 'bald' ? undefined : L.hair, buzz: L.hs === 'buzz', zomb: Z, bl: Z ? Math.min(0.6, bl + 0.12) : 0, seed: L.seed % 53, beard: L.beard, stub: L.stub, eye: L.eye }),
      jaw: mat('jaw', sk, { zomb: Z, seed: (L.seed + 7) % 41, bl: Z ? Math.min(0.7, bl + 0.3) : 0, stub: !!L.stub, c2: L.hair || '#2a1a0e' }),
      beard: mat('hair', L.hair || '#2a1a0e'),
      skin: mat('skin', sk, { zomb: Z, seed: L.seed % 41, bl: Z ? bl * 0.85 : 0, wounds: Z ? L.wounds : 0 }),
      top: cm(top.c, topEx),
      inner: top.inner ? cm(top.inner, { pat: top.innerPat || 0, c2: top.innerC2 }) : null,
      bot: bot.t === 'bare' ? null : cm(bot.c, botEx),
      shoe: L.shoes && L.shoes.t !== 'bare' ? mat(L.shoes.t === 'sneakers' ? 'fabric' : 'leather', L.shoes.c) : null,
      sole: mat('rubber', (L.shoes && L.shoes.sole) || '#2a2522'),
      hair: L.hair ? mat('hair', L.hair) : null,
      vest: L.vest ? (L.vest.t === 'hivis' ? cm(L.vest.c, { pat: 5, band: -0.2, band2: 0.25, torn: 0 }) : L.vest.t === 'overalls' ? cm(L.vest.c, { pat: 1, torn: 0 }) : L.vest.t === 'suit' ? cm(L.vest.c, { torn: 0 }) : mat('fabric', L.vest.c)) : null,
      apron: L.apron ? cm(L.apron.c, { torn: 0, bl: bl * 1.2 }) : null,
      bag: L.bag ? mat('fabric', L.bag.c) : null,
      strap: mat('fabric', '#2b2b2b'),
      hat: L.hat ? (L.hat.t === 'helmet' || L.hat.t === 'hardhat' || L.hat.t === 'firehelm' ? mat('plastic', L.hat.c) : mat('fabric', L.hat.c)) : null,
      belt: mat('leather', '#2a1d14'),
      buckle: mat('metal', '#b9b3a2', { s: 0.8 }),
      stump: mat('skin', '#7a1a14', { bl: 0.9, seed: 3 }),
      badge: mat('metal', '#d9b648', { s: 1 }),
      white: mat('fabric', '#ecebe4'),
      tie: mat('fabric', '#8c2a2a'),
      pouch: mat('fabric', '#3f482a'),
      lace: mat('fabric', L.shoes && L.shoes.lace ? L.shoes.lace : '#e8e6de'),
    };
    MATS.set(L.key, M);
    return M;
  }

  // ------------------------------------------------------------ esqueleto → primitivas
  function buildScene(L, P, heading) {
    const s = new Scene();
    const M = mats(L);
    const Z = !!L.zomb, fat = !!L.fat, ws = (L.wsc || 1) * (fat ? 1.1 : 1);
    const ch = Math.cos(heading), sh = Math.sin(heading);
    let Bp = null, piv = [0, 0, 0], lift = 0;
    if (P.body) { Bp = rot(P.body.yaw || 0, P.body.pitch || 0, P.body.roll || 0); piv = P.body.pivot || [0, 0, 0]; lift = P.body.lift || 0; }
    const W = (p) => { let q = p; if (Bp) { q = add(mv(Bp, sub(p, piv)), piv); q[2] += lift; } return [q[0] * ch - q[1] * sh, q[0] * sh + q[1] * ch, q[2]]; };
    const Wd = (d) => { let q = d; if (Bp) q = mv(Bp, d); return [q[0] * ch - q[1] * sh, q[0] * sh + q[1] * ch, q[2]]; };

    const Mp = rot(P.yaw || 0, P.pitch || 0, P.roll || 0);
    const Mc = mm(Mp, rot(P.sy || 0, P.sp || 0, P.sr || 0));
    const Mh = mm(Mc, rot(P.hy || 0, P.hp || 0, P.hr || 0));
    const pel = [P.px || 0, P.py || 0, P.pz ?? 0.92];
    const base = add(pel, mv(Mp, [0, 0, 0.05]));
    const C = (v) => add(base, mv(Mc, v));
    const fwC = col(Mc, 0), lfC = col(Mc, 1), upC = col(Mc, 2);
    const fwP = col(Mp, 0), lfP = col(Mp, 1), upP = col(Mp, 2);
    const abd = C([0.006, 0, 0.13]), chest = C([0, 0, 0.31]), neckB = C([-0.014, 0, 0.47]);
    const shR = C([-0.014, -0.172 * ws, 0.422]), shL = C([-0.014, 0.172 * ws, 0.422]);
    const head = add(neckB, mv(Mh, [0.022, 0, 0.13]));
    const hipR = add(pel, mv(Mp, [0, -0.086 * ws, -0.035])), hipL = add(pel, mv(Mp, [0, 0.086 * ws, -0.035]));
    const hf = Wd(col(Mh, 0)), hl = Wd(col(Mh, 1)), hu = Wd(col(Mh, 2));
    const H = (v) => W(add(head, mv(Mh, v)));

    // ---- piernas (IK) y pies
    const legs = [];
    for (const [hip, ft, sg, fp] of [[hipR, P.fR, -1, P.ftR || 0], [hipL, P.fL, 1, P.ftL || 0]]) {
      const ank0 = ft || [0.01, sg * 0.1, 0.075];
      const [knee, ank] = ik(hip, ank0, 0.42, 0.42, add(fwP, mul(lfP, sg * 0.12)));
      legs.push({ hip, knee, ank, sg, fp });
    }
    // ---- brazos (IK): primero el derecho, luego el izquierdo (puede agarrar el arma)
    const relax = (sho, sg) => add(sho, mv(Mc, [0.03, sg * 0.05, -0.5]));
    const armPole = (sg, pl) => pl ? mv(Mc, pl) : add(add(mul(fwC, -0.55), mul(upC, -0.6)), mul(lfC, sg * 0.6));
    const solveArm = (sho, target, sg, pl) => { const [elb, wr] = ik(sho, target, 0.28, 0.255, armPole(sg, pl)); return { sho, elb, wr, sg }; };
    const armR = solveArm(shR, P.hR || relax(shR, -1), -1, P.poleR);
    let wd = null, wu = null, grip = null;
    if (L.weapon && P.wd && !P.noWeapon) {
      wd = nrm(P.wd);
      const hdir = nrm(sub(armR.wr, armR.elb));
      grip = add(armR.wr, mul(hdir, 0.045));
      wu = P.wu || upC; wu = sub(wu, mul(wd, dot(wu, wd))); wu = len(wu) < 1e-4 ? (Math.abs(wd[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]) : nrm(wu);
    }
    let tL = P.hL || relax(shL, 1);
    if (grip && P.two) tL = add(grip, mul(wd, P.two));
    const armL = solveArm(shL, tL, 1, P.poleL);

    // ---- tronco y ropa: cadera, cintura y pecho como cajas redondeadas (forma anatómica, sin "pompas")
    const top = L.top || { t: 'tee' }, T = top.t;
    const coatLike = T === 'coat' || T === 'firecoat';
    const openFront = T === 'jacket' || T === 'leather' || coatLike;
    const sleeve = T === 'tank' ? 'none' : (T === 'tee' || T === 'gown') ? 'short' : 'long';
    const topM = M.top, innerM = M.inner || M.top;
    const pelM = M.bot || (T === 'gown' ? topM : M.skin);
    const RB = (c, F, Lf, U, hu, hv, hw, r, m, tu, tv) => s.rbox(W(c), Wd(F), Wd(Lf), Wd(U), hu, hv, hw, r, m, tu || 0, tv || 0);
    const fw = fat ? 1.45 : 1, fc = fat ? 1.2 : 1;
    // dimensiones de cada pieza (también las usan chalecos y chaquetas)
    const HIPS = { c: add(pel, mv(Mp, [-0.005, 0, -0.008])), hu: 0.098 * fw, hv: 0.152 * ws, hw: 0.09, r: 0.07 };
    const WAIST = { c: C([0.004, 0, 0.115]), hu: (fat ? 0.155 : 0.088), hv: 0.136 * ws * (fat ? 1.22 : 1), hw: 0.1, r: 0.075 };
    const CHEST = { c: C([-0.008, 0, 0.3]), hu: 0.104 * fc, hv: 0.163 * ws, hw: 0.128, r: 0.085 };
    RB(HIPS.c, fwP, lfP, upP, HIPS.hu, HIPS.hv, HIPS.hw, HIPS.r, pelM, 0, -0.05);
    const shell = openFront ? 0.014 : 0;
    const torsoM = openFront ? innerM : topM;
    RB(WAIST.c, fwC, lfC, upC, WAIST.hu, WAIST.hv, WAIST.hw, WAIST.r, torsoM, 0.1, 0.12);
    RB(CHEST.c, fwC, lfC, upC, CHEST.hu, CHEST.hv, CHEST.hw, CHEST.r, torsoM, -0.12, 0.06);
    if (openFront) {
      // chaqueta: capa por encima y la camiseta asomando por la cremallera abierta
      RB(WAIST.c, fwC, lfC, upC, WAIST.hu + shell, WAIST.hv + shell, WAIST.hw + 0.012, WAIST.r, topM, 0.1, 0.12);
      RB(CHEST.c, fwC, lfC, upC, CHEST.hu + shell, CHEST.hv + shell, CHEST.hw + 0.01, CHEST.r, topM, -0.12, 0.06);
      RB(C([CHEST.hu + shell - 0.004, 0, 0.2]), fwC, lfC, upC, 0.006, 0.026, 0.21, 0.005, innerM);
      for (const sg of [-1, 1]) {
        s.rc(W(C([0.035, sg * 0.072, 0.452])), W(C([CHEST.hu + 0.016, sg * 0.03, 0.31])), 0.02, 0.011, topM);          // solapas
        RB(C([WAIST.hu + shell + 0.002, sg * 0.075, 0.07]), fwC, lfC, upC, 0.005, 0.042, 0.035, 0.005, topM);          // bolsillos
        RB(C([WAIST.hu + shell + 0.006, sg * 0.075, 0.105]), fwC, lfC, upC, 0.004, 0.044, 0.008, 0.003, topM);
      }
      if (T === 'leather' || T === 'jacket') for (const sg of [-1, 1]) RB(C([CHEST.hu + shell - 0.004, sg * 0.03, 0.2]), fwC, lfC, upC, 0.005, 0.004, 0.2, 0.002, M.buckle);
    } else if (T === 'shirt') {
      // tapeta con botones
      RB(C([CHEST.hu - 0.003, 0, 0.29]), fwC, lfC, upC, 0.006, 0.016, 0.13, 0.004, topM);
      RB(C([WAIST.hu + 0.003, 0, 0.12]), fwC, lfC, upC, 0.006, 0.016, 0.09, 0.004, topM);
      for (let k = 0; k < 5; k++) s.ell(...W(C([(k < 3 ? CHEST.hu + 0.002 : WAIST.hu + 0.008) - (k < 3 ? 0 : 0), 0, 0.41 - k * 0.075])), 0.007, 0.007, 0.007, M.white);
    } else if (T === 'hoodie') {
      RB(C([WAIST.hu + 0.004, 0, 0.09]), fwC, lfC, upC, 0.008, 0.085, 0.06, 0.012, topM, 0, 0.25);   // bolsillo canguro
    }
    if (coatLike || T === 'gown') {
      // faldón largo (bata, abrigo de bombero, camisón)
      s.rc(W(add(pel, mv(Mp, [0, 0, 0.05]))), W(add(pel, mv(Mp, [-0.01, 0, -0.43]))), 0.165 * ws, 0.205 * ws, topM, Wd(fwP));
    }
    // dobladillo de la prenda de arriba sobre el pantalón y cinturón
    if (M.bot && T !== 'gown' && !coatLike) {
      if (T === 'tee' || T === 'hoodie' || T === 'long' || T === 'tank') RB(add(pel, mv(Mp, [0, 0, 0.055])), fwP, lfP, upP, HIPS.hu + 0.008, HIPS.hv * 0.97 + 0.006, 0.03, 0.025, topM);
      else {
        RB(add(pel, mv(Mp, [0, 0, 0.068])), fwP, lfP, upP, HIPS.hu + 0.004, HIPS.hv * 0.965 + 0.004, 0.017, 0.015, M.belt);
        RB(add(pel, mv(Mp, [HIPS.hu + 0.006, 0, 0.068])), fwP, lfP, upP, 0.006, 0.022, 0.015, 0.004, M.buckle);
      }
      // bolsillos traseros del pantalón
      for (const sg of [-1, 1]) RB(add(pel, mv(Mp, [-HIPS.hu - 0.002, sg * 0.07, -0.03])), fwP, lfP, upP, 0.005, 0.042, 0.045, 0.006, M.bot);
    }
    // cuello de la prenda
    if (T === 'tee' || T === 'long' || T === 'gown' || T === 'tank') s.oell(W(C([0.006, 0, 0.452])), Wd(fwC), Wd(lfC), Wd(upC), 0.07, 0.075, 0.016, topM);
    // trapecios y hombros
    const trapM = T === 'tank' ? M.skin : topM;
    s.rc(W(C([-0.03, 0, 0.425])), W(shR), 0.048, 0.046, trapM, Wd(fwC)); s.rc(W(C([-0.03, 0, 0.425])), W(shL), 0.048, 0.046, trapM, Wd(fwC));
    const delM = sleeve === 'none' ? M.skin : topM;
    s.oell(W(add(shR, mv(Mc, [0, 0.008, -0.015]))), Wd(fwC), Wd(lfC), Wd(upC), 0.056, 0.052, 0.062, delM); s.oell(W(add(shL, mv(Mc, [0, -0.008, -0.015]))), Wd(fwC), Wd(lfC), Wd(upC), 0.056, 0.052, 0.062, delM);
    if (T === 'hoodie') {
      s.oell(W(C([-0.085, 0, 0.47])), Wd(fwC), Wd(lfC), Wd(upC), 0.06, 0.105, 0.07, topM);
      for (const sg of [-1, 1]) s.rc(W(C([CHEST.hu - 0.01, sg * 0.03, 0.42])), W(C([CHEST.hu + 0.012, sg * 0.035, 0.3])), 0.005, 0.005, M.white);
    }
    if (T === 'shirt' || T === 'long' && L.vest && L.vest.t === 'suit') { s.rc(W(C([0.03, -0.06, 0.465])), W(C([0.1, -0.02, 0.42])), 0.016, 0.01, topM); s.rc(W(C([0.03, 0.06, 0.465])), W(C([0.1, 0.02, 0.42])), 0.016, 0.01, topM); }
    // chalecos y delantales
    if (L.vest) {
      const vt = L.vest.t, vm = M.vest;
      if (vt === 'overalls') {
        RB(C([WAIST.hu + 0.01, 0, 0.21]), fwC, lfC, upC, 0.009, 0.1, 0.13, 0.012, vm);
        RB(C([WAIST.hu + 0.022, 0, 0.24]), fwC, lfC, upC, 0.005, 0.045, 0.04, 0.006, vm);
        for (const sg of [-1, 1]) { s.rc(W(C([CHEST.hu, sg * 0.08, 0.33])), W(C([-0.06, sg * 0.11, 0.44])), 0.012, 0.012, vm); s.ell(...W(C([CHEST.hu + 0.008, sg * 0.08, 0.33])), 0.01, 0.01, 0.01, M.buckle); }
        s.rc(W(C([-0.06, -0.11, 0.43])), W(C([-0.11, 0, 0.18])), 0.012, 0.012, vm);
      } else if (vt === 'suit' || vt === 'hivis') {
        RB(C([-0.002, 0, 0.25]), fwC, lfC, upC, CHEST.hu + 0.014, CHEST.hv + 0.012, 0.2, 0.085, vm, -0.05, 0.05);
        if (vt === 'suit') { RB(C([CHEST.hu + 0.012, 0, 0.33]), fwC, lfC, upC, 0.006, 0.03, 0.12, 0.005, M.white); RB(C([CHEST.hu + 0.017, 0, 0.3]), fwC, lfC, upC, 0.005, 0.015, 0.12, 0.004, M.tie, 0, 0.4); }
        else for (const sg of [-1, 1]) RB(C([CHEST.hu + 0.015, sg * 0.02, 0.25]), fwC, lfC, upC, 0.004, 0.004, 0.19, 0.002, M.strap);
      } else {
        // chaleco antibalas / de placas: paneles delante y detrás
        for (const sx of [1, -1]) RB(C([sx * (CHEST.hu + 0.022), 0, 0.26]), fwC, lfC, upC, 0.022, CHEST.hv * 0.92, 0.185, 0.02, vm, 0, 0.04);
        for (const sg of [-1, 1]) RB(C([0, sg * (CHEST.hv - 0.01), 0.26]), fwC, lfC, upC, CHEST.hu + 0.02, 0.012, 0.12, 0.01, vm);
        if (vt === 'police') { RB(C([CHEST.hu + 0.046, 0.07, 0.37]), fwC, lfC, upC, 0.004, 0.018, 0.022, 0.004, M.badge); RB(C([CHEST.hu + 0.046, -0.05, 0.3]), fwC, lfC, upC, 0.003, 0.05, 0.015, 0.003, M.white); }
        if (vt === 'plate') for (const yy of [-0.075, 0, 0.075]) RB(C([CHEST.hu + 0.062, yy, 0.12]), fwC, lfC, upC, 0.025, 0.033, 0.048, 0.014, M.pouch);
      }
    }
    if (M.apron) {
      const t0 = C([WAIST.hu + 0.02, 0, 0.36]), b0 = add(pel, mv(Mp, [HIPS.hu + 0.04, 0, -0.4]));
      const ad = nrm(sub(b0, t0)), ac = mul(add(t0, b0), 0.5);
      s.obox(W(ac), Wd(crs(lfC, ad)), Wd(lfC), Wd(ad), 0.006, 0.14, len(sub(b0, t0)) / 2, M.apron, 0.01);
      s.rc(W(t0), W(C([-0.02, 0, 0.47])), 0.008, 0.008, M.apron);
      s.rc(W(C([WAIST.hu + 0.01, -0.13, 0.08])), W(C([WAIST.hu + 0.01, 0.13, 0.08])), 0.007, 0.007, M.apron);
    }
    // mochila: cuerpo redondeado, bolsillo, asa y correas
    if (M.bag) {
      const bz = L.bag.big ? 0.2 : 0.155, bx = -CHEST.hu - 0.085 - (fat ? 0.03 : 0);
      RB(C([bx, 0, 0.26]), fwC, lfC, upC, 0.075, 0.135, bz, 0.06, M.bag, 0, -0.08);
      RB(C([bx - 0.08, 0, 0.16]), fwC, lfC, upC, 0.03, 0.1, 0.07, 0.03, M.bag);
      RB(C([bx - 0.112, 0, 0.18]), fwC, lfC, upC, 0.003, 0.08, 0.004, 0.002, M.strap);
      s.rc(W(C([bx + 0.02, -0.05, 0.26 + bz + 0.005])), W(C([bx + 0.02, 0.05, 0.26 + bz + 0.005])), 0.01, 0.01, M.strap);
      for (const sg of [-1, 1]) { s.rc(W(C([-0.1, sg * 0.1, 0.44])), W(C([CHEST.hu - 0.005, sg * 0.105, 0.38])), 0.013, 0.012, M.strap); s.rc(W(C([CHEST.hu - 0.005, sg * 0.105, 0.38])), W(C([WAIST.hu - 0.01, sg * 0.12, 0.12])), 0.012, 0.012, M.strap); }
    }
    // cuello y cabeza
    s.rc(W(add(neckB, mv(Mc, [0, 0, -0.03]))), W(add(neckB, mv(Mh, [0.012, 0, 0.085]))), 0.047, 0.042, M.skin, Wd(fwC));
    s.oell(W(head), hf, hl, hu, 0.092, 0.08, 0.104, M.head);
    const jawOpen = Z ? 0.018 : 0;
    s.oell(H([0.028, 0, -0.058 - jawOpen]), hf, hl, hu, 0.066, 0.061, 0.052, L.beard ? M.beard : M.jaw);
    s.rc(H([0.084, 0, 0.006]), H([0.104, 0, -0.02]), 0.01, 0.014, M.skin);
    for (const sg of [-1, 1]) s.oell(H([-0.004, sg * 0.079, -0.006]), hf, hl, hu, 0.022, 0.011, 0.031, M.skin);
    // pelo
    if (M.hair && !(L.hat && (L.hat.t === 'helmet' || L.hat.t === 'firehelm'))) {
      const hs = L.hs;
      if (hs === 'short' || hs === 'long' || hs === 'pony' || hs === 'messy' || hs === 'curly') {
        const big = hs === 'curly' ? 0.024 : 0.012;
        s.oell(H([-0.008, 0, 0.014]), hf, hl, hu, 0.092 + big, 0.08 + big, 0.104 + big * 1.1, M.hair, [[-0.5, 0, 1, hs === 'messy' ? -0.05 : -0.18]]);
      }
      if (hs === 'long') {
        s.rc(H([-0.065, 0, 0.03]), H([-0.075, 0, -0.17]), 0.085, 0.068, M.hair);
        for (const sg of [-1, 1]) s.rc(H([-0.01, sg * 0.075, 0.0]), H([-0.025, sg * 0.085, -0.16]), 0.03, 0.026, M.hair);
      }
      if (hs === 'pony') { s.ell(...H([-0.095, 0, 0.03]), 0.026, 0.026, 0.026, M.hair); s.rc(H([-0.1, 0, 0.03]), H([-0.13, 0, -0.12]), 0.03, 0.016, M.hair); }
      if (hs === 'messy') for (let k = 0; k < 4; k++) { const a = k * 1.7 + L.seed; s.ell(...H([Math.cos(a) * 0.05 - 0.02, Math.sin(a) * 0.06, 0.08 + (k % 2) * 0.01]), 0.03, 0.03, 0.025, M.hair); }
      if (hs === 'short' || hs === 'messy' || hs === 'long' || hs === 'pony') {
        // mechones sueltos sobre la coronilla y la nuca
        const R2 = rngOf(L.seed * 5 + 1);
        for (let k = 0; k < 5; k++) {
          const a = R2() * TAU, e = 0.35 + R2() * 0.8;
          const d = [Math.cos(a) * Math.cos(e) - 0.2, Math.sin(a) * Math.cos(e), Math.sin(e)];
          const cpos = [d[0] * 0.086 - 0.006, d[1] * 0.076, d[2] * 0.1 + 0.008];
          s.oell(H(cpos), hf, hl, hu, 0.032 + R2() * 0.01, 0.026, 0.016, M.hair);
        }
      }
    }
    // gorros y cascos
    if (L.hat && M.hat) {
      const ht = L.hat.t;
      if (ht === 'cap') { s.oell(H([-0.004, 0, 0.032]), hf, hl, hu, 0.099, 0.087, 0.086, M.hat, [[0, 0, 1, 0.05]]); s.oell(H([0.09, 0, 0.042]), hf, hl, hu, 0.075, 0.08, 0.007, M.hat); }
      else if (ht === 'police') { s.cyl(H([0, 0, 0.02]), H([0, 0, 0.1]), 0.1, M.hat); s.cyl(H([0, 0, 0.1]), H([0, 0, 0.115]), 0.115, M.hat); s.oell(H([0.1, 0, 0.03]), hf, hl, hu, 0.05, 0.075, 0.006, mat('leather', '#111111')); s.obox(H([0.1, 0, 0.075]), hf, hl, hu, 0.004, 0.015, 0.015, M.badge, 0.003); }
      else if (ht === 'helmet') { s.oell(H([-0.004, 0, 0.025]), hf, hl, hu, 0.12, 0.108, 0.112, M.hat, [[0, 0, 1, -0.12]]); }
      else if (ht === 'hardhat') { s.oell(H([0, 0, 0.03]), hf, hl, hu, 0.112, 0.1, 0.105, M.hat, [[0, 0, 1, -0.02]]); s.oell(H([0.01, 0, 0.03]), hf, hl, hu, 0.13, 0.12, 0.008, M.hat); }
      else if (ht === 'firehelm') { s.oell(H([-0.005, 0, 0.035]), hf, hl, hu, 0.108, 0.1, 0.1, M.hat, [[0, 0, 1, 0]]); s.oell(H([-0.035, 0, 0.03]), hf, hl, hu, 0.15, 0.118, 0.008, M.hat); s.oell(H([0.0, 0, 0.12]), hf, hl, hu, 0.1, 0.018, 0.022, M.hat); }
    }
    // ---- brazos: hombro, bíceps, antebrazo afinado hacia la muñeca, puños de manga y manos con dedos
    for (const A of [armR, armL]) {
      const { sho, elb, wr, sg } = A;
      const ref = Wd(fwC);
      const side = sg > 0 ? 'L' : 'R';
      const fwr = nrm(sub(wr, elb));
      if (L.noArm === side) { s.rc(W(sho), W(lerp3(sho, elb, 0.7)), 0.05, 0.045, sleeve === 'none' ? M.skin : topM, ref); s.ell(...W(lerp3(sho, elb, 0.72)), 0.042, 0.042, 0.042, M.stump); continue; }
      const k = fat ? 1.18 : 1;
      if (sleeve === 'short') {
        const mid = lerp3(sho, elb, 0.5);
        s.rc(W(sho), W(mid), 0.055 * k, 0.05 * k, topM, ref);
        s.rc(W(lerp3(sho, elb, 0.44)), W(lerp3(sho, elb, 0.53)), 0.052 * k, 0.052 * k, topM, ref);          // dobladillo
        s.rc(W(mid), W(elb), 0.043 * k, 0.036 * k, M.skin, ref);
        s.oell(W(lerp3(sho, elb, 0.62)), Wd(nrm(sub(elb, sho))), Wd(lfC), Wd(crs(nrm(sub(elb, sho)), lfC)), 0.06, 0.04 * k, 0.042 * k, M.skin);   // bíceps
      } else if (sleeve === 'none') {
        s.rc(W(sho), W(elb), 0.047 * k, 0.036 * k, M.skin, ref);
      } else s.rc(W(sho), W(elb), 0.053 * k, 0.045 * k, topM, ref);
      if (sleeve === 'long') {
        s.rc(W(elb), W(lerp3(elb, wr, 0.84)), 0.045 * k, 0.037 * k, topM, ref);
        s.rc(W(lerp3(elb, wr, 0.8)), W(lerp3(elb, wr, 0.96)), 0.039, 0.038, topM, ref);                   // puño de la manga
        s.rc(W(lerp3(elb, wr, 0.9)), W(add(wr, mul(fwr, 0.01))), 0.026, 0.026, M.skin, ref);
      } else {
        s.rc(W(elb), W(wr), 0.039 * k, 0.027 * k, M.skin, ref);
        s.oell(W(lerp3(elb, wr, 0.3)), Wd(fwr), Wd(lfC), Wd(crs(fwr, lfC)), 0.07, 0.038 * k, 0.04 * k, M.skin);   // músculo del antebrazo
      }
      // mano: palma y dedos como cajas redondeadas; pulgar aparte
      let inw = sub(mul(lfC, -sg), mul(fwr, dot(mul(lfC, -sg), fwr)));
      if (len(inw) < 1e-3) inw = sub(fwC, mul(fwr, dot(fwC, fwr)));
      inw = nrm(inw);
      const wide = nrm(crs(fwr, inw));
      const pc = add(wr, mul(fwr, 0.044));
      s.rbox(W(pc), Wd(fwr), Wd(wide), Wd(inw), 0.04, 0.036, 0.014, 0.012, M.skin);
      const closed = (grip && sg < 0) || (grip && P.two && sg > 0) || P.fist;
      if (closed) s.rbox(W(add(add(wr, mul(fwr, 0.084)), mul(inw, 0.012))), Wd(fwr), Wd(wide), Wd(inw), 0.024, 0.036, 0.024, 0.017, M.skin);
      else {
        const fd = nrm(add(fwr, mul(inw, 0.25)));
        s.rbox(W(add(add(wr, mul(fwr, 0.106)), mul(inw, 0.006))), Wd(fd), Wd(wide), Wd(inw), 0.034, 0.034, 0.01, 0.009, M.skin, 0, -0.1);
      }
      s.rc(W(add(add(wr, mul(fwr, 0.022)), mul(wide, -sg * 0.026))), W(add(add(add(wr, mul(fwr, 0.06)), mul(wide, -sg * 0.034)), mul(inw, 0.016))), 0.012, 0.01, M.skin);
    }
    // ---- piernas
    const B = L.bot ? L.bot.t : 'pants';
    const legM = M.bot || M.skin;
    const thickL = fat ? 1.12 : 1;
    for (const G of legs) {
      const { hip, knee, ank, sg, fp } = G;
      const ref = Wd(fwP);
      const sd = nrm(sub(ank, knee)), cf = nrm(sub(mul(fwP, -1), mul(sd, dot(mul(fwP, -1), sd))));
      if (B === 'shorts') {
        const mid = lerp3(hip, knee, 0.62);
        s.rc(W(hip), W(mid), 0.082 * thickL, 0.068 * thickL, legM, ref);
        s.rc(W(mid), W(knee), 0.06, 0.047, M.skin, ref); s.ell(...W(knee), 0.047, 0.047, 0.05, M.skin);
        s.rc(W(knee), W(ank), 0.045, 0.03, M.skin, ref);
        s.oell(W(add(lerp3(knee, ank, 0.32), mul(cf, 0.014))), Wd(cf), Wd(nrm(crs(sd, cf))), Wd(sd), 0.042, 0.04, 0.1, M.skin);
      } else {
        const lm = B === 'bare' ? M.skin : legM;
        s.rc(W(hip), W(knee), 0.08 * thickL, 0.053 * thickL, lm, ref);
        s.ell(...W(knee), 0.053, 0.053, 0.055, lm);
        s.rc(W(knee), W(ank), 0.05, 0.04, lm, ref);
        s.oell(W(add(lerp3(knee, ank, 0.3), mul(cf, 0.016))), Wd(cf), Wd(nrm(crs(sd, cf))), Wd(sd), 0.045, 0.044, 0.1, lm);
        // bajo del pantalón cayendo sobre el zapato
        if (B !== 'bare' && !(L.shoes && L.shoes.t === 'boots')) s.rc(W(lerp3(knee, ank, 0.84)), W(add(ank, [0, 0, -0.025])), 0.045, 0.049, lm, ref);
      }
      // pie / calzado: caja redondeada con la punta más baja y estrecha (fp > 0 = punta arriba)
      const fd0 = nrm([fwP[0], fwP[1], 0]);
      const lat = nrm(crs([0, 0, 1], fd0));
      const fd = rotAxis(fd0, lat, -fp), fu = nrm(crs(fd, lat));
      const shoeM = M.shoe || M.skin, sneaker = L.shoes && L.shoes.t === 'sneakers';
      if (L.shoes && L.shoes.t === 'boots') { s.rc(W(add(ank, [0, 0, -0.02])), W(add(ank, [0, 0, 0.12])), 0.05, 0.047, shoeM, ref); s.rc(W(add(ank, [0, 0, 0.1])), W(add(ank, [0, 0, 0.125])), 0.052, 0.052, shoeM, ref); }
      const c0 = add(add(ank, mul(fd, 0.05)), mul(fu, -0.026));
      s.rbox(W(c0), Wd(fu), Wd(lat), Wd(fd), 0.038, 0.048, 0.124, 0.03, shoeM, -0.3, -0.1);
      if (M.shoe) {
        s.rbox(W(add(c0, mul(fu, -0.036))), Wd(fu), Wd(lat), Wd(fd), 0.009, 0.051, 0.128, 0.008, M.sole, 0, -0.1);
        if (sneaker) s.rbox(W(add(add(c0, mul(fd, 0.02)), mul(fu, 0.03))), Wd(fu), Wd(lat), Wd(fd), 0.008, 0.024, 0.05, 0.007, M.lace, 0.2, 0);
        else s.rbox(W(add(add(c0, mul(fd, -0.105)), mul(fu, -0.022))), Wd(fu), Wd(lat), Wd(fd), 0.02, 0.046, 0.024, 0.008, M.sole);   // tacón
      }
      void sg;
    }
    // ---- arma
    if (grip) weaponPrims(s, L.weapon, W(grip), Wd(wd), Wd(wu));
    return s;
  }

  // ------------------------------------------------------------ animaciones
  // interpolación por fotogramas clave: keys = [[t, {campo: valor}], ...]
  function kf(t, keys) {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const [t0, A] = keys[i], [t1, Bk] = keys[i + 1];
    const k = ease(clamp((t - t0) / ((t1 - t0) || 1), 0, 1));
    const out = {};
    for (const f in A) {
      const a = A[f], b = Bk[f] !== undefined ? Bk[f] : a;
      out[f] = Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], k)) : lerp(a, b, k);
    }
    for (const f in Bk) if (out[f] === undefined) out[f] = Bk[f];
    return out;
  }
  // metros que avanza el cuerpo en un ciclo completo (dos pasos): 2 * S / st, para que el pie apoyado no resbale
  const CYCLE = {};
  // ciclo de paso: apoyo lineal (sin resbalar), balanceo con elevación, talón-punta
  function gait(P, t, g) {
    const st = g.st;
    for (const [side, ph0] of [['R', 0], ['L', 0.5]]) {
      const ph = (t + ph0) % 1;
      let x, z = 0.075, fp = 0;
      if (ph < st) {
        const u = ph / st;
        x = g.S * (1 - 2 * u);
        if (u > 0.72) { const k = (u - 0.72) / 0.28; fp = -0.55 * k * g.roll; z += 0.035 * k * g.roll; }
        else if (u < 0.12) fp = 0.25 * (1 - u / 0.12) * g.roll;
      } else {
        const u = (ph - st) / (1 - st);
        x = g.S * (-1 + 2 * ease(u));
        z = 0.075 + g.lift * Math.sin(Math.PI * u) * (g.drag && side === g.drag ? 0.15 : 1);
        fp = u < 0.5 ? -0.5 * (1 - u * 2) * g.roll : 0.35 * (u - 0.5) * 2 * g.roll;
        if (g.drag && side === g.drag) fp = -0.4;
      }
      const y = (side === 'R' ? -1 : 1) * g.wide;
      P['f' + side] = [x + (g.fx || 0), y, z];
      P['ft' + side] = fp;
    }
    const c = Math.cos(TAU * t);
    // pelvis: baja en el doble apoyo, se desplaza hacia la pierna de apoyo y gira con la zancada
    P.pz = g.h - g.bob * (0.5 + 0.5 * Math.cos(4 * Math.PI * (t - g.bobPh)));
    P.py = -g.sway * Math.cos(TAU * (t - st / 2));
    P.yaw = -g.hipYaw * c;
    P.sy = g.hipYaw * 1.6 * c + (g.sy || 0);
    P.hy = -g.hipYaw * 0.6 * c;
    P.roll = g.sway * 0.9 * Math.cos(TAU * (t - st / 2));
    P.pitch = g.lean; P.sp = g.spine || 0;
    P.hp = g.head || 0;
    // brazos opuestos a las piernas
    const asw = g.arm, ae = g.elbow;
    const xr = -asw * c, xl = asw * c;
    P.hR = [xr + g.ax, -0.2 - g.ain, g.az + Math.max(0, xr) * ae];
    P.hL = [xl + g.ax, 0.2 + g.ain, g.az + Math.max(0, xl) * ae];
    return P;
  }
  const GAITS = {
    walk: { S: 0.46, st: 0.62, lift: 0.1, roll: 1, wide: 0.095, h: 0.92, bob: 0.024, bobPh: 0, sway: 0.016, hipYaw: 0.1, lean: 0.04, arm: 0.2, elbow: 0.35, ax: 0.03, ain: 0.02, az: 0.86 },
    run: { S: 0.5, st: 0.33, lift: 0.28, roll: 1.2, wide: 0.085, h: 0.9, bob: 0.035, bobPh: 0.18, sway: 0.012, hipYaw: 0.15, lean: 0.2, spine: 0.05, arm: 0.28, elbow: 0.6, ax: 0.1, ain: -0.04, az: 1.02 },
    sneak: { S: 0.32, st: 0.7, lift: 0.08, roll: 0.6, wide: 0.12, h: 0.68, bob: 0.012, bobPh: 0, sway: 0.02, hipYaw: 0.06, lean: 0.42, spine: 0.12, head: -0.35, arm: 0.06, elbow: 0.2, ax: 0.28, ain: -0.02, az: 0.8 },
  };
  const ZGAITS = {
    run: { S: 0.46, st: 0.38, lift: 0.2, roll: 0.7, wide: 0.1, h: 0.89, bob: 0.03, bobPh: 0.2, sway: 0.03, hipYaw: 0.16, lean: 0.3, spine: 0.08, head: 0.1, arm: 0.2, elbow: 0.3, ax: 0.25, ain: 0, az: 1.15 },
    walk: { S: 0.36, st: 0.65, lift: 0.055, roll: 0.3, wide: 0.11, h: 0.9, bob: 0.02, bobPh: 0, sway: 0.04, hipYaw: 0.08, lean: 0.12, spine: 0.1, head: 0.18, arm: 0.04, elbow: 0, ax: 0.38, ain: -0.03, az: 1.18 },
  };
  for (const k in GAITS) CYCLE[k] = 2 * GAITS[k].S / GAITS[k].st;
  CYCLE.zwalk = 2 * ZGAITS.walk.S / ZGAITS.walk.st; CYCLE.zrun = 2 * ZGAITS.run.S / ZGAITS.run.st;
  function zgait(L, t, P, run) {
    const v = L.gait || 0;
    const g = run ? ZGAITS.run : (L.limp ? Object.assign({}, ZGAITS.walk, { drag: 'L' }) : ZGAITS.walk);
    gait(P, t, g);
    P.roll += Math.sin(TAU * t) * (run ? 0.04 : 0.08);
    P.hr = L.tilt + Math.sin(TAU * t) * 0.06;
    P.hy += Math.sin(Math.PI * 2 * t * 0.5) * 0.1;
    const ph = TAU * t;
    if (run) { P.hR = [0.38 + Math.cos(ph) * 0.12, -0.2, 1.24 + Math.sin(ph) * 0.08]; P.hL = [0.38 - Math.cos(ph) * 0.12, 0.2, 1.22 - Math.sin(ph) * 0.08]; }
    else if (v === 0) { P.hR = [0.44, -0.17, 1.24 + Math.sin(ph) * 0.03]; P.hL = [0.42, 0.18, 1.18 - Math.sin(ph) * 0.03]; }
    else if (v === 1) { P.hR = [0.1 + Math.sin(ph) * 0.05, -0.24, 0.84]; P.hL = [0.06 - Math.sin(ph) * 0.05, 0.25, 0.83]; P.sp = 0.22; P.hp = 0.3; }
    else { P.hR = [0.46, -0.15, 1.28]; P.hL = [0.05, 0.26, 0.86]; P.sr = -0.08; }
    if (L.fat) { P.hR[0] -= 0.05; P.hL[0] -= 0.05; }
    return P;
  }
  // posturas con arma en reposo
  function hold(L, P, moving, ph) {
    const w = L.weapon && WEAP[L.weapon]; if (!w) return;
    const sw = moving ? Math.sin(ph) * 0.03 : 0;
    switch (w.h) {
      case 'h1': P.hR = [0.17 + sw, -0.2, 0.92]; P.wd = [0.5, -0.05, 0.86]; break;
      case 'h2': P.hR = [0.17, -0.15, 1.04]; P.hL = null; P.two = 0.13; P.wd = [0.35, 0.3, 0.89]; break;
      case 'hk': P.hR = [0.24, -0.08, 1.08]; P.two = 0.12; P.wd = [0.62, 0.1, 0.78]; break;
      case 'hs': P.hR = [0.06, -0.17, 1.02]; P.hL = [0.34, -0.07, 1.1]; P.wd = [0.95, 0.05, 0.25]; break;
      case 'hc': P.hR = [0.27, -0.16, 0.98]; P.hL = [0.3, 0.02, 1.07]; P.wd = [1, 0.05, -0.12]; break;
      case 'hp': P.hR = [0.27, -0.1, 1.0]; P.hL = [0.25, -0.02, 0.98]; P.wd = [0.75, 0.05, -0.65]; break;
      case 'hq': P.hR = [0.18, -0.15, 1.08]; P.hL = [0.36, -0.06, 1.05]; P.wd = [0.85, 0.1, -0.5]; break;
      case 'hr': P.hR = [0.12, -0.16, 1.05]; P.hL = [0.36, 0.0, 1.14]; P.wd = [0.72, 0.3, 0.62]; P.wu = [-0.6, 0, 0.8]; break;
      case 'ht': P.hR = [0.16 + sw, -0.2, 0.94]; P.wd = [0.3, 0, 1]; break;
    }
  }
  const STANCE = { fR: [-0.04, -0.12, 0.075], fL: [0.12, 0.12, 0.075] };
  function stance(P, step = 0) { P.fR = STANCE.fR.slice(); P.fL = [0.12 + step, 0.12, 0.075]; }
  // ataques: cada uno devuelve la pose para t ∈ [0,1)
  const ATK = {
    punchR(L, t, P) {
      stance(P); P.fist = 1;
      const k = kf(t, [[0, { r: [0.16, -0.13, 1.3], l: [0.18, 0.12, 1.33], sy: 0, yaw: 0 }], [0.35, { r: [0.53, -0.04, 1.36], l: [0.16, 0.13, 1.33], sy: 0.4, yaw: 0.12 }], [1, { r: [0.16, -0.13, 1.3], l: [0.18, 0.12, 1.33], sy: 0, yaw: 0 }]]);
      P.hR = k.r; P.hL = k.l; P.sy = k.sy; P.yaw = k.yaw; P.pitch = 0.06; P.hy = -k.sy * 0.6;
    },
    punchL(L, t, P) {
      stance(P); P.fist = 1;
      const k = kf(t, [[0, { r: [0.16, -0.13, 1.3], l: [0.18, 0.12, 1.33], sy: 0 }], [0.33, { r: [0.15, -0.13, 1.31], l: [0.52, 0.05, 1.38], sy: -0.3 }], [1, { r: [0.16, -0.13, 1.3], l: [0.18, 0.12, 1.33], sy: 0 }]]);
      P.hR = k.r; P.hL = k.l; P.sy = k.sy; P.pitch = 0.06; P.hy = -k.sy * 0.6;
    },
    knife(L, t, P) {
      stance(P);
      const k = kf(t, [[0, { r: [0.2, -0.2, 1.05], wd: [0.9, 0, 0.3], sy: 0, px: 0, st: 0 }], [0.3, { r: [0.02, -0.27, 1.13], wd: [1, -0.1, 0.12], sy: -0.3, px: -0.03, st: 0 }], [0.55, { r: [0.58, -0.05, 1.22], wd: [1, 0.05, 0.0], sy: 0.35, px: 0.06, st: 0.14 }], [1, { r: [0.2, -0.2, 1.05], wd: [0.9, 0, 0.3], sy: 0, px: 0, st: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sy = k.sy; P.px = k.px; stance(P, k.st); P.hL = [0.22, 0.16, 1.22];
    },
    slash1(L, t, P) {
      const k = kf(t, [[0, { r: [0.18, -0.22, 1.0], wd: [0.5, -0.1, 0.86], sy: 0, sp: 0, st: 0, l: [0.12, 0.22, 1.05] }], [0.32, { r: [0.05, -0.32, 1.62], wd: [-0.3, -0.35, 0.88], sy: -0.5, sp: -0.06, st: 0, l: [0.2, 0.26, 1.15] }], [0.56, { r: [0.42, 0.2, 0.92], wd: [0.55, 0.62, -0.55], sy: 0.55, sp: 0.15, st: 0.2, l: [0.0, 0.3, 1.0] }], [1, { r: [0.18, -0.22, 1.0], wd: [0.5, -0.1, 0.86], sy: 0, sp: 0, st: 0, l: [0.12, 0.22, 1.05] }]]);
      P.hR = k.r; P.wd = k.wd; P.sy = k.sy; P.sp = k.sp; P.hL = k.l; stance(P, k.st);
    },
    bash1(L, t, P) {
      const k = kf(t, [[0, { r: [0.17, -0.2, 0.95], wd: [0.55, -0.05, 0.85], sy: 0, sp: 0, hp: 0, st: 0 }], [0.36, { r: [-0.02, -0.22, 1.68], wd: [-0.65, -0.1, 0.75], sy: -0.35, sp: -0.12, hp: -0.15, st: 0 }], [0.58, { r: [0.48, -0.06, 1.06], wd: [0.75, 0.05, -0.65], sy: 0.25, sp: 0.22, hp: 0.15, st: 0.22 }], [1, { r: [0.17, -0.2, 0.95], wd: [0.55, -0.05, 0.85], sy: 0, sp: 0, hp: 0, st: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sy = k.sy; P.sp = k.sp; P.hp = k.hp; stance(P, k.st); P.hL = [0.14, 0.24, 1.08];
    },
    batswing(L, t, P) {
      const k = kf(t, [[0, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sy: 0, yaw: 0, px: 0, st: 0 }],
        [0.3, { r: [-0.03, -0.25, 1.42], wd: [-0.45, -0.55, 0.7], sy: -0.75, yaw: -0.25, px: -0.05, st: 0 }],
        [0.5, { r: [0.32, -0.02, 1.12], wd: [0.85, 0.5, 0.05], sy: 0.2, yaw: 0.1, px: 0.04, st: 0.2 }],
        [0.68, { r: [0.16, 0.24, 1.3], wd: [-0.2, 0.9, 0.38], sy: 0.85, yaw: 0.3, px: 0.05, st: 0.22 }],
        [1, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sy: 0, yaw: 0, px: 0, st: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sy = k.sy; P.yaw = k.yaw; P.px = k.px; P.two = 0.11; stance(P, k.st); P.hy = -k.sy * 0.5;
    },
    chop2(L, t, P) {
      const k = kf(t, [[0, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sp: 0, pz: 0.92, st: 0, hp: 0 }],
        [0.38, { r: [0.02, -0.07, 1.74], wd: [-0.6, 0.0, 0.8], sp: -0.22, pz: 0.93, st: 0, hp: -0.25 }],
        [0.6, { r: [0.46, -0.03, 0.86], wd: [0.55, 0.0, -0.83], sp: 0.38, pz: 0.86, st: 0.24, hp: 0.2 }],
        [1, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sp: 0, pz: 0.92, st: 0, hp: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sp = k.sp; P.pz = k.pz; P.hp = k.hp; P.two = 0.22; stance(P, k.st);
      P.poleR = [0.2, -0.8, -0.3]; P.poleL = [0.2, 0.8, -0.3];
    },
    smash(L, t, P) {
      const k = kf(t, [[0, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sp: 0, pz: 0.92, st: 0, hp: 0 }],
        [0.46, { r: [-0.02, -0.08, 1.78], wd: [-0.75, 0.0, 0.65], sp: -0.3, pz: 0.94, st: 0, hp: -0.3 }],
        [0.6, { r: [0.5, 0.0, 0.62], wd: [0.42, 0.0, -0.9], sp: 0.55, pz: 0.78, st: 0.3, hp: 0.35 }],
        [0.8, { r: [0.48, 0.0, 0.6], wd: [0.4, 0.0, -0.91], sp: 0.5, pz: 0.79, st: 0.3, hp: 0.3 }],
        [1, { r: [0.17, -0.15, 1.04], wd: [0.35, 0.3, 0.89], sp: 0, pz: 0.92, st: 0, hp: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sp = k.sp; P.pz = k.pz; P.hp = k.hp; P.two = 0.3; stance(P, k.st);
      P.poleR = [0.2, -0.8, -0.3]; P.poleL = [0.2, 0.8, -0.3];
    },
    katana(L, t, P) {
      const k = kf(t, [[0, { r: [0.24, -0.08, 1.08], wd: [0.62, 0.1, 0.78], sy: 0, st: 0 }], [0.26, { r: [0.08, -0.2, 1.64], wd: [-0.1, -0.42, 0.9], sy: -0.42, st: 0 }], [0.5, { r: [0.44, 0.18, 0.96], wd: [0.45, 0.66, -0.6], sy: 0.5, st: 0.22 }], [1, { r: [0.24, -0.08, 1.08], wd: [0.62, 0.1, 0.78], sy: 0, st: 0 }]]);
      P.hR = k.r; P.wd = k.wd; P.sy = k.sy; P.two = 0.12; stance(P, k.st); P.hy = -k.sy * 0.5;
    },
    thrust(L, t, P) {
      const k = kf(t, [[0, { r: [0.06, -0.17, 1.02], l: [0.34, -0.07, 1.1], px: 0, sy: 0, st: 0 }], [0.35, { r: [-0.12, -0.17, 1.05], l: [0.18, -0.08, 1.12], px: -0.04, sy: -0.25, st: 0 }], [0.56, { r: [0.36, -0.1, 1.12], l: [0.63, -0.04, 1.18], px: 0.1, sy: 0.15, st: 0.3 }], [1, { r: [0.06, -0.17, 1.02], l: [0.34, -0.07, 1.1], px: 0, sy: 0, st: 0 }]]);
      P.hR = k.r; P.hL = k.l; P.px = k.px; P.sy = k.sy; P.wd = [1, 0.03, 0.06]; stance(P, k.st);
    },
    saw(L, t, P) {
      stance(P);
      const k = Math.sin(t * TAU), v = (t * 7) % 1 < 0.5 ? 0.008 : -0.008;
      P.hR = [0.3 + k * 0.05, -0.15, 0.98 + v]; P.hL = [0.33 + k * 0.05, 0.02, 1.06 + v]; P.wd = [1, 0.04 + v, -0.12 + v]; P.pitch = 0.1 + k * 0.04; P.px = k * 0.02;
    },
    throw(L, t, P) {
      const k = kf(t, [[0, { r: [0.16, -0.2, 0.95], l: [0.2, 0.2, 1.0], sy: 0, sp: 0, st: 0 }], [0.4, { r: [-0.22, -0.28, 1.5], l: [0.36, 0.2, 1.3], sy: -0.6, sp: -0.1, st: 0 }], [0.62, { r: [0.45, -0.1, 1.42], l: [0.0, 0.26, 1.05], sy: 0.42, sp: 0.12, st: 0.22 }], [1, { r: [0.3, -0.06, 0.96], l: [0.12, 0.22, 1.0], sy: 0, sp: 0, st: 0 }]]);
      P.hR = k.r; P.hL = k.l; P.sy = k.sy; P.sp = k.sp; P.wd = [0.3, 0, 1]; P.noWeapon = t > 0.62; stance(P, k.st);
    },
    shove(L, t, P) {
      const k = kf(t, [[0, { r: [0.18, -0.15, 1.2], l: [0.18, 0.15, 1.2], pitch: 0, st: 0 }], [0.35, { r: [0.55, -0.15, 1.24], l: [0.55, 0.15, 1.24], pitch: 0.16, st: 0.22 }], [1, { r: [0.18, -0.15, 1.2], l: [0.18, 0.15, 1.2], pitch: 0, st: 0 }]]);
      P.hR = k.r; P.hL = k.l; P.pitch = k.pitch; stance(P, k.st); P.noWeapon = !L.weapon || (WEAP[L.weapon] && WEAP[L.weapon].h !== 'h1' && WEAP[L.weapon].h !== 'ht');
      if (L.weapon && P.noWeapon) { P.noWeapon = false; P.wd = [0.05, 1, 0.05]; P.two = 0.3; P.hL = null; }
      else if (!P.noWeapon) P.wd = [0.5, -0.05, 0.86];
    },
    stomp(L, t, P) {
      const k = kf(t, [[0, { f: [0.0, -0.11, 0.075], hp: 0.2, sp: 0.05 }], [0.45, { f: [0.22, -0.1, 0.42], hp: 0.45, sp: 0.12 }], [0.66, { f: [0.32, -0.1, 0.075], hp: 0.5, sp: 0.18 }], [1, { f: [0.0, -0.11, 0.075], hp: 0.2, sp: 0.05 }]]);
      P.fR = k.f; P.fL = [-0.04, 0.12, 0.075]; P.hp = k.hp; P.sp = k.sp; P.hR = [0.05, -0.32, 0.98]; P.hL = [0.05, 0.32, 0.98];
      hold(L, P, false, 0);
    },
  };
  // disparos
  function shotPose(L, P, t, kind) {
    const w = WEAP[L.weapon] || {};
    const pistol = w.h === 'hp', saw = w.h === 'hq';
    const kickAmt = { shootP: 0.3, shootRev: 0.55, shootSaw: 0.6, shootPump: 0.4, shootBolt: 0.35, shootR: 0.16, shootSMG: 0.12, shootX: 0.06 }[kind] || 0.2;
    const kick = t < 0.25 ? Math.sin(t / 0.25 * Math.PI / 2) : Math.max(0, 1 - (t - 0.25) / 0.35);
    const kv = kick * kickAmt;
    if (pistol) {
      P.hR = [0.5 - kv * 0.12, -0.03, 1.36 + kv * 0.1]; P.hL = [0.47 - kv * 0.12, 0.02, 1.33 + kv * 0.1]; P.wd = [1, 0, kv * 1.2]; P.sp = 0.04 - kv * 0.2; P.hp = 0.04;
    } else if (saw) {
      P.hR = [0.2 - kv * 0.1, -0.14, 1.12 + kv * 0.08]; P.hL = [0.45 - kv * 0.1, -0.06, 1.16 + kv * 0.1]; P.wd = [1, 0.05, 0.05 + kv]; P.sp = -kv * 0.4; P.px = -kv * 0.08;
    } else {
      P.hR = [0.12 - kv * 0.06, -0.12, 1.34 + kv * 0.02]; P.hL = [0.46 - kv * 0.06, -0.03, 1.31 + kv * 0.04]; P.wd = [1, 0.07, kv * 0.8]; P.sy = -0.22; P.hy = 0.18; P.hr = 0.12; P.sp = -kv * 0.25;
      if (kind === 'shootPump' && t > 0.4) { const u = kf(t, [[0.4, { s: 0 }], [0.62, { s: 1 }], [0.85, { s: 0 }]]).s; P.hL = [0.46 - u * 0.17, -0.03, 1.31]; }
      if (kind === 'shootBolt' && t > 0.4) { const u = kf(t, [[0.4, { a: 0, b: 0 }], [0.55, { a: 1, b: 0 }], [0.7, { a: 1, b: 1 }], [0.85, { a: 0, b: 0 }]]); P.hR = [0.14 + u.a * 0.06 - u.b * 0.1, -0.2 - u.a * 0.04, 1.36 + u.a * 0.05]; }
    }
    stance(P);
  }
  function reloadPose(L, P, t, kind) {
    stance(P);
    const w = WEAP[L.weapon] || {};
    if (kind === 'reloadP') {
      const u = kf(t, [[0, { l: [0.25, -0.02, 1.15] }], [0.3, { l: [0.0, 0.2, 0.95] }], [0.6, { l: [0.24, -0.06, 1.06] }], [1, { l: [0.25, -0.02, 1.15] }]]);
      P.hR = [0.28, -0.08, 1.16]; P.wd = [0.7, 0.1, 0.7]; P.hL = u.l; P.hp = 0.35;
      if (w.h === 'hq') { P.wd = [0.6, 0.3, -0.7]; P.hR = [0.25, -0.12, 1.12]; }
    } else {
      const u = kf(t, [[0, { l: [0.36, -0.02, 1.16] }], [0.3, { l: [0.05, 0.22, 0.98] }], [0.65, { l: [0.25, -0.05, 1.08] }], [1, { l: [0.36, -0.02, 1.16] }]]);
      P.hR = [0.12, -0.16, 1.18]; P.wd = [0.85, 0.15, 0.5]; P.wu = [-0.4, 0.3, 0.85]; P.hL = u.l; P.hp = 0.3;
    }
  }

  // anim: { n: fotogramas, f(L, t, P) }
  const ANIM = {
    idle: { n: 4, f(L, t, P) {
      const b = Math.sin(t * TAU);
      if (L.zomb) {
        P.fR = [0.03, -0.12, 0.075]; P.fL = [-0.05, 0.11, 0.075]; P.pz = 0.9 + b * 0.008;
        P.sp = 0.16; P.hr = L.tilt; P.hp = 0.2 + b * 0.04; P.sr = b * 0.05; P.roll = b * 0.02;
        if ((L.gait || 0) === 1) { P.hR = [0.06, -0.24, 0.84]; P.hL = [0.02, 0.25, 0.84]; P.sp = 0.26; }
        else { P.hR = [0.3, -0.2, 1.08 + b * 0.02]; P.hL = [0.14, 0.24, 0.94 - b * 0.02]; }
      } else {
        P.fR = [0.0, -0.11, 0.075]; P.fL = [0.03, 0.12, 0.075]; P.pz = 0.92 - Math.abs(b) * 0.004; P.sp = b * 0.015; P.hp = 0.02;
        P.hR = [0.03, -0.22, 0.87 + b * 0.005]; P.hL = [0.04, 0.22, 0.87 + b * 0.005];
        hold(L, P, false, 0);
      }
    } },
    walk: { n: 12, f(L, t, P) { gait(P, t, GAITS.walk); hold(L, P, true, TAU * t); } },
    run: { n: 12, f(L, t, P) { gait(P, t, GAITS.run); if (L.weapon) { hold(L, P, true, TAU * t); if (P.hR) P.hR[2] += 0.04; } } },
    sneak: { n: 12, f(L, t, P) { gait(P, t, GAITS.sneak); if (L.weapon) { hold(L, P, true, TAU * t); if (P.hR) P.hR[2] -= 0.18; if (P.hL) P.hL[2] -= 0.18; } } },
    zwalk: { n: 12, f(L, t, P) { zgait(L, t, P, false); } },
    zrun: { n: 12, f(L, t, P) { zgait(L, t, P, true); } },
    zattack: { n: 7, f(L, t, P) {
      const k = kf(t, [[0, { r: [0.44, -0.17, 1.24], l: [0.42, 0.18, 1.2], pitch: 0.12, px: 0, hp: 0.15 }], [0.35, { r: [0.62, -0.14, 1.36], l: [0.6, 0.16, 1.34], pitch: 0.3, px: 0.1, hp: 0.25 }], [0.6, { r: [0.5, -0.06, 1.3], l: [0.5, 0.06, 1.28], pitch: 0.38, px: 0.14, hp: 0.5 }], [1, { r: [0.44, -0.17, 1.24], l: [0.42, 0.18, 1.2], pitch: 0.12, px: 0, hp: 0.15 }]]);
      P.hR = k.r; P.hL = k.l; P.pitch = k.pitch; P.px = k.px; P.hp = k.hp; P.sp = 0.12; P.hr = L.tilt;
      P.fR = [0.1 + k.px, -0.11, 0.075]; P.fL = [-0.12, 0.11, 0.075];
    } },
    stagger: { n: 5, f(L, t, P) {
      const k = Math.sin(t * Math.PI);
      P.pitch = -0.22 * k; P.sp = -0.15 * k; P.hp = -0.3 * k; P.px = -0.1 * k; P.sy = 0.2 * k;
      P.fR = [-0.06 - 0.14 * k, -0.11, 0.075]; P.fL = [0.06, 0.11, 0.075 + 0.06 * k];
      P.hR = [0.2, -0.38, 1.24 + 0.2 * k]; P.hL = [0.12, 0.38, 1.3 + 0.18 * k];
    } },
    hurt: { n: 3, f(L, t, P) { const k = Math.sin(t * Math.PI); stance(P); P.pitch = -0.12 * k; P.sp = -0.1 * k; P.hp = -0.2 * k; P.px = -0.05 * k; P.hR = [0.15, -0.25, 1.15 + 0.1 * k]; P.hL = [0.15, 0.25, 1.15 + 0.1 * k]; hold(L, P, false, 0); } },
    aimP: { n: 1, f(L, t, P) { shotPose(L, P, 0.99, 'shootP'); } },
    aimSaw: { n: 1, f(L, t, P) { shotPose(L, P, 0.99, 'shootSaw'); } },
    aimR: { n: 1, f(L, t, P) { shotPose(L, P, 0.99, 'shootR'); } },
    reloadP: { n: 8, f(L, t, P) { reloadPose(L, P, t, 'reloadP'); } },
    reloadR: { n: 8, f(L, t, P) { reloadPose(L, P, t, 'reloadR'); } },
    // trepar por una ventana: t = avance a través de la casilla
    climb: { n: 10, f(L, t, P) {
      const sx = 0.5 - t;
      const k = kf(t, [
        [0, { pz: 0.86, pitch: 0.3, fr: [0.1, -0.1, 0.075], fl: [-0.12, 0.1, 0.075], hr: [0.45, -0.2, 0.9], hl: [0.45, 0.2, 0.9], hp: 0.1 }],
        [0.25, { pz: 1.05, pitch: 0.5, fr: [0.2, -0.1, 0.92], fl: [-0.15, 0.1, 0.12], hr: [0.27, -0.22, 0.88], hl: [0.27, 0.22, 0.88], hp: -0.1 }],
        [0.5, { pz: 1.2, pitch: 0.72, fr: [0.05, -0.1, 0.92], fl: [-0.05, 0.1, 0.92], hr: [0.12, -0.25, 0.92], hl: [0.12, 0.25, 0.92], hp: -0.35 }],
        [0.75, { pz: 1.0, pitch: 0.35, fr: [0.25, -0.1, 0.3], fl: [-0.22, 0.1, 0.92], hr: [0.15, -0.26, 1.0], hl: [0.15, 0.26, 1.0], hp: -0.1 }],
        [1, { pz: 0.9, pitch: 0.12, fr: [0.12, -0.1, 0.075], fl: [-0.1, 0.1, 0.2], hr: [0.05, -0.22, 0.95], hl: [0.05, 0.22, 0.95], hp: 0 }]]);
      P.pz = k.pz; P.pitch = k.pitch; P.fR = k.fr; P.fL = k.fl; P.hR = k.hr; P.hL = k.hl; P.hp = k.hp; void sx;
      P.noWeapon = !!L.weapon && WEAP[L.weapon] && WEAP[L.weapon].h !== 'h1';
      if (L.weapon && !P.noWeapon) P.wd = [0.2, -0.3, 0.93];
    } },
    // zombi arrastrándose por encima del alféizar
    zcrawl: { n: 8, f(L, t, P) {
      const k = kf(t, [
        [0, { pitch: 0.85, pz: 0.95, px: -0.05, fr: [-0.25, -0.1, 0.075], fl: [-0.3, 0.1, 0.075], hr: [0.45, -0.2, 0.78], hl: [0.45, 0.2, 0.8] }],
        [0.5, { pitch: 1.45, pz: 1.0, px: 0, fr: [-0.62, -0.1, 0.45], fl: [-0.6, 0.12, 0.35], hr: [0.6, -0.22, 0.2], hl: [0.6, 0.22, 0.25] }],
        [1, { pitch: 1.95, pz: 0.96, px: 0.05, fr: [-0.42, -0.1, 0.85], fl: [-0.4, 0.12, 0.92], hr: [0.48, -0.26, 0.06], hl: [0.5, 0.26, 0.06] }]]);
      P.pitch = k.pitch; P.pz = k.pz; P.px = k.px; P.fR = k.fr; P.fL = k.fl; P.hR = k.hr; P.hL = k.hl;
      P.sp = 0.1; P.hp = -0.5; P.hr = L.tilt;
      P.poleR = [0.3, -0.6, 0.5]; P.poleL = [0.3, 0.6, 0.5];
    } },
  };
  for (const n in ATK) ANIM[n] = { n: { punchR: 6, punchL: 6, knife: 6, slash1: 8, bash1: 8, batswing: 10, chop2: 10, smash: 12, katana: 8, thrust: 8, saw: 4, throw: 8, shove: 6, stomp: 8 }[n], f: ATK[n] };
  for (const [n, fr] of [['shootP', 4], ['shootRev', 5], ['shootSaw', 5], ['shootPump', 10], ['shootBolt', 12], ['shootR', 3], ['shootSMG', 3], ['shootX', 4]]) ANIM[n] = { n: fr, f: (L, t, P) => shotPose(L, P, t, n) };
  // caídas, cadáveres, levantarse y dormir
  function fallPose(L, t, P, fwd, lying) {
    const kk = ease(Math.min(1, t * 1.08));
    const R = rngOf((L.seed || 1) * 3 + (fwd ? 7 : 0));
    const a = R() - 0.5, b = R() - 0.5;
    P.hR = [0.05 + 0.32 * kk, -0.25 - (0.2 + a * 0.15) * kk, 0.9 + 0.35 * kk]; P.hL = [0.05 + 0.25 * kk, 0.25 + (0.25 + b * 0.15) * kk, 0.88 + 0.38 * kk];
    P.fR = [0.05 * kk, -0.11 - 0.07 * kk, 0.075]; P.fL = [0.15 * kk, 0.11 + 0.06 * kk, 0.075 + 0.14 * kk * (0.5 + b)];
    P.hp = fwd ? 0.1 : -0.25 * kk; P.hr = (L.tilt || 0.25) * kk * 1.6; P.hy = a * kk;
    P.body = { pitch: (fwd ? 1.5 : -1.5) * kk, pivot: [0, 0, 0], lift: 0.1 * kk };
    P.noWeapon = kk > 0.5 || lying;
  }
  ANIM.fall = { n: 6, f(L, t, P) { fallPose(L, t, P, false); } };
  ANIM.die = { n: 8, f(L, t, P) { fallPose(L, t, P, false); } };
  ANIM.dieF = { n: 8, f(L, t, P) { fallPose(L, t, P, true); } };
  ANIM.lie = { n: 1, f(L, t, P) { fallPose(L, 1, P, false, true); } };
  ANIM.lieF = { n: 1, f(L, t, P) { fallPose(L, 1, P, true, true); } };
  ANIM.getup = { n: 8, f(L, t, P) { fallPose(L, 1 - t, P, false); } };
  ANIM.getupF = { n: 8, f(L, t, P) {
    // de boca abajo: empuja con los brazos y se incorpora
    if (t < 0.5) { fallPose(L, 1, P, true, true); const u = t / 0.5; P.body.pitch = 1.5 - 0.35 * u; P.body.lift = 0.1 + 0.12 * u; P.hR = [0.35, -0.22, 0.6 + 0.2 * u]; P.hL = [0.35, 0.22, 0.6 + 0.2 * u]; }
    else fallPose(L, 1 - (t - 0.5) / 0.5 * 1, P, true);
  } };
  ANIM.sleep = { n: 1, f(L, t, P) { fallPose(L, 1, P, false, true); P.hR = [0.15, -0.12, 1.12]; P.hL = [0.18, 0.1, 1.1]; } };

  function pose(L, anim, t) {
    const P = { pz: 0.92 };
    const A = ANIM[anim] || ANIM.idle;
    A.f(L, t, P);
    if (!P.wd && L.weapon && !P.noWeapon) hold(L, P, false, 0);
    return P;
  }
  function frames(anim) { return (ANIM[anim] || ANIM.idle).n; }

  // ------------------------------------------------------------ render y caché
  function frameBuf(L, anim, fi, di) {
    const n = frames(anim);
    const P = pose(L, anim, n === 1 ? 0 : fi / n);
    const s = buildScene(L, P, di * TAU / DIRS);
    return renderBuf(s, { scale: CS, rim: L.zomb ? 0.07 : 0.12, ao: false, outline: 0.14, inner: 0.25, ssao: 0.6, amb: 0.82, key: 1.08, light: [0.2, 0.92, 0.78] });
  }
  const cache = new Map(), pend = new Set();
  const MAXC = 1800;
  let budget = 0;
  function frameIndex(anim, t) { const n = frames(anim); return Math.min(n - 1, Math.max(0, Math.floor(t * n))); }
  function dirIndex(a) { return ((Math.round(a / (TAU / DIRS)) % DIRS) + DIRS) % DIRS; }
  // los zombis usan 8 direcciones (índices pares): la mitad de sprites que generar
  function dirIndex8(a) { return (((Math.round(a / (TAU / 8)) % 8) + 8) % 8) * 2; }
  function keyOf(L, anim, fi, di) { return L.key + '|' + anim + fi + '|' + di; }
  function plain(L) { const o = {}; for (const k in L) if (k[0] !== '_') o[k] = L[k]; return o; }
  function store(k, sp) { if (!sp) return; cache.set(k, sp); if (cache.size > MAXC) cache.delete(cache.keys().next().value); }
  function renderSync(L, anim, fi, di) { const t0 = performance.now(); const sp = R3.toCanvas(frameBuf(L, anim, fi, di)); budget -= performance.now() - t0; return sp; }
  function request(L, anim, fi, di, prio) {
    const k = keyOf(L, anim, fi, di);
    if (cache.has(k)) return;
    if (pend.has(k)) { if (typeof SPR !== 'undefined') SPR.bump('c' + k, prio); return; }
    if (typeof SPR !== 'undefined' && SPR.ok) {
      pend.add(k);
      SPR.request('c' + k, { t: 'char', L: plain(L), anim, fi, di }, prio, (sp) => { pend.delete(k); store(k, sp); });
    } else store(k, renderSync(L, anim, fi, di));
  }
  // devuelve el sprite (o el más parecido disponible mientras se genera el correcto)
  function get(L, anim, t, angle, force) {
    const fi = frameIndex(anim, t), di = L.zomb ? dirIndex8(angle) : dirIndex(angle);
    const k = keyOf(L, anim, fi, di);
    let sp = cache.get(k);
    if (sp) { cache.delete(k); cache.set(k, sp); return sp; }
    const async = typeof SPR !== 'undefined' && SPR.ok;
    if (async && !force) {
      request(L, anim, fi, di, 0);
      // pide también los fotogramas vecinos para que la animación fluya
      const n = frames(anim); if (n > 1) request(L, anim, (fi + 1) % n, di, 1);
    } else if (budget > 0 || force) {
      sp = renderSync(L, anim, fi, di); store(k, sp); return sp;
    }
    const n = frames(anim);
    for (let d = 1; d < n; d++) { const s2 = cache.get(keyOf(L, anim, (fi - d + n) % n, di)); if (s2) return s2; }
    for (const dd of (L.zomb ? [2, -2, 4, -4] : [1, -1, 2, -2, 3, -3])) { const s2 = cache.get(keyOf(L, anim, fi, (di + dd + DIRS) % DIRS)); if (s2) return s2; }
    for (const a2 of ['idle', 'walk', 'zwalk', 'lie', 'lieF']) for (const dd of [0, 1, -1, 2, -2, 4, 8]) { const s2 = cache.get(keyOf(L, a2, 0, (di + dd + DIRS) % DIRS)); if (s2) return s2; }
    // mientras llega su ropa: un zombi / superviviente genérico ya preparado con la misma postura
    if (async) {
      const G = L.zomb ? GEN.z : GEN.p;
      if (G && G.key !== L.key) {
        const g1 = cache.get(keyOf(G, anim, fi, di)) || cache.get(keyOf(G, L.zomb ? 'zwalk' : 'walk', fi % 12, di)) || cache.get(keyOf(G, 'idle', 0, di));
        if (g1) return g1;
      }
    }
    // nada parecido de esta apariencia: se dibuja ya (un personaje nunca debe desaparecer)
    sp = renderSync(L, anim, fi, di); store(k, sp); return sp;
  }
  function setBudget(ms) { budget = ms; }
  // apariencias genéricas para sustituir a las que aún se están dibujando
  const GEN = { z: null, p: null };
  function setGeneric(kind, L) { GEN[kind] = L; }
  function prewarmJobs(L, anims) {
    const jobs = [];
    for (const a of anims) for (let d = 0; d < DIRS; d++) for (let f = 0; f < frames(a); f++) jobs.push([a, f, d]);
    return jobs;
  }
  function has(L, anim, fi, di) { return cache.has(keyOf(L, anim, fi, di)); }

  return { lookPlayer, lookZombie, get, request, has, setBudget, setGeneric, prewarmJobs, frameBuf, attackAnim, aimAnim, reloadAnim, WEAP, ANIM, CYCLE, frames, dirIndex, dirIndex8, weaponPrims, pose, buildScene, SHIRTS, SKINS, DIRS, plain, keyOf, store, cache };
})();
if (typeof self !== 'undefined' && typeof window === 'undefined') self.CH = CH;
