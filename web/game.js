// Último Refugio — núcleo del cliente: red, entrada, simulación local y bucle.
'use strict';

const S = {
  cv: null, g: null, dpr: 1, zoom: 2.0, joined: false, cam: { x: 0, y: 0 },
  W: 0, H: 0, ground: null, obj: null, bld: null, explored: null, mapDirty: [],
  objs: [], objId: {}, grounds: [], items: {}, itemList: [], recipes: [], blds: [], skillXP: [], skillNames: {},
  time: 0, world: { rain: false, ts: 1, pw: true, wa: true, heli: null },
  players: new Map(), zombies: new Map(), fires: [], effects: [], corpses: [], texts: [],
  me: { hp: 100, al: true, st: 100, spd: 1, sk: {} }, hurtFlash: 0, shake: 0, myId: 0, myName: '',
  build: null, target: null, inv: [], eq: { w: null, a: null, b: null }, cont: null, seed: 0, dev: false,
  px: 0, py: 0, pa: 0, face: 0, moveAng: 0, mv: 0, sneak: false, walk: 0, swing: 0, atkCD: 0, info: null, ws: null, leaving: false, over: false, punchAlt: false,
};
const K = {};
const M = { x: innerWidth / 2, y: innerHeight / 2, down: false, clicked: false, overUI: false };

function b64(s) { const bin = atob(s || ''); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function r2(v) { return Math.round(v * 100) / 100; }
const LOUD = { boom: 70, chainsaw: 44, crossbow: 10, flare: 18, pistol: 46, shotgun: 54, rifle: 56, alarm: 60, horde: 999, powerdown: 999, glass: 30, tree: 30, molotov: 34, clock: 32, levelup: 6 };

// ------------------------------------------------------------------ red
function connect(name, look) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let ws;
  try { ws = new WebSocket(`${proto}://${location.host}/ws`); } catch (e) { menuStatus('No se pudo conectar: ' + e.message, true); return; }
  S.ws = ws; S.myName = name;
  ws.onopen = () => send({ t: 'join', name, look });
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    try { onMsg(m); } catch (e) { console.error(e); }
  };
  ws.onclose = () => {
    if (S.leaving) return;
    if (S.joined) showLost('Se ha perdido la conexión con la partida. Puede que el anfitrión haya cerrado el juego o que la red se haya caído.');
    else menuStatus('No se pudo conectar con la partida.', true);
  };
}
function send(o) { if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(o)); }

function onMsg(m) {
  switch (m.t) {
    case 'init': onInit(m); break;
    case 's': onSnap(m); break;
    case 'me': onMe(m); break;
    case 'inv': S.inv = m.inv || []; S.eq = { w: m.w, a: m.a, b: m.b }; UI.invDirty = true; UI.craftDirty = true; UI.hotDirty = true; break;
    case 'roster': onRoster(m.pl || []); break;
    case 'tiles':
      for (const [i, o] of m.c) { S.obj[i] = o; if (S.explored[i]) S.mapDirty.push(i); groundDirty(i); }
      S.visDirty = true; break;
    case 'cont':
      if (m.close) { if (S.cont) UI.closeCont(false); }
      else { S.cont = m; if (!UI.open.inv) { UI.toggle('inv', true); UI.invAuto = true; } }
      UI.invDirty = true; break;
    case 'msg': UI.addLog(m.k || '', UI.esc(m.s)); break;
    case 'chat': UI.addLog('chat', `<b>${UI.esc(m.n)}:</b> ${UI.esc(m.s)}`); AU.play('ui', 0.6); break;
    case 'tp': S.px = m.x; S.py = m.y; S.cam.x = m.x; S.cam.y = m.y; S.visDirty = true; break;
    case 'over': S.over = true; UI.showOver(m); break;
    case 'reset': S.leaving = true; location.reload(); break;
    case 'bye': S.leaving = true; showLost('El anfitrión ha cerrado la partida. La partida quedó guardada en su PC.'); break;
    case 'kick': S.leaving = true; showLost(m.s); break;
  }
}

function onInit(m) {
  S.myId = m.id; S.seed = m.seed; S.time = m.time; S.dev = m.dev;
  const d = m.defs;
  S.itemList = d.items; S.items = {}; for (const it of d.items) S.items[it.id] = it;
  S.objs = d.objs; S.objId = {}; d.objs.forEach((o, i) => { S.objId[o.k] = i; });
  S.grounds = d.grounds; S.recipes = d.recipes; S.skillXP = d.skillXP; S.skillNames = d.skillNames;
  S.W = m.map.w; S.H = m.map.h;
  S.ground = b64(m.map.g); S.obj = b64(m.map.o);
  const bb = b64(m.map.b); S.bld = new Uint16Array(bb.buffer, 0, bb.length >> 1);
  S.blds = m.blds || [];
  S.explored = loadExplored() || new Uint8Array(S.W * S.H);
  S.mapDirty = [];
  S.px = m.x; S.py = m.y; S.cam = { x: m.x, y: m.y };
  S.players.clear(); S.zombies.clear(); S.corpses = []; S.effects = []; S.texts = [];
  S.joined = true; S.visDirty = true;
  prepareGraphics(() => UI.onJoined());
}

