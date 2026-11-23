'use strict';
/* =====================================================================
 * Schaltwerk – Simulationskern
 * Modifizierte Knotenpunktanalyse (MNA) mit Newton-Raphson für
 * nichtlineare Bauteile und Trapez-/Euler-Integration für C und L.
 * ===================================================================== */

const GRID = 16;

// ---------- SI-Präfixe ----------
const SI_PREFIX = [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];

function fmtSI(v, unit = '', digits = 3) {
  if (v === undefined || v === null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a < 1e-13) return '0 ' + unit;
  for (const [m, p] of SI_PREFIX) {
    if (a >= m * 0.99995 || m === 1e-12) {
      let s = (v / m).toPrecision(digits);
      if (s.includes('.') && !s.includes('e')) s = s.replace(/\.?0+$/, '');
      return s + ' ' + p + unit;
    }
  }
}

function parseSI(s) {
  if (typeof s === 'number') return s;
  s = String(s).trim().replace(/,/g, '.').replace(/\s+/g, '');
  if (!s) return NaN;
  // 4k7 / 4R7 / 2u2 Schreibweise
  let m = s.match(/^(\d+)([kKMmRruµnpG])(\d+)$/);
  if (m) s = m[1] + '.' + m[3] + (m[2] === 'R' || m[2] === 'r' ? '' : m[2]);
  m = s.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)(.*)$/);
  if (!m) return NaN;
  let v = parseFloat(m[1]);
  const suf = m[2];
  const map = { T: 1e12, G: 1e9, M: 1e6, k: 1e3, K: 1e3, m: 1e-3, u: 1e-6, 'µ': 1e-6, n: 1e-9, p: 1e-12 };
  if (/^meg/i.test(suf)) v *= 1e6;
  else if (suf.length && map[suf[0]] !== undefined) v *= map[suf[0]];
  return v;
}

const ptKey = (x, y) => x + ',' + y;

// ---------- LU-Zerlegung mit Spaltenpivotsuche ----------
function luFactor(a, n, piv) {
  for (let k = 0; k < n; k++) {
    let p = k, mx = Math.abs(a[k][k]);
    for (let i = k + 1; i < n; i++) { const v = Math.abs(a[i][k]); if (v > mx) { mx = v; p = i; } }
    if (mx < 1e-18) return false;
    if (p !== k) { const t = a[p]; a[p] = a[k]; a[k] = t; }
    piv[k] = p;
    const rk = a[k], d = rk[k];
    for (let i = k + 1; i < n; i++) {
      const ri = a[i];
      if (ri[k] === 0) continue;
      const f = (ri[k] /= d);
      for (let j = k + 1; j < n; j++) ri[j] -= f * rk[j];
    }
  }
  return true;
}

function luSolve(a, n, piv, b) {
  for (let k = 0; k < n; k++) { const p = piv[k]; if (p !== k) { const t = b[p]; b[p] = b[k]; b[k] = t; } }
  for (let i = 1; i < n; i++) { const ri = a[i]; let s = b[i]; for (let j = 0; j < i; j++) s -= ri[j] * b[j]; b[i] = s; }
  for (let i = n - 1; i >= 0; i--) { const ri = a[i]; let s = b[i]; for (let j = i + 1; j < n; j++) s -= ri[j] * b[j]; b[i] = s / ri[i]; }
}

// pn-Übergang Spannungsbegrenzung (SPICE pnjlim)
function pnjlim(vnew, vold, vt, vcrit) {
  if (vnew > vcrit && Math.abs(vnew - vold) > 2 * vt) {
    if (vold > 0) {
      const arg = 1 + (vnew - vold) / vt;
      vnew = arg > 0 ? vold + vt * Math.log(arg) : vcrit;
    } else {
      vnew = vt * Math.log(Math.max(vnew / vt, 1e-30));
    }
  }
  return vnew;
}

// ---------- Simulator ----------
class Sim {
  constructor() {
    this.els = [];
    this.dt = 5e-6;
    this.integ = 'gear';
    this.t = 0;
    this.err = null;
    this.warn = null;
    this.needAnalyze = true;
    this.gmin = 1e-9;
    this.n = 0;
    this.x = new Float64Array(0);
    this.stepCount = 0;
  }

  setDt(dt) { if (dt > 0 && dt !== this.dt) { this.dt = dt; this.matrixDirty = true; } }

  reset() {
    this.t = 0; this.err = null; this.warn = null; this.stepCount = 0;
    for (const e of this.els) { e.reset(); e.curPos = 0; }
    this.needAnalyze = true;
  }

