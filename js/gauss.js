'use strict';
/* =====================================================================
 * Schaltwerk – Knotenpotentialverfahren + Gauß-Verfahren mit Rechenweg
 * Einheiten im Gleichungssystem: Leitwerte in mS, Ströme in mA, Spannungen in V
 * ===================================================================== */

function buildNodal(sim) {
  if (sim.needAnalyze) sim.analyze();
  const branches = [];     // {type:'G'|'V'|'I', a, b, val, el, name}
  const notes = [], unsupported = new Map(), omitted = [];
  let vCount = 0, iCount = 0;
  const nm = (e, pre) => e.p && e.p.name ? e.p.name : pre;
  const addUns = e => { const t = e.constructor.title; unsupported.set(t, (unsupported.get(t) || 0) + 1); };
  for (const e of sim.els) {
    const n = e.nodes || [];
    switch (e.type) {
      case 'wire': case 'ground': case 'text': case 'ink': case 'probe': case 'freqcounter': case 'logicout': case 'voltmeter': break;
      case 'resistor': branches.push({ type: 'G', a: n[0], b: n[1], val: 1 / +e.p.R, el: e, name: nm(e, 'R') }); break;
      case 'lamp': case 'motor': branches.push({ type: 'G', a: n[0], b: n[1], val: e.type === 'lamp' ? 1 / e.R() : 1 / +e.p.R, el: e, name: nm(e, e.type === 'lamp' ? 'Lampe' : 'Motor') }); break;
      case 'coil': branches.push({ type: 'G', a: n[0], b: n[1], val: 1 / +e.p.Rc, el: e, name: nm(e, 'K') + ' (Spule)' }); break;
      case 'pot':
        branches.push({ type: 'G', a: n[0], b: n[2], val: 1 / e.r1(), el: e, name: 'Poti oben' });
        branches.push({ type: 'G', a: n[2], b: n[1], val: 1 / e.r2(), el: e, name: 'Poti unten' }); break;
      case 'dcsrc': case 'acsrc': {
        const v = e.volt(sim.t);
        if (e.p.wf !== 'dc') notes.push(`${e.constructor.title}: Augenblickswert ${fmtSI(v, 'V')} zum Zeitpunkt t = ${fmtSI(sim.t, 's')} verwendet.`);
        branches.push({ type: 'V', a: n[0], b: n[1], val: v, el: e, name: 'U' + (++vCount) }); break;
      }
      case 'rail': branches.push({ type: 'V', a: 0, b: n[0], val: e.volt(sim.t), el: e, name: 'U' + (++vCount) }); break;
      case 'diode': case 'zener': case 'led': {
        // Linearisierung im Arbeitspunkt: I ≈ G·U + I0  →  Leitwert G parallel zu Stromquelle I0
        const vd = e.vd(), [I, G] = e.calc(vd), I0 = I - G * vd, dn = e.p.name || e.constructor.title;
        branches.push({ type: 'G', a: n[0], b: n[1], val: G, el: e, name: dn + ' (r_d)' });
        branches.push({ type: 'I', a: n[0], b: n[1], val: I0, el: e, name: dn + ' (I₀)' });
        notes.push(`${e.constructor.title}: im Arbeitspunkt U = ${fmtSI(vd, 'V')} linearisiert – differentieller Widerstand r_d = ${fmtSI(1 / G, 'Ω')} parallel zu einer Ersatzstromquelle I₀ = ${fmtSI(I0, 'A')}.`);
        break;
      }
      case 'isrc': branches.push({ type: 'I', a: n[0], b: n[1], val: +e.p.I, el: e, name: 'I' + (++iCount) }); break;
      case 'switch': case 'pushno': case 'pushnc': case 'estop': case 'contactno': case 'contactnc':
        if (e.closed()) branches.push({ type: 'V', a: n[0], b: n[1], val: 0, el: e, name: (e.p.name || e.p.ref || 'S') + ' (zu)', short: true });
        else omitted.push((e.p.name || e.p.ref || e.constructor.title) + ' (offen)');
        break;
      case 'spdt': branches.push({ type: 'V', a: n[0], b: n[1 + (e.p.pos ? 1 : 0)], val: 0, el: e, name: (e.p.name || 'S') + ' (zu)', short: true }); break;
      case 'ammeter': branches.push({ type: 'V', a: n[0], b: n[1], val: 0, el: e, name: 'Amperemeter', short: true }); break;
      case 'inductor': branches.push({ type: 'V', a: n[0], b: n[1], val: 0, el: e, name: 'Spule L', short: true }); notes.push('Spulen werden wie beim Gleichstrom-Arbeitspunkt als Kurzschluss behandelt.'); break;
      case 'capacitor': omitted.push('Kondensator (Unterbrechung bei Gleichstrom)'); break;
      case 'multimeter':
        if (e.isA()) branches.push({ type: 'V', a: n[0], b: n[1], val: 0, el: e, name: 'Multimeter (A)', short: true });
        else if (e.isR()) addUns(e);
        break;
      case 'wattmeter': branches.push({ type: 'V', a: n[0], b: n[1], val: 0, el: e, name: 'Wattmeter', short: true }); break;
      default: addUns(e);
    }
  }
  // benutzte Knoten nummerieren (Masse = 0)
  const used = new Set();
  for (const br of branches) { used.add(br.a); used.add(br.b); }
  used.delete(0);
  const nodes = [...used].sort((x, y) => x - y);
  const nidx = new Map(nodes.map((n, i) => [n, i]));
  const vsrc = branches.filter(b => b.type === 'V');
  const N = nodes.length, M = vsrc.length, S = N + M;
  const A = [], b = new Array(S).fill(0);
  for (let i = 0; i < S; i++) A.push(new Array(S).fill(0));
  const terms = nodes.map(() => []);   // Beschreibung je Knotengleichung
  for (const br of branches) {
    const i = br.a ? nidx.get(br.a) : undefined, j = br.b ? nidx.get(br.b) : undefined;
    if (br.type === 'G') {
      const g = br.val * 1000; // mS
      if (i !== undefined) { A[i][i] += g; terms[i].push(br.name); }
      if (j !== undefined) { A[j][j] += g; terms[j].push(br.name); }
      if (i !== undefined && j !== undefined) { A[i][j] -= g; A[j][i] -= g; }
    } else if (br.type === 'I') {
      const I = br.val * 1000; // mA: fließt durch die Quelle von a nach b
      if (i !== undefined) { b[i] -= I; terms[i].push(br.name); }
      if (j !== undefined) { b[j] += I; terms[j].push(br.name); }
    }
  }
  vsrc.forEach((br, k) => {
    const r = N + k, i = br.b ? nidx.get(br.b) : undefined, j = br.a ? nidx.get(br.a) : undefined; // b = +, a = −
    // Strom I_k (mA) fließt aus dem +-Pol heraus in den Knoten
    if (i !== undefined) { A[i][r] -= 1; A[r][i] += 1; terms[i].push(br.name); }
    if (j !== undefined) { A[j][r] += 1; A[r][j] -= 1; terms[j].push(br.name); }
    b[r] = br.val;
  });
  const vars = nodes.map((n, i) => ({ name: 'φ' + (i + 1), unit: 'V', node: n }))
    .concat(vsrc.map(br => ({ name: 'I(' + br.name + ')', unit: 'mA', br })));
  const rows = nodes.map((n, i) => ({ name: 'Knoten ' + (i + 1), kind: 'kcl', terms: terms[i] }))
    .concat(vsrc.map(br => ({ name: br.short ? br.name + ': φ gleich' : 'Quelle ' + br.name, kind: 'v', br })));
  return { A, b, vars, rows, nodes, nidx, branches, notes: [...new Set(notes)], omitted, unsupported: [...unsupported.entries()], N, M };
}

