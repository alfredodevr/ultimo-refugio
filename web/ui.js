// Último Refugio — interfaz: menú, HUD, inventario, fabricación, mapa.
'use strict';

const $ = (id) => document.getElementById(id);
function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
function menuStatus(text, bad) { const e = $('menu-status'); if (e) { e.textContent = text; e.style.color = bad ? 'var(--red)' : ''; } }
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

const CAT_ORDER = { gun: 0, weapon: 1, throw: 2, ammo: 3, med: 4, food: 5, drink: 6, tool: 7, wear: 8, bag: 9, book: 10, seed: 11, place: 12, mat: 13 };
const ACT_NAMES = { reload: 'Recargando', pry: 'Forzando la cerradura', search: 'Buscando', fish: 'Pescando', dismantle: 'Desmontando' };

const UI = {
  open: { inv: false, craft: false, map: false, help: false, esc: false, invite: false },
  invDirty: true, craftDirty: true, hotDirty: true, rosterDirty: true, hudT: 0, mmT: 0, craftTab: '', logs: [],
  mapCv: null, mapImg: null, mapT: 0, bigMap: { s: 3, ox: 0, oy: 0, drag: null, init: false }, look: 0,

  esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

  // ================================================================ menú
  async initMenu() {
    // apariencias
    UI.look = parseInt(lsGet('ur_look', '0'), 10) || 0;
    const looks = $('looks');
    for (let i = 0; i < 8; i++) {
      const b = h('div', 'look' + (i === UI.look ? ' sel' : ''));
      b.innerHTML = `<i style="background:${SHIRTS[i]};--skin:${SKINS[i % 4]}"></i>`;
      b.onclick = () => { UI.look = i; lsSet('ur_look', i); for (const c of looks.children) c.classList.remove('sel'); b.classList.add('sel'); };
      looks.appendChild(b);
    }
    $('in-name').value = lsGet('ur_name', '');
    $('in-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-play').click(); });
    $('in-host').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); });
    $('in-host').value = lsGet('ur_lasthost', '');
    $('btn-play').onclick = () => {
      const name = $('in-name').value.trim();
      if (!name) { $('in-name').focus(); menuStatus('Escribe un nombre para tu superviviente.', true); return; }
      lsSet('ur_name', name);
      AU.init(); AU.setVol(parseInt(lsGet('ur_vol', '70'), 10) / 100);
      $('btn-play').disabled = true;
      menuStatus('Entrando…');
      connect(name, UI.look);
    };
    $('btn-join').onclick = () => UI.joinOther();
    $('btn-upnp').onclick = async () => {
      $('upnp-out').textContent = 'Hablando con el router… (puede tardar unos segundos)';
      try {
        const r = await (await fetch('/upnp')).json();
        $('upnp-out').innerHTML = UI.esc(r.msg);
        if (r.ok && r.ip) $('upnp-out').innerHTML += `<div class="addr">http://${UI.esc(r.ip)}:${r.port}</div>`;
      } catch (e) { $('upnp-out').textContent = 'Error al contactar con el servidor local.'; }
    };
    $('btn-pubip').onclick = async () => {
      $('pubip').textContent = '…';
      try {
        const r = await (await fetch('https://api.ipify.org?format=json')).json();
        $('pubip').textContent = `http://${r.ip}:${S.info ? S.info.port : 27015}`;
      } catch (e) { $('pubip').textContent = 'No se pudo obtener (busca «cuál es mi IP» en Google).'; }
    };
    $('btn-newworld').onclick = () => {
      if (!confirm('¿Seguro? Se borrará la partida actual (mundo, personajes y objetos) y se creará un mundo nuevo.')) return;
      UI.newWorld();
    };
    let info;
    try {
      info = await (await fetch('/info', { cache: 'no-store' })).json();
    } catch (e) {
      menuStatus('No se puede contactar con el servidor del juego. ¿Sigue abierto el programa «Último Refugio»?', true);
      $('btn-play').disabled = true;
      return;
    }
    S.info = info;
    const players = (info.players || []).join(', ');
    if (info.host) {
      $('play-title').textContent = info.started ? 'Tu partida' : 'Nueva partida';
      $('card-invite').hidden = false;
      $('host-tools').hidden = !info.started;
      menuStatus(info.over ? 'La partida anterior terminó: todos murieron. Empieza un mundo nuevo.' :
        info.started ? `Partida en curso · Día ${info.day} · Supervivientes: ${players}` : 'Mundo nuevo generado y listo para jugar.');
      $('play-note').innerHTML = 'Usa <b>el mismo nombre</b> para continuar con tu personaje.';
      UI.fillAddrs($('lan-list'), info);
      document.querySelectorAll('.port').forEach((e) => { e.textContent = info.port; });
    } else {
      $('play-title').textContent = 'Unirse a la partida';
      $('card-join').hidden = true;
      menuStatus(info.started ? `Conectado a la partida de tu compañero · Día ${info.day} · Supervivientes: ${players}` : 'Conectado a la partida de tu compañero.');
      $('play-note').innerHTML = 'Si ya jugaste en esta partida, usa <b>el mismo nombre</b> para recuperar tu personaje.';
    }
    if (info.over) $('host-tools').hidden = false;
    setTimeout(() => $('in-name').focus(), 50);
  },
  fillAddrs(box, info) {
    box.innerHTML = '';
    const ips = info.ips || [];
    if (!ips.length) box.innerHTML = '<div class="small muted">No se detectó ninguna red local.</div>';
    for (const ip of ips) {
      const url = `http://${ip}:${info.port}`;
      const row = h('div', 'addr', `<span>${url}</span>`);
      const b = h('button', 'btn tiny', 'Copiar');
      b.onclick = () => { UI.copy(url); b.textContent = '¡Copiado!'; setTimeout(() => { b.textContent = 'Copiar'; }, 1500); };
      row.appendChild(b); box.appendChild(row);
    }
  },
  copy(t) {
    try { navigator.clipboard.writeText(t); return; } catch (e) { }
    const ta = h('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove();
  },
  async joinOther() {
    let v = $('in-host').value.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (!v) { $('in-host').focus(); return; }
    if (!/:\d+$/.test(v)) v += ':27015';
    lsSet('ur_lasthost', $('in-host').value.trim());
    const out = $('join-out');
    out.textContent = 'Buscando la partida en ' + v + '…';
    let ok = false;
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 6000);
      const r = await (await fetch(`http://${v}/info`, { signal: ctl.signal, cache: 'no-store' })).json();
      ok = r && r.game === 'ultimo-refugio';
    } catch (e) { ok = false; }
    if (!ok) {
      out.innerHTML = `No se encontró la partida en <span class="mono">${UI.esc(v)}</span>. Comprueba la IP, que tu compañero tenga el juego abierto y que su firewall lo permita (mira LEEME.txt). <a href="http://${UI.esc(v)}/" style="color:var(--accent-2)">Intentar abrir igualmente</a>`;
      return;
    }
    out.textContent = '¡Encontrada! Entrando…';
    try { await fetch('/leave'); } catch (e) { }
    location.href = `http://${v}/`;
  },
  newWorld() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'newworld' }));
    ws.onmessage = (ev) => { try { if (JSON.parse(ev.data).t === 'reset') location.reload(); } catch (e) { } };
    menuStatus('Generando un mundo nuevo…');
  },

  onJoined() {
    UI.ready = true;
    $('menu').hidden = true;
    $('hud').hidden = false;
    $('opt-hint').checked = lsGet('ur_hint', '1') === '1';
    $('keyhint').hidden = !$('opt-hint').checked;
    $('vol').value = lsGet('ur_vol', '70');
    if (!S.info || !S.info.host) { $('esc-quit').textContent = 'Salir de la partida'; $('esc-note').textContent = 'La partida sigue en el PC del anfitrión.'; }
    else $('esc-note').textContent = 'Cierra el juego en ambos PCs. La partida queda guardada en este PC.';
    UI.buildBars();
    UI.setupPanels();
    UI.initMap();
    UI.invDirty = UI.craftDirty = UI.hotDirty = UI.rosterDirty = true;
    if (lsGet('ur_seenhelp', '0') !== '1') { lsSet('ur_seenhelp', '1'); UI.toggle('help', true); }
  },

  // ================================================================ paneles
  setupPanels() {
    document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => UI.toggle(b.dataset.close, false); });
    $('btn-takeall').onclick = () => send({ t: 'takeall' });
    $('vol').oninput = () => { AU.setVol($('vol').value / 100); lsSet('ur_vol', $('vol').value); };
    $('opt-hint').onchange = () => { $('keyhint').hidden = !$('opt-hint').checked; lsSet('ur_hint', $('opt-hint').checked ? '1' : '0'); };
    $('esc').querySelectorAll('[data-act]').forEach((b) => {
      b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'resume') UI.toggle('esc', false);
        if (a === 'help') { UI.toggle('esc', false); UI.toggle('help', true); }
        if (a === 'invite') { UI.toggle('esc', false); UI.showInvite(); }
        if (a === 'quit') UI.quit();
      };
    });
    $('btn-again').onclick = () => send({ t: 'newworld' });
    $('weapon').onclick = () => { if (S.eq.w) send({ t: 'uneq', s: 'w' }); };
    $('weapon').onmouseenter = (e) => { if (S.eq.w) UI.tip(S.eq.w, e); };
    $('weapon').onmouseleave = () => UI.tip(null);
    // evita que los clics en la interfaz lleguen al juego
    for (const id of ['inv-wrap', 'craft', 'help', 'esc', 'invite', 'mapview', 'chat', 'over', 'lost']) {
      $(id).addEventListener('mousedown', (e) => e.stopPropagation());
    }
    document.addEventListener('mousedown', (e) => { if (!$('ctx').contains(e.target)) UI.hideCtx(); });
    $('chat').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const v = $('chat').value.trim();
        if (v) send({ t: 'chat', s: v });
        $('chat').value = ''; UI.closeChat();
        e.preventDefault();
      }
      e.stopPropagation();
    });
  },
  toggle(name, force) {
    const want = force === undefined ? !UI.open[name] : force;
    UI.open[name] = want;
    const elId = name === 'inv' ? 'inv-wrap' : (name === 'map' ? 'mapview' : name);
    $(elId).hidden = !want;
    if (name === 'inv') {
      if (!want && S.cont) { send({ t: 'close' }); S.cont = null; }
      if (force === undefined || !want) UI.invAuto = false;   // el jugador lo abrió o cerró a mano
      UI.invDirty = true;
    }
    if (name === 'craft' && want) { UI.craftDirty = true; }
    if (name === 'map' && want) UI.centerBigMap();
    UI.tip(null); UI.hideCtx();
    AU.play('ui', 0.5);
  },
  // cierra el contenedor abierto; si el inventario se abrió solo con él, también lo cierra
  closeCont(notify) {
    if (notify) send({ t: 'close' });
    S.cont = null;
    $('cont').hidden = true;
    UI.invDirty = true;
    if (UI.invAuto && UI.open.inv) UI.toggle('inv', false);
    UI.invAuto = false;
    UI.tip(null); UI.hideCtx();
  },
  escape() {
    if (!$('ctx').hidden) return UI.hideCtx();
    if (S.build) { S.build = null; return; }
    for (const n of ['map', 'help', 'invite', 'craft', 'inv']) if (UI.open[n]) return UI.toggle(n, false);
    UI.toggle('esc');
  },
  openChat() { $('chat').hidden = false; $('log').style.bottom = '52px'; $('chat').focus(); },
  closeChat() { $('chat').hidden = true; $('log').style.bottom = ''; $('chat').blur(); },
  quit() {
    S.leaving = true;
    saveExplored();
    if (S.info && S.info.host) {
      send({ t: 'quit' });
      showLost('Partida guardada. El servidor se ha cerrado: ya puedes cerrar esta ventana.');
      $('lost').querySelector('.big-t').textContent = '¡Hasta pronto!';
    } else {
      try { S.ws.close(); } catch (e) { }
      location.reload();
    }
  },
  async showInvite() {
    const body = $('invite-body');
    UI.toggle('invite', true);
    if (!S.info || !S.info.host) {
      body.innerHTML = '<p>Estás en la partida de tu compañero. Para que entre un tercero, debe usar la misma dirección que usaste tú:</p>' +
        `<div class="addr">${UI.esc(location.origin)}</div>`;
      return;
    }
    let info = S.info;
    try { info = await (await fetch('/info')).json(); } catch (e) { }
    body.innerHTML = '<p>Tu compañero abre en su navegador (o en «Unirse a otra partida» de su ejecutable):</p><div class="lbl">Misma red WiFi / LAN</div><div id="inv-lan" class="addr-list"></div>' +
      `<div class="lbl">Por internet</div><p>Usa la IP de Tailscale/Radmin VPN, o abre el puerto TCP <b>${info.port}</b> en tu router (desde el menú principal hay un botón para intentarlo automáticamente). Instrucciones completas en <b>LEEME.txt</b>.</p>`;
    UI.fillAddrs($('inv-lan'), info);
  },
  showOver(m) {
    $('death').hidden = true;
    let rows = (m.players || []).map((p) => `<tr><td>${UI.esc(p.name)}</td><td>${p.days} días</td><td>${p.kills} zombis</td><td>${UI.esc(p.cause || '')}</td></tr>`).join('');
    $('over-body').innerHTML = `<p>Habéis caído en el día <b>${m.day}</b>, tras <b>${Math.round(m.hours)}</b> horas de apocalipsis y <b>${m.kills}</b> zombis abatidos entre todos.</p>` +
      `<table><tr><th>Superviviente</th><th>Sobrevivió</th><th>Bajas</th><th>Causa</th></tr>${rows}</table>`;
    $('over').hidden = false;
  },
  toast(s, ms = 1500) {
    const t = $('toast'); t.textContent = s; t.hidden = false;
    clearTimeout(UI._toastT); UI._toastT = setTimeout(() => { t.hidden = true; }, ms);
  },
  addLog(kind, html) {
    const box = $('log');
    const e = h('div', 'lmsg ' + kind, html);
    box.appendChild(e);
    while (box.children.length > 9) box.firstChild.remove();
    setTimeout(() => e.classList.add('old'), kind === 'chat' ? 25000 : 14000);
  },

  // ================================================================ objetos
  itemTipHTML(it) {
    const d = S.items[it.id]; if (!d) return UI.esc(it.id);
    let s = `<div class="tn">${UI.esc(d.n)}${it.n > 1 ? ' ×' + it.n : ''}</div>`;
    if (d.d) s += `<div class="td">${UI.esc(d.d)}</div>`;
    const st = [];
    if (d.c === 'weapon') st.push(`Daño ${d.dmg} · Alcance ${d.rg} · ${d.mu > 1 ? 'golpea a ' + d.mu : '1 objetivo'}${d.au ? ' · mantén pulsado' : ''}`);
    if (d.c === 'gun') { st.push(`Daño ${d.dmg}${d.pl > 1 ? '×' + d.pl : ''} · Alcance ${d.rg} · Cargador ${it.l || 0}/${d.mag}${d.au ? ' · automática' : ''}`); st.push(`Munición: ${S.items[d.am] ? S.items[d.am].n : d.am} · ${(d.no || 0) < 10 ? 'Silenciosa' : '¡Muy ruidosa!'}`); }
    if (d.hu) st.push(`Hambre ${d.hu > 0 ? '+' : ''}${d.hu}`);
    if (d.th) st.push(`Sed ${d.th > 0 ? '+' : ''}${d.th}`);
    if (d.en) st.push(`Energía ${d.en > 0 ? '+' : ''}${d.en}`);
    if (d.si) st.push(`Riesgo de enfermar ${Math.round(d.si * 100)}%`);
    if (d.ar) st.push(`Protección ${Math.round(d.ar * 100)}%`);
    if (d.cap) st.push(`Capacidad +${d.cap} kg`);
    if (d.dur && it.d !== undefined) st.push(`${it.id === 'linterna' ? 'Pilas' : 'Estado'} ${Math.round((it.d || 0) / d.dur * 100)}%`);
    if (it.x) {
      const left = (it.x - S.time) / 1440;
      st.push(left < 0 ? '<span style="color:#c9e07a">Podrido (alimenta la mitad y puede enfermarte)</span>' : `Fresco ${left < 1 ? 'menos de un día' : Math.floor(left) + ' días más'}`);
    }
    st.push(`Peso ${(d.w * it.n).toFixed(2)} kg`);
    s += `<div class="ts">${st.join('<br>')}</div>`;
    return s;
  },
  tip(it, e) {
    const t = $('tooltip');
    if (!it) { t.hidden = true; return; }
    t.innerHTML = UI.itemTipHTML(it); t.hidden = false;
    UI.moveTip(e);
  },
  moveTip(e) {
    const t = $('tooltip'); if (t.hidden || !e) return;
    let x = e.clientX + 16, y = e.clientY + 14;
    if (x + 290 > innerWidth) x = e.clientX - 296;
    if (y + t.offsetHeight > innerHeight - 8) y = innerHeight - t.offsetHeight - 8;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  },
  ctx(e, opts) {
    e.preventDefault();
    const c = $('ctx'); c.innerHTML = '';
    for (const [label, fn] of opts) { const d = h('div', '', label); d.onclick = () => { UI.hideCtx(); fn(); }; c.appendChild(d); }
    c.hidden = false;
    c.style.left = Math.min(e.clientX, innerWidth - 170) + 'px'; c.style.top = Math.min(e.clientY, innerHeight - opts.length * 32 - 10) + 'px';
    UI.tip(null);
  },
  hideCtx() { const c = $('ctx'); if (c) c.hidden = true; },
  slotEl(it, onClick, onCtx) {
    const d = S.items[it.id] || { i: 'box:#888', n: it.id, c: 'mat' };
    const s = h('div', 'slot');
    const img = new Image(); img.src = iconURL(d.i); s.appendChild(img);
    if (it.n > 1) s.appendChild(h('span', 'n', it.n));
    if (d.c === 'gun') s.appendChild(h('span', 'n', `${it.l || 0}/${d.mag}`));
    if (d.dur && it.d !== undefined && d.c !== 'gun') {
      const f = Math.max(0, Math.min(1, (it.d || 0) / d.dur));
      s.appendChild(h('div', 'dur', `<i style="width:${f * 100}%;background:${f > 0.5 ? '#6fcf6a' : f > 0.2 ? '#e8b04a' : '#e0533f'}"></i>`));
    }
    if (it.x && S.time > it.x) s.classList.add('rot');
    s.onmouseenter = (e) => UI.tip(it, e);
    s.onmousemove = (e) => UI.moveTip(e);
    s.onmouseleave = () => UI.tip(null);
    s.onclick = (e) => { UI.tip(null); onClick(e); };
    s.oncontextmenu = (e) => { e.preventDefault(); onCtx(e); };
    return s;
  },
  mainAction(d) {
    switch (d.c) {
      case 'food': return 'Comer';
      case 'drink': return 'Beber';
      case 'med': return 'Usar';
      case 'weapon': case 'gun': case 'throw': return 'Equipar';
      case 'wear': return 'Ponerse';
      case 'bag': return 'Equipar mochila';
      case 'book': return 'Leer';
      case 'tool': return d.u === 'battery' ? 'Cambiar pilas de la linterna' : null;
    }
    return null;
  },
  renderInv() {
    UI.invDirty = false;
    const grid = $('inv-grid'); grid.innerHTML = '';
    const list = S.inv.map((it, i) => [it, i]);
    list.sort((a, b) => {
      const da = S.items[a[0].id], db = S.items[b[0].id];
      return ((CAT_ORDER[da?.c] ?? 20) - (CAT_ORDER[db?.c] ?? 20)) || (da?.n || '').localeCompare(db?.n || '');
    });
    for (const [it, i] of list) {
      const d = S.items[it.id] || {};
      const use = () => send({ t: 'use', i, id: it.id });
      const drop = (n) => send({ t: 'drop', i, id: it.id, n });
      const put = (n) => send({ t: 'put', i, id: it.id, n });
      const s = UI.slotEl(it, (e) => {
        if (e.shiftKey) return drop(0);
        if (S.cont) return put(0);
        if (UI.mainAction(d)) use(); else UI.addLog('', `<b>${UI.esc(d.n)}</b>: ${UI.esc(d.d || 'Material para fabricar (tecla B).')}`);
      }, (e) => {
        const o = [];
        const ma = UI.mainAction(d); if (ma) o.push([ma, use]);
        if (S.cont) { o.push(['Guardar en ' + S.cont.name, () => put(0)]); if (it.n > 1) o.push(['Guardar 1', () => put(1)]); }
        o.push(['Soltar', () => drop(0)]); if (it.n > 1) o.push(['Soltar 1', () => drop(1)]);
        UI.ctx(e, o);
      });
      grid.appendChild(s);
    }
    if (!S.inv.length) grid.appendChild(h('div', 'small muted', 'Tu inventario está vacío.'));
    // equipo
    const eq = $('equip'); eq.innerHTML = '';
    for (const [slot, label, it] of [['w', 'Arma', S.eq.w], ['a', 'Protección', S.eq.a], ['b', 'Mochila', S.eq.b]]) {
      const d = it && S.items[it.id];
      const e = h('div', 'eqs');
      if (d) { const img = new Image(); img.src = iconURL(d.i); e.appendChild(img); }
      e.appendChild(h('div', 't', `${label}<b>${d ? UI.esc(d.n) : '—'}</b>`));
      if (it) {
        e.title = 'Clic para quitártelo';
        e.onclick = () => send({ t: 'uneq', s: slot });
        e.onmouseenter = (ev) => UI.tip(it, ev); e.onmousemove = (ev) => UI.moveTip(ev); e.onmouseleave = () => UI.tip(null);
      }
      eq.appendChild(e);
    }
    $('inv-wt').textContent = `${(S.me.wt || 0).toFixed(1)} / ${(S.me.cap || 14).toFixed(0)} kg`;
    $('inv-wt').style.color = (S.me.wt || 0) > (S.me.cap || 14) ? 'var(--red)' : '';
    // contenedor
    const c = S.cont;
    $('cont').hidden = !c;
    if (c) {
      $('cont-name').textContent = c.name;
      $('cont-wt').textContent = c.cap ? `${(c.wt || 0).toFixed(1)} / ${c.cap} kg` : '';
      const cg = $('cont-grid'); cg.innerHTML = '';
      (c.items || []).forEach((it, i) => {
        cg.appendChild(UI.slotEl(it, () => send({ t: 'take', i, id: it.id, n: 0 }), () => send({ t: 'take', i, id: it.id, n: 1 })));
      });
      if (!(c.items || []).length) cg.appendChild(h('div', 'small muted', 'Vacío.'));
    }
  },

  // ================================================================ fabricación
  haveIng(ing) {
    let n = 0;
    for (const it of S.inv) { const d = S.items[it.id]; if ((ing.i && it.id === ing.i) || (ing.g && d && d.tag === ing.g)) n += it.n; }
    return n;
  },
  haveTool(t) {
    const chk = (it) => { if (!it) return false; const d = S.items[it.id]; return it.id === t || (d && d.tag === t); };
    return chk(S.eq.w) || S.inv.some(chk);
  },
  toolName(t) { return S.items[t] ? S.items[t].n : ({ fuego: 'Encendedor', hacha: 'Hacha', martillo: 'Martillo', sierra: 'Sierra', olla: 'Olla', pala: 'Pala' }[t] || t); },
  toolIcon(t) { const it = S.items[t] || S.itemList.find((x) => x.tag === t); return it ? it.i : 'box:#888'; },
  recipeAvailable(r) {
    if (r.sk && skillLevel(S.me.sk?.[r.sk] || 0) < r.lv) return false;
    for (const t of r.tl || []) if (!UI.haveTool(t)) return false;
    for (const ing of r.in || []) if (UI.haveIng(ing) < ing.n) return false;
    return true;
  },
  renderCraft() {
    UI.craftDirty = false;
    const cats = [...new Set(S.recipes.map((r) => r.c))];
    if (!UI.craftTab) UI.craftTab = cats[0];
    const tabs = $('craft-tabs'); tabs.innerHTML = '';
    for (const c of cats) {
      const n = S.recipes.filter((r) => r.c === c && UI.recipeAvailable(r)).length;
      const t = h('div', 'tab' + (c === UI.craftTab ? ' sel' : ''), `${c}${n ? ` <span class="muted">(${n})</span>` : ''}`);
      t.onclick = () => { UI.craftTab = c; UI.renderCraft(); };
      tabs.appendChild(t);
    }
    const list = $('craft-list'); list.innerHTML = '';
    const rs = S.recipes.filter((r) => r.c === UI.craftTab).map((r) => [r, UI.recipeAvailable(r)]);
    rs.sort((a, b) => (b[1] - a[1]));
    for (const [r, ok] of rs) {
      const card = h('div', 'rc' + (ok ? '' : ' no'));
      const outD = r.out ? S.items[r.out] : null;
      const img = new Image(); img.className = 'ico';
      img.src = iconURL(outD ? outD.i : (r.b ? UI.buildIcon(r) : 'box:#888'));
      card.appendChild(img);
      const body = h('div', 'body');
      body.appendChild(h('div', 'nm', UI.esc(r.n) + (r.on > 1 ? ` <span class="muted">×${r.on}</span>` : '')));
      let desc = r.d || (outD ? outD.d || '' : '');
      if (r.near === 'fire') desc = (desc ? desc + ' ' : '') + 'Junto a una fogata encendida o estufa con luz.';
      if (desc) body.appendChild(h('div', 'd', UI.esc(desc)));
      const ings = h('div', 'ings');
      for (const ing of r.in || []) {
        const have = UI.haveIng(ing);
        const d = ing.i ? S.items[ing.i] : null;
        const label = d ? d.n : (ing.g === 'verdura' ? 'Verdura' : ing.g === 'carne' ? 'Carne o pescado' : ing.g);
        const icon = d ? d.i : (ing.g === 'verdura' ? 'carrot:#e2792a' : 'meat:#b3413f');
        ings.appendChild(h('span', 'ing ' + (have >= ing.n ? 'ok' : 'miss'), `<img src="${iconURL(icon)}">${UI.esc(label)} ${Math.min(have, ing.n)}/${ing.n}`));
      }
      for (const t of r.tl || []) {
        ings.appendChild(h('span', 'ing ' + (UI.haveTool(t) ? 'ok' : 'miss'), `<img src="${iconURL(UI.toolIcon(t))}">🔧 ${UI.esc(UI.toolName(t))}`));
      }
      if (r.sk) {
        const lv = skillLevel(S.me.sk?.[r.sk] || 0);
        ings.appendChild(h('span', 'ing ' + (lv >= r.lv ? 'ok' : 'miss'), `${UI.esc(S.skillNames[r.sk] || r.sk)} nivel ${r.lv}`));
      }
      body.appendChild(ings);
      card.appendChild(body);
      const b = h('button', 'btn small' + (ok ? ' primary' : ''), r.b ? 'Construir' : 'Fabricar');
      b.disabled = !ok;
      b.onclick = () => {
        if (r.b) { S.build = { r, x: 0, y: 0, ok: false }; UI.toggle('craft', false); UI.toast('Clic izquierdo: colocar · Clic derecho o Esc: cancelar', 2500); }
        else send({ t: 'craft', r: r.id });
      };
      card.appendChild(b);
      list.appendChild(card);
    }
  },
  buildIcon(r) {
    const k = S.objs[r.b] ? S.objs[r.b].k : '';
    return ({ fire_off: 'log:#7a5230', chest: 'box:#8a5a2b', wall_log: 'plank:#8a6238', door: 'plank:#8a5a30', collector: 'pot:#3d8fc0', spikes: 'stick:#9a7a4a', soil: 'shovel:#8b6b47', sleepbag: 'sleepbag:#3f8a6a' }[k]) || (r.onx === 'door' ? 'plank:#b08a55' : 'box:#888');
  },

  // ================================================================ HUD
  buildBars() {
    const bars = $('bars'); bars.innerHTML = '';
    UI.barEls = {};
    for (const [k, label, col] of [['hp', 'Salud', '#e0533f'], ['hu', 'Saciedad', '#e2a03a'], ['th', 'Hidratación', '#4fa3e0'], ['en', 'Energía', '#9b7be0'], ['st', 'Resistencia', '#d9cf5a']]) {
      const row = h('div', 'bar', `<span>${label}</span><div class="track"><div class="fill" style="background:${col}"></div></div><span class="v"></span>`);
      bars.appendChild(row);
      UI.barEls[k] = { fill: row.querySelector('.fill'), v: row.querySelector('.v') };
    }
  },
  hotItems() {
    const out = [];
    S.inv.forEach((it, i) => { const d = S.items[it.id]; if (d && (d.c === 'weapon' || d.c === 'gun' || d.c === 'throw')) out.push([it, i]); });
    return out.slice(0, 6);
  },
  hotkey(n) {
    const hs = UI.hotItems();
    if (hs[n]) send({ t: 'use', i: hs[n][1], id: hs[n][0].id });
  },
  renderHot() {
    UI.hotDirty = false;
    const sig = JSON.stringify([S.eq.w, UI.hotItems().map((x) => x[0].id + x[1]), S.eq.w && S.items[S.eq.w.id]?.am ? invCount(S.items[S.eq.w.id].am) : 0]);
    if (sig === UI._hotSig) return;
    UI._hotSig = sig;
    // arma equipada
    const w = S.eq.w, d = w && S.items[w.id];
    const box = $('weapon');
    let sub = 'Sin arma: puñetazos y empujones';
    if (d) {
      if (d.c === 'gun') sub = `${w.l || 0}/${d.mag} · reserva ${invCount(d.am)}`;
      else if (d.c === 'throw') sub = `×${w.n} · clic para lanzar`;
      else if (d.dur) sub = `${d.id === 'motosierra' ? 'Gasolina' : 'Estado'} ${Math.round((w.d || 0) / d.dur * 100)}%`;
    }
    box.innerHTML = `<img src="${iconURL(d ? d.i : 'stone:#e8b98f')}"><div><div class="nm">${UI.esc(d ? d.n : 'Puños')}</div><div class="sub">${UI.esc(sub)}</div></div>`;
    const hb = $('hotbar'); hb.innerHTML = '';
    UI.hotItems().forEach(([it, i], n) => {
      const dd = S.items[it.id];
      const s = h('div', 'hslot', `<span class="k">${n + 1}</span><img src="${iconURL(dd.i)}">`);
      s.onclick = () => send({ t: 'use', i, id: it.id });
      s.onmouseenter = (e) => UI.tip(it, e); s.onmousemove = (e) => UI.moveTip(e); s.onmouseleave = () => UI.tip(null);
      hb.appendChild(s);
    });
  },
  renderRoster() {
    UI.rosterDirty = false;
    const box = $('roster'); box.innerHTML = '';
    const ps = [...S.players.values()].sort((a, b) => a.id - b.id);
    for (const p of ps) {
      const st = !p.alive ? '☠ muerto' : !p.on ? 'desconectado' : `♥ ${Math.max(0, Math.round(p.hp))}`;
      const r = h('div', 'r', `<span class="dot" style="background:${SHIRTS[(p.look || 0) % 8]}"></span><span>${UI.esc(p.name)}${p.id === S.myId ? ' <span class="muted">(tú)</span>' : ''}</span><span class="hp">${st}</span>`);
      if (!p.alive || !p.on) r.style.opacity = 0.55;
      box.appendChild(r);
    }
  },
  chips() {
    const me = S.me, c = [];
    if (me.bl > 0) c.push(['bad blink', me.bl > 0.3 ? 'Sangrado grave' : 'Sangrando']);
    if (me.bit) c.push(['bad', 'Mordido']);
    if (me.fev >= 3) c.push(['bad blink', 'Agonía (virus)']); else if (me.fev === 2) c.push(['bad', 'Fiebre alta']); else if (me.fev === 1) c.push(['bad', 'Fiebre']);
    if (me.inf > 0) c.push(['bad', 'Herida infectada']);
    else if (me.wo > 0) c.push([me.wc ? 'good' : 'warn', me.wc ? 'Herida limpia' : me.wd ? 'Herida sucia' : 'Herida']);
    if (me.sick > 0) c.push(['warn', 'Intoxicado']);
    if (me.hu < 15) c.push(['bad', 'Famélico']); else if (me.hu < 30) c.push(['warn', 'Hambriento']);
    if (me.th < 15) c.push(['bad', 'Deshidratado']); else if (me.th < 30) c.push(['warn', 'Sediento']);
    if (me.fa > 85) c.push(['bad', 'Agotado']); else if (me.fa > 65) c.push(['warn', 'Cansado']);
    if ((me.wt || 0) > (me.cap || 14)) c.push(['warn', 'Sobrecargado']);
    if (S.sneak) c.push(['good', 'Sigilo']);
    if (me.fl) c.push(['good', 'Linterna']);
    return c;
  },
  update(dt, now) {
    if (UI.open.inv && UI.invDirty) UI.renderInv();
    if (UI.open.craft && UI.craftDirty) UI.renderCraft();
    if (UI.hotDirty) UI.renderHot();
    if (UI.rosterDirty) UI.renderRoster();
    UI.updateMapImage(now);
    if (UI.open.map) UI.drawBigMap();
    UI.mmT -= dt;
    if (UI.mmT <= 0) { UI.mmT = 0.12; UI.drawMinimap(); }
    UI.hudT -= dt;
    if (UI.hudT > 0) return;
    UI.hudT = 0.15;
    const me = S.me;
    const vals = { hp: me.hp, hu: me.hu, th: me.th, en: 100 - (me.fa || 0), st: me.st };
    for (const k in vals) {
      const v = Math.max(0, Math.min(100, vals[k] ?? 0));
      UI.barEls[k].fill.style.width = v + '%';
      UI.barEls[k].v.textContent = Math.round(v);
    }
    $('chips').innerHTML = UI.chips().map(([k, t]) => `<span class="chip ${k}">${t}</span>`).join('');
    // reloj
    const tm = S.time, day = Math.floor(tm / 1440) + 1, hh = Math.floor((tm % 1440) / 60), mm = Math.floor(tm % 60);
    const night = hh >= 21 || hh < 6;
    $('clock').innerHTML = `<span>Día ${day}</span><span class="t">${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</span>` +
      `<span class="ic">${night ? '☾ Noche' : '☀ Día'}</span>${S.world.rain ? '<span class="ic">🌧 Lluvia</span>' : ''}` +
      `<span class="ic ${S.world.pw ? '' : 'off'}">${S.world.pw ? '⚡ Luz' : '⚡ Sin luz'}</span><span class="ic ${S.world.wa ? '' : 'off'}">${S.world.wa ? '💧 Agua' : '💧 Sin agua'}</span>` +
      (S.world.ts > 1.5 ? `<span class="ic">⏩ ×${Math.round(S.world.ts)}</span>` : '');
    // aviso de interacción
    let pr = '';
    if (S.build) pr = `<span class="key">Clic</span>${UI.esc(S.build.r.n)}${S.build.ok ? '' : ' <span style="color:var(--red)">(aquí no)</span>'}<span class="sep">|</span><span class="key">Esc</span>Cancelar`;
    else if (S.target) {
      const t = S.target;
      pr = `<b>${UI.esc(t.name)}</b><span class="sep">|</span>`;
      if (t.a) pr += `<span class="key">E</span>${UI.esc(t.a)}`;
      if (t.a2) pr += `${t.a ? '<span class="sep">·</span>' : ''}<span class="key">Q</span>${UI.esc(t.a2)}`;
    }
    $('prompt').innerHTML = pr;
    // barra de acción
    const act = me.act;
    $('actbar').hidden = !act;
    if (act) { $('act-lbl').textContent = (ACT_NAMES[act.k] || act.k) + '…'; $('act-fill').style.width = Math.round(act.p * 100) + '%'; }
    // pantallas especiales
    $('sleep').hidden = !me.sl;
    if (me.sl) $('sleep-note').textContent = S.world.ts > 1.5 ? 'El tiempo pasa rápido mientras todos duermen.' : 'Tu compañero sigue despierto: el tiempo corre a velocidad normal.';
    const dead = me.al === false && !S.over;
    $('death').hidden = !dead;
    if (dead) {
      const mate = [...S.players.values()].find((p) => p.id !== S.myId && p.alive);
      const toDawn = ((6 * 60 - (tm % 1440)) + 1440) % 1440;
      $('death-note').innerHTML = mate ? `<p>${UI.esc(mate.name)} sigue con vida. Si aguanta hasta el amanecer (<b>${Math.floor(toDawn / 60)}h ${Math.floor(toDawn % 60)}m</b>), te unirás como un nuevo superviviente.</p><p class="small muted">Puedes seguir sus pasos mientras tanto.</p>` : '<p>No queda nadie con vida…</p>';
    }
    // inventario abierto: pesos al día
    if (UI.open.inv) { $('inv-wt').textContent = `${(me.wt || 0).toFixed(1)} / ${(me.cap || 14).toFixed(0)} kg`; }
    // HUD de arma (munición/estado cambian)
    UI.renderHot();
  },

  // ================================================================ mapa
  initMap() {
    UI.mapCv = document.createElement('canvas'); UI.mapCv.width = S.W; UI.mapCv.height = S.H;
    const g = UI.mapCv.getContext('2d');
    UI.mapImg = g.createImageData(S.W, S.H);
    UI.mapCols = {};
    for (const k in GROUND_COL) UI.mapCols[k] = hex2rgb(GROUND_COL[k]);
    for (let i = 0; i < S.W * S.H; i++) if (S.explored[i]) UI.mapPix(i);
    g.putImageData(UI.mapImg, 0, 0);
    // mapa grande: arrastrar y zoom
    const bm = $('bigmap'), st = UI.bigMap;
    bm.addEventListener('mousedown', (e) => { st.drag = [e.clientX, e.clientY, st.ox, st.oy]; });
    addEventListener('mousemove', (e) => { if (st.drag) { st.ox = st.drag[2] + e.clientX - st.drag[0]; st.oy = st.drag[3] + e.clientY - st.drag[1]; } });
    addEventListener('mouseup', () => { st.drag = null; });
    bm.addEventListener('wheel', (e) => {
      e.preventDefault();
      const f = e.deltaY > 0 ? 0.85 : 1.18, ns = Math.max(1, Math.min(14, st.s * f)), k = ns / st.s;
      st.ox = e.clientX - (e.clientX - st.ox) * k; st.oy = e.clientY - (e.clientY - st.oy) * k; st.s = ns;
    }, { passive: false });
  },
  mapPix(i) {
    const o = S.obj[i], d = S.objs[o], b = S.bld[i];
    let c;
    if (d.w && !d.k.startsWith('door') && !d.k.startsWith('window')) c = [38, 36, 34];
    else if (d.k.startsWith('door')) c = [160, 112, 58];
    else if (d.k.startsWith('window')) c = [120, 170, 200];
    else if (d.k === 'tree' || d.k === 'pine') c = [30, 62, 28];
    else if (b) { const rc = hex2rgb(ROOF_COL[S.blds[b - 1].r % ROOF_COL.length]); c = o ? [rc[0] * 0.8, rc[1] * 0.8, rc[2] * 0.8] : [rc[0] * 0.55 + 70, rc[1] * 0.55 + 70, rc[2] * 0.55 + 70]; }
    else if (d.k.startsWith('car')) c = [150, 60, 50];
    else if (d.k.startsWith('fence')) c = [110, 110, 105];
    else c = UI.mapCols[S.grounds[S.ground[i]]] || [255, 0, 255];
    const p = i * 4, D = UI.mapImg.data;
    D[p] = c[0]; D[p + 1] = c[1]; D[p + 2] = c[2]; D[p + 3] = 255;
  },
  updateMapImage(now) {
    if (!S.mapDirty.length || now - UI.mapT < 300) return;
    UI.mapT = now;
    for (const i of S.mapDirty) UI.mapPix(i);
    S.mapDirty.length = 0;
    UI.mapCv.getContext('2d').putImageData(UI.mapImg, 0, 0);
  },
  isoMap(g, s, ox, oy) {
    g.save();
    g.setTransform(s, s / 2, -s, s / 2, ox, oy);
    g.imageSmoothingEnabled = false;
    g.drawImage(UI.mapCv, 0, 0);
    g.restore();
  },
  drawMinimap() {
    const cv = $('minimap'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#070806'; g.fillRect(0, 0, W, H);
    const s = 2.6 * dpr, fx = RN.fx, fy = RN.fy;
    const ox = W / 2 - (fx - fy) * s, oy = H / 2 - (fx + fy) * s / 2;
    UI.isoMap(g, s, ox, oy);
    UI.drawMarkers(g, s, ox, oy, dpr, false);
    // borde norte
    g.fillStyle = 'rgba(232,226,207,.5)'; g.font = `${10 * dpr}px system-ui`; g.textAlign = 'center';
  },
  drawMarkers(g, s, ox, oy, dpr, labels) {
    const P = (x, y) => [ox + (x - y) * s, oy + (x + y) * s / 2];
    if (labels) {
      g.font = `600 ${12 * dpr}px system-ui`; g.textAlign = 'center';
      for (const b of S.blds) {
        if (b.t === 'casa') continue;
        const ci = (b.y + (b.h >> 1)) * S.W + b.x + (b.w >> 1);
        let seen = false;
        for (let y = b.y; y < b.y + b.h && !seen; y += 2) for (let x = b.x; x < b.x + b.w; x += 2) if (S.explored[y * S.W + x]) { seen = true; break; }
        if (!seen) continue;
        const [px, py] = P(b.x + b.w / 2, b.y + b.h / 2);
        g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(b.n, px, py); g.fillStyle = '#f0c46a'; g.fillText(b.n, px, py);
        void ci;
      }
    }
    for (const p of S.players.values()) {
      if (!p.alive || p.rx === undefined) continue;
      const [px, py] = P(p.rx, p.ry);
      g.fillStyle = '#000'; g.beginPath(); g.arc(px, py, 5 * dpr, 0, 7); g.fill();
      g.fillStyle = SHIRTS[(p.look || 0) % 8]; g.beginPath(); g.arc(px, py, 3.6 * dpr, 0, 7); g.fill();
      if (p.id === S.myId) { g.strokeStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(px, py, 6.5 * dpr, 0, 7); g.stroke(); }
      if (labels) { g.font = `600 ${12 * dpr}px system-ui`; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.strokeText(p.name, px, py - 10 * dpr); g.fillText(p.name, px, py - 10 * dpr); }
    }
  },
  centerBigMap() {
    const st = UI.bigMap;
    st.s = 4;
    st.ox = innerWidth / 2 - (RN.fx - RN.fy) * st.s;
    st.oy = innerHeight / 2 - (RN.fx + RN.fy) * st.s / 2;
  },
  drawBigMap() {
    const cv = $('bigmap'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#050605'; g.fillRect(0, 0, W, H);
    const st = UI.bigMap;
    UI.isoMap(g, st.s * dpr, st.ox * dpr, st.oy * dpr);
    UI.drawMarkers(g, st.s * dpr, st.ox * dpr, st.oy * dpr, dpr, true);
  },
};

function skillLevel(xp) { let l = 0; (S.skillXP || []).forEach((t, i) => { if (xp >= t) l = i; }); return l; }