  analyze() {
    const els = this.els;
    const parent = new Map();
    const add = k => { if (!parent.has(k)) parent.set(k, k); };
    const find = k => {
      let r = k; while (parent.get(r) !== r) r = parent.get(r);
      let c = k; while (parent.get(c) !== r) { const nx = parent.get(c); parent.set(c, r); c = nx; }
      return r;
    };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent.set(a, b); };

    for (const e of els) {
      e._pts = e.getPts();
      e._keys = e._pts.map(p => ptKey(p[0], p[1]));
      for (const k of e._keys) add(k);
    }
    for (const e of els) if (e.isWire) uni(e._keys[0], e._keys[1]);

    let gnd = null;
    for (const e of els) if (e.isGround) {
      if (gnd === null) gnd = e._keys[0]; else uni(e._keys[0], gnd);
    }
    if (gnd === null) {
      const src = els.find(e => e.isSource && e._keys.length >= 2);
      if (src) gnd = src._keys[0]; // sonst: virtuelle Masse
    }
    const nodeOf = new Map();
    let nn = 1;
    if (gnd !== null) nodeOf.set(find(gnd), 0);

    this.ptCount = new Map();
    for (const e of els) {
      if (e.noConn) continue;
      for (const k of e._keys) this.ptCount.set(k, (this.ptCount.get(k) || 0) + 1);
    }

