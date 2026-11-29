// Último Refugio — trabajador que dibuja sprites en segundo plano.
// Los sprites ya dibujados se guardan comprimidos (PNG) en IndexedDB: la siguiente vez
// que se juega se cargan al instante en vez de volver a calcularse. La versión de la
// caché sale de un resumen del código de dibujo, así que cualquier cambio la renueva sola.
'use strict';
importScripts('r3d.js', 'chars.js', 'art.js');

const CAN_BMP = typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined';
let dbP = null;
function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
function openDB() {
  if (dbP) return dbP;
  dbP = (async () => {
    if (typeof indexedDB === 'undefined' || !CAN_BMP) return null;
    try {
      let src = '';
      for (const f of ['r3d.js', 'chars.js', 'art.js']) src += await (await fetch(f, { cache: 'no-cache' })).text();
      const name = 'ur-sprites-' + hashStr(src);
      // borra las cachés de versiones anteriores (sólo el primer trabajador)
      if (self.name === 'w0' && indexedDB.databases) {
        try { for (const d of await indexedDB.databases()) if (d.name && d.name.startsWith('ur-sprites-') && d.name !== name) indexedDB.deleteDatabase(d.name); } catch (e) { }
      }
      return await new Promise((res) => {
        const rq = indexedDB.open(name, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('s');
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
        rq.onblocked = () => res(null);
      });
    } catch (e) { return null; }
  })();
  return dbP;
}
function dbGet(db, key) {
  return new Promise((res) => {
    try { const rq = db.transaction('s').objectStore('s').get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (e) { res(null); }
  });
}
function dbPut(db, key, val) { try { db.transaction('s', 'readwrite').objectStore('s').put(val, key); } catch (e) { } }

function render(job) {
  switch (job.t) {
    case 'char': return CH.frameBuf(job.L, job.anim, job.fi, job.di);
    case 'obj': return ART.objBuf(job.k, job.o);
    case 'shadow': return ART.shadowBufFor(job.k, job.o);
    case 'roof': return ART.roofBuf.apply(null, job.a);
    case 'ground': return ART.groundBuf(job.k, job.vx, job.vy, job.fr);
    case 'edge': return ART.edgeBuf(job.k, job.side, job.vx, job.vy);
    case 'ov': return ART.ovBuf(job.k, job.side);
    case 'deco': return ART.decoBuf(job.k, job.v);
  }
  return null;
}

onmessage = async (e) => {
  const { key, job } = e.data;
  const db = await openDB();
  if (db) {
    const hit = await dbGet(db, key);
    if (hit && hit.blob) {
      try {
        const bmp = await createImageBitmap(hit.blob);
        postMessage({ key, bmp, w: hit.w, h: hit.h, ax: hit.ax, ay: hit.ay, S: hit.S, cached: 1 }, [bmp]);
        return;
      } catch (err) { /* se vuelve a dibujar */ }
    }
  }
  let res = null;
  try { res = render(job); } catch (err) { postMessage({ key, err: String(err && err.stack || err) }); return; }
  if (!res) { postMessage({ key, err: 'null' }); return; }
  if (CAN_BMP) {
    try {
      const img = new ImageData(res.buf, res.w, res.h);
      const bmp = await createImageBitmap(img);
      postMessage({ key, bmp, w: res.w, h: res.h, ax: res.ax, ay: res.ay, S: res.S }, [bmp]);
      if (db) {
        const oc = new OffscreenCanvas(res.w, res.h);
        oc.getContext('2d').putImageData(img, 0, 0);
        oc.convertToBlob({ type: 'image/png' }).then((blob) => dbPut(db, key, { blob, w: res.w, h: res.h, ax: res.ax, ay: res.ay, S: res.S })).catch(() => { });
      }
      return;
    } catch (err) { /* sin mapas de bits: se envían los píxeles */ }
  }
  postMessage({ key, buf: res.buf, w: res.w, h: res.h, ax: res.ax, ay: res.ay, S: res.S }, [res.buf.buffer]);
};