function gaussSolve(A0, b0) {
  const n = A0.length;
  const A = A0.map(r => r.slice()), b = b0.slice(), ord = [...Array(n).keys()];
  const snap = () => ({ A: A.map(r => r.slice()), b: b.slice(), ord: ord.slice() });
  const steps = [{ kind: 'start', ...snap() }];
  const eps = 1e-12;
  for (let k = 0; k < n; k++) {
    const ops = [];
    let swapped = null;
    if (Math.abs(A[k][k]) < eps) {
      let p = -1, mx = eps;
      for (let i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > mx) { mx = Math.abs(A[i][k]); p = i; }
      if (p < 0) return { ok: false, steps, msg: `Spalte ${k + 1}: kein Pivotelement ≠ 0 – das Gleichungssystem ist nicht eindeutig lösbar (z. B. schwebender Knoten ohne Verbindung zur Masse oder Spannungsquellen parallel).` };
      [A[k], A[p]] = [A[p], A[k]]; [b[k], b[p]] = [b[p], b[k]]; [ord[k], ord[p]] = [ord[p], ord[k]];
      swapped = [k, p];
    }
    const changed = [];
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(A[i][k]) < eps) { A[i][k] = 0; continue; }
      const f = A[i][k] / A[k][k];
      for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
      A[i][k] = 0;
      b[i] -= f * b[k];
      ops.push({ i, k, f });
      changed.push(i);
    }
    if (swapped || ops.length) steps.push({ kind: 'elim', k, swapped, ops, changed, ...snap() });
  }
  // Rückwärtseinsetzen
  const x = new Array(n).fill(0), back = [];
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    const parts = [];
    for (let j = i + 1; j < n; j++) if (Math.abs(A[i][j]) > eps) { s -= A[i][j] * x[j]; parts.push({ j, a: A[i][j] }); }
    x[i] = s / A[i][i];
    back.push({ i, parts, bi: b[i], aii: A[i][i], x: x[i] });
  }
  return { ok: true, steps, x, back, U: A, c: b };
}

