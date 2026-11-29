// Último Refugio — generación de sprites en paralelo (Web Workers).
// Cada trabajador carga el motor R3, los personajes y el escenario y devuelve
// los píxeles; aquí se convierten en lienzos listos para dibujar.
'use strict';

const SPR = (() => {
  const NP = 5;                                   // niveles de prioridad (0 = más urgente)
  const workers = [];
  const Q = [];                                   // colas FIFO por prioridad
  for (let i = 0; i < NP; i++) Q.push({ a: [], h: 0 });
  const items = new Map();                        // clave → trabajo en cola (aún no enviado)
  const cbs = new Map();                          // clave → funciones a llamar al terminar
  const pr = new Map();                           // clave → prioridad (en cola o en marcha)
  let ok = false, done = 0, fails = 0, cached = 0;
  function init() {
    if (ok || typeof Worker === 'undefined') return;
    // todos los núcleos menos uno (el del juego), hasta 12
    const n = Math.max(1, Math.min(12, (navigator.hardwareConcurrency || 4) - 1));
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker('worker.js', { name: 'w' + i });
        w.n = 0;
        w.onmessage = (e) => finish(w, e.data);
        w.onerror = (e) => { console.error('worker', e.message || e); fails++; };
        workers.push(w);
      }
      ok = workers.length > 0;
    } catch (e) { console.error(e); ok = false; }
  }
  function push(it) { Q[it.prio].a.push(it); }
  function next() {
    for (const q of Q) {
      while (q.h < q.a.length) {
        const it = q.a[q.h++];
        if (q.h > 512 && q.h * 2 > q.a.length) { q.a.splice(0, q.h); q.h = 0; }
        if (!it.dead) return it;
      }
    }
    return null;
  }
  // prio: 0 personajes visibles, 1 escenario visible, 2 alrededores, 3-4 precarga
  function request(key, job, prio, cb) {
    prio = Math.max(0, Math.min(NP - 1, prio | 0));
    const l = cbs.get(key);
    if (l) { if (cb) l.push(cb); bump(key, prio); return; }
    cbs.set(key, cb ? [cb] : []);
    pr.set(key, prio);
    const it = { key, job, prio };
    items.set(key, it);
    push(it);
    pump();
  }
  // sube la prioridad de algo que ya está en cola
  function bump(key, prio) {
    const it = items.get(key);
    if (pr.has(key) && prio < pr.get(key)) pr.set(key, prio);
    if (!it || prio >= it.prio) return;
    it.dead = true;
    const n = { key, job: it.job, prio };
    items.set(key, n);
    push(n);
    pump();
  }
  function pump() {
    for (const w of workers) {
      while (w.n < 3) {
        const it = next();
        if (!it) return;
        items.delete(it.key);
        w.n++;
        w.postMessage({ key: it.key, job: it.job });
      }
    }
  }
  function finish(w, res) {
    w.n--;
    done++;
    const list = cbs.get(res.key) || [];
    cbs.delete(res.key); pr.delete(res.key);
    let sp = null;
    if (res.bmp) { sp = { c: res.bmp, ax: res.ax, ay: res.ay, w: res.w, h: res.h, S: res.S, l: [] }; if (res.cached) cached++; }
    else if (!res.err) { try { sp = R3.toCanvas(res); } catch (e) { console.error(e); } }
    else if (res.err !== 'null') console.error('sprite', res.key, res.err);
    for (const cb of list) { try { cb(sp); } catch (e) { console.error(e); } }
    pump();
  }
  // si los hilos no responden: se vuelve a dibujar en el hilo principal
  function disable() {
    ok = false;
    for (const w of workers) { try { w.terminate(); } catch (e) { } }
    workers.length = 0;
    const pend = [...cbs.entries()];
    cbs.clear(); items.clear(); pr.clear();
    for (const q of Q) { q.a.length = 0; q.h = 0; }
    for (const [, list] of pend) for (const cb of list) { try { cb(undefined); } catch (e) { } }
  }
  return {
    init, request, bump, disable,
    get ok() { return ok; },
    pending: (k) => cbs.has(k),
    queued: () => cbs.size,
    // trabajos pendientes con prioridad <= p (lo imprescindible para empezar a jugar)
    queuedPrio: (p) => { let n = 0; for (const v of pr.values()) if (v <= p) n++; return n; },
    get done() { return done; },
    get n() { return workers.length; },
    get fails() { return fails; },
    get cached() { return cached; },
  };
})();
