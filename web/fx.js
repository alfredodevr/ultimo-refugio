// Último Refugio — efectos: sangre (partículas, manchas persistentes, pantalla),
// casquillos, fogonazos, polvo y explosiones.
'use strict';

const FX = (() => {
  const decals = [];
  const screen = [];
  const splats = [];
  const MAXD = 420;

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function genSplats() {
    for (let k = 0; k < 12; k++) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), R = rng(k * 7919 + 13);
      const blob = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      g.fillStyle = '#5c0505';
      const n = 7 + Math.floor(R() * 7), spread = k < 4 ? 10 : 20;
      for (let i = 0; i < n; i++) { const a = R() * 6.28, d = R() * spread; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 9 + R() * 16); }
      // chorreones y gotas
      const dirs = 2 + Math.floor(R() * 4);
      for (let j = 0; j < dirs; j++) {
        const a = R() * 6.28, L = 20 + R() * 34;
        for (let t = 0; t < L; t += 2) blob(64 + Math.cos(a) * (18 + t), 64 + Math.sin(a) * (18 + t), Math.max(0.8, 5 - t * 0.12));
      }
      for (let i = 0; i < 22; i++) { const a = R() * 6.28, d = 26 + R() * 34; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 0.8 + R() * 3.4); }
      // centro más oscuro y brillo húmedo
      g.globalCompositeOperation = 'source-atop';
      const gr = g.createRadialGradient(64, 64, 2, 64, 64, 60);
      gr.addColorStop(0, 'rgba(25,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(60,0,0,0.25)'); gr.addColorStop(1, 'rgba(120,10,10,0.15)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(255,200,200,0.12)'; blob(56, 56, 6);
      splats.push(c);
    }
  }
  genSplats();

  // ------------------------------------------------------------ manchas en el suelo
  function splat(x, y, size = 0.35, grow = 0, alpha = 0.9) {
    decals.push({ x, y, r: grow ? size * 0.25 : size, R: size, rot: Math.random() * 6.28, s: Math.floor(Math.random() * splats.length), a: alpha, grow });
    if (decals.length > MAXD) decals.splice(0, decals.length - MAXD);
  }
  function drawDecals(g, ok) {
    for (const d of decals) {
      if (!ok(d.x, d.y)) continue;
      const sx = (d.x - d.y) * 32, sy = (d.x + d.y) * 16;
      if (d.scorch) {
        const r = d.r * 64, gr = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        gr.addColorStop(0, `rgba(10,8,6,${d.a})`); gr.addColorStop(1, 'rgba(10,8,6,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy, r, r / 2, 0, 0, 7); g.fill();
        continue;
      }
      const m = g.getTransform();
      g.translate(sx, sy); g.scale(1, 0.5); g.rotate(d.rot);
      g.globalAlpha = d.a;
      const r = d.r * 64;
      g.drawImage(splats[d.s], -r, -r, r * 2, r * 2);
      g.setTransform(m);
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------ partículas
  function bloodBurst(x, y, ang, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = (ang ?? Math.random() * 6.28) + (Math.random() - 0.5) * (ang === undefined ? 6.28 : 1.3);
      const sp = (0.8 + Math.random() * 2.6) * power;
      S.effects.push({ k: 'blood', x, y, z: 18 + Math.random() * 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 30 + Math.random() * 110, t: 0, life: 1.4, sz: Math.random() < 0.15 ? 1.6 + Math.random() * 0.9 : 0.6 + Math.random() * 0.9, dk: Math.random() < 0.4 });
    }
  }
  function gibs(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, sp = 1 + Math.random() * 2.5;
      S.effects.push({ k: 'gib', x, y, z: 25 + Math.random() * 15, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 80 + Math.random() * 120, t: 0, life: 1.8, sz: 2.5 + Math.random() * 3, rot: Math.random() * 6 });
    }
  }
  function casing(x, y, ang) {
    const a = ang - Math.PI / 2 + (Math.random() - 0.5) * 0.6;
    S.effects.push({ k: 'casing', x, y, z: 34, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, vz: 70 + Math.random() * 40, t: 0, life: 1.6, rot: Math.random() * 6 });
  }
  function puff(x, y, col = '200,190,170') {
    for (let i = 0; i < 4; i++) S.effects.push({ k: 'puff', x: x + (Math.random() - 0.5) * 0.2, y: y + (Math.random() - 0.5) * 0.2, z: 20 + Math.random() * 20, t: 0, life: 0.5 + Math.random() * 0.4, col });
  }
  function boom(x, y, r = 2.5) {
    S.effects.push({ k: 'boom', x, y, r, t: 0, life: 0.9 });
    for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, sp = 2 + Math.random() * 4; S.effects.push({ k: 'spark', x, y, z: 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 60 + Math.random() * 160, t: 0, life: 0.7 + Math.random() * 0.4 }); }
    for (let i = 0; i < 8; i++) S.effects.push({ k: 'puff', x: x + (Math.random() - 0.5) * r, y: y + (Math.random() - 0.5) * r, z: 10 + Math.random() * 40, t: 0, life: 1.4 + Math.random(), col: '60,55,50', big: 1 });
    decals.push({ x, y, r: r * 0.5, R: r * 0.5, rot: 0, s: -1, a: 0.6, scorch: 1 });
  }
  function hurtScreen(amount) {
    const n = Math.min(4, 1 + Math.floor(amount / 8));
    for (let i = 0; i < n; i++) {
      const side = Math.random();
      const x = side < 0.35 ? Math.random() * 0.12 : side < 0.7 ? 0.88 + Math.random() * 0.12 : Math.random();
      const y = side < 0.7 ? Math.random() : (Math.random() < 0.5 ? Math.random() * 0.1 : 0.9 + Math.random() * 0.1);
      screen.push({ x, y, r: 0.06 + Math.random() * 0.06, rot: Math.random() * 6.28, s: Math.floor(Math.random() * splats.length), t: 0, life: 2 + Math.random() });
    }
    if (screen.length > 10) screen.splice(0, screen.length - 10);
  }

  function update(dt) {
    for (const e of S.effects) {
      e.t += dt;
      if (e.k === 'blood' || e.k === 'gib' || e.k === 'casing' || e.k === 'spark') {
        if (e.z > 0) {
          e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.vz -= 340 * dt;
          if (e.z <= 0) {
            e.z = 0;
            if (e.k === 'blood') { if (Math.random() < 0.45) splat(e.x, e.y, 0.05 + Math.random() * 0.07, 0, 0.85); e.t = e.life; }
            else if (e.k === 'gib') { splat(e.x, e.y, 0.1 + Math.random() * 0.08, 0, 0.95); e.vx *= 0.2; e.vy *= 0.2; }
            else if (e.k === 'casing' && e.vz < -40) { e.vz = -e.vz * 0.35; e.z = 0.1; e.vx *= 0.5; e.vy *= 0.5; }
            else { e.vx = e.vy = 0; }
          }
        }
      }
      if (e.k === 'proj') { const f = Math.min(1, e.t / e.life); e.x = e.x0 + (e.x1 - e.x0) * f; e.y = e.y0 + (e.y1 - e.y0) * f; }
    }
    S.effects = S.effects.filter((e) => e.t < e.life);
    for (const d of decals) if (d.grow && d.r < d.R) d.r = Math.min(d.R, d.r + dt * d.R * 0.35);
    for (const s of screen) s.t += dt;
    while (screen.length && screen[0].t > screen[0].life) screen.shift();
  }

  function drawEffects(g, now) {
    for (const e of S.effects) {
      const sx = (e.x - e.y) * 32, sy = (e.x + e.y) * 16;
      const f = e.t / e.life;
      switch (e.k) {
        case 'tracer': {
          g.strokeStyle = `rgba(255,236,150,${0.9 * (1 - f)})`; g.lineWidth = 1.3;
          g.beginPath(); g.moveTo(sx, sy - 38); g.lineTo((e.x2 - e.y2) * 32, (e.x2 + e.y2) * 16 - 30); g.stroke();
          break;
        }
        case 'flash': {
          const fx = sx + Math.cos(e.a || 0) * 14 - Math.sin(e.a || 0) * 14, fy = sy - 38 + (Math.cos(e.a || 0) + Math.sin(e.a || 0)) * 7;
          g.globalCompositeOperation = 'lighter';
          const gr = g.createRadialGradient(fx, fy, 0, fx, fy, 18);
          gr.addColorStop(0, `rgba(255,240,180,${1 - f})`); gr.addColorStop(0.4, `rgba(255,170,60,${0.7 * (1 - f)})`); gr.addColorStop(1, 'rgba(255,120,30,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 18, 0, 7); g.fill();
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case 'blood': {
          // gota en vuelo: trazo corto en la dirección del movimiento (como una foto con algo de movimiento)
          const s = e.sz, col = e.dk ? '#5c0606' : '#7e0909';
          if (e.z > 0) {
            const dsx = (e.vx - e.vy) * 32 * 0.022, dsy = ((e.vx + e.vy) * 16 - e.vz) * 0.022;
            g.strokeStyle = col; g.lineWidth = s * 1.6; g.lineCap = 'round';
            g.beginPath(); g.moveTo(sx, sy - e.z); g.lineTo(sx - dsx, sy - e.z - dsy); g.stroke();
          } else { g.fillStyle = '#4a0505'; g.beginPath(); g.ellipse(sx, sy, s, s * 0.55, 0, 0, 7); g.fill(); }
          break;
        }
        case 'gib': {
          g.fillStyle = '#6a0c0c';
          g.beginPath(); g.ellipse(sx, sy - e.z, e.sz, e.sz * 0.7, e.rot + e.t * 6, 0, 7); g.fill();
          g.fillStyle = '#a3302a'; g.beginPath(); g.ellipse(sx - 0.5, sy - e.z - 0.5, e.sz * 0.5, e.sz * 0.35, e.rot, 0, 7); g.fill();
          break;
        }
        case 'casing': {
          g.save(); g.translate(sx, sy - e.z); g.rotate(e.rot + e.t * 18 * (e.z > 0 ? 1 : 0));
          g.fillStyle = '#d4a93a'; g.fillRect(-1.6, -0.8, 3.2, 1.6); g.restore();
          break;
        }
        case 'puff': {
          const r = (e.big ? 10 : 4) + f * (e.big ? 26 : 12);
          g.fillStyle = `rgba(${e.col},${(e.big ? 0.55 : 0.4) * (1 - f)})`;
          g.beginPath(); g.arc(sx, sy - e.z - f * 14, r, 0, 7); g.fill();
          break;
        }
        case 'spark': {
          g.fillStyle = `rgba(255,${180 + Math.random() * 60 | 0},80,${1 - f})`;
          g.fillRect(sx - 1, sy - e.z - 1, 2.2, 2.2);
          break;
        }
        case 'boom': {
          g.globalCompositeOperation = 'lighter';
          const r = 20 + f * e.r * 46;
          const gr = g.createRadialGradient(sx, sy - 20, 0, sx, sy - 20, r);
          gr.addColorStop(0, `rgba(255,240,190,${1 - f})`); gr.addColorStop(0.35, `rgba(255,150,40,${0.85 * (1 - f)})`); gr.addColorStop(1, 'rgba(120,30,0,0)');
          g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy - 20, r, r * 0.8, 0, 0, 7); g.fill();
          g.globalCompositeOperation = 'source-over';
          g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - f)})`; g.lineWidth = 2;
          g.beginPath(); g.ellipse(sx, sy, f * e.r * 64, f * e.r * 32, 0, 0, 7); g.stroke();
          break;
        }
        case 'flare': {
          g.globalCompositeOperation = 'lighter';
          const fl = 0.75 + 0.25 * Math.sin(now / 37 + e.x);
          const gr = g.createRadialGradient(sx, sy - 4, 0, sx, sy - 4, 46);
          gr.addColorStop(0, `rgba(255,120,90,${0.8 * fl * (1 - f * 0.3)})`); gr.addColorStop(1, 'rgba(255,40,30,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(sx, sy - 4, 46, 0, 7); g.fill();
          g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#ffe9d0'; g.beginPath(); g.arc(sx, sy - 3, 2.5, 0, 7); g.fill();
          if (Math.random() < 0.5) S.effects.push({ k: 'spark', x: e.x, y: e.y, z: 3, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: 40 + Math.random() * 50, t: 0, life: 0.5 });
          break;
        }
        case 'ring': {
          g.strokeStyle = `rgba(255,220,120,${0.6 * (1 - f)})`; g.lineWidth = 2;
          g.beginPath(); g.ellipse(sx, sy, f * e.r * 32, f * e.r * 16, 0, 0, 7); g.stroke();
          break;
        }
      }
    }
  }

  function drawScreenBlood(g, W, H) {
    for (const s of screen) {
      const f = s.t / s.life;
      g.globalAlpha = Math.min(0.6, (1 - f) * 0.9);
      const r = s.r * Math.min(W, H);
      g.save(); g.translate(s.x * W, s.y * H); g.rotate(s.rot);
      g.drawImage(splats[s.s], -r, -r, r * 2, r * 2);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  return { splat, bloodBurst, gibs, casing, puff, boom, hurtScreen, update, drawEffects, drawScreenBlood, drawDecals, decals };
})();