// Klassisches Gauß-Schema: pro Schritt ein Block, jede Zeile mit Faktor α_i = −a_ik / a_kk
function gaussScheme(A0, b0) {
  const n = A0.length, eps = 1e-12;
  let rows = A0.map((r, i) => ({ a: r.slice(), b: b0[i], no: i + 1, pr: 0 }));
  const blocks = [], tri = [];
  for (let k = 0; k < n; k++) {
    let swap = null;
    if (Math.abs(rows[0].a[k]) < eps) {
      const p = rows.findIndex(r => Math.abs(r.a[k]) > eps);
      if (p < 0) return { ok: false, blocks, msg: `Kein Pivotelement ≠ 0 in Spalte ${k + 1} – das System ist nicht eindeutig lösbar (z. B. Knoten ohne Verbindung zur Masse).` };
      [rows[0], rows[p]] = [rows[p], rows[0]];
      swap = [rows[p].no, rows[0].no];
    }
    const piv = rows[0];
    const block = { k, swap, rows: rows.map((r, i) => ({ no: r.no, pr: r.pr, a: r.a.slice(), b: r.b, alpha: i === 0 ? null : -r.a[k] / piv.a[k], piv: i === 0 })) };
    blocks.push(block);
    tri.push(piv);
    rows = rows.slice(1).map(r => {
      const al = -r.a[k] / piv.a[k];
      if (Math.abs(al) < eps) return r;
      const a = r.a.map((v, j) => j === k ? 0 : v + al * piv.a[j]);
      return { a, b: r.b + al * piv.b, no: r.no, pr: r.pr + 1 };
    });
  }
  const x = new Array(n).fill(0), back = [];
  for (let i = n - 1; i >= 0; i--) {
    const r = tri[i]; let s = r.b; const parts = [];
    for (let j = i + 1; j < n; j++) if (Math.abs(r.a[j]) > eps) { s -= r.a[j] * x[j]; parts.push({ j, a: r.a[j] }); }
    x[i] = s / r.a[i];
    back.push({ i, parts, b: r.b, aii: r.a[i], x: x[i], no: r.no, pr: r.pr });
  }
  return { ok: true, blocks, x, back };
}

if (typeof module !== 'undefined') module.exports = { buildNodal, gaussSolve, gaussScheme };
