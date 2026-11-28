// Último Refugio — trabajador que dibuja sprites en segundo plano.
'use strict';
importScripts('r3d.js', 'chars.js', 'art.js');
onmessage = (e) => {
  const { key, job } = e.data;
  let res = null;
  try {
    switch (job.t) {
      case 'char': res = CH.frameBuf(job.L, job.anim, job.fi, job.di); break;
      case 'obj': res = ART.objBuf(job.k, job.o); break;
      case 'shadow': res = ART.shadowBufFor(job.k, job.o); break;
      case 'roof': res = ART.roofBuf.apply(null, job.a); break;
      case 'ground': res = ART.groundBuf(job.k, job.vx, job.vy, job.fr); break;
      case 'edge': res = ART.edgeBuf(job.k, job.side, job.vx, job.vy); break;
      case 'ov': res = ART.ovBuf(job.k, job.side); break;
      case 'deco': res = ART.decoBuf(job.k, job.v); break;
    }
  } catch (err) { postMessage({ key, err: String(err && err.stack || err) }); return; }
  if (!res) { postMessage({ key, err: 'null' }); return; }
  postMessage({ key, buf: res.buf, w: res.w, h: res.h, ax: res.ax, ay: res.ay, S: res.S }, [res.buf.buffer]);
};
