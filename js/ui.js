'use strict';
/* =====================================================================
 * Schaltwerk – Editor, Darstellung, Bedienung
 * ===================================================================== */
(function () {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const setURL = url => { try { history.replaceState(null, '', url); } catch (e) { /* z. B. Vorschau/Sandbox */ } };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } },
  };

  // ---------- Zustand ----------
  const sim = new Sim();
  El.sim = sim;
  const circ = { speed: 0.001 };                // Schaltungs-Einstellungen (werden gespeichert)
  const prefs = Object.assign({ showV: true, showVals: true, dots: true, sym: 'din', dotSpeed: 1, grid: true, hover: true, penColor: '#ff5252', penW: 4 }, store.get('schaltwerk.prefs', {}));
  const view = { s: 1.4, ox: 40, oy: 40 };
  let running = true, tool = 'select', placeEntry = null, lock = false;
  const selection = new Set();
  let showNodes = false, nodeLabelCache = null;
  let hoverEl = null, drag = null, ghost = null, dirty = true, clipboard = null;
  const undoStack = [], redoStack = [];

  const cv = $('#cv'), ctx = cv.getContext('2d');
  let dpr = 1, W = 0, H = 0;

  // ---------- Bauteilpalette ----------
  const PALETTE = [
    ['Grundlagen', [
      ['wire', 'Draht'], ['ground', 'Masse'], ['dcsrc', 'Spannungs­quelle'], ['rail', '+5 V Schiene', { V: 5 }],
      ['acsrc', 'Funktions­generator'], ['isrc', 'Stromquelle'], ['resistor', 'Widerstand'], ['pot', 'Poti'],
      ['capacitor', 'Kondensator'], ['inductor', 'Spule'], ['switch', 'Schalter'], ['spdt', 'Wechsel­schalter'],
      ['pushno', 'Taster'], ['lamp', 'Lampe'], ['motor', 'Motor', { R: 12, In: 1 }], ['voltmeter', 'Voltmeter'],
      ['ammeter', 'Ampere­meter'], ['text', 'Text']]],
    ['Messtechnik', [
      ['multimeter', 'Multimeter V⎓'], ['multimeter', 'Multimeter V~', { mode: 'vac' }], ['multimeter', 'Multimeter A⎓', { mode: 'adc' }],
      ['multimeter', 'Multimeter A~', { mode: 'aac' }], ['multimeter', 'Ohmmeter', { mode: 'ohm' }], ['multimeter', 'Durchgangs­prüfer', { mode: 'cont' }],
      ['voltmeter', 'Voltmeter'], ['ammeter', 'Ampere­meter'], ['wattmeter', 'Wattmeter'], ['freqcounter', 'Frequenz­zähler'], ['probe', 'Oszi-Tastkopf']]],
    ['Halbleiter', [
      ['diode', 'Diode'], ['zener', 'Z-Diode'], ['led', 'LED'], ['led', 'LED grün', { color: '#34c759' }],
      ['npn', 'NPN'], ['pnp', 'PNP'], ['nmos', 'N-MOSFET'], ['pmos', 'P-MOSFET'], ['opamp', 'OPV']]],
    ['Digitaltechnik', [
      ['logicin', 'Logik-Eingang'], ['logicout', 'Logik-Ausgang'], ['clock', 'Taktgeber'], ['and', 'AND'], ['or', 'OR'],
      ['not', 'NOT'], ['nand', 'NAND'], ['nor', 'NOR'], ['xor', 'XOR'], ['dff', 'D-Flipflop'], ['seg7', '7-Segment']]],
    ['Mikrocontroller', [
      ['mcu', 'Basic-MCU (Arduino-C)'], ['rail', '+5 V', { V: 5 }], ['led', 'LED'], ['resistor', '220 Ω', { R: 220 }],
      ['pushno', 'Taster'], ['pot', 'Poti 10 kΩ'], ['relay', 'Relais 5 V', { Un: 5, Rc: 100 }]]],
    ['SPS', [
      ['plc', 'SPS (ST)'], ['rail', '+24 V', { V: 24 }], ['ground', '0 V / M'], ['pushno', 'Taster S'],
      ['pushnc', 'Taster Öffner'], ['switch', 'Schalter'], ['lamp', 'Meldeleuchte 24 V', { Vn: 24, Pn: 2, color: '#34c759' }],
      ['motor', 'Motor 24 V', { R: 24, In: 1 }], ['pot', 'Sollwert-Poti']]],
    ['VPS / Schütztechnik', [
      ['coil', 'Schützspule K'], ['contactno', 'Schließer'], ['contactnc', 'Öffner'],
      ['coil', 'Zeitrelais anzugsv.', { mode: 'ton', T: 3 }], ['coil', 'Zeitrelais abfallv.', { mode: 'tof', T: 3 }],
      ['pushno', 'Taster Schließer'], ['pushnc', 'Taster Öffner'], ['estop', 'Not-Aus'], ['switch', 'Schalter'],
      ['lamp', 'Meldeleuchte H', { Vn: 24, Pn: 2, color: '#34c759' }], ['motor', 'Motor M', { R: 24, In: 1 }],
      ['rail', '+24 V', { V: 24 }], ['ground', '0 V'], ['contactor', 'Schütz kompakt'], ['relay', 'Relais kompakt'],
      ['timerrelay', 'Zeitrelais kompakt']]],
  ];

  function makeEl(type, x, y, x2, y2, p) {
    const C = ELS[type];
    if (C.kind === 'two' || C.kind === 'one') {
      if (x2 === undefined || (x2 === x && y2 === y)) { const d = C.defDir || [64, 0]; x2 = x + d[0]; y2 = y + d[1]; }
      return new C(x, y, x2, y2, p ? JSON.parse(JSON.stringify(p)) : {});
    }
    return new C(x, y, x, y, p ? JSON.parse(JSON.stringify(p)) : {});
  }

  function elBounds(e) {
    const b = e.bbox().slice();
    if (e.kind === 'two' || e.kind === 'one') { b[0] -= 14; b[1] -= 22; b[2] += 14; b[3] += 22; }
    return b;
  }

  function drawIcon(c, entry) {
    const [type, , p] = entry;
    const r = c.getBoundingClientRect ? 1 : 1;
    const w = 152, h = 76;
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const e = makeEl(type, 0, 0, undefined, undefined, Object.assign({}, p, type === 'text' ? { text: 'Abc', size: 18 } : {}));
    const b = elBounds(e);
    const bw = b[2] - b[0], bh = b[3] - b[1];
    const sc = Math.min(w / bw, h / bh, 2.2) * 0.85;
    g.setTransform(sc, 0, 0, sc, w / 2 - (b[0] + bw / 2) * sc, h / 2 - (b[1] + bh / 2) * sc);
    const save = [D.ctx, D.showV, D.showVals, D.sel, D.sym];
    D.ctx = g; D.showV = false; D.showVals = false; D.sel = false; D.sym = prefs.sym;
    try { e.draw(); } catch (err) { }
    [D.ctx, D.showV, D.showVals, D.sel, D.sym] = save;
  }

  function buildPalette(filter = '') {
    const list = $('#palList');
    list.innerHTML = '';
    const f = filter.trim().toLowerCase();
    const open = store.get('schaltwerk.palOpen', null);
    PALETTE.forEach(([cat, items], ci) => {
      const its = items.filter(it => !f || (it[1] + ' ' + ELS[it[0]].title + ' ' + cat).toLowerCase().includes(f));
      if (!its.length) return;
      const det = document.createElement('details');
      det.className = 'pcat';
      det.open = f ? true : (open ? open.includes(ci) : ci < 1 || ci >= 3);
      det.innerHTML = `<summary>${esc(cat)}</summary><div class="pitems"></div>`;
      det.addEventListener('toggle', () => {
        if (f) return;
        const o = $$('.pcat').map((d, i) => d.open ? i : -1).filter(i => i >= 0);
        store.set('schaltwerk.palOpen', o);
      });
      const box = det.querySelector('.pitems');
      for (const it of its) {
        const b = document.createElement('button');
        b.className = 'pitem';
        b.title = ELS[it[0]].title;
        b.innerHTML = `<canvas></canvas><span>${esc(it[1])}</span>`;
        b.addEventListener('click', () => choosePart(it, b));
        box.appendChild(b);
        drawIcon(b.querySelector('canvas'), it);
      }
      list.appendChild(det);
    });
  }

  function choosePart(it, btn) {
    $$('.pitem').forEach(x => x.classList.remove('active'));
    if (btn) btn.classList.add('active');
    if (it[0] === 'wire') { setTool('wire'); }
    else { placeEntry = { type: it[0], p: it[2] || {}, label: it[1] }; setTool('place'); }
    if (window.innerWidth <= 820) $('#palette').classList.remove('open');
  }

  function setTool(t) {
    tool = t;
    if (t !== 'place') { placeEntry = null; ghost = null; $$('.pitem').forEach(x => x.classList.remove('active')); }
    if (t !== 'select') { lock = false; $('#tbLock').classList.remove('active'); }
    $$('#toolbar [data-tool]').forEach(b => b.classList.toggle('active', b.dataset.tool === t || (t === 'eraser' && b.dataset.tool === 'pen')));
    const pen = t === 'pen' || t === 'eraser';
    $('#penbar').classList.toggle('hidden', !pen);
    document.body.classList.toggle('pen-on', pen);
    $('#penbar .pe').classList.toggle('active', t === 'eraser');
    cv.style.cursor = t === 'select' ? 'default' : t === 'eraser' ? 'cell' : 'crosshair';
    markDirty();
  }

  // ---------- Ansicht ----------
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    resizeScope();
    markDirty();
  }
  const toWorld = (sx, sy) => [(sx - view.ox) / view.s, (sy - view.oy) / view.s];
  const snap = v => Math.round(v / GRID) * GRID;
  function zoomAt(sx, sy, f) {
    const ns = Math.max(0.15, Math.min(6, view.s * f));
    const [wx, wy] = toWorld(sx, sy);
    view.s = ns; view.ox = sx - wx * ns; view.oy = sy - wy * ns;
    markDirty();
  }
  function fitView() {
    if (!sim.els.length) { view.s = 1.4; view.ox = 40; view.oy = 40; markDirty(); return; }
    let b = [1e9, 1e9, -1e9, -1e9];
    for (const e of sim.els) { const q = elBounds(e); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }
    const mob = W < 820;
    const padT = 30, padB = mob ? 80 : 70, padL = 20, padR = (mob || $('#info').classList.contains('hidden')) ? 20 : 280;
    const aw = Math.max(50, W - padL - padR), ah = Math.max(50, H - padT - padB);
    const s = Math.max(0.2, Math.min(2.2, Math.min(aw / (b[2] - b[0]), ah / (b[3] - b[1]))));
    view.s = s;
    view.ox = padL + (aw - (b[2] - b[0]) * s) / 2 - b[0] * s;
    view.oy = padT + (ah - (b[3] - b[1]) * s) / 2 - b[1] * s;
    markDirty();
  }
  const markDirty = () => { dirty = true; };

  // ---------- Zeichnen ----------
  let vrange = 5;
  function render() {
    if (sim.needAnalyze) { try { sim.analyze(); } catch (e) { console.error(e); } }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = D.bg; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.ox, dpr * view.oy);
    // Raster
    if (prefs.grid && view.s * GRID > 7) {
      const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(W, H);
      ctx.fillStyle = D.grid;
      const st = view.s * GRID > 14 ? GRID : GRID * 2;
      const r = 1.1 / view.s;
      for (let x = Math.floor(x0 / st) * st; x <= x1; x += st)
        for (let y = Math.floor(y0 / st) * st; y <= y1; y += st) ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    D.ctx = ctx; D.vr = vrange; D.showV = prefs.showV; D.showVals = prefs.showVals; D.sym = prefs.sym;
    for (const e of sim.els) {
      D.sel = selection.has(e);
      try { e.draw(); } catch (err) { console.error(err); }
    }
    D.sel = false;
    // Anschlusspunkte
    if (sim.ptCount) {
      const icKeys = new Set();
      for (const e of sim.els) if ((e.type === 'mcu' || e.type === 'plc') && e._keys) e._keys.forEach(k => icKeys.add(k));
      for (const [k, n] of sim.ptCount) {
        if (n === 2 || (n === 1 && icKeys.has(k))) continue;
        const [x, y] = k.split(',').map(Number);
        if (n === 1) { ctx.fillStyle = D.bg; ctx.strokeStyle = D.postOpen; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); ctx.stroke(); }
        else { ctx.fillStyle = D.post; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 7); ctx.fill(); }
      }
    }
    // Stromfluss
    if (prefs.dots && running) {
      for (const e of sim.els) {
        if (Math.abs(e.cur) < 1e-7) continue;
        if (e.isWire || e.kind === 'two') D.dots(e.x1, e.y1, e.x2, e.y2, e.curPos);
      }
    }
    // Knotennummern (Gauß / Knotenpotentialverfahren)
    if (showNodes) drawNodeLabels();
    // Endpunkt-Griffe der Auswahl
    if (selection.size === 1 && !lock) {
      const e = [...selection][0];
      if (e.kind === 'two' || e.kind === 'one') {
        ctx.fillStyle = D.colSel;
        for (const [x, y] of [[e.x1, e.y1], [e.x2, e.y2]]) { ctx.beginPath(); ctx.arc(x, y, 4.5 / Math.sqrt(view.s), 0, 7); ctx.fill(); }
      }
    }
    // Platzier-Vorschau
    if (drag && drag.k === 'place') {
      const type = tool === 'wire' ? 'wire' : placeEntry.type;
      const C = ELS[type];
      ctx.globalAlpha = 0.65;
      const g = (C.kind === 'two' || C.kind === 'one') ? makeEl(type, drag.x, drag.y, drag.cx, drag.cy, tool === 'wire' ? {} : placeEntry.p)
        : makeEl(type, drag.cx, drag.cy, 0, 0, placeEntry.p);
      D.sel = true; try { g.draw(); } catch (err) { } D.sel = false;
      ctx.globalAlpha = 1;
    } else if (ghost && tool === 'place') {
      ctx.globalAlpha = 0.45; D.sel = true; try { ghost.draw(); } catch (e) { } D.sel = false; ctx.globalAlpha = 1;
    }
    if (drag && drag.k === 'ink' && drag.pts.length) {
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = prefs.penColor; ctx.fillStyle = prefs.penColor; ctx.lineWidth = prefs.penW;
      if (drag.pts.length === 1) { ctx.beginPath(); ctx.arc(drag.pts[0][0], drag.pts[0][1], prefs.penW / 2, 0, 7); ctx.fill(); } else strokeInk(ctx, drag.pts);
      ctx.restore();
    }
    if (drag && drag.k === 'box') {
      ctx.strokeStyle = D.colSel; ctx.lineWidth = 1 / view.s; ctx.setLineDash([4 / view.s, 3 / view.s]);
      ctx.fillStyle = 'rgba(79,195,255,0.08)';
      const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1), w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
      ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
    }
    if (!sim.els.length) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      D.text('Leere Schaltung – wähle links ein Bauteil oder öffne „Beispiele“', W / 2, H / 2 - 10, { size: 15, color: D.empty });
      D.text('Bauteile mit gedrückter Maus/Finger aufziehen · Enden auf gleichen Rasterpunkt = verbunden', W / 2, H / 2 + 14, { size: 12, color: D.empty2 });
    }
    updateStatus();
  }

  function nodeLabels() {
    const key = sim.els.length + ':' + (sim.nNodes || 0) + ':' + sim.stepCount;
    if (nodeLabelCache && nodeLabelCache.n === sim.nNodes && nodeLabelCache.els === sim.els && !sim.needAnalyze && nodeLabelCache.ver === changeVer) return nodeLabelCache.map;
    let sys; try { sys = buildNodal(sim); } catch (e) { return new Map(); }
    const best = new Map();
    for (const e of sim.els) {
      if (!e._keys || !e.nodes) continue;
      e._keys.forEach((k, i) => {
        const n = e.nodes[i]; if (!sys.nidx.has(n)) return;
        const c = sim.ptCount.get(k) || 0, cur = best.get(n);
        if (!cur || c > cur.c) best.set(n, { k, c });
      });
    }
    const map = new Map();
    for (const [n, { k }] of best) map.set(n, { label: sys.nidx.get(n) + 1, pt: k.split(',').map(Number) });
    nodeLabelCache = { n: sim.nNodes, els: sim.els, ver: changeVer, map };
    return map;
  }
  function drawNodeLabels() {
    const r = 8;
    for (const { label, pt } of nodeLabels().values()) {
      const x = pt[0] + 11, y = pt[1] - 11;
      ctx.fillStyle = D.theme === 'light' ? '#7c3aed' : '#b388ff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      D.text(String(label), x, y + 0.5, { size: 10, bold: true, color: '#fff' });
    }
  }
  function updateStatus() {
    const st = $('#status');
    let h = '';
    if (sim.err) h += `<div class="err">⚠ ${esc(sim.err)}</div>`;
    else if (sim.warn) h += `<div class="warn">${esc(sim.warn)}</div>`;
    if (tool === 'place' && placeEntry) h += `<div class="mode">Platzieren: ${esc(placeEntry.label)} – ${ELS[placeEntry.type].kind === 'fixed' || ELS[placeEntry.type].kind === 'text' ? 'antippen' : 'aufziehen oder antippen'} (Esc = Ende)</div>`;
    if (tool === 'wire') h += `<div class="mode">Draht: vom Start- zum Endpunkt ziehen (Esc = Ende)</div>`;
    if (tool === 'pen') h += `<div class="mode">Stift: frei zeichnen · zwei Finger = zoomen (Esc = Ende)</div>`;
    if (tool === 'eraser') h += `<div class="mode">Radierer: über Zeichnungen wischen</div>`;
    if (lock) h += `<div class="mode">Bedienmodus – nur Schalter/Taster bedienen</div>`;
    if (lagging) h += `<div class="warn">Simulation kommt nicht hinterher – Geschwindigkeit reduzieren</div>`;
    if (st._h !== h) { st.innerHTML = h; st._h = h; }
  }

  // ---------- Treffer ----------
  function hitTest(wx, wy) {
    const tol = 9 / view.s;
    let best = null, bd = 1e9;
    for (let i = sim.els.length - 1; i >= 0; i--) {
      const e = sim.els[i];
      const d = e.hitDist(wx, wy);
      const dd = (e.kind === 'fixed' || e.kind === 'text') ? (d === 0 ? tol * 0.8 : 1e9) : d;
      if (dd <= tol && dd < bd) { bd = dd; best = e; }
    }
    return best;
  }

  // ---------- Undo ----------
  function circSettings() { return { dt: sim.dt, speed: circ.speed, integ: sim.integ }; }
  function snapshot() { return JSON.stringify(serialize(sim.els, circSettings())); }
  function pushUndo(snap) {
    undoStack.push(snap || snapshot());
    if (undoStack.length > 150) undoStack.shift();
    redoStack.length = 0;
    changed();
  }
  let saveTimer = null;
  let changeVer = 0;
  function changed() {
    changeVer++;
    for (let i = sim.els.length - 1; i >= 0; i--) { const e = sim.els[i]; if (e.isWire && e.x1 === e.x2 && e.y1 === e.y2 && !(drag && drag.k === 'end' && drag.el === e)) { sim.els.splice(i, 1); selection.delete(e); } }
    sim.needAnalyze = true; markDirty();
    try { syncProbes(); } catch (e) { }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set('schaltwerk.autosave', serialize(sim.els, circSettings())), 600);
  }
  function restore(json) {
    const { els } = deserialize(json);
    const chs = scope.chs.map(c => ({ i: sim.els.indexOf(c.el), q: c.q, ci: c.ci, type: c.el.type }));
    sim.els = els; selection.clear();
    sim.needAnalyze = true;
    scope.chs = [];
    for (const c of chs) { const e = els[c.i]; if (e && e.type === c.type && !e.isProbe) scope.chs.push({ el: e, q: c.q, ci: c.ci, buf: new Float32Array(SC_LEN) }); }
    scopeReset();
    changed(); showInfo();
  }
  function undo() { if (!undoStack.length) return toast('Nichts rückgängig zu machen'); redoStack.push(snapshot()); restore(undoStack.pop()); }
  function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); }

  // ---------- Verbindungshilfen ----------
  // Liegt ein Anschluss mitten auf einem Draht, wird der Draht dort geteilt → echte Verbindung
  function splitWiresAt(pts, exclude) {
    let n = 0;
    for (const [px, py] of pts) {
      for (const w of sim.els.slice()) {
        if (!w.isWire || (exclude && exclude.has(w))) continue;
        if ((w.x1 === px && w.y1 === py) || (w.x2 === px && w.y2 === py)) continue;
        const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
        if (dx * (py - w.y1) - dy * (px - w.x1) !== 0) continue;             // nicht kollinear
        const t = ((px - w.x1) * dx + (py - w.y1) * dy) / (dx * dx + dy * dy);
        if (!(t > 0 && t < 1)) continue;
        const nw = new ELS.wire(px, py, w.x2, w.y2, {});
        w.x2 = px; w.y2 = py;
        sim.els.splice(sim.els.indexOf(w) + 1, 0, nw);
        n++;
      }
    }
    if (n) sim.needAnalyze = true;
    return n;
  }
  function termPts(els) { const out = []; for (const e of els) for (const p of e.getPts()) out.push(p); return out; }
  // Drahtenden, die an den verschobenen Bauteilen hängen (Gummiband)
  function attachedWireEnds(sel) {
    const keys = new Set(termPts(sel).map(p => p[0] + ',' + p[1]));
    const ends = [];
    for (const w of sim.els) {
      if (!w.isWire || sel.has(w)) continue;
      if (keys.has(w.x1 + ',' + w.y1)) ends.push([w, 1]);
      if (keys.has(w.x2 + ',' + w.y2)) ends.push([w, 2]);
    }
    return ends;
  }
  // MCU/SPS/Relais in einer Schaltung mit Analog-Zeitschritt → auf Echtzeit umstellen
  function ensureRealtimeFor(el) {
    if (!['mcu', 'plc', 'coil', 'relay', 'contactor', 'timerrelay'].includes(el.type)) return;
    if (circ.speed >= 0.3 && sim.dt >= 1e-4) return;
    if (sim.els.some(e => e !== el && ['mcu', 'plc', 'coil', 'relay', 'contactor', 'timerrelay'].includes(e.type))) return;
    sim.dt = 1e-3; circ.speed = 1; sim.needAnalyze = true;
    toast('Zeitschritt 1 ms / Echtzeit eingestellt – passend für MCU, SPS und Relais (änderbar unter Simulation → Einstellungen)', 5000);
  }

  // ---------- Bearbeitungsfunktionen ----------
  function addEl(e) {
    const C = e.constructor;
    if (C.namePrefix && e.p.name !== undefined && ['coil', 'mcu', 'plc', 'relay', 'contactor', 'timerrelay', 'pushno', 'pushnc', 'estop', 'motor', 'resistor'].includes(e.type)) {
      const pre = e.type === 'coil' && e.p.mode !== 'std' ? 'KT' : C.namePrefix;
      let n = 0;
      for (const o of sim.els) { const m = String(o.p.name || '').match(new RegExp('^' + pre + '(\\d+)$')); if (m) n = Math.max(n, +m[1]); }
      e.p.name = pre + (n + 1);
    }
    if (e.type === 'probe') { const used = sim.els.filter(o => o.type === 'probe').map(o => +o.p.ch); e.p.ch = [1, 2, 3, 4].find(c => !used.includes(c)) || 1; }
    if ((e.type === 'contactno' || e.type === 'contactnc')) {
      const coils = sim.els.filter(o => o.isCoil);
      if (coils.length) e.p.ref = coils[coils.length - 1].p.name;
    }
    sim.els.push(e);
  }
  function deleteSel() {
    if (!selection.size || lock) return;
    pushUndo();
    sim.els = sim.els.filter(e => !selection.has(e));
    selection.clear(); cleanScope(); changed(); showInfo();
  }
  function rotateSel() {
    if (!selection.size || lock) return;
    pushUndo();
    for (const e of selection) e.rotate();
    changed(); showInfo(true);
  }
  function flipSel() {
    if (!selection.size || lock) return;
    pushUndo();
    for (const e of selection) e.flip();
    changed();
  }
  function copySel(cut) {
    if (!selection.size) return;
    clipboard = JSON.stringify(serialize([...selection], {}));
    if (cut) deleteSel(); else toast(selection.size + ' Bauteil(e) kopiert');
  }
  function paste(at) {
    if (!clipboard || lock) return;
    pushUndo();
    const { els } = deserialize(clipboard);
    selection.clear();
    let dx = 32, dy = 32;
    if (at && els.length) {
      let bx = 1e9, by = 1e9;
      for (const e of els) { const b = e.bbox(); bx = Math.min(bx, b[0]); by = Math.min(by, b[1]); }
      dx = snap(at[0] - bx); dy = snap(at[1] - by);
    }
    const taken = new Set(sim.els.map(e => e.p.name).filter(Boolean)), remap = {};
    for (const e of els) {
      e.move(dx, dy);
      const old = e.p.name;
      if (old && taken.has(old) && e.constructor.namePrefix) { addEl(e); if (e.isCoil) remap[old] = e.p.name; }
      else { if (e.type === 'probe') addEl(e); else sim.els.push(e); }
      if (e.p.name) taken.add(e.p.name);
      selection.add(e);
    }
    for (const e of els) if ((e.type === 'contactno' || e.type === 'contactnc') && remap[e.p.ref]) e.p.ref = remap[e.p.ref];
    clipboard = JSON.stringify(serialize(els, {}));
    changed(); showInfo();
  }
  function selectAll() { selection.clear(); sim.els.forEach(e => selection.add(e)); markDirty(); showInfo(); }

  // ---------- Zeiger / Touch ----------
  const ptrs = new Map();
  let gesture = null, lpTimer = null;
  const evPos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    closeMenu();
    if (window.innerWidth <= 820) $('#palette').classList.remove('open');
    $('#hoverBox').classList.add('hidden');
    try { cv.setPointerCapture(e.pointerId); } catch (er) { }
    const [sx, sy] = evPos(e);
    ptrs.set(e.pointerId, { sx, sy });
    if (ptrs.size === 2) {
      if (drag && drag.k === 'el' && drag.el.constructor.momentary) drag.el.release();
      if (drag && drag.snap && drag.moved) pushUndo(drag.snap);
      clearTimeout(lpTimer); drag = null;
      const [a, b] = [...ptrs.values()];
      gesture = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2, s: view.s, ox: view.ox, oy: view.oy };
      return;
    }
    if (ptrs.size > 2) return;
    const [wx, wy] = toWorld(sx, sy);
    const touch = e.pointerType !== 'mouse';
    if (e.button === 1 || e.button === 2) { drag = { k: 'pan', sx, sy, ox: view.ox, oy: view.oy, touch, right: e.button === 2, tap: true, wx, wy, cx: e.clientX, cy: e.clientY }; return; }
    if (tool === 'pen') { drag = { k: 'ink', pts: [[wx, wy]], sx, sy, touch }; markDirty(); return; }
    if (tool === 'eraser') { drag = { k: 'erase', snap: snapshot(), n: 0, sx, sy, touch }; eraseAt(wx, wy, drag); return; }
    if ((tool === 'place' || tool === 'wire') && !lock) {
      const x = snap(wx), y = snap(wy);
      drag = { k: 'place', x, y, cx: x, cy: y, sx, sy, moved: false, touch };
      markDirty(); return;
    }
    // Endpunkt des ausgewählten Zweipols ziehen
    if (!lock && selection.size === 1) {
      const el = [...selection][0];
      if (el.kind === 'two' || el.kind === 'one') {
        const tol = (touch ? 16 : 9) / view.s;
        let end = 0;
        if (Math.hypot(wx - el.x1, wy - el.y1) < tol) end = 1; else if (Math.hypot(wx - el.x2, wy - el.y2) < tol) end = 2;
        if (end) { drag = { k: 'end', el, end, sx, sy, moved: false, touch, snap: snapshot() }; return; }
      }
    }
    const hit = hitTest(wx, wy);
    if (hit) {
      if (hit.constructor.momentary) { hit.press(); hit._pt = performance.now(); markDirty(); }
      const add = e.shiftKey || e.ctrlKey || e.metaKey;
      if (!selection.has(hit)) { if (!add) selection.clear(); selection.add(hit); }
      else if (add && (e.ctrlKey || e.metaKey) && !e.shiftKey) { drag = { k: 'toggle', el: hit, sx, sy, touch }; showInfo(true); markDirty(); return; }
      drag = { k: 'el', el: hit, sx, sy, wx, wy, moved: false, lx: 0, ly: 0, touch };
      if (touch) {
        clearTimeout(lpTimer);
        lpTimer = setTimeout(() => {
          if (drag && drag.k === 'el' && !drag.moved && drag.el === hit) {
            if (hit.constructor.momentary) hit.release();
            drag = null; openEditor(hit);
          }
        }, 600);
      }
      showInfo(true);
    } else {
      if (touch || lock) drag = { k: 'pan', sx, sy, ox: view.ox, oy: view.oy, tap: true, touch };
      else { if (!(e.shiftKey || e.ctrlKey || e.metaKey)) selection.clear(); drag = { k: 'box', x0: wx, y0: wy, x1: wx, y1: wy, sx, sy }; }
      showInfo(true);
    }
    markDirty();
  });

  cv.addEventListener('pointermove', e => {
    const [sx, sy] = evPos(e);
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { sx, sy });
    if (gesture && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, cx = (a.sx + b.sx) / 2, cy = (a.sy + b.sy) / 2;
      const g = gesture;
      const ns = Math.max(0.15, Math.min(6, g.s * d / g.d));
      const wx = (g.cx - g.ox) / g.s, wy = (g.cy - g.oy) / g.s;
      view.s = ns; view.ox = cx - wx * ns; view.oy = cy - wy * ns;
      markDirty(); return;
    }
    const [wx, wy] = toWorld(sx, sy);
    if (!drag) {
      if (e.pointerType === 'mouse') {
        if (tool === 'place' && placeEntry) {
          const C = ELS[placeEntry.type];
          if (C.kind === 'fixed' || C.kind === 'text') { const x = snap(wx), y = snap(wy); if (!ghost || ghost.x1 !== x || ghost.y1 !== y) { ghost = makeEl(placeEntry.type, x, y, 0, 0, placeEntry.p); markDirty(); } }
        }
        const h = hitTest(wx, wy);
        if (h !== hoverEl) { hoverEl = h; cv.style.cursor = tool !== 'select' ? 'crosshair' : h ? (h.interactive || h.constructor.momentary ? 'pointer' : 'move') : 'default'; refreshHover(true); }
        placeHover(sx, sy);
      }
      return;
    }
    const far = Math.hypot(sx - drag.sx, sy - drag.sy) > (drag.touch ? 9 : 4);
    switch (drag.k) {
      case 'ink': {
        const l = drag.pts[drag.pts.length - 1];
        if (Math.hypot(wx - l[0], wy - l[1]) * view.s > 2) { drag.pts.push([wx, wy]); markDirty(); }
        break;
      }
      case 'erase': eraseAt(wx, wy, drag); break;
      case 'pan':
        if (far) drag.tap = false;
        view.ox = drag.ox + sx - drag.sx; view.oy = drag.oy + sy - drag.sy; markDirty(); break;
      case 'place':
        drag.cx = snap(wx); drag.cy = snap(wy); if (far) drag.moved = true; markDirty(); break;
      case 'end': {
        if (!far && !drag.moved) break;
        drag.moved = true;
        const X = snap(wx), Y = snap(wy), el = drag.el;
        if (drag.end === 1) { el.x1 = X; el.y1 = Y; } else { el.x2 = X; el.y2 = Y; }
        sim.needAnalyze = true; markDirty(); break;
      }
      case 'el': {
        if (!drag.moved && !far) break;
        if (!drag.moved) {
          drag.moved = true; clearTimeout(lpTimer);
          if (drag.el.constructor.momentary) drag.el.release();
          if (lock) { drag = { k: 'pan', sx, sy, ox: view.ox, oy: view.oy, touch: drag.touch }; break; }
          drag.snap = snapshot();
          if (!selection.has(drag.el)) { selection.clear(); selection.add(drag.el); }
          if (e.ctrlKey || e.altKey || e.metaKey) { // Strg+Ziehen = Kopie verschieben
            const { els } = deserialize(serialize([...selection], {}));
            selection.clear();
            for (const c of els) { addEl(c); selection.add(c); }
            drag.copied = true; sim.needAnalyze = true;
          }
          drag.ends = drag.copied ? [] : attachedWireEnds(selection);
        }
        const dx = snap(wx - drag.wx), dy = snap(wy - drag.wy), ddx = dx - drag.lx, ddy = dy - drag.ly;
        if (ddx || ddy) {
          for (const el of selection) el.move(ddx, ddy);
          for (const [w, k] of drag.ends || []) { if (k === 1) { w.x1 += ddx; w.y1 += ddy; } else { w.x2 += ddx; w.y2 += ddy; } }
          drag.lx = dx; drag.ly = dy; sim.needAnalyze = true; markDirty();
        }
        break;
      }
      case 'box': drag.x1 = wx; drag.y1 = wy; markDirty(); break;
    }
  });

  function endPointer(e) {
    ptrs.delete(e.pointerId);
    if (gesture) { if (ptrs.size < 2) gesture = null; drag = null; return; }
    clearTimeout(lpTimer);
    if (!drag) return;
    const d = drag; drag = null;
    switch (d.k) {
      case 'ink': {
        const r = v => Math.round(v * 2) / 2;
        const x0 = r(d.pts[0][0]), y0 = r(d.pts[0][1]);
        const pts = [];
        for (const [x, y] of simplify(d.pts, 0.8 / view.s)) pts.push(r(x - x0), r(y - y0));
        pushUndo();
        sim.els.push(new ELS.ink(x0, y0, x0, y0, { pts, color: prefs.penColor, w: prefs.penW }));
        changed();
        break;
      }
      case 'erase': if (d.n) pushUndo(d.snap); break;
      case 'place': {
        const type = tool === 'wire' ? 'wire' : placeEntry && placeEntry.type;
        if (!type) break;
        const C = ELS[type];
        if (type === 'wire' && d.x === d.cx && d.y === d.cy) break;
        pushUndo();
        let el;
        if (C.kind === 'fixed' || C.kind === 'text') el = makeEl(type, d.cx, d.cy, 0, 0, placeEntry.p);
        else el = makeEl(type, d.x, d.y, d.cx, d.cy, tool === 'wire' ? {} : placeEntry.p);
        addEl(el);
        splitWiresAt(termPts([el]), new Set([el]));
        ensureRealtimeFor(el);
        selection.clear(); selection.add(el);
        if (tool !== 'wire' && !e.shiftKey) setTool('select');
        changed(); showInfo(true);
        if (type === 'text') openEditor(el);
        break;
      }
      case 'end': if (d.moved) { pushUndo(d.snap); splitWiresAt([d.end === 1 ? [d.el.x1, d.el.y1] : [d.el.x2, d.el.y2]], new Set([d.el])); changed(); } break;
      case 'el':
        if (!d.moved) {
          if (d.el.constructor.momentary) {
            // kurze Tipper mindestens 200 ms gedrückt halten, damit die Simulation sie sicher sieht
            const el = d.el, held = performance.now() - (el._pt || 0);
            if (held >= 200) el.release(); else setTimeout(() => { el.release(); markDirty(); }, 200 - held);
          }
          else if (d.el.click) { d.el.click(); sim.matrixDirty = true; changed(); }
        } else if (d.lx || d.ly || d.copied) { pushUndo(d.snap); splitWiresAt(termPts([...selection]), selection); changed(); }
        break;
      case 'box': {
        const x0 = Math.min(d.x0, d.x1), x1 = Math.max(d.x0, d.x1), y0 = Math.min(d.y0, d.y1), y1 = Math.max(d.y0, d.y1);
        if (x1 - x0 > 2 || y1 - y0 > 2) for (const el of sim.els) { const b = el.bbox(); if (b[2] >= x0 && b[0] <= x1 && b[3] >= y0 && b[1] <= y1) selection.add(el); }
        showInfo(true);
        break;
      }
      case 'pan':
        if (d.right && d.tap) openCtx(d);
        else if (d.tap && !d.right) { selection.clear(); showInfo(true); }
        break;
      case 'toggle': selection.delete(d.el); showInfo(true); break;
    }
    markDirty();
  }
  cv.addEventListener('pointerup', endPointer);
  cv.addEventListener('pointercancel', endPointer);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !drag) { ghost = null; hoverEl = null; refreshHover(true); markDirty(); } });
  cv.addEventListener('dblclick', e => {
    const [sx, sy] = evPos(e), [wx, wy] = toWorld(sx, sy);
    const h = hitTest(wx, wy);
    if (h) openEditor(h);
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const [sx, sy] = evPos(e);
    if (e.shiftKey && !e.ctrlKey) {
      const h = hitTest(...toWorld(sx, sy));
      if (h && h.setPos) { h.setPos(h.p.pos + (e.deltaY < 0 ? 0.02 : -0.02)); markDirty(); showInfo(true); return; }
      view.ox -= (e.deltaY || e.deltaX); markDirty(); return;   // Shift+Rad = waagerecht schieben
    }
    if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { view.ox -= e.deltaX; markDirty(); return; } // Touchpad seitlich
    zoomAt(sx, sy, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
  }, { passive: false });

  // ---------- Stift ----------
  function eraseAt(wx, wy, d) {
    const tol = (d.touch ? 14 : 8) / view.s;
    const before = sim.els.length;
    sim.els = sim.els.filter(e => !(e.type === 'ink' && e.hitDist(wx, wy) <= tol));
    if (sim.els.length !== before) { d.n += before - sim.els.length; selection.forEach(e => { if (!sim.els.includes(e)) selection.delete(e); }); markDirty(); }
  }
  // Ramer-Douglas-Peucker
  function simplify(pts, eps) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let md = 0, mi = -1;
      for (let i = a + 1; i < b; i++) { const dd = segDist(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]); if (dd > md) { md = dd; mi = i; } }
      if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((p, i) => keep[i]);
  }
  const PEN_COLORS = ['#ff5252', '#ff9800', '#ffeb3b', '#4caf50', '#29b6f6', '#7c4dff', '#ff4081', '#ffffff', '#9e9e9e'];
  function buildPenbar() {
    const box = $('#penbar .pcols');
    box.innerHTML = PEN_COLORS.map(c => `<button class="pc" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('') +
      `<label class="pc" title="Eigene Farbe" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);position:relative;overflow:hidden"><input type="color" id="penCustom" style="opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer"></label>`;
    const upd = () => {
      $$('#penbar .pc[data-c]').forEach(b => b.classList.toggle('active', b.dataset.c === prefs.penColor));
      $$('#penbar .pw').forEach(b => b.classList.toggle('active', +b.dataset.w === prefs.penW));
    };
    $$('#penbar .pc[data-c]').forEach(b => b.onclick = () => { prefs.penColor = b.dataset.c; store.set('schaltwerk.prefs', prefs); upd(); setTool('pen'); });
    $('#penCustom').value = prefs.penColor;
    $('#penCustom').oninput = e => { prefs.penColor = e.target.value; store.set('schaltwerk.prefs', prefs); upd(); setTool('pen'); };
    $$('#penbar .pw').forEach(b => b.onclick = () => { prefs.penW = +b.dataset.w; store.set('schaltwerk.prefs', prefs); upd(); setTool('pen'); });
    $('#penbar .pe').onclick = () => setTool(tool === 'eraser' ? 'pen' : 'eraser');
    upd();
  }
  function clearInk() {
    if (!sim.els.some(e => e.type === 'ink')) return toast('Keine Zeichnungen vorhanden');
    pushUndo(); sim.els = sim.els.filter(e => e.type !== 'ink'); selection.clear(); changed(); showInfo(true);
  }

  // ---------- Tastatur (Windows-Bedienung) ----------
  let arrowT = 0;
  function nudge(dx, dy) {
    if (!selection.size) { view.ox -= dx * 2.5; view.oy -= dy * 2.5; markDirty(); return; }
    if (lock) return;
    const now = performance.now();
    if (now - arrowT > 800) pushUndo();
    arrowT = now;
    const ends = attachedWireEnds(selection);
    for (const el of selection) el.move(dx, dy);
    for (const [w, k] of ends) { if (k === 1) { w.x1 += dx; w.y1 += dy; } else { w.x2 += dx; w.y2 += dy; } }
    changed();
  }
  function cycleSel(dir) {
    const list = sim.els.filter(e => e.type !== 'ink');
    if (!list.length) return;
    const cur = selection.size === 1 ? list.indexOf([...selection][0]) : -1;
    const n = list[(cur + dir + list.length) % list.length];
    selection.clear(); selection.add(n); showInfo(true); markDirty();
  }
  function zoomKey(f) { zoomAt(W / 2, H / 2, f); }
  function order(front) {
    if (!selection.size) return;
    pushUndo();
    const sel = sim.els.filter(e => selection.has(e)), rest = sim.els.filter(e => !selection.has(e));
    sim.els = front ? rest.concat(sel) : sel.concat(rest);
    changed();
  }
  window.addEventListener('keydown', e => {
    const tg = e.target;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey, sh = e.shiftKey;
    if (e.key === 'Escape' && !$('#dlgWrap').classList.contains('hidden')) { e.preventDefault(); closeDlg(); return; }
    if (tg && tg.id === 'palSearch') {
      if (e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('.pitem'); if (b) b.click(); tg.blur(); }
      if (e.key === 'Escape') { tg.blur(); }
      return;
    }
    if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT')) return;
    if (!$('#dlgWrap').classList.contains('hidden')) { if (e.key === 'Escape') closeDlg(); return; }
    if (openMenuName && e.key === 'Escape') { closeMenu(); return; }
    const pd = () => e.preventDefault();
    // Funktionstasten
    if (e.key === 'F1') { pd(); keysDlg(); return; }
    if (e.key === 'F2') { pd(); if (selection.size === 1) openEditor([...selection][0]); return; }
    if (e.key === 'F5') { pd(); sh ? resetSim() : toggleRun(); return; }
    if (mod) {
      switch (k) {
        case 'z': pd(); sh ? redo() : undo(); return;
        case 'y': pd(); redo(); return;
        case 'c': copySel(false); return;
        case 'x': copySel(true); return;
        case 'v': pd(); paste(); return;
        case 'd': pd(); copySel(false); paste(); return;
        case 'a': pd(); selectAll(); return;
        case 's': pd(); sh ? savePNG() : saveFile(); return;
        case 'o': pd(); $('#fileIn').click(); return;
        case 'l': pd(); sh ? cycleTheme() : shareDlg(); return;
        case 'e': pd(); exportDlg(); return;
        case 'i': pd(); importDlg(); return;
        case 'f': pd(); if (window.innerWidth <= 820) $('#palette').classList.add('open'); $('#palSearch').focus(); $('#palSearch').select(); return;
        case ',': pd(); settingsDlg(); return;
        case '+': case '=': pd(); zoomKey(1.25); return;
        case '-': pd(); zoomKey(0.8); return;
        case '0': pd(); fitView(); return;
        case '1': pd(); view.s = 1; markDirty(); return;
        case ']': pd(); order(true); return;
        case '[': pd(); order(false); return;
      }
      return;
    }
    if (e.altKey && k === 'n') { pd(); newCircuit(); return; }
    switch (e.key) {
      case 'Delete': case 'Backspace': pd(); deleteSel(); return;
      case 'Escape': setTool('select'); selection.clear(); showInfo(true); closeMenu(); return;
      case ' ': pd(); toggleRun(); return;
      case 'Enter': if (selection.size === 1) { pd(); openEditor([...selection][0]); } return;
      case 'Tab': pd(); cycleSel(sh ? -1 : 1); return;
      case 'ArrowLeft': pd(); nudge(-GRID * (sh ? 4 : 1), 0); return;
      case 'ArrowRight': pd(); nudge(GRID * (sh ? 4 : 1), 0); return;
      case 'ArrowUp': pd(); nudge(0, -GRID * (sh ? 4 : 1)); return;
      case 'ArrowDown': pd(); nudge(0, GRID * (sh ? 4 : 1)); return;
      case '+': zoomKey(1.25); return;
      case '-': zoomKey(0.8); return;
    }
    if (k === 'r') { if (sh) { if (selection.size && !lock) { pushUndo(); for (const el of selection) { el.rotate(); el.rotate(); el.rotate(); } changed(); } } else rotateSel(); }
    else if (k === 'f') flipSel();
    else if (k === 'w') setTool('wire');
    else if (k === 'g' && sh) gaussDlg();
    else if (k === 'g') eqDlg();
    else if (k === 'n') { showNodes = !showNodes; nodeLabelCache = null; markDirty(); toast(showNodes ? 'Knotennummern an' : 'Knotennummern aus', 900); }
    else if (k === 'p') setTool('pen');
    else if (k === 'x') setTool('eraser');
    else if (k === 'v' || k === 's') setTool('select');
    else if (k === 'b') { setTool('select'); $('#tbLock').click(); }
    else if (k === 'e' && selection.size === 1) openEditor([...selection][0]);
    else if (k === 'o') { $('#bottom').classList.contains('hidden') ? openBottom() : closeBottom(); }
  });

  // ---------- Kontextmenü (Rechtsklick) ----------
  function openCtx(d) {
    const hit = hitTest(d.wx, d.wy);
    const S = (l, k, fn) => ({ l, k, fn });
    let items;
    if (hit) {
      if (!selection.has(hit)) { selection.clear(); selection.add(hit); }
      showInfo(true); markDirty();
      const one = selection.size === 1;
      const C = hit.constructor;
      items = [];
      if (one && (hit.type === 'mcu' || hit.type === 'plc')) items.push(S('Programm bearbeiten …', 'Enter', () => openCode(hit)));
      if (one && C.props && C.props.length) items.push(S('Eigenschaften …', 'F2', () => openProps(hit)));
      if (one && hit.type === 'plc') items.push(S(hit.p.run ? 'SPS stoppen' : 'SPS starten (RUN)', '', () => { pushUndo(); hit.p.run = !hit.p.run; changed(); showInfo(true); }));
      if (one && hit.click && !C.momentary) items.push(S('Umschalten', 'Klick', () => { hit.click(); sim.matrixDirty = true; changed(); }));
      if (items.length) items.push('-');
      if ([...selection].filter(e => e.type === 'resistor').length >= 2) items.push(S('📐 Ersatzwiderstand berechnen', 'G', eqDlg), '-');
      items.push(S('Ausschneiden', 'Strg+X', () => copySel(true)), S('Kopieren', 'Strg+C', () => copySel(false)), S('Duplizieren', 'Strg+D', () => { copySel(false); paste(); }), S('Löschen', 'Entf', deleteSel), '-');
      if (hit.kind !== 'text') items.push(S('Drehen (90° rechts)', 'R', rotateSel), S('Drehen (90° links)', 'Shift+R', () => { pushUndo(); for (const el of selection) { el.rotate(); el.rotate(); el.rotate(); } changed(); }), S('Spiegeln', 'F', flipSel));
      items.push(S('In den Vordergrund', 'Strg+]', () => order(true)), S('In den Hintergrund', 'Strg+[', () => order(false)));
      if (one && hit.kind !== 'text' && hit.kind !== 'ink' && !hit.isGround && !hit.isWire && hit.type !== 'mcu' && hit.type !== 'plc')
        items.push('-', S('Spannung aufs Oszilloskop', '', () => addScope(hit, 'v')), S('Strom aufs Oszilloskop', '', () => addScope(hit, 'i')));
    } else {
      items = [
        S('Einfügen', 'Strg+V', () => paste([snap(d.wx), snap(d.wy)])), S('Alles auswählen', 'Strg+A', selectAll), '-',
        S('Bauteil suchen …', 'Strg+F', () => { if (window.innerWidth <= 820) $('#palette').classList.add('open'); $('#palSearch').focus(); }),
        S('Draht zeichnen', 'W', () => setTool('wire')), S('Stift', 'P', () => setTool('pen')), '-',
        S('🧮 Gauß-Verfahren …', 'Shift+G', gaussDlg), S('📐 Ersatzwiderstand (Auswahl) …', 'G', eqDlg), '-',
        S('Alles anzeigen', 'Strg+0', fitView), S(running ? 'Simulation anhalten' : 'Simulation starten', 'Leertaste', () => toggleRun()), S('Simulation zurücksetzen', 'Shift+F5', resetSim), '-',
        S(D.theme === 'light' ? 'Dunkles Design' : 'Helles Design', 'Strg+Shift+L', cycleTheme)];
    }
    showMenuItems(items, d.cx, d.cy, true);
  }

  // ---------- Simulation ----------
  let lastTs = 0, stepAcc = 0, lagging = false, infoT = 0, scopeDirty = false;
  function frame(ts) {
    try { frameInner(ts); } catch (e) { console.error(e); }
    requestAnimationFrame(frame);
  }
  function frameInner(ts) {
    const dtR = Math.min(0.1, lastTs ? (ts - lastTs) / 1000 : 0);
    lastTs = ts;
    if (running) {
      if (sim.needAnalyze) { try { sim.analyze(); } catch (e) { console.error(e); } }
      if (!sim.err) {
        sim.speedHint = circ.speed;
        stepAcc += circ.speed * dtR / sim.dt;
        let n = Math.floor(stepAcc); stepAcc -= n;
        if (n > 500000) n = 500000;
        const t0 = performance.now();
        let done = 0;
        for (; done < n; done++) {
          if (!sim.step()) break;
          scopeTick();
          trackStats();
          if ((done & 31) === 31 && performance.now() - t0 > 24) { done++; break; }
        }
        lagging = done < n && !sim.err && n - done > 50;
        if (done < n) stepAcc = 0;
        if (done) {
          sim.computeWireCurrents();
          let mx = 0;
          for (let i = 0; i < sim.nNodes - 1; i++) { const v = Math.abs(sim.x[i]); if (v > mx && isFinite(v)) mx = v; }
          mx = Math.max(1, mx);
          vrange = mx > vrange ? mx : vrange + (mx - vrange) * 0.05;
          scopeDirty = true;
        }
        // ×1 ≈ 100 px/s bei 15 mA; max. 7 px pro Bild (halber Punktabstand), sonst wirken die Punkte rückwärts
        const k = 2.2 * prefs.dotSpeed * dtR;
        for (const e of sim.els) {
          const a = Math.abs(e.cur);
          if (a >= 1e-7) e.curPos = (e.curPos + Math.sign(e.cur) * Math.min(7, Math.log10(1 + a / 1e-6) * 10 * k)) % 1600;
          if (e.animate) e.animate(dtR);
        }
        dirty = true;
      } else if (!dirty) { /* Fehler: nur bei Änderung zeichnen */ }
    }
    if (dirty) { dirty = false; try { render(); } catch (e) { console.error(e); } }
    if (scopeDirty && !$('#bottom').classList.contains('hidden')) { scopeDirty = false; renderScope(); }
    if (ts - infoT > 200) { infoT = ts; refreshInfo(); refreshHover(); }
  }

  function toggleRun(v) {
    running = v === undefined ? !running : v;
    $('#btnRun').textContent = running ? '⏸' : '▶';
    $('#btnRun').classList.toggle('paused', !running);
    lastTs = 0; markDirty();
  }
  function resetSim() { sim.reset(); clearConsole(); scopeReset(); vrange = 5; markDirty(); toast('Simulation zurückgesetzt'); }

  const speedFromSlider = v => Math.pow(10, -6 + 6.5 * v / 100);
  const sliderFromSpeed = s => Math.round((Math.log10(s) + 6) / 6.5 * 100);
  function speedLabel() { return fmtSI(circ.speed, 's') + ' Simulationszeit pro Sekunde' + (Math.abs(circ.speed - 1) < 0.05 ? ' (Echtzeit)' : ''); }

  // ---------- Infofeld ----------
  let infoEl = null;
  function showInfo(force) {
    const el = selection.size === 1 ? [...selection][0] : null;
    const box = $('#info');
    if (selection.size > 1) {
      box.classList.remove('hidden');
      const rs = [...selection].filter(e => e.type === 'resistor');
      const eq = rs.length >= 2 ? `<div id="eqBox" class="fdata">${eqBoxHTML()}</div>` : '';
      box.innerHTML = `<h4>${selection.size} Bauteile ausgewählt</h4>${eq}<div class="btns">${rs.length >= 2 ? '<button data-a="eq">📐 Rechenweg</button>' : ''}<button data-a="rot">⟳ Drehen</button><button data-a="copy">Kopieren</button><button data-a="dup">Duplizieren</button><button data-a="del">🗑 Löschen</button></div>`;
      infoEl = null; bindInfo(null); return;
    }
    if (!el) { box.classList.add('hidden'); infoEl = null; return; }
    if (el === infoEl && !force) return;
    infoEl = el;
    box.classList.remove('hidden');
    const C = el.constructor, sel = selection.has(el);
    let h = `<h4>${esc(C.title)}${el.p.name ? ' – ' + esc(el.p.name) : ''}</h4><div id="infoTab" class="fdata"></div>`;
    if (C.adjust && sel) h += `<input id="infoRange" type="range" min="0" max="1" step="0.005" value="${el.p[C.adjust]}">`;
    if (sel) {
      h += '<div class="btns">';
      if (el.type === 'mcu' || el.type === 'plc') h += '<button data-a="code">✎ Programm</button>';
      if (C.props && C.props.length) h += '<button data-a="edit">⚙ Eigenschaften</button>';
      if (el.type === 'plc') h += `<button data-a="run">${el.p.run ? '■ STOP' : '▶ RUN'}</button>`;
      if (el.click && !C.momentary) h += '<button data-a="click">⇄ Umschalten</button>';
      if (el.kind !== 'text') h += '<button data-a="rot">⟳ Drehen</button>';
      if (el.kind === 'fixed') h += '<button data-a="flip">⇅ Spiegeln</button>';
      if (el.kind !== 'text' && el.kind !== 'ink' && !el.isGround && !el.isWire && el.type !== 'mcu' && el.type !== 'plc') h += '<button data-a="sv">∿ U</button><button data-a="si">∿ I</button>';
      h += '<button data-a="del">🗑</button></div>';
    }
    box.innerHTML = h;
    bindInfo(el);
    refreshInfo();
  }
  function bindInfo(el) {
    const box = $('#info');
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'rot') rotateSel();
      else if (a === 'flip') flipSel();
      else if (a === 'del') deleteSel();
      else if (a === 'copy') copySel(false);
      else if (a === 'dup') { copySel(false); paste(); }
      else if (a === 'edit') openProps(el);
      else if (a === 'eq') eqDlg();
      else if (a === 'code') openCode(el);
      else if (a === 'run') { pushUndo(); el.p.run = !el.p.run; changed(); showInfo(true); }
      else if (a === 'click') { el.click(); sim.matrixDirty = true; changed(); }
      else if (a === 'sv' || a === 'si') addScope(el, a === 'sv' ? 'v' : 'i');
    });
    const r = $('#infoRange');
    if (r && el) {
      let snapTaken = false;
      r.oninput = () => { if (!snapTaken) { pushUndo(); snapTaken = true; } el.setPos ? el.setPos(+r.value) : (el.p[el.constructor.adjust] = +r.value); sim.matrixDirty = true; markDirty(); refreshInfo(); };
    }
  }
  function eqBoxHTML() {
    const rs = [...selection].filter(e => e.type === 'resistor');
    if (rs.length < 2) return '';
    const r = calcEquiv(rs);
    return r.ok ? `<div class="sec">Ersatzwiderstand (${rs.length} Widerstände)</div><div class="eqline">R<sub>ges</sub> = ${exprHTML(r)}</div><div class="eqres">= ${esc(fmtSI(r.Req, 'Ω', 4))}</div>${r.U > 1e-9 ? `<div class="eqsmall">U = ${esc(fmtSI(r.U, 'V'))} → I<sub>ges</sub> = ${esc(fmtSI(r.I, 'A'))}</div>` : ''}`
      : `<div class="sec">Ersatzwiderstand</div><div class="eqsmall">${esc(r.msg)}</div>`;
  }
  function refreshInfo() {
    const eb = $('#eqBox');
    if (eb) { const h = eqBoxHTML(); if (eb._h !== h) { eb.innerHTML = h; eb._h = h; } }
    const tab = $('#infoTab');
    if (!tab || !infoEl) return;
    const h = fullData(infoEl);
    if (tab._h !== h) { tab.innerHTML = h; tab._h = h; }
  }

  // ---------- Datenbox (Hover) & Messwerte ----------
  function fmtProp(p, v) {
    if (p.t === 'bool') return v ? 'ja' : 'nein';
    if (p.t === 'sel') { const o = p.o.find(o => String(o[0]) === String(v)); return esc(o ? String(o[1]).replace(/\s*\(.*\)$/, '') : String(v)); }
    if (p.t === 'range') return Math.round(v * 100) + ' %';
    if (p.t === 'color') return `<span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(v)};vertical-align:-1px"></span> ${esc(v)}`;
    if (p.t === 'text') return esc(v || '—');
    return esc(typeof v === 'number' ? fmtSI(v, p.u || '', 4) : v);
  }
  function rowsHTML(rows) { return '<table>' + rows.map(([a, b, raw]) => `<tr><td>${esc(a)}</td><td>${raw ? b : esc(b)}</td></tr>`).join('') + '</table>'; }
  function fullData(el) {
    const C = el.constructor;
    let h = '';
    // Kennwerte
    const props = (C.props || []).filter(p => p.t !== 'code' && p.k !== 'pts');
    if (props.length) h += '<div class="sec">Kennwerte</div>' + rowsHTML(props.map(p => [p.l.replace(/\s*\(.*\)$/, ''), fmtProp(p, el.p[p.k]), true]));
    if (el.kind === 'ink' || el.kind === 'text') return h;
    // Betriebswerte
    let info = [];
    try { info = el.info(); } catch (e) { }
    if (info.length) h += '<div class="sec">Betriebswerte (aktuell)</div>' + rowsHTML(info);
    if (el.type === 'resistor') h += ohmHTML(el);
    // Messwerte
    const mv = el._mv && el._mv.res, mi = el._mi && el._mi.res, mp = el._mp && el._mp.res;
    if (mv && !el.isGround && !C.ownMeas) {
      const r = [];
      const dyn = x => x.pp > 1e-6 * Math.max(1, Math.abs(x.avg)) * 10;
      if (dyn(mv)) {
        r.push(['U Mittelwert', fmtSI(mv.avg, 'V')], ['U Effektivwert', fmtSI(mv.rms, 'V')], ['U Wechselanteil (eff.)', fmtSI(mv.ac, 'V')],
          ['U min / max', fmtSI(mv.min, 'V') + ' / ' + fmtSI(mv.max, 'V')], ['U Spitze-Spitze', fmtSI(mv.pp, 'V')]);
        if (mv.f) r.push(['Frequenz', fmtSI(mv.f, 'Hz')], ['Periodendauer', fmtSI(1 / mv.f, 's')]);
      } else r.push(['U (konstant)', fmtSI(mv.avg, 'V')]);
      if (mi && !el.isWire) {
        if (dyn(mi)) r.push(['I Mittelwert', fmtSI(mi.avg, 'A')], ['I Effektivwert', fmtSI(mi.rms, 'A')], ['I Spitze-Spitze', fmtSI(mi.pp, 'A')]);
        else r.push(['I (konstant)', fmtSI(mi.avg, 'A')]);
        if (mp && C.kind === 'two') r.push(['P Mittelwert', fmtSI(mp.avg, 'W')]);
        if (mv && mi && C.kind === 'two' && Math.abs(mi.avg) > 1e-9 && !dyn(mv) && !dyn(mi) && !el.isSource) r.push(['R = U / I', fmtSI(Math.abs(mv.avg / mi.avg), 'Ω')]);
      }
      if (!mv.f && dyn(mv) && mv.T) r.push(['Messfenster', fmtSI(mv.T, 's')]);
      h += '<div class="sec">Messwerte (gemittelt)</div>' + rowsHTML(r);
    }
    // Anschlüsse
    const keys = el._keys || [], names = C.termNames;
    if (keys.length && el.nodes && el.nodes.length) {
      const big = keys.length > 6;
      const rows = [];
      keys.forEach((k, i) => {
        if (big && (sim.ptCount && (sim.ptCount.get(k) || 0) < 2)) return;
        const nm = names ? names[i] : (keys.length === 1 ? 'Anschluss' : 'Anschluss ' + (i + 1));
        let v = 0; try { v = el.vn(i); } catch (e) { }
        rows.push([nm, fmtSI(v, 'V')]);
      });
      if (rows.length) h += '<div class="sec">Potentiale gegen Masse</div>' + rowsHTML(rows);
    }
    return h;
  }
  // ---------- Gleichungen: ohmsches Gesetz & Ersatzwiderstand ----------
  const sub = n => esc(n).replace(/^R(.+)$/, 'R<sub>$1</sub>');
  const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
  const om = v => esc(fmtSI(v, 'Ω', 4));
  function ohmHTML(el) {
    const R0 = +el.p.R, U = el.vd(), I = el.cur, n = sub(el.p.name || 'R');
    return '<div class="sec">Formeln (ohmsches Gesetz)</div>' +
      `<div class="eqf">U = ${n} · I = ${om(R0)} · ${esc(fmtSI(I, 'A'))} = <b>${esc(fmtSI(U, 'V'))}</b></div>` +
      `<div class="eqf">I = ${fr('U', n)} = ${fr(esc(fmtSI(U, 'V')), om(R0))} = <b>${esc(fmtSI(I, 'A'))}</b></div>` +
      `<div class="eqf">P = U · I = I² · ${n} = <b>${esc(fmtSI(U * I, 'W'))}</b></div>`;
  }
  function calcEquiv(els) {
    const before = els.map(e => e.p.name);
    const r = equivResistance(sim, els);
    if (els.some((e, i) => e.p.name !== before[i])) { changed(); }
    return r;
  }
  function exprNode(ex, top) {
    if (ex.t === 'R') return sub(ex.name);
    const s = ex.items.map(x => exprNode(x, false)).join(ex.t === 'ser' ? ' + ' : ' ∥ ');
    return top ? s : '(' + s + ')';
  }
  function exprHTML(r) { return r.sp ? exprNode(r.ex, true) : (r.names.map(sub).join(', ') + ' <span class="eqsmall">(Brücke – Knotenanalyse)</span>'); }
  function eqDlg() {
    const rs = [...selection].filter(e => e.type === 'resistor');
    if (rs.length < 1) return toast('Erst Widerstände auswählen (Rahmen ziehen oder Strg+Klick)');
    const r = calcEquiv(rs);
    let h = '<div class="eqdlg">';
    h += `<div class="eqrules"><div><b>Reihenschaltung:</b> R<sub>ges</sub> = R<sub>1</sub> + R<sub>2</sub> + … + R<sub>n</sub></div>
<div><b>Parallelschaltung:</b> ${fr('1', 'R<sub>ges</sub>')} = ${fr('1', 'R<sub>1</sub>')} + ${fr('1', 'R<sub>2</sub>')} + … &nbsp;·&nbsp; zwei Widerstände: R<sub>ges</sub> = ${fr('R<sub>1</sub> · R<sub>2</sub>', 'R<sub>1</sub> + R<sub>2</sub>')}</div></div>`;
    if (!r.ok) { h += `<p class="eqwarn">${esc(r.msg)}</p>`; }
    else {
      h += '<h4>Gegebene Widerstände</h4><div class="eqgiven">' + rs.map(e => `<span>${sub(e.p.name)} = ${om(+e.p.R)}</span>`).join('') + '</div>';
      if (r.steps.length) h += '<h4>Rechenweg</h4>';
      r.steps.forEach((st, i) => {
        const nm = sub(st.name), its = st.items, names = its.map(x => sub(x.name)), vals = its.map(x => om(x.val));
        h += `<div class="eqstep"><div class="eqst">Schritt ${i + 1} – ${st.t === 'ser' ? 'Reihenschaltung' : 'Parallelschaltung'} von ${names.join(st.t === 'ser' ? ', ' : ', ')}</div>`;
        if (st.t === 'ser') h += `<div class="eqf">${nm} = ${names.join(' + ')} = ${vals.join(' + ')} = <b>${om(st.val)}</b></div>`;
        else if (its.length === 2) h += `<div class="eqf">${nm} = ${names.join(' ∥ ')} = ${fr(names.join(' · '), names.join(' + '))} = ${fr(vals.join(' · '), vals.join(' + '))} = <b>${om(st.val)}</b></div>`;
        else h += `<div class="eqf">${fr('1', nm)} = ${names.map(n => fr('1', n)).join(' + ')} = ${vals.map(v => fr('1', v)).join(' + ')} = ${fr('1', om(st.val))}</div><div class="eqf">⇒ ${nm} = <b>${om(st.val)}</b></div>`;
        h += '</div>';
      });
      if (!r.sp) h += `<p class="eqwarn">Die übrigen Widerstände bilden keine reine Reihen- oder Parallelschaltung (z. B. eine Brückenschaltung). Der Ersatzwiderstand wurde deshalb mit der Knotenanalyse (Kirchhoff) berechnet.</p>`;
      h += `<div class="eqtotal"><div>R<sub>ges</sub> = ${exprHTML(r)}</div><div class="big">R<sub>ges</sub> = ${om(r.Req)}</div></div>`;
      if (r.U > 1e-9) h += `<h4>Mit der Spannung aus der Simulation</h4><div class="eqf">U<sub>ges</sub> = ${esc(fmtSI(r.U, 'V'))} (zwischen den Anschlusspunkten)</div><div class="eqf">I<sub>ges</sub> = ${fr('U<sub>ges</sub>', 'R<sub>ges</sub>')} = ${fr(esc(fmtSI(r.U, 'V')), om(r.Req))} = <b>${esc(fmtSI(r.I, 'A'))}</b></div><div class="eqf">P<sub>ges</sub> = U<sub>ges</sub> · I<sub>ges</sub> = <b>${esc(fmtSI(r.U * r.I, 'W'))}</b></div>`;
      if (r.notes.length) h += '<h4>Hinweise</h4><ul>' + r.notes.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>';
    }
    h += '</div>';
    openDlg({ title: 'Ersatzwiderstand – Reihen- und Parallelschaltung', body: h, wide: false, buttons: [{ label: 'Schließen', pri: true }] });
  }

  // ---------- Gauß-Verfahren ----------
  const fmtN = v => { if (!isFinite(v)) return '—'; if (Math.abs(v) < 1e-10) return '0'; let t = (+v.toPrecision(4)).toString(); if (/e/.test(t)) t = v.toExponential(3); return t.replace('.', ','); };
  function matTable(sys, A, b, ord, opts = {}) {
    const n = A.length;
    let h = '<div class="mtwrap"><table class="mt"><thead><tr><th></th>' + sys.vars.map(v => `<th>${esc(v.name)}</th>`).join('') + '<th class="rs">rechte Seite</th></tr></thead><tbody>';
    for (let i = 0; i < n; i++) {
      const cls = (opts.changed && opts.changed.includes(i)) ? ' class="chg"' : (opts.pivotRow === i ? ' class="pvr"' : '');
      h += `<tr${cls}><th title="${esc(sys.rows[ord[i]].name)}">Z${i + 1}</th>`;
      for (let j = 0; j < n; j++) {
        const v = A[i][j], c = [];
        if (Math.abs(v) < 1e-10) c.push('z');
        if (opts.pivot && opts.pivot[0] === i && opts.pivot[1] === j) c.push('pv');
        h += `<td${c.length ? ` class="${c.join(' ')}"` : ''}>${fmtN(v)}</td>`;
      }
      h += `<td class="rs">${fmtN(b[i])}</td></tr>`;
    }
    return h + '</tbody></table></div>';
  }
  function eqText(sys, i) {
    const row = sys.A[i], parts = [];
    row.forEach((a, j) => {
      if (Math.abs(a) < 1e-10) return;
      const sgn = a < 0 ? '−' : '+', av = Math.abs(a);
      parts.push(`${parts.length ? ' ' + sgn + ' ' : (a < 0 ? '−' : '')}${Math.abs(av - 1) < 1e-12 ? '' : fmtN(av) + '·'}${esc(sys.vars[j].name)}`);
    });
    return (parts.join('') || '0') + ' = ' + fmtN(sys.b[i]);
  }
  function gaussDlg() {
    showNodes = true; nodeLabelCache = null; markDirty();
    let sys;
    try { sys = buildNodal(sim); } catch (e) { return toast('Gleichungssystem konnte nicht aufgestellt werden: ' + e.message, 4000); }
    const n = sys.A.length;
    const close = [{ label: showNodes ? 'Knotennummern aus' : 'Knotennummern an', fn: () => { showNodes = !showNodes; markDirty(); } }, { label: 'Schließen', pri: true }];
    if (!n) return openDlg({ title: 'Gauß-Verfahren', body: '<p>Keine Widerstände oder Quellen gefunden.</p>', buttons: close });
    const V = sys.vars.map(v => esc(v.name));
    const rn = (no, pr) => `(${no}${pr <= 3 ? ['', '′', '″', '‴'][pr] : '^' + pr})`;
    let h = '<div class="eqdlg gauss simple">';
    // kurze Hinweise
    const warn = [];
    if (sys.unsupported.length) warn.push('Nicht berücksichtigt: ' + sys.unsupported.map(([t, c]) => c + '× ' + t).join(', '));
    if (sys.omitted.length) warn.push('Weggelassen: ' + [...new Set(sys.omitted)].join(', '));
    h += `<p class="gsub">Unbekannte: ${V.join(', ')} · Leitwerte in mS, Ströme in mA, Spannungen in V · Knotennummern sind auf der Schaltung eingeblendet.</p>`;
    if (warn.length) h += `<p class="eqnotes">${warn.map(esc).join('<br>')}</p>`;
    // 1. Gleichungen
    h += '<h4>1. Gleichungen</h4><div class="eqlist">' + sys.rows.map((r, i) => `<div><span class="gno">(${i + 1})</span><span class="eqf">${eqText(sys, i)}</span></div>`).join('') + '</div>';
    // 2. Gauß-Schema
    const sc = gaussScheme(sys.A, sys.b);
    h += '<h4>2. Gauß-Schema</h4><p class="gsub">Pro Schritt: neue Zeile = Zeile + α<sub>i</sub> · Pivotzeile, mit α<sub>i</sub> = − a<sub>ik</sub> / a<sub>kk</sub></p>';
    h += '<div class="mtwrap"><table class="mt gs"><thead><tr><th>Zeile</th>' + V.map(v => `<th>${v}</th>`).join('') + '<th class="rs">=</th><th class="al">α<sub>i</sub></th></tr></thead>';
    sc.blocks.forEach((bl, bi) => {
      h += `<tbody class="blk"><tr class="bh"><td colspan="${n + 3}">Schritt ${bi + 1} – Spalte ${V[bl.k]} eliminieren${bl.swap ? ` (Zeilen ${bl.swap[1]} und ${bl.swap[0]} getauscht)` : ''}</td></tr>`;
      for (const r of bl.rows) {
        h += `<tr class="${r.piv ? 'pvr' : ''}"><th>${rn(r.no, r.pr)}</th>`;
        for (let j = 0; j < n; j++) {
          const v = r.a[j];
          const cls = j < bl.k ? 'z' : (r.piv && j === bl.k ? 'pv' : '');
          h += `<td class="${cls}">${j < bl.k ? '' : fmtN(v)}</td>`;
        }
        h += `<td class="rs">${fmtN(r.b)}</td><td class="al">${r.piv ? '<span class="pvl">Pivot</span>' : (Math.abs(r.alpha) < 1e-12 ? '0' : fmtN(r.alpha))}</td></tr>`;
      }
      h += '</tbody>';
    });
    h += '</table></div>';
    if (!sc.ok) { h += `<p class="eqwarn">${esc(sc.msg)}</p></div>`; return openDlg({ title: 'Gauß-Verfahren', body: h, wide: true, buttons: close }); }
    // 3. Rückwärts einsetzen
    h += '<h4>3. Rückwärts einsetzen</h4><div class="eqlist">';
    for (const bk of sc.back) {
      const v = sys.vars[bk.i];
      const num = bk.parts.length ? `(${fmtN(bk.b)}${bk.parts.map(p => ` ${p.a < 0 ? '+' : '−'} ${fmtN(Math.abs(p.a))} · ${fmtN(sc.x[p.j])}`).join('')}) / ${fmtN(bk.aii)}` : `${fmtN(bk.b)} / ${fmtN(bk.aii)}`;
      h += `<div><span class="gno">${rn(bk.no, bk.pr)}</span><span class="eqf">${esc(v.name)} = ${num} = <b>${fmtN(bk.x)} ${v.unit}</b></span></div>`;
    }
    h += '</div>';
    // 4. Ergebnis
    h += '<h4>4. Ergebnis</h4><div class="gres">' + sys.vars.map((v, i) => {
      let chk = '';
      if (v.node !== undefined) chk = Math.abs(sim.v(v.node) - sc.x[i]) < 1e-3 * Math.max(1, Math.abs(sc.x[i])) ? '<span class="ok">✓</span>' : `<span class="eqsmall">Sim: ${fmtN(sim.v(v.node))}</span>`;
      return `<div><span>${esc(v.name)}</span><b>${fmtN(sc.x[i])} ${v.unit}</b>${chk}</div>`;
    }).join('') + '</div>';
    const gbr = sys.branches.filter(b => b.type === 'G');
    if (gbr.length) {
      const phi = nd => nd === 0 ? 0 : sc.x[sys.nidx.get(nd)];
      h += '<details class="gmore"><summary>Ströme in den Widerständen</summary><table class="kt res"><tr><th>Bauteil</th><th>U</th><th>I</th></tr>' +
        gbr.map(br => { const U = phi(br.a) - phi(br.b); return `<tr><td>${esc(br.name)}</td><td>${fmtN(U)} V</td><td>${fmtN(U * br.val * 1000)} mA</td></tr>`; }).join('') + '</table></details>';
    }
    h += '</div>';
    openDlg({ title: `Gauß-Verfahren (${n} × ${n})`, body: h, wide: true, buttons: close });
  }

  let hoverT = 0;
  function placeHover(sx, sy) {
    const hb = $('#hoverBox');
    if (hb.classList.contains('hidden')) return;
    const st = $('#stage').getBoundingClientRect();
    const w = hb.offsetWidth, h = hb.offsetHeight;
    let x = sx + 18, y = sy + 18;
    if (x + w > st.width - 8) x = sx - w - 14;
    if (y + h > st.height - 8) y = Math.max(8, st.height - h - 8);
    if (h > st.height - 16) y = 8;
    hb.style.left = Math.max(8, x) + 'px'; hb.style.top = Math.max(8, y) + 'px';
    hb._sx = sx; hb._sy = sy;
  }
  function refreshHover(force) {
    const hb = $('#hoverBox');
    const el = hoverEl;
    if (!el || drag || !prefs.hover || (selection.size === 1 && selection.has(el) && !$('#info').classList.contains('hidden')) || !sim.els.includes(el)) { hb.classList.add('hidden'); return; }
    const C = el.constructor;
    const h = `<h4>${esc(C.title)}${el.p.name ? ' – ' + esc(el.p.name) : ''}${el.type === 'probe' ? ' CH' + el.p.ch : ''}</h4>` + fullData(el) +
      `<div class="hint">${C.props && C.props.length ? 'Doppelklick = bearbeiten · ' : ''}Rechtsklick = Menü</div>`;
    if (hb._h !== h) { hb.innerHTML = h; hb._h = h; }
    const wasHidden = hb.classList.contains('hidden');
    hb.classList.remove('hidden');
    if (wasHidden || force) placeHover(hb._sx || 0, hb._sy || 0);
  }
  function trackStats() {
    const t = sim.t;
    for (const e of sim.els) {
      if (e.noConn || e.isWire || e.isGround) continue;
      if (!e._mv) { e._mv = new Meas(); e._mi = new Meas(); e._mp = new Meas(); }
      let v = 0, i = 0;
      try { v = e.getV(); i = e.getI(); } catch (er) { continue; }
      e._mv.add(t, v); e._mi.add(t, i); e._mp.add(t, v * i);
      if (e._mv.ready(measWindow(sim, e._mv))) { e._mv.finish(); e._mi.finish(); e._mp.finish(); }
    }
  }

  // ---------- Dialoge ----------
  let dlgGuard = null, dlgWarnT = 0;
  function openDlg({ title, body, buttons = [], wide = false, onOpen, guard = null }) {
    dlgGuard = guard;
    const d = $('#dlg');
    d.className = 'dlg' + (wide ? ' wide' : '');
    d.innerHTML = `<header><h3>${esc(title)}</h3><button class="ibtn" data-x>✕</button></header><div class="body">${body}</div>` +
      (buttons.length ? `<footer>${buttons.map((b, i) => `<button class="btn ${b.pri ? 'pri' : ''}" data-b="${i}">${esc(b.label)}</button>`).join('')}</footer>` : '');
    $('#dlgWrap').classList.remove('hidden');
    d.querySelector('[data-x]').onclick = () => closeDlg();
    d.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const r = buttons[+b.dataset.b].fn; if (!r || r() !== false) closeDlg(true); });
    if (onOpen) onOpen(d);
  }
  function closeDlg(force) {
    if (!force && dlgGuard && !dlgGuard()) {
      const now = performance.now();
      if (now - dlgWarnT > 3000) { dlgWarnT = now; toast('Ungespeicherte Änderungen! Nochmal drücken zum Verwerfen – oder „Übernehmen“.', 3000); return; }
    }
    dlgGuard = null; dlgWarnT = 0;
    $('#dlgWrap').classList.add('hidden'); $('#dlg').innerHTML = '';
  }
  $('#dlgWrap').addEventListener('pointerdown', e => { if (e.target.id === 'dlgWrap') closeDlg(); });

  function toast(msg, ms = 2200) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.add('hidden'), ms);
  }

  function openEditor(el) {
    if (el.type === 'mcu' || el.type === 'plc') openCode(el);
    else if (el.constructor.props && el.constructor.props.length) openProps(el);
  }

  function fmtVal(v) {
    if (typeof v !== 'number') return v;
    const s = fmtSI(v, '', 4).trim();
    return s;
  }

  function openProps(el) {
    const C = el.constructor;
    const props = (C.props || []).filter(p => p.t !== 'code');
    let body = '';
    props.forEach((p, i) => {
      const v = el.p[p.k];
      const id = 'pf' + i;
      if (p.t === 'bool') body += `<div class="field check"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}><label for="${id}">${esc(p.l)}</label></div>`;
      else if (p.t === 'sel') body += `<div class="field"><label for="${id}">${esc(p.l)}</label><select id="${id}">${p.o.map(([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(v) ? 'selected' : ''}>${esc(ol)}</option>`).join('')}</select></div>`;
      else if (p.t === 'range') body += `<div class="field"><label for="${id}">${esc(p.l)}: <b id="${id}v">${Math.round(v * 100)} %</b></label><input type="range" id="${id}" min="0" max="1" step="0.005" value="${v}"></div>`;
      else if (p.t === 'color') body += `<div class="field"><label for="${id}">${esc(p.l)}</label><input type="color" id="${id}" value="${esc(v)}"></div>`;
      else if (p.t === 'text') body += `<div class="field"><label for="${id}">${esc(p.l)}</label><input type="text" id="${id}" value="${esc(v)}"></div>`;
      else body += `<div class="field"><label for="${id}">${esc(p.l)}</label><div class="row"><input type="text" id="${id}" inputmode="decimal" value="${esc(fmtVal(v))}"><span class="unit">${esc(p.u || '')}</span></div></div>`;
    });
    if (!props.length) body = '<p>Keine Eigenschaften.</p>';
    if (props.some(p => !p.t)) body += `<p class="ref" style="margin-top:4px">Zahlen mit SI-Vorsätzen: <code>4.7k</code>, <code>4k7</code>, <code>100n</code>, <code>2.2u</code>, <code>1M</code>, <code>10m</code></p>`;
    const apply = () => {
      const snap = snapshot();
      const np = {};
      for (let i = 0; i < props.length; i++) {
        const p = props[i], inp = document.getElementById('pf' + i);
        if (p.t === 'bool') np[p.k] = inp.checked;
        else if (p.t === 'sel') { const o = p.o.find(o => String(o[0]) === inp.value); np[p.k] = o ? o[0] : inp.value; }
        else if (p.t === 'range') np[p.k] = +inp.value;
        else if (p.t === 'text' || p.t === 'color') np[p.k] = inp.value;
        else { const v = parseSI(inp.value); if (!isFinite(v)) { toast(`Ungültiger Wert bei „${p.l}“`); inp.focus(); return false; } np[p.k] = v; }
      }
      if (el.type === 'pot') np.pos = Math.max(0, Math.min(1, np.pos));
      Object.assign(el.p, np);
      if (el.isCoil || el.type === 'capacitor' || el.type === 'inductor') el.reset();
      pushUndo(snap);
      sim.matrixDirty = true; changed(); showInfo(true);
    };
    openDlg({
      title: C.title + ' – Eigenschaften', body,
      buttons: [{ label: 'Abbrechen' }, { label: 'Übernehmen', pri: true, fn: apply }],
      onOpen: d => {
        props.forEach((p, i) => { if (p.t === 'range') { const r = document.getElementById('pf' + i); r.oninput = () => { document.getElementById('pf' + i + 'v').textContent = Math.round(r.value * 100) + ' %'; }; } });
        d.querySelectorAll('input[type=text]').forEach(inp => inp.addEventListener('keydown', e => { if (e.key === 'Enter') { if (apply() !== false) closeDlg(); } }));
        const f = d.querySelector('input,select'); if (f && window.innerWidth > 820) f.focus();
      },
    });
  }

  const REF_MCU = `
<details open><summary>Pins</summary>Digital <code>2…13</code>, analog <code>A0</code>, <code>A1</code> (auch digital nutzbar), <code>LED_BUILTIN</code> = 13. Ausgänge: 5 V über 25 Ω, <code>INPUT_PULLUP</code> = 30 kΩ. Der GND-Pin ist der Bezug, der 5V-Pin liefert 5 V.</details>
<details><summary>Funktionen</summary><code>pinMode(pin, OUTPUT|INPUT|INPUT_PULLUP)</code>, <code>digitalWrite(pin, HIGH|LOW)</code>, <code>digitalRead(pin)</code>, <code>analogRead(A0)</code> → 0…1023, <code>analogWrite(pin, 0…255)</code> (PWM als Mittelwert), <code>delay(ms)</code>, <code>delayMicroseconds(us)</code>, <code>millis()</code>, <code>micros()</code>, <code>Serial.begin/print/println</code>, <code>map</code>, <code>constrain</code>, <code>random</code>, <code>abs/min/max/pow/sqrt</code>, <code>bitRead/bitWrite</code>.</details>
<details><summary>Sprache</summary>Arduino-C wird nach JavaScript übersetzt: Typen (<code>int</code>, <code>float</code>, <code>bool</code>, <code>unsigned long</code>, <code>byte</code> …), Arrays <code>int a[] = {1,2};</code>, <code>#define</code>, <code>const</code>, eigene Funktionen, <code>if/for/while/switch</code>. Nicht unterstützt: Zeiger, <code>struct</code>/Klassen, Bibliotheken (<code>#include</code> wird ignoriert). Hinweis: <code>5/2</code> ergibt 2.5 (JavaScript-Arithmetik) – ggf. <code>floor()</code> nutzen.</details>
<details><summary>Zeit</summary>Die MCU läuft in Simulationszeit. Für Echtzeit Zeitschritt z. B. 1 ms und Geschwindigkeit „Echtzeit“ wählen (Simulation → Einstellungen).</details>`;
  const REF_ST = `
<details open><summary>E/A-Adressen</summary>Eingänge <code>%I0.0…%I0.7</code> (24 V, > 15 V = TRUE), Ausgänge <code>%Q0.0…%Q0.7</code> (plusschaltend aus L+), Analog <code>%IW0</code>, <code>%IW1</code> (0…10 V → 0…27648), Merker <code>%M0.0…</code>, <code>%MW0…</code>. Kurzform <code>I0.0</code>/<code>Q0.0</code> geht auch. Die SPS braucht 24 V zwischen L+ und M.</details>
<details><summary>Deklaration</summary><code>VAR  Name AT %I0.0 : BOOL;  Zaehler : INT := 0;  T1 : TON;  END_VAR</code> · Typen: BOOL, INT, DINT, WORD, REAL, TIME, STRING</details>
<details><summary>Anweisungen</summary><code>:=</code>, <code>IF … THEN … ELSIF … ELSE … END_IF;</code>, <code>CASE x OF 1: …; 2,3: …; 4..9: …; ELSE … END_CASE;</code>, <code>FOR i := 1 TO 10 BY 1 DO … END_FOR;</code>, <code>WHILE … DO … END_WHILE;</code>, <code>REPEAT … UNTIL … END_REPEAT;</code>, Kommentare <code>(* … *)</code> und <code>//</code>.</details>
<details><summary>Operatoren &amp; Funktionen</summary><code>NOT AND OR XOR &amp; = &lt;&gt; &lt; &gt; &lt;= &gt;= + - * / MOD **</code> · <code>ABS SQRT MIN MAX LIMIT SEL TRUNC ROUND SIN COS EXP LN</code>, Konvertierungen <code>INT_TO_REAL</code> usw. Zeiten: <code>T#2s</code>, <code>T#1m30s</code>, <code>T#500ms</code>.</details>
<details><summary>Bausteine</summary><code>TON TOF TP</code> (IN, PT → Q, ET), <code>CTU</code> (CU, R, PV → Q, CV), <code>CTD</code> (CD, LD, PV), <code>CTUD</code>, <code>R_TRIG F_TRIG</code> (CLK → Q), <code>SR</code> (S1, R → Q1), <code>RS</code> (S, R1 → Q1). Aufruf: <code>T1(IN := Start, PT := T#5s);</code> danach <code>T1.Q</code>.</details>`;

  function openCode(el) {
    const isPlc = el.type === 'plc';
    const body = `<div class="codewrap"><textarea class="code" id="codeTA" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>
<div id="codeMsg" class="codeerr"></div><div class="ref">${isPlc ? REF_ST : REF_MCU}</div></div>`;
    const check = (applyIt) => {
      const code = $('#codeTA').value, msg = $('#codeMsg');
      if (isPlc) {
        try { compileST(code); } catch (e) { msg.className = 'codeerr'; msg.textContent = '✗ ' + (e.line ? 'Zeile ' + e.line + ': ' : '') + e.message; return false; }
      } else {
        const c = compileArduino(code);
        if (c.error) { msg.className = 'codeerr'; msg.textContent = '✗ ' + c.error; return false; }
      }
      msg.className = 'codeerr codeok'; msg.textContent = applyIt ? '✓ Übernommen und neu gestartet' : '✓ Keine Fehler gefunden';
      if (applyIt) {
        pushUndo(); el.p.code = code; el.reset(); sim.matrixDirty = true; changed(); showInfo(true);
        if (!isPlc) logLine((el.p.name || 'MCU') + ': Programm neu gestartet');
      }
      return true;
    };
    openDlg({
      title: (isPlc ? 'SPS-Programm (Strukturierter Text)' : 'MCU-Programm (Arduino-C)') + ' – ' + (el.p.name || ''),
      body, wide: true,
      guard: () => { const ta = $('#codeTA'); return !ta || ta.value === el.p.code; },
      buttons: [{ label: 'Eigenschaften', fn: () => { if ($('#codeTA').value !== el.p.code) { toast('Erst „Übernehmen“ – sonst gehen die Änderungen verloren'); return false; } setTimeout(() => openProps(el), 0); } }, { label: 'Prüfen', fn: () => { check(false); return false; } }, { label: 'Übernehmen', fn: () => { check(true); return false; } }, { label: 'OK', pri: true, fn: () => check(true) }],
      onOpen: () => {
        const ta = $('#codeTA');
        ta.value = el.p.code;
        ta.addEventListener('keydown', e => {
          if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart, en = ta.selectionEnd; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en); ta.selectionStart = ta.selectionEnd = s + 2; }
          if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); check(true); }
        });
        if (window.innerWidth > 820) ta.focus();
        if (el.err) { $('#codeMsg').textContent = '⚠ ' + el.err; }
      },
    });
  }

  // ---------- Oszilloskop ----------
  const SC_LEN = 2048;
  const scope = { chs: [], idx: 0, count: 0, div: 1, cnt: 0, t: new Float64Array(SC_LEN) };
  const scv = $('#scope'), sctx = scv.getContext('2d');
  [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v === 1 ? 'jeder Schritt' : 'jeder ' + v + '.'; $('#scopeDiv').appendChild(o); });
  $('#scopeDiv').onchange = () => { scope.div = +$('#scopeDiv').value; scopeReset(); };
  function addScope(el, q, ci, quiet) {
    if (scope.chs.find(c => c.el === el && c.q === q)) { if (!quiet) openBottom('scope'); return; }
    if (scope.chs.length >= 4) { const k = scope.chs.findIndex(c => !c.el.isProbe); scope.chs.splice(k >= 0 ? k : 0, 1); }
    const used = scope.chs.map(c => c.ci);
    scope.chs.push({ el, q, ci: ci !== undefined ? ci : [0, 1, 2, 3].find(c => !used.includes(c)), buf: new Float32Array(SC_LEN) });
    scope.chs.sort((a, b) => a.ci - b.ci);
    scopeReset(); openBottom('scope');
  }
  function syncProbes() {
    for (const c of scope.chs) if (c.el.isProbe) c.ci = ((+c.el.p.ch || 1) - 1) & 3;
    for (const e of sim.els) if (e.isProbe && !scope.chs.find(c => c.el === e)) addScope(e, 'v', ((+e.p.ch || 1) - 1) & 3, true);
  }
  function scopeReset() { scope.idx = 0; scope.count = 0; scope.cnt = 0; for (const c of scope.chs) c.buf.fill(0); renderScope(); }
  function cleanScope() { const n = scope.chs.length; scope.chs = scope.chs.filter(c => sim.els.includes(c.el)); if (n !== scope.chs.length) renderScope(); }
  function scopeTick() {
    if (!scope.chs.length) return;
    if (++scope.cnt < scope.div) return;
    scope.cnt = 0;
    const i = scope.idx;
    for (const c of scope.chs) { let v = 0; try { v = c.q === 'v' ? c.el.getV() : c.el.getI(); } catch (e) { } c.buf[i] = v; }
    scope.t[i] = sim.t;
    scope.idx = (i + 1) % SC_LEN; scope.count = Math.min(SC_LEN, scope.count + 1);
  }
  function resizeScope() {
    const r = scv.getBoundingClientRect();
    scv.width = Math.max(10, Math.round(r.width * dpr)); scv.height = Math.max(10, Math.round(r.height * dpr));
    renderScope();
  }
  function renderScope() {
    const w = scv.width / dpr, h = scv.height / dpr;
    if (w < 20) return;
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.fillStyle = D.scBg; sctx.fillRect(0, 0, w, h);
    sctx.strokeStyle = D.scGrid; sctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) { sctx.beginPath(); sctx.moveTo(i * w / 10, 0); sctx.lineTo(i * w / 10, h); sctx.stroke(); }
    for (let i = 1; i < 8; i++) { sctx.beginPath(); sctx.moveTo(0, i * h / 8); sctx.lineTo(w, i * h / 8); sctx.stroke(); }
    sctx.strokeStyle = D.scAxis; sctx.beginPath(); sctx.moveTo(0, h / 2); sctx.lineTo(w, h / 2); sctx.stroke();
    const n = scope.count, start = (scope.idx - n + SC_LEN) % SC_LEN;
    let leg = '';
    if (!scope.chs.length) {
      sctx.fillStyle = D.scText; sctx.font = '13px system-ui'; sctx.textAlign = 'center';
      sctx.fillText('Bauteil auswählen und im Infofeld „∿ U“ oder „∿ I“ antippen', w / 2, h / 2 - 8);
    }
    for (const c of scope.chs) {
      let mn = Infinity, mx = -Infinity;
      for (let k = 0; k < n; k++) { const v = c.buf[(start + k) % SC_LEN]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (!n) { mn = -1; mx = 1; }
      let a = Math.max(Math.abs(mn), Math.abs(mx));
      if (a < 1e-12) a = 1;
      const nice = Math.pow(10, Math.ceil(Math.log10(a)));
      const rng = a <= nice * 0.2 ? nice * 0.2 : a <= nice * 0.5 ? nice * 0.5 : nice;
      sctx.strokeStyle = D.scCols[c.ci]; sctx.lineWidth = 1.6; sctx.beginPath();
      for (let k = 0; k < n; k++) {
        const v = c.buf[(start + k) % SC_LEN];
        const x = k / (SC_LEN - 1) * w, y = h / 2 - v / rng * (h / 2 - 6);
        if (k === 0) sctx.moveTo(x, y); else sctx.lineTo(x, y);
      }
      sctx.stroke();
      const last = n ? c.buf[(scope.idx - 1 + SC_LEN) % SC_LEN] : 0;
      const u = c.q === 'v' ? 'V' : 'A';
      // Messwerte über den sichtbaren Bereich
      let sum = 0, sq = 0, cross = [], armed = false;
      const avg0 = n ? (mx + mn) / 2 : 0, hy = (mx - mn) * 0.1;
      for (let k = 0; k < n; k++) {
        const ii = (start + k) % SC_LEN, v = c.buf[ii]; sum += v; sq += v * v;
        if (mx - mn > 1e-9) { if (v < avg0 - hy) armed = true; else if (armed && v > avg0 + hy) { armed = false; cross.push(scope.t[ii]); } }
      }
      const avg = n ? sum / n : 0, rms = n ? Math.sqrt(sq / n) : 0;
      const f = cross.length >= 2 ? (cross.length - 1) / (cross[cross.length - 1] - cross[0]) : 0;
      const name = c.el.isProbe ? 'CH' + c.el.p.ch : (c.el.p.name || c.el.constructor.title).slice(0, 20);
      leg += `<div class="ch" style="color:${D.scCols[c.ci]}" data-i="${scope.chs.indexOf(c)}" title="${c.el.isProbe ? 'Tastkopf – zum Entfernen den Tastkopf löschen' : 'Antippen zum Entfernen'}">${esc(name)} ${c.q === 'v' ? 'U' : 'I'} = ${esc(fmtSI(last, u))} · ±${esc(fmtSI(rng, u))}/2Div` +
        `<span class="m"> · Vss ${esc(fmtSI(mx - mn, u))} · Ø ${esc(fmtSI(avg, u))} · eff ${esc(fmtSI(rms, u))}${f ? ' · f ' + esc(fmtSI(f, 'Hz')) : ''}</span>${c.el.isProbe ? '' : ' ✕'}</div>`;
    }
    if (n > 1) {
      const span = (scope.t[(scope.idx - 1 + SC_LEN) % SC_LEN] - scope.t[start]) * (SC_LEN - 1) / (n - 1);
      sctx.fillStyle = D.scText; sctx.font = '11px ui-monospace, monospace'; sctx.textAlign = 'right';
      sctx.fillText(fmtSI(span / 10, 's') + '/Div', w - 8, h - 8);
    }
    const lg = $('#scopeLegend');
    if (lg._h !== leg) {
      lg.innerHTML = leg; lg._h = leg;
      lg.querySelectorAll('.ch').forEach(d => d.onclick = () => { const c = scope.chs[+d.dataset.i]; if (c && c.el.isProbe) return toast('Tastkopf löschen, um den Kanal zu entfernen'); scope.chs.splice(+d.dataset.i, 1); renderScope(); });
    }
  }
  $('#scopeClear').onclick = () => { scope.chs = []; renderScope(); };

  function openBottom(tab) {
    document.body.classList.add('botopen');
    $('#bottom').classList.remove('hidden');
    if (tab) { $$('.btab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab)); $$('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + tab)); }
    $('#tbBottom').classList.add('active');
    setTimeout(resize, 30);
  }
  function closeBottom() { document.body.classList.remove('botopen'); $('#bottom').classList.add('hidden'); $('#tbBottom').classList.remove('active'); setTimeout(resize, 30); }
  $$('.btab').forEach(b => b.onclick = () => openBottom(b.dataset.tab));
  $('#bottomClose').onclick = closeBottom;
  $('#tbBottom').onclick = () => $('#bottom').classList.contains('hidden') ? openBottom() : closeBottom();

  // ---------- Konsole ----------
  const consoleLines = [];
  function logLine(t) {
    consoleLines.push(t);
    if (consoleLines.length > 400) consoleLines.splice(0, consoleLines.length - 400);
    const c = $('#console');
    c.textContent = consoleLines.join('\n');
    c.scrollTop = c.scrollHeight;
  }
  function clearConsole() { consoleLines.length = 0; $('#console').textContent = ''; }
  mcuLog = (el, txt) => logLine(`[${el.p.name || 'MCU'} ${sim.t.toFixed(3)} s] ${txt}`);
  plcLog = (el, txt) => logLine(`[${el.p.name || 'SPS'}] ${txt}`);

  // ---------- Menüs ----------
  function menuItems(name) {
    const S = (l, k, fn) => ({ l, k, fn });
    switch (name) {
      case 'file': return [
        S('Neue Schaltung', 'Alt+N', newCircuit), S('Öffnen …', 'Strg+O', () => $('#fileIn').click()), S('Speichern (.json)', 'Strg+S', saveFile), '-',
        S('🔗 Link zum Teilen …', 'Strg+L', shareDlg), S('Als Text exportieren …', 'Strg+E', exportDlg), S('Import (Text / Falstad-Link) …', 'Strg+I', importDlg), '-',
        S('Als Bild speichern (PNG)', 'Strg+Shift+S', savePNG)];
      case 'edit': return [
        S('Rückgängig', 'Strg+Z', undo), S('Wiederholen', 'Strg+Y', redo), '-',
        S('Ausschneiden', 'Strg+X', () => copySel(true)), S('Kopieren', 'Strg+C', () => copySel(false)), S('Einfügen', 'Strg+V', paste),
        S('Duplizieren', 'Strg+D', () => { copySel(false); paste(); }), S('Löschen', 'Entf', deleteSel), '-',
        S('Drehen', 'R / Shift+R', rotateSel), S('Spiegeln / Richtung tauschen', 'F', flipSel), S('Alles auswählen', 'Strg+A', selectAll), '-',
        S('In den Vordergrund', 'Strg+]', () => order(true)), S('In den Hintergrund', 'Strg+[', () => order(false)), '-',
        S('📐 Ersatzwiderstand berechnen (Auswahl)', 'G', eqDlg), '-',
        S('Stift', 'P', () => setTool('pen')), S('Radierer', 'X', () => setTool('eraser')), S('Alle Zeichnungen löschen', '', clearInk)];
      case 'sim': return [
        S(running ? 'Anhalten' : 'Starten', 'Leertaste / F5', () => toggleRun()), S('Zurücksetzen', 'Shift+F5', resetSim), '-',
        S('🧮 Gauß-Verfahren (Gleichungssystem) …', 'Shift+G', gaussDlg), '-',
        S('Einstellungen …', 'Strg+,', settingsDlg)];
      case 'view': return [
        S('Vergrößern', 'Strg++', () => zoomKey(1.25)), S('Verkleinern', 'Strg+−', () => zoomKey(0.8)), S('Alles anzeigen', 'Strg+0', fitView), S('Zoom 100 %', 'Strg+1', () => { view.s = 1; markDirty(); }), '-',
        S((prefs.theme || 'auto') === 'auto' ? '✓ Design automatisch (wie System)' : 'Design automatisch (wie System)', '', () => setTheme('auto')),
        S(prefs.theme === 'dark' ? '✓ Dunkles Design' : 'Dunkles Design', '', () => setTheme('dark')),
        S(prefs.theme === 'light' ? '✓ Helles Design' : 'Helles Design', '', () => setTheme('light')), '-',
        S((showNodes ? '✓ ' : '') + 'Knotennummern anzeigen', 'N', () => { showNodes = !showNodes; nodeLabelCache = null; markDirty(); }),
        S('Oszilloskop / Konsole', 'O', () => $('#bottom').classList.contains('hidden') ? openBottom() : closeBottom()),
        S('Bedienmodus (nur schalten)', 'B', () => $('#tbLock').click())];
      case 'examples': {
        const out = []; let cat = null;
        EXAMPLES.forEach((ex, i) => { if (ex.cat !== cat) { cat = ex.cat; out.push({ h: cat }); } out.push(S(ex.name, '', () => loadExample(i))); });
        return out;
      }
      case 'all': return (window.innerWidth <= 480 ? [{ h: 'Beispiele' }, S('Beispiele öffnen …', '', () => setTimeout(() => openMenu(document.querySelector('[data-menu=examples]')), 0))] : []).concat(
        ['file', 'edit', 'view', 'sim', 'help'].flatMap(n => [{ h: { file: 'Datei', edit: 'Bearbeiten', view: 'Ansicht', sim: 'Simulation', help: 'Hilfe' }[n] }, ...menuItems(n).filter(x => x !== '-')]));
      case 'help': return [S('Tastenkürzel & Maus', 'F1', keysDlg), S('Bedienung', '', () => helpDlg('use')), S('Mikrocontroller-Referenz', '', () => helpDlg('mcu')), S('SPS-Referenz (ST)', '', () => helpDlg('plc')), S('VPS / Schütztechnik', '', () => helpDlg('vps')), '-', S('Über Schaltwerk', '', () => helpDlg('about'))];
    }
    return [];
  }
  let openMenuName = null;
  function openMenu(btn) {
    const name = btn.dataset.menu;
    if (openMenuName === name) return closeMenu();
    closeMenu();
    openMenuName = name;
    btn.classList.add('open');
    const r = btn.getBoundingClientRect();
    showMenuItems(menuItems(name), r.left, r.bottom + 4, false);
  }
  function showMenuItems(items, x, y, ctxMenu) {
    if (ctxMenu) { closeMenu(); openMenuName = '__ctx'; }
    const pop = $('#menuPop');
    pop.className = 'menupop' + (ctxMenu ? ' ctx' : '');
    pop.innerHTML = '';
    for (const it of items) {
      if (it === '-') { pop.appendChild(document.createElement('hr')); continue; }
      if (it.h) { const d = document.createElement('div'); d.className = 'mh'; d.textContent = it.h; pop.appendChild(d); continue; }
      const b = document.createElement('button');
      b.className = 'mi'; b.innerHTML = `<span>${esc(it.l)}</span><span class="k">${esc(it.k)}</span>`;
      b.onclick = () => { closeMenu(); it.fn(); };
      pop.appendChild(b);
    }
    pop.classList.remove('hidden');
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    pop.style.left = Math.max(6, Math.min(x, window.innerWidth - pw - 6)) + 'px';
    pop.style.top = Math.max(6, Math.min(y, window.innerHeight - ph - 6)) + 'px';
  }
  function closeMenu() { openMenuName = null; $('#menuPop').classList.add('hidden'); $$('.mbtn').forEach(b => b.classList.remove('open')); }
  $$('.mbtn').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openMenu(b); }));
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#menuPop') && !e.target.closest('.mbtn')) closeMenu(); });

  // ---------- Laden / Speichern / Teilen ----------
  function applyCircuit(obj, { fit = true, keepUndo = false } = {}) {
    const { els, settings, skipped } = deserialize(obj);
    if (!keepUndo && sim.els.length) pushUndo();
    sim.els = els;
    sim.dt = settings.dt || 5e-6;
    sim.integ = settings.integ || 'gear';
    circ.speed = settings.speed || 0.001;
    selection.clear(); scope.chs = []; showNodes = false; nodeLabelCache = null;
    sim.reset(); clearConsole(); vrange = 5;
    changed(); showInfo(true);
    if (fit) fitView();
    renderScope();
    if (skipped && skipped.length) toast('Unbekannte Bauteile übersprungen: ' + skipped.join(', '));
  }
  function loadExample(i) {
    const ex = EXAMPLES[i];
    applyCircuit({ e: ex.e, s: ex.s });
    if (ex.scope) { for (const [idx, q] of ex.scope) if (sim.els[idx]) addScope(sim.els[idx], q); }
    else if (ex.console || sim.els.some(e => e.type === 'mcu')) openBottom('console');
    else if (!scope.chs.length) closeBottom();
    setTimeout(fitView, 80);
    if (ex.select) { sim.els.filter(e => e.type === ex.select).forEach(e => selection.add(e)); showInfo(true); }
    if (ex.gauss) { showNodes = true; nodeLabelCache = null; }
    toggleRun(true);
    setURL(location.pathname + location.search);
  }
  function newCircuit() {
    openDlg({
      title: 'Neue Schaltung', body: '<p>Aktuelle Schaltung verwerfen? (Rückgängig ist möglich.)</p>',
      buttons: [{ label: 'Abbrechen' }, { label: 'Neu', pri: true, fn: () => { applyCircuit({ e: [], s: { dt: 5e-6, speed: 0.001 } }); setURL(location.pathname); } }],
    });
  }
  function download(name, data, type) {
    const a = document.createElement('a');
    a.href = typeof data === 'string' ? URL.createObjectURL(new Blob([data], { type })) : data;
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); if (typeof data === 'string') URL.revokeObjectURL(a.href); }, 500);
  }
  function saveFile() { download('schaltung.json', JSON.stringify(serialize(sim.els, circSettings()), null, 1), 'application/json'); }
  function savePNG() { render(); cv.toBlob(b => download('schaltung.png', URL.createObjectURL(b))); }
  $('#fileIn').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const txt = await f.text();
    e.target.value = '';
    importText(txt);
  });
  function importText(txt) {
    txt = txt.trim();
    try {
      if (txt.startsWith('{')) { applyCircuit(JSON.parse(txt)); toast('Schaltung geladen'); return true; }
      if (/#[cj]=/.test(txt) && !/falstad|ctz=|cct=/.test(txt)) { decodeShare(txt.slice(txt.indexOf('#'))).then(o => { if (o) applyCircuit(o); }); return true; }
      const r = importFalstad(txt);
      applyCircuit({ e: serialize(r.els).e, s: { dt: r.settings.dt || 5e-6, speed: 0.002 } });
      const sk = Object.entries(r.skipped);
      toast(`Falstad-Import: ${r.els.length} Bauteile` + (sk.length ? ' · übersprungen: ' + sk.map(([k, v]) => v + '× ' + k).join(', ') : ''), 5000);
      return true;
    } catch (err) { toast('Import fehlgeschlagen: ' + err.message, 4000); return false; }
  }
  async function shareURL() {
    const code = await encodeShare(serialize(sim.els, circSettings()));
    return location.href.split('#')[0].split('?')[0] + '#' + code;
  }
  async function shareDlg() {
    const url = await shareURL();
    setURL(url);
    const local = location.protocol === 'file:';
    openDlg({
      title: 'Schaltung teilen',
      body: `<p>Die komplette Schaltung (inkl. MCU-/SPS-Programm) steckt komprimiert im Link – kein Server nötig.</p>
<div class="sharebox"><input id="shareUrl" readonly value="${esc(url)}"><button class="btn pri" id="shareCopy">Kopieren</button></div>
<p class="ref">${url.length.toLocaleString('de-DE')} Zeichen${local ? '<br>⚠ Du nutzt Schaltwerk als lokale Datei. Damit andere den Link öffnen können, veröffentliche das Projekt z. B. über GitHub Pages (siehe README).' : ''}</p>`,
      buttons: (navigator.share ? [{ label: 'Teilen …', fn: () => { navigator.share({ title: 'Schaltwerk-Schaltung', url }).catch(() => { }); } }] : []).concat([{ label: 'Schließen', pri: true }]),
      onOpen: () => {
        $('#shareCopy').onclick = async () => {
          try { await navigator.clipboard.writeText(url); toast('Link kopiert'); } catch (e) { $('#shareUrl').select(); document.execCommand('copy'); toast('Link kopiert'); }
        };
      },
    });
  }
  $('#btnShare').onclick = shareDlg;
  function exportDlg() {
    const txt = JSON.stringify(serialize(sim.els, circSettings()));
    openDlg({
      title: 'Als Text exportieren', body: `<textarea class="code plain" id="expTA" style="min-height:240px;white-space:pre-wrap" readonly>${esc(txt)}</textarea>`,
      buttons: [{ label: 'Kopieren', fn: async () => { try { await navigator.clipboard.writeText(txt); toast('Kopiert'); } catch (e) { $('#expTA').select(); document.execCommand('copy'); toast('Kopiert'); } return false; } }, { label: 'Schließen', pri: true }],
    });
  }
  function importDlg() {
    openDlg({
      title: 'Importieren',
      body: `<p>Füge hier ein: Schaltwerk-Text (JSON), einen Schaltwerk-Link, einen <b>Falstad-Link</b> (<code>…circuitjs.html?ctz=…</code>) oder Falstad-Text (Datei → Export As Text).</p>
<textarea class="code" id="impTA" style="min-height:220px" placeholder="Hier einfügen …"></textarea>
<p class="ref">Falstad-Import übernimmt Drähte, R, C, L, Dioden, LEDs, Schalter, Quellen, Masse, Lampen, Logik-E/A und Text. Andere Bauteile werden übersprungen.</p>`,
      buttons: [{ label: 'Abbrechen' }, { label: 'Importieren', pri: true, fn: () => importText($('#impTA').value) }],
    });
  }

  function settingsDlg() {
    const body = `
<div class="field"><label>Zeitschritt pro Simulationsschritt</label><div class="row"><input type="text" id="setDt" value="${esc(fmtVal(sim.dt))}"><span class="unit">s</span></div></div>
<div class="field"><label>Simulationsgeschwindigkeit: <b id="setSpL"></b></label><input type="range" id="setSp" min="0" max="100" value="${sliderFromSpeed(circ.speed)}"></div>
<div class="field"><label>Integrationsverfahren</label><select id="setInteg"><option value="gear">Gear 2 (stabil, empfohlen)</option><option value="trap">Trapez (genau, kann bei Schaltvorgängen schwingen)</option><option value="be">Euler rückwärts (sehr stabil, dämpft)</option></select></div>
<div class="field"><label>Design</label><select id="setTheme"><option value="auto">Automatisch (wie Windows / System)</option><option value="dark">Dunkel</option><option value="light">Hell</option></select></div>
<div class="field"><label>Schaltzeichen</label><select id="setSym"><option value="din">DIN / IEC (Europa)</option><option value="ansi">ANSI (USA)</option></select></div>
<div class="field check"><input type="checkbox" id="setV" ${prefs.showV ? 'checked' : ''}><label for="setV">Spannungen farbig anzeigen</label></div>
<div class="field check"><input type="checkbox" id="setVals" ${prefs.showVals ? 'checked' : ''}><label for="setVals">Bauteilwerte anzeigen</label></div>
<div class="field check"><input type="checkbox" id="setDots" ${prefs.dots ? 'checked' : ''}><label for="setDots">Stromfluss animieren</label></div>
<div class="field check"><input type="checkbox" id="setGrid" ${prefs.grid ? 'checked' : ''}><label for="setGrid">Raster anzeigen</label></div>
<div class="field check"><input type="checkbox" id="setHover" ${prefs.hover ? 'checked' : ''}><label for="setHover">Datenbox beim Überfahren mit der Maus</label></div>
<p class="ref">Tipp: Für MCU-, SPS- und VPS-Schaltungen Zeitschritt <code>1m</code> und Geschwindigkeit „Echtzeit“; für Analogschaltungen kleine Zeitschritte (z. B. <code>5u</code>).</p>
<div class="btns" style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" id="preRT">MCU/SPS/VPS: 1 ms, Echtzeit</button><button class="btn" id="preAn">Analog: 5 µs, langsam</button></div>`;
    openDlg({
      title: 'Einstellungen', body,
      buttons: [{ label: 'Abbrechen' }, {
        label: 'Übernehmen', pri: true, fn: () => {
          const dt = parseSI($('#setDt').value);
          if (!(dt > 0 && dt < 1)) { toast('Ungültiger Zeitschritt'); return false; }
          pushUndo();
          sim.dt = dt; sim.integ = $('#setInteg').value;
          circ.speed = speedFromSlider(+$('#setSp').value);
          prefs.sym = $('#setSym').value; prefs.showV = $('#setV').checked; prefs.showVals = $('#setVals').checked; prefs.dots = $('#setDots').checked; prefs.grid = $('#setGrid').checked; prefs.hover = $('#setHover').checked;
          prefs.theme = $('#setTheme').value;
          store.set('schaltwerk.prefs', prefs);
          sim.needAnalyze = true; changed(); applyTheme();
        },
      }],
      onOpen: () => {
        $('#setInteg').value = sim.integ; $('#setSym').value = prefs.sym; $('#setTheme').value = prefs.theme || 'auto';
        const upd = () => { const s = speedFromSlider(+$('#setSp').value); $('#setSpL').textContent = fmtSI(s, 's') + '/s' + (Math.abs(s - 1) < 0.05 ? ' (Echtzeit)' : ''); };
        $('#setSp').oninput = upd; upd();
        $('#preRT').onclick = () => { $('#setDt').value = '1m'; $('#setSp').value = sliderFromSpeed(1); upd(); };
        $('#preAn').onclick = () => { $('#setDt').value = '5u'; $('#setSp').value = sliderFromSpeed(0.002); upd(); };
      },
    });
  }

  function helpDlg(topic) {
    const T = {
      use: ['Bedienung', `<div class="help">
<h4>Bauteile platzieren</h4><ul>
<li>Bauteil in der Palette wählen, dann auf der Arbeitsfläche <b>aufziehen</b> (Zweipole wie Widerstand, Draht) oder <b>antippen</b> (ICs, Transistoren, MCU, SPS).</li>
<li>Anschlüsse sind verbunden, wenn ihre Enden auf <b>demselben Rasterpunkt</b> liegen. Offene Enden werden rot markiert.</li>
<li>Draht-Werkzeug (<kbd>W</kbd>) bleibt aktiv, bis du <kbd>Esc</kbd> drückst oder „Auswahl“ wählst.</li>
<li>Stift (<kbd>P</kbd>): Notizen und Markierungen in 9 Farben + eigener Farbe, drei Strichstärken, Radierer (<kbd>X</kbd>). Zeichnungen lassen sich wie Bauteile auswählen, verschieben und löschen und werden beim Teilen mitgespeichert.</li></ul>
<h4>Bearbeiten</h4><ul>
<li>Antippen = auswählen; Schalter/Taster werden dabei betätigt. Ziehen = verschieben. Endpunkte eines ausgewählten Zweipols ziehen = Länge/Richtung ändern.</li>
<li>Doppelklick bzw. <b>lange drücken</b> = Eigenschaften bzw. Programm bearbeiten.</li>
<li><kbd>R</kbd> drehen, <kbd>F</kbd> spiegeln, <kbd>Entf</kbd> löschen, <kbd>Strg</kbd>+<kbd>Z</kbd>/<kbd>Y</kbd> rückgängig/wiederholen, <kbd>Strg</kbd>+<kbd>C</kbd>/<kbd>V</kbd>/<kbd>D</kbd>.</li>
<li>Maus: Rahmen ziehen = Mehrfachauswahl, rechte/mittlere Taste = verschieben, Mausrad = Zoom, <kbd>Shift</kbd>+Rad über Poti = verstellen.</li>
<li>Touch: ein Finger auf freier Fläche = verschieben, zwei Finger = zoomen. „Bedienen“ sperrt das Verschieben, damit nur Schalter bedient werden.</li></ul>
<h4>Messen</h4><ul><li>Farben: grün = positive, rot = negative Spannung, gelbe Punkte = Stromfluss. Die Geschwindigkeit der Punkte stellst du mit dem Regler ⋯ oben ein (ganz links = stehend, Mitte = normal, rechts = ×10).</li>
<li>Maus über ein Bauteil halten → Datenbox mit Kennwerten, aktuellen Werten, Messwerten (Mittelwert, Effektivwert, Spitze-Spitze, Frequenz) und Potentialen aller Anschlüsse. Auf dem Handy: Bauteil antippen.</li>
<li>Messtechnik-Palette: Multimeter (V⎓, V~, A⎓, A~, Ω, Durchgang), Volt-/Amperemeter, Wattmeter (P, S, cos φ), Frequenzzähler und Oszi-Tastköpfe CH1–CH4 (erscheinen automatisch auf dem Oszilloskop).</li>
<li><b>Ersatzwiderstand:</b> mehrere Widerstände auswählen (Rahmen ziehen, Strg+Klick) → Infofeld zeigt R<sub>ges</sub> als Formel, „📐 Rechenweg“ bzw. Taste <kbd>G</kbd> zeigt alle Schritte für Reihen- und Parallelschaltungen.</li>
<li><b>Gauß-Verfahren</b> (Simulation → 🧮 bzw. <kbd>Shift</kbd>+<kbd>G</kbd>): stellt das Gleichungssystem nach dem Knotenpotentialverfahren auf und löst es Schritt für Schritt mit Tabellen der erweiterten Koeffizientenmatrix, Rückwärtseinsetzen und Vergleich mit der Simulation. Knotennummern mit <kbd>N</kbd> ein-/ausblenden.</li>
<li>„∿ U“ / „∿ I“ im Infofeld legt ein beliebiges Bauteil aufs Oszilloskop (bis zu 4 Kanäle). Die Legende zeigt Vss, Mittelwert, Effektivwert und Frequenz.</li></ul>
<h4>Teilen</h4><ul><li>„🔗 Teilen“ erzeugt einen Link, der die ganze Schaltung enthält. Zusätzlich: Datei speichern (.json), Text-Export, Falstad-Import.</li>
<li>Deine Schaltung wird automatisch im Browser zwischengespeichert.</li></ul></div>`],
      mcu: ['Mikrocontroller-Referenz', `<div class="ref">${REF_MCU}</div>`],
      plc: ['SPS-Referenz (Strukturierter Text)', `<div class="ref">${REF_ST}</div>`],
      vps: ['VPS / Schütztechnik', `<div class="help">
<p>Verbindungsprogrammierte Steuerungen werden in <b>aufgelöster Darstellung</b> gezeichnet: Spule und Kontakte sind getrennte Symbole, die über die Bezeichnung zusammengehören.</p><ul>
<li><b>Schützspule</b> (K1, K2 …): Bezeichnung in den Eigenschaften. Funktion: Schütz/Relais, Zeitrelais anzugs- oder abfallverzögert mit Verzögerungszeit.</li>
<li><b>Schließer/Öffner</b>: In den Eigenschaften „Gehört zu Spule“ = z. B. <code>K1</code> eintragen. Klemmenbezeichnung (13/14, 21/22 …) ist frei wählbar.</li>
<li>Spule zieht bei 70 % und fällt bei 40 % des Nennstroms ab, Schaltzeit einstellbar (Standard 5 ms).</li>
<li>Kompakt-Bauteile (Schütz 2S+1Ö, Relais mit Wechsler, Zeitrelais) haben Spule und Kontakte in einem Symbol – praktisch an MCU-Ausgängen.</li>
<li>Beispiele: Selbsthaltung, Treppenhauslicht, Wendeschützschaltung mit Verriegelung.</li></ul></div>`],
      about: ['Über Schaltwerk', `<div class="help"><p><b>Schaltwerk</b> ist ein freier Schaltungssimulator im Browser – inspiriert vom Falstad Circuit Simulator, erweitert um Mikrocontroller, SPS (Strukturierter Text) und VPS (Schütztechnik).</p>
<ul><li>Simulation: modifizierte Knotenpunktanalyse mit Newton-Raphson (Dioden, Transistoren, OPV) und Gear-2-Integration.</li>
<li>Alles läuft lokal im Browser, es werden keine Daten an einen Server geschickt.</li><li>Lizenz: MIT. Quellcode und Download: siehe GitHub-Repository.</li></ul></div>`],
    };
    const [t, b] = T[topic];
    openDlg({ title: t, body: b, buttons: [{ label: 'Schließen', pri: true }] });
  }

  // ---------- Hell / Dunkel ----------
  const mqLight = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function resolveTheme() { const t = prefs.theme || 'auto'; return t === 'auto' ? (mqLight && mqLight.matches ? 'light' : 'dark') : t; }
  function applyTheme() {
    const t = resolveTheme();
    document.documentElement.dataset.theme = t;
    D.setTheme(t);
    $('#btnTheme').textContent = t === 'light' ? '☀️' : '🌙';
    $('#btnTheme').title = (t === 'light' ? 'Helles Design' : 'Dunkles Design') + ' – umschalten (Strg+Shift+L)';
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#ffffff' : '#0f141a';
    try { buildPalette($('#palSearch').value); } catch (e) { }
    renderScope(); markDirty();
  }
  function setTheme(t) { prefs.theme = t; store.set('schaltwerk.prefs', prefs); applyTheme(); }
  function cycleTheme() { setTheme(resolveTheme() === 'dark' ? 'light' : 'dark'); toast(D.theme === 'light' ? 'Helles Design' : 'Dunkles Design', 1200); }
  if (mqLight) { const f = () => { if ((prefs.theme || 'auto') === 'auto') applyTheme(); }; mqLight.addEventListener ? mqLight.addEventListener('change', f) : mqLight.addListener(f); }
  $('#btnTheme').onclick = cycleTheme;

  function keysDlg() {
    const rows = (title, list) => `<h5>${title}</h5><table class="keys">${list.map(([k, d]) => `<tr><td>${k.split(' / ').map(x => x.split('+').map(y => `<kbd>${esc(y)}</kbd>`).join('+')).join(' / ')}</td><td>${esc(d)}</td></tr>`).join('')}</table>`;
    const body = '<div class="help">' +
      rows('Datei', [['Alt+N', 'Neue Schaltung'], ['Strg+O', 'Datei öffnen'], ['Strg+S', 'Speichern (.json)'], ['Strg+Shift+S', 'Als Bild (PNG) speichern'], ['Strg+L', 'Link zum Teilen'], ['Strg+E', 'Als Text exportieren'], ['Strg+I', 'Importieren (Text / Falstad)']]) +
      rows('Bearbeiten', [['Strg+Z', 'Rückgängig'], ['Strg+Y / Strg+Shift+Z', 'Wiederholen'], ['Strg+X', 'Ausschneiden'], ['Strg+C', 'Kopieren'], ['Strg+V', 'Einfügen'], ['Strg+D', 'Duplizieren'], ['Strg+A', 'Alles auswählen'], ['Entf / Rücktaste', 'Löschen'],
        ['R', 'Drehen 90° rechts'], ['Shift+R', 'Drehen 90° links'], ['F', 'Spiegeln'], ['Pfeiltasten', 'Auswahl um 1 Raster verschieben (ohne Auswahl: Ansicht)'], ['Shift+Pfeiltasten', 'um 4 Raster verschieben'],
        ['Tab / Shift+Tab', 'Nächstes / vorheriges Bauteil auswählen'], ['Enter / F2 / E', 'Eigenschaften bzw. Programm'], ['Strg+] / Strg+[', 'In den Vorder- / Hintergrund'], ['G', 'Ersatzwiderstand der ausgewählten Widerstände mit Rechenweg'], ['Shift+G', 'Gauß-Verfahren: Gleichungssystem der Schaltung mit Tabellen'], ['N', 'Knotennummern ein/aus']]) +
      rows('Werkzeuge', [['Esc / V', 'Auswahl'], ['W', 'Draht'], ['P', 'Stift'], ['X', 'Radierer'], ['B', 'Bedienmodus (nur schalten)'], ['Strg+F', 'Bauteil suchen (Enter = erstes Ergebnis platzieren)']]) +
      rows('Ansicht & Simulation', [['Strg++ / Strg+−', 'Vergrößern / Verkleinern'], ['Strg+0', 'Alles anzeigen'], ['Strg+1', 'Zoom 100 %'], ['Strg+Shift+L', 'Hell / Dunkel umschalten'], ['O', 'Oszilloskop / Konsole ein/aus'], ['Leertaste / F5', 'Simulation starten / anhalten'], ['Shift+F5', 'Simulation zurücksetzen'], ['Strg+,', 'Einstellungen'], ['F1', 'Diese Übersicht']]) +
      `<h5>Maus</h5><table class="keys">
<tr><td>Linksklick</td><td>Auswählen; Schalter/Taster betätigen</td></tr>
<tr><td><kbd>Strg</kbd>/<kbd>Shift</kbd>+Klick</td><td>Zur Auswahl hinzufügen / entfernen</td></tr>
<tr><td>Ziehen auf freier Fläche</td><td>Auswahlrahmen</td></tr>
<tr><td>Ziehen auf Bauteil</td><td>Verschieben (Endpunkte ziehen = Länge ändern)</td></tr>
<tr><td><kbd>Strg</kbd>+Ziehen</td><td>Kopie erstellen und verschieben</td></tr>
<tr><td>Doppelklick</td><td>Eigenschaften / Programm</td></tr>
<tr><td>Rechtsklick</td><td>Kontextmenü</td></tr>
<tr><td>Rechte/mittlere Taste ziehen</td><td>Ansicht verschieben</td></tr>
<tr><td>Mausrad / <kbd>Strg</kbd>+Rad</td><td>Zoomen</td></tr>
<tr><td><kbd>Shift</kbd>+Rad</td><td>Waagerecht schieben – über Poti: Poti verstellen</td></tr></table>
<p class="ref">Hinweis: <kbd>Strg</kbd>+<kbd>N</kbd>, <kbd>Strg</kbd>+<kbd>T</kbd> und <kbd>Strg</kbd>+<kbd>W</kbd> reserviert der Browser für sich – deshalb „Neu“ mit <kbd>Alt</kbd>+<kbd>N</kbd>.</p></div>`;
    openDlg({ title: 'Tastenkürzel & Maus', body, wide: false, buttons: [{ label: 'Schließen', pri: true }] });
  }

  // ---------- Werkzeugleiste ----------
  $$('#toolbar [data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
  $('#tbParts').onclick = () => {
    if (window.innerWidth <= 820) $('#palette').classList.toggle('open');
    else { $('#palSearch').focus(); $('#palSearch').select(); }
  };
  $('#palClose').onclick = () => $('#palette').classList.remove('open');
  $('#tbLock').onclick = () => {
    const l = !lock; setTool('select'); lock = l;
    $('#tbLock').classList.toggle('active', lock);
    toast(lock ? 'Bedienmodus: Schalter bedienen, nichts verschieben' : 'Bearbeitungsmodus');
    markDirty();
  };
  $('#tbRot').onclick = rotateSel;
  $('#tbDel').onclick = deleteSel;
  $('#tbUndo').onclick = undo;
  $('#tbRedo').onclick = redo;
  $('#tbFit').onclick = fitView;
  $('#btnRun').onclick = () => toggleRun();
  $('#btnReset').onclick = resetSim;
  // Regler oben: Geschwindigkeit der Strompunkte (0 = stehend, Mitte = ×1, rechts = ×10)
  const dotFromSlider = v => v <= 0 ? 0 : 0.1 * Math.pow(10, v / 50);
  const sliderFromDot = d => d <= 0 ? 0 : Math.round(50 * Math.log10(d / 0.1));
  function showDot() {
    const d = prefs.dotSpeed, t = d === 0 ? 'stehend' : '×' + (d < 1 ? d.toFixed(2).replace(/0$/, '') : d < 10 ? d.toFixed(1).replace(/\.0$/, '') : Math.round(d));
    $('#dotval').textContent = d === 0 ? '■' : t;
    $('#speed').title = 'Strompunkte: ' + t + ' (ganz links = stehend)';
    return t;
  }
  $('#speed').oninput = () => {
    prefs.dotSpeed = dotFromSlider(+$('#speed').value);
    store.set('schaltwerk.prefs', prefs);
    toast('Strompunkte: ' + showDot(), 900);
  };
  $('#palSearch').addEventListener('input', () => buildPalette($('#palSearch').value));
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) {
    let first = true;
    new ResizeObserver(() => { const hadNone = W < 5 || H < 5; resize(); if ((first || hadNone) && W > 5 && H > 5 && sim.els.length) fitView(); first = false; }).observe($('#stage'));
  }
  window.addEventListener('hashchange', () => loadFromHash());

  async function loadFromHash() {
    const h = location.hash;
    if (/^#[cj]=/.test(h)) {
      try { const o = await decodeShare(h); if (o) { applyCircuit(o, { keepUndo: true }); if (sim.els.some(e => e.type === 'mcu')) { openBottom('console'); setTimeout(fitView, 80); } return true; } }
      catch (e) { toast('Link konnte nicht gelesen werden: ' + e.message, 4000); }
    }
    const q = location.search;
    if (/[?&](ctz|cct)=/.test(q)) { return importText(location.href); }
    return false;
  }

  // ---------- Start ----------
  async function init() {
    requestAnimationFrame(frame);            // Zeichenschleife immer zuerst starten
    try { D.setTheme(resolveTheme()); applyTheme(); buildPenbar(); } catch (e) { console.error(e); }
    resize();
    $('#speed').value = sliderFromDot(prefs.dotSpeed); showDot();
    let ok = false;
    try { ok = await loadFromHash(); } catch (e) { console.error(e); }
    if (!ok) {
      const saved = store.get('schaltwerk.autosave', null);
      try {
        if (saved && saved.e && saved.e.length) applyCircuit(saved, { keepUndo: true });
        else loadExample(0);
      } catch (e) { console.error(e); try { loadExample(0); } catch (e2) { console.error(e2); } }
    }
    undoStack.length = 0;
    setTimeout(() => { resize(); if (sim.els.length) fitView(); }, 300);
  }
  // Fehler sichtbar machen statt leerer Fläche
  window.addEventListener('error', e => { try { toast('Fehler: ' + (e.message || e), 6000); } catch (x) { } });
  window.addEventListener('unhandledrejection', e => { try { toast('Fehler: ' + ((e.reason && e.reason.message) || e.reason), 6000); } catch (x) { } });
  window.SW = { sim, view, toWorld, selection, get tool() { return tool; } };
  init();
})();