// genera por adelantado (en paralelo) el escenario cercano y el personaje propio
const PLAYER_ANIMS = ['idle', 'walk', 'run'];
function prewarmLook(L, wid, prio) {
  const anims = PLAYER_ANIMS.concat(['sneak', 'hurt', 'shove', CH.attackAnim(wid, ''), wid ? null : 'punchL']);
  const aim = CH.aimAnim(wid); if (aim) anims.push(aim, CH.reloadAnim(wid));
  for (const a of anims) if (a) for (let d = 0; d < 16; d++) for (let f = 0; f < CH.frames(a); f++) CH.request(L, a, f, d, a === 'idle' || a === 'walk' ? prio : prio + 1);
}
function prepareGraphics(done) {
  $('loading').hidden = false; $('menu').hidden = true;
  SPR.init();
  const cx = Math.floor(S.px), cy = Math.floor(S.py);
  const fill = (f) => { $('load-fill').style.width = Math.round(f * 100) + '%'; };
  if (SPR.ok) {
    // imprescindible (prioridad 1): el escenario cercano, tu personaje andando y un zombi genérico
    prefetchArea(cx, cy, 13, 1);
    const L = CH.lookPlayer(UI.look || 0, null, null, null);
    CH.setGeneric('p', L);
    for (const a of ['idle', 'walk']) for (let d = 0; d < 16; d++) for (let f = 0; f < CH.frames(a); f++) CH.request(L, a, f, d, 1);
    for (let d = 0; d < 16; d++) for (let f = 0; f < CH.frames('run'); f++) CH.request(L, 'run', f, d, 2);
    const GZ = CH.lookZombie(0, 5);
    CH.setGeneric('z', GZ);
    for (const a of ['idle', 'zwalk']) for (let d = 0; d < 16; d += 2) for (let f = 0; f < CH.frames(a); f++) CH.request(GZ, a, f, d, 1);
    const total = Math.max(1, SPR.queuedPrio(1)), t0 = performance.now();
    let lastDone = SPR.done, lastT = t0;
    const step = () => {
      const left = SPR.queuedPrio(1), now = performance.now();
      fill(1 - left / total);
      if (SPR.done !== lastDone) { lastDone = SPR.done; lastT = now; }
      // sin respuesta de los hilos: se sigue dibujando en el hilo principal
      if (now - lastT > 9000 && SPR.done === 0) { console.warn('workers sin respuesta'); SPR.disable(); }
      if (left === 0 || !SPR.ok || now - t0 > 60000) { $('loading').hidden = true; prefetchArea(cx, cy, 26, 2); done(); }
      else setTimeout(step, 80);
    };
    step();
    return;
  }
  // sin hilos de trabajo: por tandas en el hilo principal
  const rows = [];
  for (let y = Math.max(0, cy - 16); y < Math.min(S.H, cy + 16); y++) rows.push(y);
  let i = 0;
  const step = () => {
    ART.setBudget(1e9);
    const t0 = performance.now();
    while (i < rows.length && performance.now() - t0 < 60) { const y = rows[i++]; for (let x = Math.max(0, cx - 16); x < Math.min(S.W, cx + 16); x++) { prefetchAreaRow(x, y); } }
    fill(i / rows.length);
    if (i < rows.length) setTimeout(step, 0);
    else { ART.setBudget(0); $('loading').hidden = true; done(); }
  };
  step();
}
function prefetchAreaRow(x, y) { prefetchArea(x, y, 0, 1); }

function newPlayer(id) { return { id, name: '?', look: 0, alive: true, on: true, rx: undefined, ry: undefined, ra: 0, walk: 0, m: 0, swing: 0, hurt: 0, hp: 100 }; }

function onRoster(list) {
  const seen = new Set();
  for (const r of list) {
    let p = S.players.get(r.id);
    if (!p) { p = newPlayer(r.id); S.players.set(r.id, p); }
    Object.assign(p, { name: r.name, look: r.look, alive: r.alive, on: r.on, w: r.w, a: r.a, b: r.b, k: r.k, fl: r.fl });
    seen.add(r.id);
  }
  for (const id of [...S.players.keys()]) if (!seen.has(id)) S.players.delete(id);
  UI.rosterDirty = true; UI.hotDirty = true;
}

function onMe(m) {
  const wasAlive = S.me.al;
  delete m.t;
  if (!m.act) S.me.act = null;
  Object.assign(S.me, m);
  if (wasAlive && !m.al) {
    S.cont = null; S.build = null; UI.invDirty = true;
    AU.play('hurt', 1);
  }
  if (!wasAlive && m.al) { S.visDirty = true; }
}