    for (const e of els) {
      e.nodes = [];
      for (const k of e._keys) {
        const r = find(k);
        let n = nodeOf.get(r);
        if (n === undefined) { n = nn++; nodeOf.set(r, n); }
        e.nodes.push(n);
      }
      for (let i = 0; i < (e.numInternal || 0); i++) e.nodes.push(nn++);
    }
    let nvs = 0;
    for (const e of els) { e.vsBase = nvs; nvs += e.vsCount || 0; }
    this.nNodes = nn;
    this.nvs = nvs;
    const n = nn - 1 + nvs;
    const oldX = this.x;
    this.n = n;
    this.A0 = []; this.A = [];
    for (let i = 0; i < n; i++) { this.A0.push(new Float64Array(n)); this.A.push(new Float64Array(n)); }
    this.rhs0 = new Float64Array(n);
    this.b = new Float64Array(n);
    this.x = new Float64Array(n);
    if (oldX.length === n) this.x.set(oldX);
    this.piv = new Int32Array(n);
    this.nlEls = els.filter(e => e.nonlinear);
    this.nonlinear = this.nlEls.length > 0;
    this.matrixDirty = true;
    this.luOk = false;
    this.needAnalyze = false;
    this.err = null;
    this._buildWireNets(els);
    for (const e of els) if (e.afterAnalyze) e.afterAnalyze(this);
  }

  _buildWireNets(els) {
    const adj = new Map();
    const wires = els.filter(e => e.isWire);
    for (const w of wires) {
      w.cur = 0;
      const [a, b] = w._keys;
      if (a === b) continue;
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push([w, b]); adj.get(b).push([w, a]);
    }
    const gndKeys = new Set(els.filter(e => e.isGround).map(e => e._keys[0]));
    const seen = new Set();
    const order = [];
    const roots = [...adj.keys()].sort((x, y) => (gndKeys.has(y) ? 1 : 0) - (gndKeys.has(x) ? 1 : 0));
    const usedW = new Set();
    for (const r of roots) {
      if (seen.has(r)) continue;
      seen.add(r);
      const q = [r];
      while (q.length) {
        const p = q.shift();
        for (const [w, c] of adj.get(p)) {
          if (usedW.has(w)) continue;
          usedW.add(w);
          if (seen.has(c)) continue; // Masche -> Strom 0
          seen.add(c); q.push(c);
          order.push([w, p, c]);
        }
      }
    }
    this.wireOrder = order;
    this.wireEls = wires;
  }

  computeWireCurrents() {
    if (!this.wireOrder || !this.wireOrder.length) return;
    const inj = new Map();
    for (const e of this.els) {
      if (e.isWire || e.noConn) continue;
      const ks = e._keys;
      for (let k = 0; k < ks.length; k++) {
        const c = e.termCurrent(k);
        if (c) inj.set(ks[k], (inj.get(ks[k]) || 0) + c);
      }
    }
    for (const w of this.wireEls) w.cur = 0;
    for (let i = this.wireOrder.length - 1; i >= 0; i--) {
      const [w, p, c] = this.wireOrder[i];
      const f = inj.get(c) || 0;
      w.cur = (w._keys[0] === p) ? f : -f;
      inj.set(p, (inj.get(p) || 0) + f);
    }
  }

  // ----- Stempel-Helfer (Knotenindex 0 = Masse) -----
  v(n) { return n === 0 ? 0 : this.x[n - 1]; }
  vsRow(k) { return this.nNodes - 1 + k; }
  vsI(k) { return this.x[this.nNodes - 1 + k]; }
  addM(r, c, val) { if (r > 0 && c > 0) this.M[r - 1][c - 1] += val; }
  addRaw(r, c, val) { if (r >= 0 && c >= 0) this.M[r][c] += val; }
  stampG(a, b, g) {
    const M = this.M;
    if (a > 0) { M[a - 1][a - 1] += g; if (b > 0) M[a - 1][b - 1] -= g; }
    if (b > 0) { M[b - 1][b - 1] += g; if (a > 0) M[b - 1][a - 1] -= g; }
  }
  // Strom i fließt durch das Bauteil von a nach b (wird in Knoten b eingespeist)
  stampCur(a, b, i) { if (a > 0) this.R[a - 1] -= i; if (b > 0) this.R[b - 1] += i; }
  addR(node, val) { if (node > 0) this.R[node - 1] += val; }
  // Spannungsquelle: V(pos) - V(neg) = v
  stampVSmat(neg, pos, k) {
    const r = this.nNodes - 1 + k, M = this.M;
    if (pos > 0) { M[r][pos - 1] += 1; M[pos - 1][r] += 1; }
    if (neg > 0) { M[r][neg - 1] -= 1; M[neg - 1][r] -= 1; }
  }
  stampVSval(k, v) { this.R[this.nNodes - 1 + k] += v; }

  step() {
    if (this.needAnalyze) this.analyze();
    if (this.err) return false;
    const els = this.els, n = this.n;
    if (n === 0) { this.t += this.dt; return true; }
    for (const e of els) if (e.startStep) e.startStep(this);
    if (this.matrixDirty) {
      this.M = this.A0;
      for (let i = 0; i < n; i++) this.A0[i].fill(0);
      for (const e of els) if (e.stamp) e.stamp(this);
      for (let i = 0; i < this.nNodes - 1; i++) this.A0[i][i] += this.gmin;
      this.matrixDirty = false;
      this.luOk = false;
    }
    this.R = this.rhs0;
    this.rhs0.fill(0);
    for (const e of els) if (e.stampRHS) e.stampRHS(this);

    const A = this.A, A0 = this.A0, b = this.b, x = this.x;
    if (!this.nonlinear) {
      if (!this.luOk) {
        for (let i = 0; i < n; i++) A[i].set(A0[i]);
        if (!luFactor(A, n, this.piv)) return this._singular();
        this.luOk = true;
      }
      b.set(this.rhs0);
      luSolve(A, n, this.piv, b);
      x.set(b);
    } else {
      let ok = false;
      this.M = A; this.R = b;
      for (let it = 0; it < 120; it++) {
        for (let i = 0; i < n; i++) A[i].set(A0[i]);
        b.set(this.rhs0);
        this.converged = true;
        for (const e of this.nlEls) e.stampNL(this);
        if (!luFactor(A, n, this.piv)) return this._singular();
        luSolve(A, n, this.piv, b);
        let maxd = 0;
        for (let i = 0; i < n; i++) {
          const d = Math.abs(b[i] - x[i]);
          if (d > 1e-7 + 1e-6 * Math.abs(b[i])) this.converged = false;
          if (d > maxd) maxd = d;
        }
        if (!isFinite(maxd)) { this.err = 'Numerischer Fehler (NaN) – Schaltung prüfen'; return false; }
        x.set(b);
        if (this.converged && it > 0) { ok = true; break; }
      }
      this.luOk = false;
      if (!ok) this.warn = 'Newton-Verfahren konvergiert nicht vollständig';
    }
    for (const e of els) if (e.update) e.update(this);
    this.t += this.dt;
    this.stepCount++;
    return true;
  }

  _singular() {
    this.err = 'Schaltung nicht lösbar: Kurzschluss von Spannungsquellen oder Masche aus Quellen/Spulen?';
    return false;
  }
}

if (typeof module !== 'undefined') module.exports = { Sim, fmtSI, parseSI, luFactor, luSolve, pnjlim, GRID, ptKey };
