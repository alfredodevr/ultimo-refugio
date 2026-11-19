// Último Refugio — efectos de sonido sintetizados con WebAudio (sin archivos).
'use strict';

const AU = {
  ctx: null, master: null, noiseBuf: null, vol: 0.7, loops: {},
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = this.vol;
      this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 1.5 | 0;
      this.noiseBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  },
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; },
  out(vol, pan) {
    const g = this.ctx.createGain(); g.gain.value = vol;
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p); p.connect(this.master); }
    else g.connect(this.master);
    return g;
  },
  // ruido filtrado con envolvente
  noise(dst, t, dur, type, f0, f1, vol, q = 1) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  },
  tone(dst, t, dur, wave, f0, f1, vol) {
    const c = this.ctx, o = c.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.02);
    return o;
  },
  // play(nombre, volumen 0..1, pan -1..1)
  play(name, vol = 1, pan = 0) {
    if (!this.ctx || vol <= 0.01) return;
    const c = this.ctx, t = c.currentTime + 0.005, d = this.out(Math.min(1, vol), pan);
    const N = (...a) => this.noise(d, ...a), T = (...a) => this.tone(d, ...a);
    const r = 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'pistol': N(t, 0.16, 'bandpass', 1500, 400, 1.0, 0.7); T(t, 0.12, 'sine', 160 * r, 45, 0.9); break;
      case 'shotgun': N(t, 0.32, 'lowpass', 2200, 300, 1.2, 0.5); T(t, 0.22, 'sine', 120 * r, 35, 1.0); break;
      case 'rifle': N(t, 0.22, 'bandpass', 2300, 500, 1.1, 0.6); T(t, 0.16, 'sine', 190 * r, 50, 0.9); N(t + 0.05, 0.3, 'lowpass', 700, 200, 0.3); break;
      case 'click': T(t, 0.03, 'square', 900, 500, 0.15); break;
      case 'swing': N(t, 0.14, 'bandpass', 500 * r, 1600, 0.22, 1.2); break;
      case 'hit': T(t, 0.09, 'sine', 150 * r, 55, 0.7); N(t, 0.06, 'lowpass', 900, 300, 0.4); break;
      case 'crit': T(t, 0.12, 'sine', 170, 50, 0.8); N(t, 0.1, 'bandpass', 1800, 600, 0.5); break;
      case 'thump': T(t, 0.18, 'sine', 95 * r, 40, 0.9); N(t, 0.08, 'lowpass', 400, 150, 0.4); break;
      case 'glass': N(t, 0.25, 'highpass', 3500, 6000, 0.5); for (let i = 0; i < 4; i++) T(t + i * 0.03, 0.12, 'sine', 2500 + Math.random() * 3000, null, 0.12); break;
      case 'break': N(t, 0.22, 'bandpass', 600 * r, 250, 0.8, 0.8); T(t, 0.1, 'square', 110, 50, 0.25); break;
      case 'tree': N(t, 0.4, 'bandpass', 500, 180, 0.8, 0.8); T(t + 0.25, 0.25, 'sine', 80, 35, 0.9); break;
      case 'door': T(t, 0.05, 'square', 190 * r, 120, 0.2); N(t + 0.03, 0.07, 'lowpass', 700, 300, 0.3); break;
      case 'open': N(t, 0.08, 'bandpass', 900 * r, 500, 0.25); break;
      case 'pick': T(t, 0.05, 'triangle', 700 * r, 950, 0.2); break;
      case 'equip': N(t, 0.07, 'highpass', 2000, 3500, 0.2); T(t, 0.05, 'triangle', 420, 300, 0.2); break;
      case 'eat': for (let i = 0; i < 3; i++) N(t + i * 0.13, 0.07, 'bandpass', 900 + i * 100, 500, 0.3, 2); break;
      case 'drink': for (let i = 0; i < 3; i++) T(t + i * 0.14, 0.09, 'sine', 320 + i * 40, 520 + i * 40, 0.22); break;
      case 'heal': T(t, 0.18, 'sine', 520, 780, 0.2); T(t + 0.1, 0.2, 'sine', 780, 1040, 0.16); break;
      case 'craft': N(t, 0.05, 'bandpass', 1400, 900, 0.3); T(t + 0.08, 0.06, 'triangle', 600, 800, 0.2); N(t + 0.16, 0.05, 'bandpass', 1400, 900, 0.3); break;
      case 'build': for (let i = 0; i < 3; i++) { T(t + i * 0.16, 0.06, 'square', 240, 160, 0.25); N(t + i * 0.16, 0.05, 'bandpass', 1800, 900, 0.3); } break;
      case 'reload': T(t, 0.04, 'square', 500, 300, 0.2); N(t + 0.12, 0.05, 'highpass', 2500, 3000, 0.3); T(t + 0.26, 0.05, 'square', 700, 400, 0.22); break;
      case 'levelup': [523, 659, 784, 1047].forEach((f, i) => T(t + i * 0.09, 0.2, 'triangle', f, null, 0.2)); break;
      case 'hurt': T(t, 0.2, 'sawtooth', 240 * r, 90, 0.35); N(t, 0.1, 'lowpass', 800, 300, 0.4); break;
      case 'groan': {
        const o = c.createOscillator(); o.type = 'sawtooth';
        const f = (75 + Math.random() * 45), dur = 0.6 + Math.random() * 0.6;
        o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.75 + Math.random() * 0.4), t + dur);
        const lfo = c.createOscillator(); lfo.frequency.value = 5 + Math.random() * 4; const lg = c.createGain(); lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency);
        const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 420 + Math.random() * 200; fl.Q.value = 3;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(fl); fl.connect(g); g.connect(d); o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
        break;
      }
      case 'horde': for (let i = 0; i < 6; i++) setTimeout(() => this.play('groan', 0.35, Math.random() * 2 - 1), i * 260); break;
      case 'alarm': T(t, 0.22, 'square', 880, null, 0.22); T(t + 0.25, 0.22, 'square', 660, null, 0.22); T(t + 0.5, 0.22, 'square', 880, null, 0.22); T(t + 0.75, 0.22, 'square', 660, null, 0.22); break;
      case 'clock': for (let i = 0; i < 10; i++) T(t + i * 0.09, 0.06, 'triangle', 1900, null, 0.22); break;
      case 'molotov': N(t, 0.1, 'highpass', 3000, 5000, 0.4); N(t + 0.05, 0.7, 'lowpass', 900, 300, 0.7); break;
      case 'powerdown': T(t, 1.1, 'sawtooth', 220, 30, 0.3); break;
      case 'chainsaw': { const o = T(t, 0.16, 'sawtooth', 95 * r, 110, 0.32); void o; N(t, 0.16, 'bandpass', 1400, 1800, 0.25, 2); break; }
      case 'boom': N(t, 1.4, 'lowpass', 900, 60, 1.6, 0.6); T(t, 0.8, 'sine', 70, 28, 1.4); N(t, 0.25, 'highpass', 1800, 900, 0.6); break;
      case 'crossbow': T(t, 0.06, 'triangle', 300, 120, 0.35); N(t, 0.12, 'bandpass', 1200, 400, 0.25, 3); break;
      case 'flare': N(t, 0.9, 'bandpass', 2500, 2000, 0.12, 0.8); break;
      case 'step': N(t, 0.04, 'lowpass', 500 * r, 200, 0.12); break;
      case 'ui': T(t, 0.03, 'triangle', 880, null, 0.1); break;
    }
  },
  // bucles ambientales con volumen ajustable
  loop(name, vol) {
    if (!this.ctx) return;
    let L = this.loops[name];
    if (!L) {
      const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = c.createBiquadFilter(), g = c.createGain(); g.gain.value = 0;
      if (name === 'wind') { f.type = 'lowpass'; f.frequency.value = 320; }
      if (name === 'rain') { f.type = 'highpass'; f.frequency.value = 1800; }
      if (name === 'fire') { f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6; }
      if (name === 'heli') {
        f.type = 'lowpass'; f.frequency.value = 500;
        const lfo = c.createOscillator(); lfo.frequency.value = 13; const lg = c.createGain(); lg.gain.value = 1;
        const am = c.createGain(); am.gain.value = 0; lfo.connect(lg); lg.connect(am.gain); lfo.start();
        s.connect(f); f.connect(am); am.connect(g);
      } else { s.connect(f); f.connect(g); }
      g.connect(this.master); s.start();
      L = this.loops[name] = { g };
    }
    L.g.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.4);
  },
};