// interpolación: se dibuja a los demás 100 ms "en el pasado" entre dos instantáneas reales
const INTERP_DELAY = 100;
function pushSample(e, t, x, y, a, st) {
  const b = e.buf || (e.buf = []);
  const last = b[b.length - 1];
  if (last && (t <= last.t)) return;
  if (last && Math.hypot(x - last.x, y - last.y) > 4) b.length = 0;   // teletransporte: sin interpolar
  b.push({ t, x, y, a, st });
  if (b.length > 12) b.shift();
}
function sampleAt(e, rt) {
  const b = e.buf;
  if (!b || !b.length) return null;
  if (rt <= b[0].t) return b[0];
  for (let k = b.length - 1; k > 0; k--) {
    const s0 = b[k - 1], s1 = b[k];
    if (rt >= s0.t && rt <= s1.t) {
      const f = (rt - s0.t) / ((s1.t - s0.t) || 1);
      const da = ((s1.a - s0.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      return { x: s0.x + (s1.x - s0.x) * f, y: s0.y + (s1.y - s0.y) * f, a: s0.a + da * f, st: s0.st };
    }
  }
  // por delante de la última muestra: extrapolar un poco con la última velocidad
  const s1 = b[b.length - 1], s0 = b[b.length - 2];
  if (!s0) return s1;
  const ex = Math.min(rt - s1.t, 120) / ((s1.t - s0.t) || 50);
  return { x: s1.x + (s1.x - s0.x) * ex, y: s1.y + (s1.y - s0.y) * ex, a: s1.a, st: s1.st };
}
function onSnap(m) {
  S.time = m.tm;
  if (m.ts !== undefined) {
    const off = performance.now() - m.ts;
    if (S.clockOff === undefined || off < S.clockOff) S.clockOff = off;
    else S.clockOff += (off - S.clockOff) * 0.02;
    S.svT = m.ts;
  }
  const ts = m.ts !== undefined ? m.ts : performance.now();
  Object.assign(S.world, m.w);
  if (!m.w.heli) S.world.heli = null;
  S.fires = m.f || [];
  const seenP = new Set();
  for (const a of m.p || []) {
    const [id, x, y, ang, mv, hp, fl] = a;
    let p = S.players.get(id);
    if (!p) { p = newPlayer(id); S.players.set(id, p); }
    const al = !!(fl & 1);
    if (p.alive && !al) p.diedAt = performance.now();
    p.hp = hp; p.alive = al; p.sleeping = !!(fl & 2); p.fl = !!(fl & 4); p.on = true;
    if (id !== S.myId) {
      p.gx = x; p.gy = y; p.ga = ang; p.m = mv;
      pushSample(p, ts, x, y, ang);
      if (p.rx === undefined) { p.rx = x; p.ry = y; p.ra = ang; }
    }
    seenP.add(id);
  }
  for (const p of S.players.values()) if (!seenP.has(p.id)) p.on = false;
  const seenZ = new Set();
  for (const a of m.z || []) {
    const [id, x, y, d, st, ty, v] = a;
    let z = S.zombies.get(id);
    if (!z) { z = { id, rx: x, ry: y, rd: d, walk: Math.random() * 6, v, ty, atk: 0, flash: 0, st, stT: 1, spd: 0 }; S.zombies.set(id, z); }
    z.gx = x; z.gy = y; z.gd = d; z.ty = ty;
    pushSample(z, ts, x, y, d, st);
    seenZ.add(id);
  }
  for (const id of [...S.zombies.keys()]) if (!seenZ.has(id)) S.zombies.delete(id);
  for (const e of m.e || []) { try { onEvent(e); } catch (err) { console.error(err); } }
}

// ------------------------------------------------------------------ eventos
function listener() { return [RN.fx, RN.fy]; }
function playAt(name, x, y, base = 1) {
  const [lx, ly] = listener();
  const d = Math.hypot(x - lx, y - ly), maxD = LOUD[name] || 24;
  let v = maxD >= 999 ? 0.8 : Math.pow(Math.max(0, 1 - d / maxD), 1.4);
  if (v <= 0.01) return;
  const pan = Math.max(-1, Math.min(1, ((x - y) - (lx - ly)) / 14));
  AU.play(name, v * base, pan);
}
function addText(x, y, s, col, crit) { S.texts.push({ x, y, s, col, crit, t: 0, life: crit ? 1.1 : 0.8 }); if (S.texts.length > 40) S.texts.shift(); }
// duración de cada animación de ataque (cada tipo de arma tiene la suya)
const ATK_DUR = {
  punchR: 0.32, punchL: 0.32, knife: 0.3, slash1: 0.4, bash1: 0.42, batswing: 0.55, chop2: 0.62, smash: 0.78, katana: 0.42, thrust: 0.4, saw: 0.3,
  throw: 0.5, shove: 0.36, stomp: 0.45, shootP: 0.22, shootRev: 0.32, shootSaw: 0.34, shootPump: 0.75, shootBolt: 1.0, shootR: 0.14, shootSMG: 0.1, shootX: 0.4,
};
function startAct(p, anim, dur) { if (!p || !anim) return; dur = dur || ATK_DUR[anim] || 0.4; p.act = { a: anim, t: dur, d: dur }; }
function nearestZombie(x, y, maxD) {
  let best = null, bd = maxD;
  for (const z of S.zombies.values()) { const d = Math.hypot(z.rx - x, z.ry - y); if (d < bd) { bd = d; best = z; } }
  return best;
}
function onEvent(e) {
  switch (e[0]) {
    case 'snd': playAt(e[1], e[2], e[3]);
      if (e[1] === 'alarm' || e[1] === 'clock') S.effects.push({ k: 'ring', x: e[2], y: e[3], r: e[1] === 'alarm' ? 9 : 5, t: 0, life: 1 });
      break;
    case 'hit': {
      const [, x, y, dmg, crit, ang] = e;
      addText(x, y, String(dmg), crit ? '#ffd34a' : '#ffffff', !!crit);
      FX.bloodBurst(x, y, ang, crit ? 16 : 7 + Math.min(10, dmg / 6), crit ? 1.4 : 1);
      FX.splat(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, 0.12 + Math.min(0.25, dmg / 220), 0, 0.85);
      if (ang !== undefined) FX.splat(x + Math.cos(ang) * 0.6, y + Math.sin(ang) * 0.6, 0.14 + Math.random() * 0.12, 0, 0.8);
      playAt(crit ? 'crit' : 'hit', x, y);
      const z = nearestZombie(x, y, 0.8);
      if (z) z.flash = 0.12;
      if (crit) S.shake = Math.max(S.shake, 0.12);
      break;
    }
    case 'zdie': {
      const [, x, y, ty, v, dir, gore] = e;
      const lk = zombieLook(ty, v);
      S.corpses.push({ x, y, look: lk, ang: dir, anim: v % 2 ? 'die' : 'dieF', t: 0, life: 240 });
      if (S.corpses.length > 60) S.corpses.shift();
      FX.bloodBurst(x, y, undefined, gore ? 26 : 12, gore ? 1.5 : 1);
      FX.splat(x, y, gore ? 0.75 : 0.55, 1, 0.9);
      if (gore) { FX.gibs(x, y, 9); S.shake = Math.max(S.shake, 0.15); }
      break;
    }
    case 'swing': {
      const [, pid, ang, hit, kind] = e;
      const p = S.players.get(pid);
      if (pid !== S.myId && p) { p.ra = ang; startAct(p, CH.attackAnim(p.w, kind, Math.random() < 0.5)); playAt('swing', p.rx, p.ry, 0.8); }
      break;
    }
    case 'shot': {
      const [, pid, x, y, snd, ends] = e;
      const p = S.players.get(pid);
      let ang = p ? (pid === S.myId ? S.pa : p.ra) : 0;
      for (let i = 0; i + 1 < (ends || []).length; i += 2) {
        S.effects.push({ k: 'tracer', x, y, x2: ends[i], y2: ends[i + 1], t: 0, life: 0.09 });
        if (!nearestZombie(ends[i], ends[i + 1], 0.6)) FX.puff(ends[i], ends[i + 1]);
        ang = Math.atan2(ends[i + 1] - y, ends[i] - x);
      }
      S.effects.push({ k: 'flash', x, y, a: ang, t: 0, life: 0.07 });
      if (snd !== 'crossbow') FX.casing(x, y, ang);
      if (pid !== S.myId) { playAt(snd, x, y); if (p) { startAct(p, CH.attackAnim(p.w, '')); p.aimT = 1.5; p.ra = ang; } }
      break;
    }
    case 'throw': {
      const [, pid, x, y, tx, ty, kind] = e;
      S.effects.push({ k: 'proj', x0: x, y0: y, x1: tx, y1: ty, x, y, kind, t: 0, life: 0.45 });
      playAt('swing', x, y, 0.7);
      const p = S.players.get(pid); if (p && pid !== S.myId) startAct(p, 'throw');
      break;
    }
    case 'boom': {
      const [, x, y, r] = e;
      FX.boom(x, y, r || 2.5);
      playAt('boom', x, y);
      const [lx, ly] = listener();
      S.shake = Math.max(S.shake, Math.max(0, 0.6 - Math.hypot(x - lx, y - ly) / 30));
      break;
    }
    case 'hurt': {
      const [, pid, x, y, dmg] = e;
      FX.bloodBurst(x, y, undefined, 10, 1);
      FX.splat(x, y, 0.15 + Math.random() * 0.1, 0, 0.85);
      const p = S.players.get(pid); if (p) p.hurt = 0.22;
      if (pid === S.myId) { S.hurtFlash = 0.55; S.shake = 0.25; AU.play('hurt', 0.9); FX.hurtScreen(dmg || 8); }
      else playAt('hurt', x, y, 0.7);
      break;
    }
    case 'pdie': {
      FX.bloodBurst(e[2], e[3], undefined, 24, 1.3); FX.splat(e[2], e[3], 0.7, 1, 0.95);
      const p = S.players.get(e[1]); if (p) p.diedAt = performance.now();
      break;
    }
    case 'zatk': { const z = S.zombies.get(e[1]); if (z) { z.atk = 0.5; if (Math.random() < 0.4) playAt('groan', z.rx, z.ry, 0.8); } break; }
    case 'flare': S.effects.push({ k: 'flare', x: e[1], y: e[2], t: 0, life: e[3] || 30 }); break;
    case 'zfall': { const z = S.zombies.get(e[1]); if (z) { z.fallF = !!e[2]; z.upD = e[5] ? 2.0 : 1.4; FX.puff(z.rx, z.ry, '120,110,95'); } playAt('thump', e[3] || 0, e[4] || 0, 0.8); break; }
    case 'rl': { const p = S.players.get(e[1]); if (p) startAct(p, CH.reloadAnim(p.w), e[2] || 1.5); break; }
  }
}

// ------------------------------------------------------------------ mundo (cliente)
function solidT(x, y) {
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return true;
  const i = y * S.W + x;
  return !!S.objs[S.obj[i]].s || S.grounds[S.ground[i]] === 'water';
}
function blockedAt(x, y) {
  const r = 0.25;
  return solidT(Math.floor(x - r), Math.floor(y - r)) || solidT(Math.floor(x + r), Math.floor(y - r)) ||
    solidT(Math.floor(x - r), Math.floor(y + r)) || solidT(Math.floor(x + r), Math.floor(y + r));
}
function screenToWorld(sx, sy) {
  const Z = S.zoom;
  const cpx = (S.cam.x - S.cam.y) * 32, cpy = (S.cam.x + S.cam.y) * 16;
  const a = (cpx + (sx - innerWidth / 2) / Z) / 32, b = (cpy + (sy - innerHeight / 2) / Z) / 16;
  return [(a + b) / 2, (b - a) / 2];
}
function weaponDef() { return S.eq.w ? S.items[S.eq.w.id] : null; }
function invCount(id) { let n = 0; for (const it of S.inv) if (it.id === id) n += it.n; return n; }

// interacción posible sobre una casilla
function interactInfo(x, y) {
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return null;
  let i = y * S.W + x, o = S.obj[i], d = S.objs[o];
  let x2, y2;
  if (d.k === 'car_part') {
    if (x > 0 && S.objs[S.obj[i - 1]].k === 'car_a') { x2 = x; y2 = y; x--; }
    else if (y > 0 && S.objs[S.obj[i - S.W]].k === 'car_b') { x2 = x; y2 = y; y--; }
    else return null;
    i = y * S.W + x; o = S.obj[i]; d = S.objs[o];
  } else if (d.k === 'car_a') { x2 = x + 1; y2 = y; } else if (d.k === 'car_b') { x2 = x; y2 = y + 1; }
  if (!o) {
    if (S.grounds[S.ground[i]] === 'water') return { x, y, name: 'Agua', a: 'Pescar', a2: 'Llenar botellas' };
    return null;
  }
  if (!d.a && !d.a2) return null;
  let name = d.n;
  if (S.cont && S.cont.i === i) name = S.cont.name;
  return { x, y, x2, y2, name, a: d.a, a2: d.a2 };
}
function reachable(tx, ty) {
  const cx = tx + 0.5, cy = ty + 0.5, dx = cx - S.px, dy = cy - S.py, d = Math.hypot(dx, dy);
  if (d > 2.25) return false;
  const n = Math.ceil(d / 0.2);
  const sx = Math.floor(S.px), sy = Math.floor(S.py);
  for (let k = 1; k < n; k++) {
    const x = Math.floor(S.px + dx * k / n), y = Math.floor(S.py + dy * k / n);
    if ((x === tx && y === ty) || (x === sx && y === sy)) continue;
    if (tileOpaque(x, y)) return false;
  }
  return true;
}
function pickTarget(mtx, mty) {
  let t = interactInfo(mtx, mty);
  if (t && reachable(t.x, t.y)) return t;
  let best = null, bs = 1e9;
  const px = Math.floor(S.px), py = Math.floor(S.py);
  for (let y = py - 2; y <= py + 2; y++) for (let x = px - 2; x <= px + 2; x++) {
    const it = interactInfo(x, y);
    if (!it || !reachable(it.x, it.y)) continue;
    const dx = x + 0.5 - S.px, dy = y + 0.5 - S.py, d = Math.hypot(dx, dy);
    if (d > 1.7) continue;
    const da = Math.abs(((Math.atan2(dy, dx) - S.pa + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const sc = d + da * 0.9;
    if (sc < bs) { bs = sc; best = it; }
  }
  return best;
}

// ------------------------------------------------------------------ construcción (comprobación local)
function canBuildAt(r, x, y) {
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return false;
  if (Math.hypot(x + 0.5 - S.px, y + 0.5 - S.py) > 3.3) return false;
  const i = y * S.W + x, k = S.objs[S.obj[i]].k, gk = S.grounds[S.ground[i]];
  if (r.onx === 'door') return ['door', 'door_open', 'door_locked', 'window', 'window_broken', 'door_barr', 'window_barr'].includes(k);
  if (r.onx === 'ground') return k === 'none' && !S.bld[i] && ['grass', 'dirt', 'forest', 'field'].includes(gk);
  if (k !== 'none' || gk === 'water') return false;
  if (r.b === S.objId.collector && S.bld[i]) return false;
  if (S.objs[r.b] && S.objs[r.b].s && Math.floor(S.px) === x && Math.floor(S.py) === y) return false;
  return true;
}

// ------------------------------------------------------------------ entrada
function typing() { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); }
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', (e) => {
  if (!S.joined) return;
  if (e.code === 'F1') { e.preventDefault(); UI.toggle('help'); return; }
  if (typing()) {
    if (e.code === 'Escape') { document.activeElement.blur(); UI.closeChat(); }
    return;
  }
  if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat && !MOVE_KEYS.includes(e.code) && !e.code.startsWith('Shift')) return;
  K[e.code] = true;
  if (e.key === 'Shift') K.Shift = true;
  if (S.me.sl && MOVE_KEYS.includes(e.code)) { send({ t: 'wake' }); return; }
  switch (e.code) {
    case 'Escape': UI.escape(); break;
    case 'Enter': case 'NumpadEnter': UI.openChat(); e.preventDefault(); break;
    case 'KeyI': case 'Tab': UI.toggle('inv'); break;
    case 'KeyB': UI.toggle('craft'); break;
    case 'KeyM': UI.toggle('map'); break;
    case 'KeyC': S.sneak = !S.sneak; UI.toast(S.sneak ? 'Sigilo activado' : 'Sigilo desactivado', 900); break;
    case 'KeyF': send({ t: 'fl' }); break;
    case 'KeyR': send({ t: 'rl' }); break;
    case 'KeyH': quickHeal(); break;
    case 'KeyE': doInteract(0); break;
    case 'KeyQ': doInteract(1); break;
    case 'Space': M.space = true; break;
    default:
      if (/^Digit[1-6]$/.test(e.code)) UI.hotkey(+e.code.slice(5) - 1);
  }
});
addEventListener('keyup', (e) => {
  K[e.code] = false;
  if (e.key === 'Shift') K.Shift = false;
  if (e.code === 'Space') M.space = false;
});
addEventListener('blur', () => { for (const k in K) K[k] = false; M.down = false; M.space = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { for (const k in K) K[k] = false; send({ t: 'p', x: r2(S.px), y: r2(S.py), a: r2(S.pa), m: 0 }); } });

function setupCanvasInput() {
  const cv = S.cv;
  addEventListener('mousemove', (e) => { M.x = e.clientX; M.y = e.clientY; });
  cv.addEventListener('mousedown', (e) => {
    UI.hideCtx();
    if (typing()) document.activeElement.blur();
    if (e.button === 0) {
      if (S.build) { placeBuild(); return; }
      M.down = true; M.clicked = true;
    } else if (e.button === 2) {
      if (S.build) { S.build = null; return; }
      doShove();
    }
  });
  addEventListener('mouseup', (e) => { if (e.button === 0) M.down = false; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    S.zoom = Math.max(1.0, Math.min(3.0, S.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
    try { localStorage.setItem('ur_zoom2', S.zoom); } catch (_) { }
  }, { passive: false });
}

function doInteract(act) {
  if (!S.me.al || S.me.sl) return;
  const t = S.target;
  if (!t) return;
  if (act === 1 && !t.a2) return;
  if (act === 0 && !t.a) return;
  send({ t: 'act', tx: t.x, ty: t.y, act });
}

function quickHeal() {
  const me = S.me;
  const order = [];
  if (me.bl > 0) order.push('venda', 'botiquin', 'trapo');
  if (me.wo > 0 && !me.wc) order.push('desinfectante', 'botiquin');
  if (me.inf > 0) order.push('antibioticos', 'desinfectante');
  if (me.sick > 0) order.push('antibioticos');
  if (me.hp < 90) order.push('botiquin', 'analgesicos');
  for (const id of order) {
    const i = S.inv.findIndex((it) => it.id === id);
    if (i >= 0) { send({ t: 'use', i, id }); return; }
  }
  UI.addLog('warn', order.length ? 'No tienes nada con qué curarte.' : 'No necesitas curarte ahora.');
}

function doAttack() {
  if (!S.me.al || S.me.sl || S.atkCD > 0) return;
  S.face = S.pa;
  const d = weaponDef();
  let cd = d ? (d.cd || 0.5) : 0.5;
  if (S.me.fa > 85 && (!d || d.c === 'weapon')) cd *= 1.25;
  const [ax, ay] = screenToWorld(M.x, M.y + 20 * S.zoom);
  const dist = Math.hypot(ax - S.px, ay - S.py);
  const mine = S.players.get(S.myId);
  if (d && d.c === 'gun') {
    if (!S.eq.w.l) { AU.play('click', 0.6); S.atkCD = 0.32; send({ t: 'atk', a: r2(S.pa), d: r2(dist) }); return; }
    AU.play(GUN_SND[d.id] || 'rifle', 1);
    S.shake = Math.max(S.shake, d.id === 'escopeta' || d.id === 'escopeta_recortada' ? 0.2 : 0.1);
    if (mine) { const an = CH.attackAnim(d.id, ''); startAct(mine, an, Math.min(ATK_DUR[an] || 0.3, Math.max(0.1, cd))); mine.aimT = 1.5; }
  } else if (d && d.c === 'throw') {
    cd = 0.8;
    startAct(mine, 'throw');
  } else {
    if (S.me.st < 3 && !d) cd = 0.6;
    let kind = '';
    if (!d) { const z = nearestZombie(S.px + Math.cos(S.pa) * 0.6, S.py + Math.sin(S.pa) * 0.6, 0.9); if (z && z.st === 6) kind = 'stomp'; }
    if (!d) S.punchAlt = !S.punchAlt;
    const an = CH.attackAnim(d ? d.id : '', kind, S.punchAlt);
    startAct(mine, an, Math.min(ATK_DUR[an] || 0.45, Math.max(0.28, cd)));
    AU.play(d && d.id === 'motosierra' ? 'chainsaw' : 'swing', 0.75);
  }
  S.atkCD = cd + 0.03;
  send({ t: 'atk', a: r2(S.pa), d: r2(dist) });
}

const GUN_SND = { pistola: 'pistol', revolver: 'pistol', subfusil: 'pistol', escopeta: 'shotgun', escopeta_recortada: 'shotgun', rifle_caza: 'rifle', fusil: 'rifle', ballesta: 'crossbow' };
function doShove() {
  if (!S.me.al || S.me.sl || S.atkCD > 0) return;
  S.face = S.pa;
  S.atkCD = 0.6;
  startAct(S.players.get(S.myId), 'shove');
  AU.play('swing', 0.6);
  send({ t: 'shove', a: r2(S.pa) });
}

function placeBuild() {
  const b = S.build; if (!b) return;
  if (!b.ok) { AU.play('click', 0.5); return; }
  send({ t: 'build', r: b.r.id, tx: b.x, ty: b.y });
  if (['fogata', 'cofre', 'poner_saco', 'colector'].includes(b.r.id)) S.build = null;
  setTimeout(() => { if (S.build && !UI.recipeAvailable(S.build.r)) S.build = null; }, 300);
}

// ------------------------------------------------------------------ mapa explorado persistente
function expKey() { return `ur_exp_${S.seed}_${(S.myName || '').toLowerCase()}`; }
function loadExplored() {
  try {
    const s = localStorage.getItem(expKey()); if (!s) return null;
    const bits = b64(s), out = new Uint8Array(S.W * S.H);
    for (let i = 0; i < out.length; i++) out[i] = (bits[i >> 3] >> (i & 7)) & 1;
    return out;
  } catch (e) { return null; }
}
function saveExplored() {
  if (!S.explored) return;
  try {
    const n = S.explored.length, bits = new Uint8Array((n + 7) >> 3);
    for (let i = 0; i < n; i++) if (S.explored[i]) bits[i >> 3] |= 1 << (i & 7);
    let s = ''; for (let i = 0; i < bits.length; i++) s += String.fromCharCode(bits[i]);
    localStorage.setItem(expKey(), btoa(s));
  } catch (e) { }
}

// ------------------------------------------------------------------ bucle
let lastT = performance.now(), sendT = 0, lastSent = { x: 0, y: 0, a: 0, m: -1, t: 0 }, visT = 0, stepT = 0, ambT = 0, saveT = 0;
let lastFocusTile = -1, bleedT = 0;
const CONT_REACH = 2.4;   // distancia máxima a un contenedor abierto

function update(dt, now) {
  const me = S.me;
  const alive = me.al !== false;
  S.time += dt * (S.world.ts || 1);
  if (S.atkCD > 0) S.atkCD -= dt;
  if (S.swing > 0) S.swing -= dt;
  if (S.hurtFlash > 0) S.hurtFlash -= dt;
  if (S.shake > 0) S.shake -= dt;

  // movimiento propio
  let moving = false;
  const blocked = typing() || UI.open.map || UI.open.help || UI.open.esc || UI.open.invite;
  if (alive && !me.sl && !blocked) {
    let mx = 0, my = 0;
    if (K.KeyW || K.ArrowUp) { mx -= 1; my -= 1; }
    if (K.KeyS || K.ArrowDown) { mx += 1; my += 1; }
    if (K.KeyA || K.ArrowLeft) { mx -= 1; my += 1; }
    if (K.KeyD || K.ArrowRight) { mx += 1; my -= 1; }
    const l = Math.hypot(mx, my);
    const run = K.Shift && (me.st || 0) > 3;
    let tvx = 0, tvy = 0;
    if (l > 0) {
      mx /= l; my /= l;
      let sp = run ? 4.5 : (S.sneak ? 1.2 : 2.0);
      sp *= me.spd || 1;
      const ti = Math.floor(S.py) * S.W + Math.floor(S.px), to = S.obj[ti];
      if (to === S.objId.window_broken) sp *= 0.4;           // trepando por la ventana
      else if (S.objs[to] && S.objs[to].sl) sp *= 0.5;
      tvx = mx * sp; tvy = my * sp;
      S.mv = run ? 2 : (S.sneak ? 3 : 1);
    }
    // aceleración y frenado suaves (unos 0,12 s), sin arrancar ni parar en seco
    const ka = Math.min(1, dt * (l > 0 ? 11 : 16));
    S.vx = (S.vx || 0) + (tvx - (S.vx || 0)) * ka; S.vy = (S.vy || 0) + (tvy - (S.vy || 0)) * ka;
    if (Math.hypot(S.vx, S.vy) > 0.04) {
      moving = true;
      const ox = S.px, oy = S.py;
      const sx = Math.max(-0.2, Math.min(0.2, S.vx * dt)), sy = Math.max(-0.2, Math.min(0.2, S.vy * dt));
      const nx = S.px + sx; if (!blockedAt(nx, S.py)) S.px = nx; else S.vx = 0;
      const ny = S.py + sy; if (!blockedAt(S.px, ny)) S.py = ny; else S.vy = 0;
      if (l === 0) S.mv = S.sneak ? 3 : 1;
      // las piernas avanzan exactamente lo que avanza el cuerpo (sin resbalar ni temblar)
      const moved = Math.hypot(S.px - ox, S.py - oy);
      S.walk += moved;
      S.moveSpd = moved / dt;
      if (moved > 1e-4) S.moveAng = Math.atan2(S.py - oy, S.px - ox);
      stepT -= dt;
      if (stepT <= 0) { stepT = run ? 0.3 : (S.sneak ? 0.6 : 0.42); AU.play('step', S.sneak ? 0.2 : (run ? 0.6 : 0.4)); }
    }
  }
  else { S.vx = 0; S.vy = 0; }
  if (!moving) { S.mv = S.sneak ? 3 : 0; S.moveSpd = 0; }

  // apuntar
  const [aimX, aimY] = screenToWorld(M.x, M.y + 20 * S.zoom);
  if (alive && !me.sl) S.pa = Math.atan2(aimY - S.py, aimX - S.px);
  // orientación visible: hacia donde camina; hacia el ratón al atacar, apuntar o estar quieto
  {
    const mp = S.players.get(S.myId);
    const busy = (M.down && !M.overUI) || M.space || !!(mp && ((mp.act && mp.act.t > 0) || mp.aimT > 0));
    const want = moving && !busy && (S.moveSpd || 0) > 0.2 ? S.moveAng : S.pa;
    const da = ((want - S.face + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    S.face += da * Math.min(1, dt * (busy ? 30 : moving ? 12 : 6));
  }

  // ataque
  if (alive && !me.sl && !blocked && !S.build) {
    const d = weaponDef();
    const held = (M.down && !M.overUI) || M.space;
    if ((M.clicked && !M.overUI) || (held && d && d.au) || (M.space && !M.spaceDone)) doAttack();
    M.spaceDone = M.space && !(d && d.au);
  }
  M.clicked = false;
  if (!M.space) M.spaceDone = false;

  // envío de posición
  sendT += dt;
  if (sendT >= 0.05 && alive) {
    sendT = 0;
    const ch = Math.abs(S.px - lastSent.x) > 0.005 || Math.abs(S.py - lastSent.y) > 0.005 || Math.abs(S.face - lastSent.a) > 0.05 || S.mv !== lastSent.m;
    if (ch || now - lastSent.t > 400) {
      send({ t: 'p', x: r2(S.px), y: r2(S.py), a: r2(S.face), m: S.mv });
      lastSent = { x: S.px, y: S.py, a: S.face, m: S.mv, t: now };
    }
  }

  // foco de cámara: yo, o un compañero si estoy muerto
  let fx = S.px, fy = S.py;
  if (!alive) {
    for (const p of S.players.values()) if (p.id !== S.myId && p.alive && p.on && p.rx !== undefined) { fx = p.rx; fy = p.ry; break; }
  }
  RN.fx = fx; RN.fy = fy;
  const k = Math.min(1, dt * 9);
  S.cam.x += (fx - S.cam.x) * k; S.cam.y += (fy - S.cam.y) * k;
  const ft = Math.floor(fy) * S.W + Math.floor(fx);
  RN.myBld = S.bld[ft] || 0;
  visT -= dt;
  if (ft !== lastFocusTile || S.visDirty || visT <= 0) { computeVis(); lastFocusTile = ft; S.visDirty = false; visT = 0.25; }

  // jugadores
  const mine = S.players.get(S.myId);
  if (mine) {
    mine.spd = S.moveSpd || 0;
    mine.rx = S.px; mine.ry = S.py; mine.ra = S.face; mine.m = S.mv; mine.walk = S.walk; mine.swing = S.swing;
    mine.sleeping = !!me.sl; mine.alive = alive;
    if (mine.hurt > 0) mine.hurt -= dt;
    if (mine.act) mine.act.t -= dt;
    if (mine.aimT > 0) mine.aimT -= dt;
    if (mine.w !== (S.eq.w ? S.eq.w.id : undefined)) { mine.w = S.eq.w ? S.eq.w.id : undefined; prewarmLook(playerLook(mine), mine.w, 2); }
  }
  const rt = performance.now() - (S.clockOff || 0) - INTERP_DELAY;
  for (const p of S.players.values()) {
    if (p.id === S.myId || p.gx === undefined) continue;
    const ox = p.rx, oy = p.ry;
    const smp = sampleAt(p, rt);
    if (smp) { p.rx = smp.x; p.ry = smp.y; const da = ((smp.a - p.ra + Math.PI * 3) % (Math.PI * 2)) - Math.PI; p.ra += da * Math.min(1, dt * 18); }
    const md = Math.hypot(p.rx - ox, p.ry - oy);
    p.walk += md; p.spd = (p.spd || 0) * 0.85 + (md / dt) * 0.15;
    if (p.swing > 0) p.swing -= dt;
    if (p.hurt > 0) p.hurt -= dt;
    if (p.act) p.act.t -= dt;
    if (p.aimT > 0) p.aimT -= dt;
  }
  // zombis
  for (const z of S.zombies.values()) {
    const ox = z.rx, oy = z.ry;
    const smp = sampleAt(z, rt);
    if (smp) {
      z.rx = smp.x; z.ry = smp.y;
      const da = ((smp.a - z.rd + Math.PI * 3) % (Math.PI * 2)) - Math.PI; z.rd += da * Math.min(1, dt * 12);
      // el estado también llega con el retardo, para que coincida con la posición dibujada
      if (smp.st !== undefined && smp.st !== z.st) {
        z.stT = 0;
        if (smp.st === 6 && z.fallF === undefined) z.fallF = Math.random() < 0.5;
        if (smp.st !== 6 && smp.st !== 7 && z.st !== 8) z.fallF = undefined;
        z.st = smp.st;
      }
    }
    const md = Math.hypot(z.rx - ox, z.ry - oy);
    z.walk += md; z.spd = (z.spd || 0) * 0.85 + (md / dt) * 0.15; z.stT = (z.stT || 0) + dt;
    if (z.atk > 0) z.atk -= dt;
    if (z.flash > 0) z.flash -= dt;
    if (z.st === 3 && z.seen && Math.random() < dt * 0.25) playAt('groan', z.rx, z.ry, 0.6);
  }
  // efectos
  FX.update(dt);
  bleedT -= dt;
  if (alive && me.bl > 0 && bleedT <= 0) { bleedT = 0.5 / Math.min(1, me.bl * 3 + 0.2); FX.splat(S.px + (Math.random() - 0.5) * 0.2, S.py + (Math.random() - 0.5) * 0.2, 0.04 + me.bl * 0.06, 0, 0.8); }
  for (const t of S.texts) t.t += dt;
  S.texts = S.texts.filter((t) => t.t < t.life);
  for (const c of S.corpses) c.t += dt;
  if (S.corpses.length && S.corpses[0].t > S.corpses[0].life) S.corpses.shift();

  // al alejarse del contenedor abierto, se cierra solo
  if (S.cont) {
    const ci = S.cont.i, ccx = (ci % S.W) + 0.5, ccy = Math.floor(ci / S.W) + 0.5;
    if (!alive || me.sl || Math.hypot(S.px - ccx, S.py - ccy) > CONT_REACH) UI.closeCont(true);
  }

  // objetivo de interacción / construcción
  const [gx, gy] = screenToWorld(M.x, M.y);
  const mtx = Math.floor(gx), mty = Math.floor(gy);
  if (S.build) {
    S.build.x = mtx; S.build.y = mty; S.build.ok = canBuildAt(S.build.r, mtx, mty);
    S.target = null;
  } else S.target = alive && !me.sl ? pickTarget(mtx, mty) : null;

  // sonido ambiente
  ambT -= dt;
  if (ambT <= 0) {
    ambT = 0.5;
    const inside = !!RN.myBld;
    AU.loop('wind', inside ? 0.02 : 0.05);
    AU.loop('rain', S.world.rain ? (inside ? 0.05 : 0.16) : 0);
    let fireNear = 0;
    const fo = S.objId.fire_on, cx = Math.floor(fx), cy = Math.floor(fy);
    for (let y = cy - 6; y <= cy + 6; y++) for (let x = cx - 6; x <= cx + 6; x++) {
      if (x < 0 || y < 0 || x >= S.W || y >= S.H) continue;
      if (S.obj[y * S.W + x] === fo) fireNear = Math.max(fireNear, 1 - Math.hypot(x - fx, y - fy) / 7);
    }
    for (const f of S.fires) fireNear = Math.max(fireNear, 1 - Math.hypot(f[0] - fx, f[1] - fy) / 9);
    AU.loop('fire', fireNear * 0.25);
    const h = S.world.heli;
    AU.loop('heli', h ? Math.max(0, 1 - Math.hypot(h[0] - fx, h[1] - fy) / 70) * 0.5 : 0);
  }
  saveT += dt;
  if (saveT > 20) { saveT = 0; saveExplored(); }
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.1) dt = 0.1;
  if (dt <= 0) return;
  if (S.joined) {
    try { update(dt, now); } catch (e) { console.error(e); }
  }
  const cv = S.cv, dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  S.dpr = dpr;
  let sx = 0, sy = 0;
  if (S.shake > 0) { sx = (Math.random() - 0.5) * 8 * S.shake; sy = (Math.random() - 0.5) * 8 * S.shake; }
  const cx = S.cam.x, cy = S.cam.y;
  S.cam.x += (sx + sy) / 64; S.cam.y += (sy - sx) / 64;
  try { render(now); } catch (e) { console.error(e); }
  S.cam.x = cx; S.cam.y = cy;
  if (S.joined && UI.ready) { try { UI.update(dt, now); } catch (e) { console.error(e); } }
}

function showLost(msg) {
  S.leaving = true;
  document.getElementById('lost-note').textContent = msg;
  document.getElementById('lost').hidden = false;
  try { saveExplored(); } catch (e) { }
}

addEventListener('beforeunload', (e) => { saveExplored(); });

window.addEventListener('load', () => {
  S.cv = document.getElementById('cv');
  S.g = S.cv.getContext('2d', { alpha: false, desynchronized: true });
  try { const z = parseFloat(localStorage.getItem('ur_zoom2')); if (z >= 1 && z <= 3) S.zoom = z; } catch (e) { }
  setupCanvasInput();
  UI.initMenu();
  requestAnimationFrame(frame);
});
