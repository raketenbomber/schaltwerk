'use strict';
/* =====================================================================
 * Schaltwerk – Bauteile (Modelle + Zeichnung)
 * ===================================================================== */

const ELS = {};            // Typ -> Klasse
function regEl(type, cls) { cls.type = type; ELS[type] = cls; }

// ---------- Zeichenhelfer ----------
const D = {
  ctx: null, vr: 5, sel: false, showV: true, showVals: true, sym: 'din', glowOnly: false,
  colSel: '#4fc3ff', colNeutral: '#c3cbd6', colText: '#dfe6ee', colBody: '#1c232d',
  colMut: '#7f8b99', colVal: '#9fb0c2', colName: '#ffd479', colPin: '#b9c7d6', colMech: '#6b7785', colText2: '#cfd8e3',
  colChip: '#16212c', colChip2: '#24384a', colOff: '#1d2a36', colDot: '#ffe14d', colAcc: '#ffab91',
  vBase: [140, 148, 160], vPos: [40, 225, 90], vNeg: [245, 70, 70],
  THEMES: {
    dark: {
      colSel: '#4fc3ff', colNeutral: '#c3cbd6', colText: '#dfe6ee', colBody: '#1c232d', colMut: '#7f8b99', colVal: '#9fb0c2', colName: '#ffd479',
      colPin: '#b9c7d6', colMech: '#6b7785', colText2: '#cfd8e3', colChip: '#16212c', colChip2: '#24384a', colOff: '#1d2a36', colDot: '#ffe14d', colAcc: '#ffab91',
      vBase: [140, 148, 160], vPos: [40, 225, 90], vNeg: [245, 70, 70],
      bg: '#0f141a', grid: '#243040', post: '#c3cbd6', postOpen: '#e57373', empty: '#6f8093', empty2: '#56657a',
      scBg: '#0b0f14', scGrid: '#1d2733', scAxis: '#2c3a4a', scText: '#7f8b99', scCols: ['#ffd54f', '#4fc3ff', '#ff8a80', '#a5d6a7'],
    },
    light: {
      colSel: '#0a6cd6', colNeutral: '#3c4653', colText: '#1d2733', colBody: '#ffffff', colMut: '#6a7684', colVal: '#4d5c6c', colName: '#a35a00',
      colPin: '#2e3b49', colMech: '#8a96a3', colText2: '#2b3542', colChip: '#e9eef3', colChip2: '#cfdbe6', colOff: '#cfd8e2', colDot: '#e08a00', colAcc: '#c2410c',
      vBase: [110, 118, 130], vPos: [0, 160, 60], vNeg: [215, 35, 35],
      bg: '#f6f8fa', grid: '#cfd6de', post: '#3c4653', postOpen: '#d32f2f', empty: '#6a7684', empty2: '#8a96a3',
      scBg: '#ffffff', scGrid: '#e3e8ee', scAxis: '#c3ccd6', scText: '#6a7684', scCols: ['#d97706', '#0a6cd6', '#d32f2f', '#2e7d32'],
    },
  },
  setTheme(name) { const t = D.THEMES[name] || D.THEMES.dark; for (const k in t) D[k] = t[k]; D.theme = name; },
  vc(v) {
    if (D.sel) return D.colSel;
    if (!D.showV || v === undefined || !isFinite(v)) return D.colNeutral;
    let t = Math.max(-1, Math.min(1, v / (D.vr || 5)));
    const g = D.vBase;
    const c = t >= 0 ? D.vPos : D.vNeg;
    t = Math.abs(t);
    return `rgb(${(g[0] + (c[0] - g[0]) * t) | 0},${(g[1] + (c[1] - g[1]) * t) | 0},${(g[2] + (c[2] - g[2]) * t) | 0})`;
  },
  fg() { return D.sel ? D.colSel : D.colNeutral; },
  line(x1, y1, x2, y2, c, w = 2) {
    const ctx = D.ctx; ctx.strokeStyle = c; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  },
  poly(pts, c, w = 2, close = false, fill = null) {
    const ctx = D.ctx; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); }
  },
  circle(x, y, r, c, w = 2, fill = null) {
    const ctx = D.ctx; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); }
  },
  rect(x, y, w, h, c, lw = 2, fill = null) {
    const ctx = D.ctx;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    if (c) { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); }
  },
  text(s, x, y, o = {}) {
    const ctx = D.ctx;
    ctx.font = `${o.bold ? '600 ' : ''}${o.size || 11}px ${o.mono ? 'ui-monospace, Menlo, Consolas, monospace' : 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif'}`;
    ctx.fillStyle = o.color || (D.sel ? D.colSel : D.colText);
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.base || 'middle';
    ctx.fillText(s, x, y);
  },
  glow(x, y, r, color, a) {
    if (a <= 0.01) return;
    const ctx = D.ctx;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', Math.min(1, a).toFixed(3)));
    g.addColorStop(1, color.replace('A', '0'));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  },
  dots(x1, y1, x2, y2, pos) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    if (L < 1) return;
    const ctx = D.ctx; ctx.fillStyle = D.colDot;
    let p = ((pos % 16) + 16) % 16;
    for (; p < L; p += 16) { const t = p / L; ctx.fillRect(x1 + dx * t - 1.5, y1 + dy * t - 1.5, 3, 3); }
  },
};

// ---------- Basisklasse ----------
class El {
  constructor(x1, y1, x2, y2, p) {
    this.x1 = x1; this.y1 = y1;
    this.x2 = x2 === undefined ? x1 + 64 : x2; this.y2 = y2 === undefined ? y1 : y2;
    this.p = Object.assign({}, this.constructor.defaults(), p || {});
    this.nodes = []; this.cur = 0; this.curPos = 0; this.vsBase = 0;
    this.reset();
  }
  static defaults() { return {}; }
  static get kind() { return 'two'; }
  get type() { return this.constructor.type; }
  get kind() { return this.constructor.kind; }
  reset() { this.cur = 0; }
  getPts() {
    const k = this.constructor.kind;
    if (k === 'two') return [[this.x1, this.y1], [this.x2, this.y2]];
    if (k === 'one') return [[this.x1, this.y1]];
    if (k === 'fixed') return this.terms().map(t => this.tf(t[0], t[1]));
    return [];
  }
  vn(k) { const s = El.sim; return s && this.nodes.length > k ? s.v(this.nodes[k]) : 0; }
  vd() { return this.vn(0) - this.vn(1); }
  termCurrent(k) { return this.kind === 'two' ? (k === 0 ? this.cur : -this.cur) : 0; }
  getV() { return this.kind === 'two' ? this.vd() : this.vn(0); }
  getI() { return this.cur; }
  info() { return []; }
  label() { return this.constructor.title || this.type; }
  // feste Bauteile: lokale Koordinaten -> Welt
  tf(lx, ly) {
    if (this.p.flip) ly = -ly;
    let x = lx, y = ly;
    for (let i = 0; i < ((this.p.rot || 0) & 3); i++) { const t = x; x = -y; y = t; }
    return [this.x1 + x, this.y1 + y];
  }
  bbox() {
    const k = this.kind;
    if (k === 'fixed') {
      const b = this.constructor.box;
      const c = [this.tf(b[0], b[1]), this.tf(b[2], b[3])];
      return [Math.min(c[0][0], c[1][0]), Math.min(c[0][1], c[1][1]), Math.max(c[0][0], c[1][0]), Math.max(c[0][1], c[1][1])];
    }
    if (k === 'text') {
      const w = (this.p.text || '').length * (this.p.size || 14) * 0.55, h = (this.p.size || 14) * 1.2;
      return [this.x1, this.y1 - h / 2, this.x1 + w, this.y1 + h / 2];
    }
    return [Math.min(this.x1, this.x2) - 8, Math.min(this.y1, this.y2) - 8, Math.max(this.x1, this.x2) + 8, Math.max(this.y1, this.y2) + 8];
  }
  hitDist(x, y) {
    const k = this.kind;
    if (k === 'fixed' || k === 'text') {
      const b = this.bbox();
      if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return 0;
      return 1e9;
    }
    return segDist(x, y, this.x1, this.y1, this.x2, this.y2);
  }
  move(dx, dy) { this.x1 += dx; this.y1 += dy; this.x2 += dx; this.y2 += dy; }
  rotate() {
    if (this.kind === 'fixed') { this.p.rot = ((this.p.rot || 0) + 1) & 3; return; }
    const dx = this.x2 - this.x1, dy = this.y2 - this.y1;
    this.x2 = this.x1 - dy; this.y2 = this.y1 + dx;
  }
  flip() {
    if (this.kind === 'fixed') this.p.flip = !this.p.flip;
    else { [this.x1, this.x2] = [this.x2, this.x1]; [this.y1, this.y2] = [this.y2, this.y1]; }
  }
  // ---- 2-Pol-Zeichnung ----
  draw2(bodyLen, body) {
    const { x1, y1, x2, y2 } = this;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const bl = Math.min(bodyLen, L);
    const ux = dx / L, uy = dy / L;
    const a = (L - bl) / 2;
    const l1x = x1 + ux * a, l1y = y1 + uy * a, l2x = x2 - ux * a, l2y = y2 - uy * a;
    const v0 = this.vn(0), v1 = this.vn(1);
    D.line(x1, y1, l1x, l1y, D.vc(v0), 2.5);
    D.line(l2x, l2y, x2, y2, D.vc(v1), 2.5);
    const ctx = D.ctx;
    ctx.save();
    ctx.translate((x1 + x2) / 2, (y1 + y2) / 2);
    ctx.rotate(Math.atan2(dy, dx));
    body(ctx, bl / 2, v0, v1);
    ctx.restore();
  }
  grad(h, v0, v1) {
    if (D.sel || !D.showV) return D.fg();
    const g = D.ctx.createLinearGradient(-h, 0, h, 0);
    g.addColorStop(0, D.vc(v0)); g.addColorStop(1, D.vc(v1));
    return g;
  }
  // Wertetext seitlich neben 2-Pol
  valText(s, off = 16) {
    if (!D.showVals || !s) return;
    const { x1, y1, x2, y2 } = this;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny > 0.01 || (Math.abs(ny) < 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
    const cx = (x1 + x2) / 2 + nx * off, cy = (y1 + y2) / 2 + ny * off;
    const align = Math.abs(nx) > 0.5 ? (nx > 0 ? 'left' : 'right') : 'center';
    const lines = String(s).split('\n'), lh = 12;
    const y0 = cy - (lines.length - 1) * lh / 2 + (Math.abs(nx) <= 0.5 && lines.length > 1 ? -(lines.length - 1) * lh / 2 : 0);
    lines.forEach((l, i) => D.text(l, cx, y0 + i * lh, { align, size: 10.5, color: D.sel ? D.colSel : D.colVal }));
  }
  // +1 wenn die Beschriftungsseite der lokalen -y-Richtung entspricht
  labelSide() {
    const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny > 0.01 || (Math.abs(ny) < 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
    return (nx * dy / L - ny * dx / L) > 0 ? 1 : -1;
  }
  // ---- feste Bauteile ----
  drawFixed() {
    const ctx = D.ctx, texts = [];
    ctx.save();
    ctx.translate(this.x1, this.y1);
    ctx.rotate(((this.p.rot || 0) & 3) * Math.PI / 2);
    if (this.p.flip) ctx.scale(1, -1);
    this.body(ctx, (s, x, y, o) => texts.push([s, x, y, o || {}]));
    ctx.restore();
    for (const [s, x, y, o] of texts) { const w = this.tf(x, y); D.text(s, w[0], w[1], o); }
  }
  // Anschlussleitung Terminal k -> lokaler Punkt
  lead(k, x, y) { const t = this.terms()[k]; D.line(t[0], t[1], x, y, D.vc(this.vn(k)), 2.5); }
  nameText(T, x, y) { if (this.p.name) T(this.p.name, x, y, { bold: true, size: 11, color: D.sel ? D.colSel : D.colName }); }
}

function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/* ===================== Grundbauteile ===================== */

class Wire extends El {
  draw() { D.line(this.x1, this.y1, this.x2, this.y2, D.vc(this.vn(0)), 2.5); }
  info() { return [['U', fmtSI(this.vn(0), 'V')], ['I', fmtSI(Math.abs(this.cur), 'A')]]; }
}
Wire.prototype.isWire = true; Wire.title = 'Draht';
regEl('wire', Wire);

class Ground extends El {
  static get kind() { return 'one'; }
  draw() {
    const { x1, y1, x2, y2 } = this;
    D.line(x1, y1, x2, y2, D.vc(0), 2.5);
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const c = D.fg();
    for (let i = 0; i < 3; i++) {
      const w = 11 - i * 4, o = i * 5;
      D.line(x2 + ux * o + nx * w, y2 + uy * o + ny * w, x2 + ux * o - nx * w, y2 + uy * o - ny * w, c, 2);
    }
  }
  info() { return [['U', '0 V']]; }
  getV() { return 0; }
}
Ground.prototype.isGround = true; Ground.title = 'Masse'; Ground.defDir = [0, 32];
regEl('ground', Ground);

// ----- Quellen -----
function waveVal(p, t) {
  const w = p.wf || 'dc', V = +p.V, f = +p.f || 0, b = +p.bias || 0;
  const ph = (+p.phase || 0) * Math.PI / 180;
  if (w === 'dc') return V + b;
  const x = ((f * t + ph / (2 * Math.PI)) % 1 + 1) % 1;
  switch (w) {
    case 'sine': return b + V * Math.sin(2 * Math.PI * f * t + ph);
    case 'square': return b + (x < (+p.duty || 0.5) ? V : -V);
    case 'pulse': return b + (x < (+p.duty || 0.5) ? V : 0);
    case 'tri': return b + V * (x < 0.5 ? 4 * x - 1 : 3 - 4 * x);
    case 'saw': return b + V * (2 * x - 1);
  }
  return V;
}
const WF_OPTS = [['dc', 'Gleichspannung'], ['sine', 'Sinus'], ['square', 'Rechteck (±)'], ['pulse', 'Puls (0…V)'], ['tri', 'Dreieck'], ['saw', 'Sägezahn']];
const SRC_PROPS = [
  { k: 'wf', l: 'Signalform', t: 'sel', o: WF_OPTS },
  { k: 'V', l: 'Spannung / Amplitude', u: 'V' },
  { k: 'f', l: 'Frequenz', u: 'Hz' },
  { k: 'bias', l: 'Offset', u: 'V' },
  { k: 'phase', l: 'Phase', u: '°' },
  { k: 'duty', l: 'Tastgrad (0…1)' },
];

class Source extends El {
  static defaults() { return { wf: 'dc', V: 5, f: 50, bias: 0, phase: 0, duty: 0.5 }; }
  volt(t) { return waveVal(this.p, t); }
  stamp(s) { s.stampVSmat(this.nodes[0], this.nodes[1], this.vsBase); }
  stampRHS(s) { s.stampVSval(this.vsBase, this.volt(s.t + s.dt)); }
  update(s) { this.cur = -s.vsI(this.vsBase); }
  draw() {
    const ac = this.p.wf !== 'dc';
    this.draw2(ac ? 40 : 16, (ctx, h, v0, v1) => {
      if (!ac) {
        D.line(-5, -8, -5, 8, D.vc(v0), 5);
        D.line(5, -16, 5, 16, D.vc(v1), 2.5);
        D.line(-h, 0, -5, 0, D.vc(v0), 2.5); D.line(5, 0, h, 0, D.vc(v1), 2.5);
      } else {
        D.circle(0, 0, 18, D.fg(), 2);
        ctx.beginPath(); ctx.strokeStyle = D.fg(); ctx.lineWidth = 1.8;
        const w = this.p.wf;
        for (let i = 0; i <= 24; i++) {
          const x = -10 + i * 20 / 24, t = i / 24;
          let y = w === 'sine' ? -Math.sin(t * 2 * Math.PI) * 7 :
            w === 'tri' ? -(t < 0.25 ? t * 4 : t < 0.75 ? 2 - t * 4 : t * 4 - 4) * 7 :
              w === 'saw' ? -(t * 2 - 1) * 7 : (t < 0.5 ? -7 : 7);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        D.text('+', 0, 0, {});
      }
    });
    const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1;
    const ux = dx / L, uy = dy / L, cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    const off = this.p.wf === 'dc' ? 13 : 26;
    let nx = -uy, ny = ux; if (ny > 0.01 || (Math.abs(ny) < 0.01 && nx > 0)) { nx = -nx; ny = -ny; }
    D.text('+', cx + ux * off - nx * 14, cy + uy * off - ny * 14, { size: 12, bold: true, color: '#ff8a80' });
    this.valText(this.p.wf === 'dc' ? fmtSI(+this.p.V + +this.p.bias, 'V') : `${fmtSI(+this.p.V, 'V')} ${fmtSI(+this.p.f, 'Hz')}`, 22);
  }
  info() { return [['U', fmtSI(this.vn(1) - this.vn(0), 'V')], ['I', fmtSI(this.cur, 'A')], ['P', fmtSI(this.cur * (this.vn(1) - this.vn(0)), 'W')]]; }
  getV() { return this.vn(1) - this.vn(0); }
}
Source.prototype.vsCount = 1; Source.prototype.isSource = true;
Source.props = SRC_PROPS;
class SrcDC extends Source { }
SrcDC.title = 'Spannungsquelle (DC)'; SrcDC.props = SRC_PROPS;
regEl('dcsrc', SrcDC);
class SrcAC extends Source { static defaults() { return { wf: 'sine', V: 5, f: 50, bias: 0, phase: 0, duty: 0.5 }; } }
SrcAC.title = 'Funktionsgenerator'; SrcAC.props = SRC_PROPS;
regEl('acsrc', SrcAC);

class Rail extends El {
  static get kind() { return 'one'; }
  static defaults() { return { wf: 'dc', V: 5, f: 50, bias: 0, phase: 0, duty: 0.5 }; }
  volt(t) { return waveVal(this.p, t); }
  stamp(s) { s.stampVSmat(0, this.nodes[0], this.vsBase); }
  stampRHS(s) { s.stampVSval(this.vsBase, this.volt(s.t + s.dt)); }
  update(s) { this.cur = s.vsI(this.vsBase); }
  termCurrent() { return this.cur; }
  draw() {
    D.line(this.x1, this.y1, this.x2, this.y2, D.vc(this.vn(0)), 2.5);
    D.circle(this.x2, this.y2, 3.5, D.fg(), 2, D.colBody);
    const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1;
    const s = this.p.wf === 'dc' ? (this.volt(0) >= 0 ? '+' : '') + fmtSI(this.volt(0), 'V') : '~' + fmtSI(+this.p.V, 'V');
    D.text(s, this.x2 + dx / L * 14, this.y2 + dy / L * 12, { bold: true, size: 11.5, align: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : 'center' });
  }
  info() { return [['U', fmtSI(this.vn(0), 'V')], ['I', fmtSI(-this.cur, 'A')]]; }
}
Rail.prototype.vsCount = 1; Rail.prototype.isSource = true;
Rail.title = 'Spannungsschiene'; Rail.props = SRC_PROPS; Rail.defDir = [0, -32];
regEl('rail', Rail);

class ISrc extends El {
  static defaults() { return { I: 0.01 }; }
  stampRHS(s) { s.stampCur(this.nodes[0], this.nodes[1], +this.p.I); }
  update() { this.cur = +this.p.I; }
  draw() {
    this.draw2(40, (ctx, h) => {
      D.circle(0, 0, 18, D.fg(), 2);
      D.line(-10, 0, 8, 0, D.fg(), 2);
      D.poly([[10, 0], [3, -5], [3, 5]], null, 0, true, D.fg());
    });
    this.valText(fmtSI(+this.p.I, 'A'), 22);
  }
  info() { return [['I', fmtSI(+this.p.I, 'A')], ['U', fmtSI(-this.vd(), 'V')]]; }
}
ISrc.title = 'Stromquelle'; ISrc.props = [{ k: 'I', l: 'Strom', u: 'A' }];
regEl('isrc', ISrc);

// ----- Widerstand -----
class Resistor extends El {
  static defaults() { return { R: 1000, name: '' }; }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[1], 1 / Math.max(1e-6, +this.p.R)); }
  update() { this.cur = this.vd() / Math.max(1e-6, +this.p.R); }
  draw() {
    this.draw2(32, (ctx, h, v0, v1) => {
      const g = this.grad(h, v0, v1);
      if (D.sym === 'din') { D.rect(-h, -6, 2 * h, 12, null, 0, D.colBody); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.strokeRect(-h, -6, 2 * h, 12); }
      else {
        ctx.beginPath(); ctx.moveTo(-h, 0);
        for (let i = 0; i < 8; i++) ctx.lineTo(-h + (i + 0.5) * h / 4, i % 2 ? 6 : -6);
        ctx.lineTo(h, 0); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.stroke();
      }
    });
    this.valText((this.p.name ? this.p.name + '  ' : '') + fmtSI(+this.p.R, 'Ω'));
  }
  info() { return [['R', fmtSI(+this.p.R, 'Ω')], ['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')], ['P', fmtSI(this.cur * this.vd(), 'W')]]; }
}
Resistor.title = 'Widerstand'; Resistor.namePrefix = 'R'; Resistor.props = [{ k: 'R', l: 'Widerstand', u: 'Ω' }, { k: 'name', l: 'Bezeichnung (z. B. R1)', t: 'text' }];
regEl('resistor', Resistor);

// ----- Kondensator / Spule -----
class Capacitor extends El {
  static defaults() { return { C: 10e-6, v0: 0 }; }
  reset() { this.v = +this.p.v0 || 0; this.vp = this.v; this.i = 0; this.cur = 0; this.ieq = 0; }
  coef(s) { return s.integ === 'be' ? 1 : s.integ === 'trap' ? 2 : 1.5; }
  stamp(s) { this.G = this.coef(s) * +this.p.C / s.dt; s.stampG(this.nodes[0], this.nodes[1], this.G); }
  startStep(s) {
    const C = +this.p.C / s.dt;
    this.ieq = s.integ === 'be' ? C * this.v : s.integ === 'trap' ? this.G * this.v + this.i : C * (2 * this.v - 0.5 * this.vp);
  }
  stampRHS(s) { s.stampCur(this.nodes[0], this.nodes[1], -this.ieq); }
  update() { this.vp = this.v; this.v = this.vd(); this.i = this.G * this.v - this.ieq; this.cur = this.i; }
  afterAnalyze(s) { this.G = this.coef(s) * +this.p.C / s.dt; }
  draw() {
    this.draw2(12, (ctx, h, v0, v1) => {
      D.line(-h, -13, -h, 13, D.vc(v0), 3); D.line(h, -13, h, 13, D.vc(v1), 3);
    });
    this.valText(fmtSI(+this.p.C, 'F'));
  }
  info() { return [['C', fmtSI(+this.p.C, 'F')], ['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')]]; }
}
Capacitor.title = 'Kondensator'; Capacitor.props = [{ k: 'C', l: 'Kapazität', u: 'F' }, { k: 'v0', l: 'Anfangsspannung', u: 'V' }];
regEl('capacitor', Capacitor);

class Inductor extends El {
  static defaults() { return { L: 1e-3, i0: 0 }; }
  reset() { this.i = +this.p.i0 || 0; this.ip = this.i; this.v = 0; this.cur = this.i; this.ieq = 0; }
  coef(s) { return s.integ === 'be' ? 1 : s.integ === 'trap' ? 2 : 1.5; }
  stamp(s) { this.G = s.dt / (this.coef(s) * +this.p.L); s.stampG(this.nodes[0], this.nodes[1], this.G); }
  startStep(s) { this.ieq = s.integ === 'be' ? this.i : s.integ === 'trap' ? this.i + this.G * this.v : (2 * this.i - 0.5 * this.ip) / 1.5; }
  stampRHS(s) { s.stampCur(this.nodes[0], this.nodes[1], this.ieq); }
  update() { this.v = this.vd(); this.ip = this.i; this.i = this.G * this.v + this.ieq; this.cur = this.i; }
  afterAnalyze(s) { this.G = s.dt / (this.coef(s) * +this.p.L); }
  draw() {
    this.draw2(32, (ctx, h, v0, v1) => {
      const g = this.grad(h, v0, v1);
      if (D.sym === 'din') { D.rect(-h, -6, 2 * h, 12, null, 0, g); }
      else {
        ctx.beginPath(); ctx.strokeStyle = g; ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) { const cx = -h + h / 4 + i * h / 2; ctx.moveTo(cx - h / 4, 0); ctx.arc(cx, 0, h / 4, Math.PI, 0); }
        ctx.stroke();
      }
    });
    this.valText(fmtSI(+this.p.L, 'H'));
  }
  info() { return [['L', fmtSI(+this.p.L, 'H')], ['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')]]; }
}
Inductor.title = 'Spule'; Inductor.props = [{ k: 'L', l: 'Induktivität', u: 'H' }, { k: 'i0', l: 'Anfangsstrom', u: 'A' }];
regEl('inductor', Inductor);

// ----- Potentiometer (3 Anschlüsse) -----
class Pot extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { R: 10000, pos: 0.5, rot: 0 }; }
  terms() { return [[-32, 0], [32, 0], [0, -32]]; }
  r1() { return Math.max(0.5, +this.p.R * this.p.pos); }
  r2() { return Math.max(0.5, +this.p.R * (1 - this.p.pos)); }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[2], 1 / this.r1()); s.stampG(this.nodes[2], this.nodes[1], 1 / this.r2()); }
  update() { this.i1 = (this.vn(0) - this.vn(2)) / this.r1(); this.i2 = (this.vn(2) - this.vn(1)) / this.r2(); this.cur = this.i1; }
  termCurrent(k) { return k === 0 ? this.i1 : k === 1 ? -this.i2 : this.i2 - this.i1; }
  setPos(v) { this.p.pos = Math.max(0, Math.min(1, v)); if (El.sim) El.sim.matrixDirty = true; }
  body(ctx, T) {
    this.lead(0, -16, 0); this.lead(1, 16, 0);
    const x = -16 + 32 * this.p.pos;
    D.rect(-16, -6, 32, 12, D.fg(), 2, D.colBody);
    const t = this.terms()[2];
    D.line(t[0], t[1], t[0], -20, D.vc(this.vn(2)), 2.5);
    D.line(t[0], -20, x, -20, D.vc(this.vn(2)), 2.5);
    D.line(x, -20, x, -9, D.vc(this.vn(2)), 2);
    D.poly([[x, -7], [x - 4, -13], [x + 4, -13]], null, 0, true, D.fg());
    if (D.showVals) T(fmtSI(+this.p.R, 'Ω') + '  ' + Math.round(this.p.pos * 100) + '%', 0, 18, { size: 10, color: D.colVal });
  }
  draw() { this.drawFixed(); }
  info() { return [['R ges.', fmtSI(+this.p.R, 'Ω')], ['Stellung', Math.round(this.p.pos * 100) + ' %'], ['U Schleifer', fmtSI(this.vn(2), 'V')]]; }
  getV() { return this.vn(2) - this.vn(1); }
}
Pot.title = 'Potentiometer'; Pot.box = [-34, -34, 34, 26]; Pot.adjust = 'pos';
Pot.props = [{ k: 'R', l: 'Gesamtwiderstand', u: 'Ω' }, { k: 'pos', l: 'Schleiferstellung', t: 'range' }];
regEl('pot', Pot);

/* ===================== Schalter ===================== */
class SwitchBase extends El {
  static defaults() { return { on: false, name: '' }; }
  reset() { this.cur = 0; this.pressed = false; }
  closed() { return !!this.p.on; }
  stamp(s) { if (this.closed()) s.stampG(this.nodes[0], this.nodes[1], 100); }
  update() { this.cur = this.closed() ? this.vd() * 100 : 0; }
  setState(v) { if (this.p.on !== v) { this.p.on = v; if (El.sim) El.sim.matrixDirty = true; } }
  info() { return [['Zustand', this.closed() ? 'geschlossen' : 'offen'], ['I', fmtSI(this.cur, 'A')]]; }
  drawSw(kind) {
    const c = this.closed(), side = this.labelSide();
    this.draw2(32, (ctx, h, v0, v1) => {
      ctx.scale(1, side);
      const col = D.fg();
      D.circle(-h, 0, 2.5, D.vc(v0), 1.5, D.vc(v0));
      if (kind === 'nc') { D.line(h, 0, h, -8, D.vc(v1), 2); }
      if (c) D.line(-h, 0, h, kind === 'nc' ? -2 : 0, col, 2.5);
      else D.line(-h, 0, h - 3, kind === 'nc' ? 10 : -12, col, 2.5);
      if (kind !== 'sw') {
        // Betätiger (Taster)
        const mx = 0, my = c ? (kind === 'nc' ? 4 : -1) : (kind === 'nc' ? 6 : -7);
        ctx.setLineDash([3, 3]); D.line(mx, my, mx, -20, col, 1.5); ctx.setLineDash([]);
        D.line(-7, -20, 7, -20, col, 2); D.line(-7, -20, -7, -16, col, 2); D.line(7, -20, 7, -16, col, 2);
      }
    });
    if (this.p.name) this.valText(this.p.name, kind === 'sw' ? 18 : 30);
  }
}
SwitchBase.prototype.interactive = true;
class Switch extends SwitchBase {
  click() { this.setState(!this.p.on); }
  draw() { this.drawSw('sw'); }
}
Switch.title = 'Schalter'; Switch.props = [{ k: 'on', l: 'Geschlossen', t: 'bool' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('switch', Switch);

class PushNO extends SwitchBase {
  closed() { return this.pressed; }
  press() { this.pressed = true; if (El.sim) El.sim.matrixDirty = true; }
  release() { this.pressed = false; if (El.sim) El.sim.matrixDirty = true; }
  draw() { this.drawSw('no'); }
}
PushNO.title = 'Taster (Schließer)'; PushNO.momentary = true; PushNO.namePrefix = 'S';
PushNO.props = [{ k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('pushno', PushNO);

class PushNC extends PushNO {
  closed() { return !this.pressed; }
  draw() { this.drawSw('nc'); }
}
PushNC.title = 'Taster (Öffner)'; PushNC.momentary = true; PushNC.namePrefix = 'S';
PushNC.props = PushNO.props;
regEl('pushnc', PushNC);

class EStop extends SwitchBase {
  closed() { return !this.p.on; }
  click() { this.setState(!this.p.on); }
  draw() {
    const c = this.closed(), side = this.labelSide();
    this.draw2(32, (ctx, h, v0, v1) => {
      ctx.scale(1, side);
      const col = D.fg();
      D.line(h, 0, h, -8, D.vc(v1), 2);
      D.circle(-h, 0, 2.5, D.vc(v0), 1.5, D.vc(v0));
      if (c) D.line(-h, 0, h, -2, col, 2.5); else D.line(-h, 0, h - 3, 10, col, 2.5);
      ctx.setLineDash([3, 3]); D.line(0, c ? 4 : 6, 0, -18, col, 1.5); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = D.sel ? D.colSel : '#e53935'; ctx.fill();
    });
    this.valText((this.p.name || 'Not-Aus') + (this.p.on ? '\nbetätigt' : ''), 32);
  }
  info() { return [['Not-Aus', this.p.on ? 'BETÄTIGT (offen)' : 'frei (geschlossen)']]; }
}
EStop.title = 'Not-Aus (Öffner, rastend)'; EStop.namePrefix = 'S';
EStop.props = [{ k: 'on', l: 'Betätigt', t: 'bool' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('estop', EStop);

class SPDT extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { pos: 0, rot: 0, name: '' }; }
  terms() { return [[-32, 0], [32, -16], [32, 16]]; }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[1 + (this.p.pos ? 1 : 0)], 100); }
  update() { this.cur = (this.vn(0) - this.vn(1 + (this.p.pos ? 1 : 0))) * 100; }
  termCurrent(k) { const a = 1 + (this.p.pos ? 1 : 0); return k === 0 ? this.cur : k === a ? -this.cur : 0; }
  click() { this.p.pos = this.p.pos ? 0 : 1; if (El.sim) El.sim.matrixDirty = true; }
  body(ctx, T) {
    this.lead(0, -12, 0); this.lead(1, 14, -16); this.lead(2, 14, 16);
    D.circle(-12, 0, 2.5, D.fg(), 1.5, D.fg());
    D.line(-12, 0, 12, this.p.pos ? 14 : -14, D.fg(), 2.5);
    this.nameText(T, 0, -26);
  }
  draw() { this.drawFixed(); }
  info() { return [['Stellung', this.p.pos ? 'unten' : 'oben']]; }
}
SPDT.prototype.interactive = true; SPDT.title = 'Wechselschalter'; SPDT.box = [-32, -22, 32, 22];
SPDT.props = [{ k: 'pos', l: 'Stellung', t: 'sel', o: [[0, 'oben'], [1, 'unten']] }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('spdt', SPDT);

/* ===================== Lasten / Messgeräte ===================== */
class Lamp extends El {
  static defaults() { return { Vn: 12, Pn: 5, color: '#ffd54f', name: '' }; }
  R() { return Math.max(1e-3, (this.p.Vn * this.p.Vn) / Math.max(1e-6, +this.p.Pn)); }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[1], 1 / this.R()); }
  update() { this.cur = this.vd() / this.R(); }
  bright() { return Math.min(1.3, Math.abs(this.cur * this.vd()) / this.p.Pn); }
  draw() {
    const b = this.bright();
    const cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    const hex = this.p.color || '#ffd54f';
    const rgb = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) || 255);
    D.glow(cx, cy, 34, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},A)`, b * 0.9);
    this.draw2(28, (ctx, h) => {
      D.circle(0, 0, 13, D.fg(), 2, b > 0.05 ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.min(1, b * 0.85 + 0.1)})` : D.colBody);
      const k = 9.2; D.line(-k, -k, k, k, D.fg(), 1.8); D.line(-k, k, k, -k, D.fg(), 1.8);
      D.line(-h, 0, -13, 0, D.fg(), 2); D.line(13, 0, h, 0, D.fg(), 2);
    });
    this.valText((this.p.name ? this.p.name + ' ' : '') + `${fmtSI(+this.p.Vn, 'V')} ${fmtSI(+this.p.Pn, 'W')}`, 22);
  }
  info() { return [['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')], ['P', fmtSI(this.cur * this.vd(), 'W')], ['Helligkeit', Math.round(Math.min(1, this.bright()) * 100) + ' %']]; }
}
Lamp.title = 'Lampe'; Lamp.props = [{ k: 'Vn', l: 'Nennspannung', u: 'V' }, { k: 'Pn', l: 'Nennleistung', u: 'W' }, { k: 'color', l: 'Farbe', t: 'color' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('lamp', Lamp);

class Motor extends El {
  static defaults() { return { R: 24, In: 1, name: '' }; }
  reset() { this.cur = 0; this.ang = 0; }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[1], 1 / Math.max(1e-3, +this.p.R)); }
  update() { this.cur = this.vd() / Math.max(1e-3, +this.p.R); }
  animate(dt) { this.ang = (this.ang + this.cur / this.p.In * dt * 12) % (Math.PI * 2); }
  draw() {
    this.draw2(36, (ctx, h) => {
      D.circle(0, 0, 17, D.fg(), 2, D.colBody);
      D.line(-h, 0, -17, 0, D.fg(), 2); D.line(17, 0, h, 0, D.fg(), 2);
      ctx.save(); ctx.rotate(this.ang);
      ctx.strokeStyle = Math.abs(this.cur) > 1e-4 ? '#64b5f6' : D.colMut; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, 12, i * 2.094, i * 2.094 + 0.8); ctx.stroke(); }
      ctx.restore();
    });
    const cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    D.text('M', cx, cy, { bold: true, size: 13 });
    this.valText(this.p.name || '', 26);
  }
  info() { return [['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')], ['Drehzahl', Math.round(Math.abs(this.cur / this.p.In) * 100) + ' % ' + (this.cur >= 0 ? '↻' : '↺')]]; }
}
Motor.title = 'Motor'; Motor.namePrefix = 'M';
Motor.props = [{ k: 'R', l: 'Wicklungswiderstand', u: 'Ω' }, { k: 'In', l: 'Nennstrom', u: 'A' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('motor', Motor);

class Voltmeter extends El {
  draw() {
    this.draw2(28, (ctx, h) => {
      D.circle(0, 0, 13, D.fg(), 2, D.colBody);
      D.line(-h, 0, -13, 0, D.fg(), 2); D.line(13, 0, h, 0, D.fg(), 2);
    });
    const cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    D.text('V', cx, cy, { bold: true, size: 12 });
    this.valText(fmtSI(this.vd(), 'V'), 22);
  }
  info() { return [['U (+ → −)', fmtSI(this.vd(), 'V')]]; }
}
Voltmeter.title = 'Voltmeter';
regEl('voltmeter', Voltmeter);

class Ammeter extends El {
  stamp(s) { s.stampVSmat(this.nodes[0], this.nodes[1], this.vsBase); }
  update(s) { this.cur = -s.vsI(this.vsBase); }
  draw() {
    this.draw2(28, (ctx, h) => {
      D.circle(0, 0, 13, D.fg(), 2, D.colBody);
      D.line(-h, 0, -13, 0, D.fg(), 2); D.line(13, 0, h, 0, D.fg(), 2);
    });
    const cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    D.text('A', cx, cy, { bold: true, size: 12 });
    this.valText(fmtSI(this.cur, 'A'), 22);
  }
  info() { return [['I', fmtSI(this.cur, 'A')]]; }
}
Ammeter.prototype.vsCount = 1; Ammeter.title = 'Amperemeter';
regEl('ammeter', Ammeter);

class TextEl extends El {
  static get kind() { return 'text'; }
  static defaults() { return { text: 'Text', size: 14 }; }
  getPts() { return []; }
  draw() {
    const lines = String(this.p.text).split('\\n');
    lines.forEach((l, i) => D.text(l, this.x1, this.y1 + i * this.p.size * 1.25, { align: 'left', size: +this.p.size, color: D.sel ? D.colSel : D.colText2 }));
  }
}
TextEl.prototype.noConn = true; TextEl.title = 'Text';
TextEl.props = [{ k: 'text', l: 'Text (\\n = Zeilenumbruch)', t: 'text' }, { k: 'size', l: 'Schriftgröße' }];
regEl('text', TextEl);

/* ===================== Halbleiter ===================== */
const VT = 0.025865;

class DiodeBase extends El {
  model() { return { Is: 1e-14, n: 1, vz: 0 }; }
  reset() { this.vlast = 0; this.cur = 0; }
  calc(vd) {
    const m = this.model(), nvt = m.n * VT;
    let e = Math.min(vd / nvt, 90);
    let I = m.Is * (Math.exp(e) - 1), G = m.Is / nvt * Math.exp(e);
    if (m.vz > 0) {
      const ez = Math.min(-(vd + m.vz) / VT, 90);
      const ex = Math.exp(ez);
      I -= m.Is * ex; G += m.Is / VT * ex;
    }
    return [I, G];
  }
  stampNL(s) {
    const m = this.model(), nvt = m.n * VT;
    const vcrit = nvt * Math.log(nvt / (Math.SQRT2 * m.Is));
    let vd = s.v(this.nodes[0]) - s.v(this.nodes[1]);
    const raw = vd;
    vd = pnjlim(vd, this.vlast, nvt, vcrit);
    if (m.vz > 0) {
      const vcz = VT * Math.log(VT / (Math.SQRT2 * m.Is));
      const un = -(vd + m.vz), uo = -(this.vlast + m.vz);
      const ul = pnjlim(un, uo, VT, vcz);
      vd = -ul - m.vz;
    }
    if (Math.abs(vd - raw) > 1e-9) s.converged = false;
    this.vlast = vd;
    let [I, G] = this.calc(vd);
    G += 1e-12;
    s.stampG(this.nodes[0], this.nodes[1], G);
    s.stampCur(this.nodes[0], this.nodes[1], I - G * vd);
  }
  update() { this.cur = this.calc(this.vd())[0]; }
  drawDiode(extra) {
    this.draw2(18, (ctx, h, v0, v1) => {
      const g = this.grad(h, v0, v1);
      D.poly([[-9, -9], [-9, 9], [9, 0]], null, 0, true, D.sel ? D.colSel : g);
      D.line(9, -10, 9, 10, D.vc(v1), 2.5);
      if (extra) extra(ctx);
    });
  }
  info() { return [['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')], ['P', fmtSI(this.cur * this.vd(), 'W')]]; }
}
DiodeBase.prototype.nonlinear = true;

class Diode extends DiodeBase {
  static defaults() { return { Is: 1e-14, n: 1 }; }
  model() { return { Is: +this.p.Is, n: +this.p.n, vz: 0 }; }
  draw() { this.drawDiode(); }
}
Diode.title = 'Diode'; Diode.props = [{ k: 'Is', l: 'Sättigungsstrom', u: 'A' }, { k: 'n', l: 'Emissionskoeffizient' }];
regEl('diode', Diode);

class Zener extends DiodeBase {
  static defaults() { return { vz: 5.6 }; }
  model() { return { Is: 1e-14, n: 1, vz: Math.max(0.1, +this.p.vz - VT * Math.log(5e-3 / 1e-14)) }; }
  draw() {
    this.drawDiode(() => { D.line(9, 10, 4, 12, D.fg(), 2); D.line(9, -10, 14, -12, D.fg(), 2); });
    this.valText('Z ' + fmtSI(+this.p.vz, 'V'));
  }
}
Zener.title = 'Z-Diode'; Zener.props = [{ k: 'vz', l: 'Z-Spannung', u: 'V' }];
regEl('zener', Zener);

const LED_COLORS = [['#ff3b30', 'Rot'], ['#34c759', 'Grün'], ['#ffcc00', 'Gelb'], ['#0a84ff', 'Blau'], ['#ffffff', 'Weiß'], ['#ff9500', 'Orange']];
class LED extends DiodeBase {
  static defaults() { return { color: '#ff3b30', vf: 2.0, imax: 0.02 }; }
  model() {
    const n = 2;
    if (this._vf !== this.p.vf) { this._vf = this.p.vf; this._is = 0.02 / Math.exp(+this.p.vf / (n * VT)); }
    return { Is: this._is, n, vz: 0 };
  }
  draw() {
    const b = Math.max(0, Math.min(1.4, this.cur / this.p.imax));
    const hex = this.p.color, rgb = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16));
    const cx = (this.x1 + this.x2) / 2, cy = (this.y1 + this.y2) / 2;
    D.glow(cx, cy, 30, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},A)`, b * 0.95);
    this.draw2(18, (ctx, h, v0, v1) => {
      D.poly([[-9, -9], [-9, 9], [9, 0]], D.fg(), 1.5, true, b > 0.03 ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.min(1, 0.25 + b)})` : D.colBody);
      D.line(9, -10, 9, 10, D.vc(v1), 2.5);
      ctx.strokeStyle = D.fg(); ctx.lineWidth = 1.3;
      for (const o of [-3, 4]) { ctx.beginPath(); ctx.moveTo(o, -11); ctx.lineTo(o + 6, -18); ctx.stroke(); D.poly([[o + 7, -19], [o + 2, -17], [o + 5, -14]], null, 0, true, D.fg()); }
    });
    if (this.cur > this.p.imax * 2.5) this.valText('⚠ Überstrom!', 22);
  }
  info() { return super.info().concat([['Helligkeit', Math.round(Math.min(1, Math.max(0, this.cur / this.p.imax)) * 100) + ' %']]); }
}
LED.title = 'LED';
LED.props = [{ k: 'color', l: 'Farbe', t: 'sel', o: LED_COLORS }, { k: 'vf', l: 'Flussspannung bei 20 mA', u: 'V' }, { k: 'imax', l: 'Nennstrom (volle Helligkeit)', u: 'A' }];
regEl('led', LED);

// ----- Bipolartransistor -----
class BJT extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { beta: 100, Is: 1e-14, rot: 0, flip: false }; }
  terms() { return [[-32, 0], [16, -32], [16, 32]]; } // B, C, E
  pol() { return this.constructor.pnp ? -1 : 1; }
  reset() { this.vbeL = 0; this.vbcL = 0; this.Ib = 0; this.Ic = 0; this.Ie = 0; }
  model(vbe, vbc) {
    const Is = +this.p.Is, bf = +this.p.beta, br = 1;
    const ebe = Math.exp(Math.min(vbe / VT, 90)), ebc = Math.exp(Math.min(vbc / VT, 90));
    const Ic = Is * (ebe - ebc) - Is / br * (ebc - 1);
    const Ib = Is / bf * (ebe - 1) + Is / br * (ebc - 1);
    const gbe = Is / VT * ebe, gbc = Is / VT * ebc;
    return { Ic, Ib, aC: gbe, cC: -gbc - gbc / br, aB: gbe / bf, cB: gbc / br };
  }
  stampNL(s) {
    const pol = this.pol(), [nB, nC, nE] = this.nodes;
    const vb = s.v(nB), vc = s.v(nC), ve = s.v(nE);
    let vbe = pol * (vb - ve), vbc = pol * (vb - vc);
    const Is = +this.p.Is, vcrit = VT * Math.log(VT / (Math.SQRT2 * Is));
    const vbe2 = pnjlim(vbe, this.vbeL, VT, vcrit), vbc2 = pnjlim(vbc, this.vbcL, VT, vcrit);
    if (Math.abs(vbe2 - vbe) > 1e-9 || Math.abs(vbc2 - vbc) > 1e-9) s.converged = false;
    vbe = vbe2; vbc = vbc2; this.vbeL = vbe; this.vbcL = vbc;
    const m = this.model(vbe, vbc);
    const rows = [
      [nB, m.Ib, m.aB, m.cB],
      [nC, m.Ic, m.aC, m.cC],
      [nE, -(m.Ib + m.Ic), -(m.aB + m.aC), -(m.cB + m.cC)],
    ];
    for (const [r, I0, a, c] of rows) {
      s.addM(r, nB, a + c); s.addM(r, nE, -a); s.addM(r, nC, -c);
      s.addR(r, -pol * (I0 - a * vbe - c * vbc));
    }
    s.stampG(nB, nE, 1e-12); s.stampG(nB, nC, 1e-12);
  }
  update() {
    const pol = this.pol();
    const vbe = pol * (this.vn(0) - this.vn(2)), vbc = pol * (this.vn(0) - this.vn(1));
    const m = this.model(Math.min(vbe, 1.2), Math.min(vbc, 1.2));
    this.Ib = pol * m.Ib; this.Ic = pol * m.Ic; this.Ie = -(this.Ib + this.Ic); this.cur = this.Ic;
  }
  termCurrent(k) { return [this.Ib, this.Ic, this.Ie][k]; }
  body(ctx, T) {
    const pnp = this.constructor.pnp;
    D.circle(4, 0, 22, D.fg(), 1.5, D.colBody);
    this.lead(0, -8, 0);
    D.line(-8, -14, -8, 14, D.fg(), 3);
    this.lead(1, 16, -20); D.line(16, -20, -8, -7, D.vc(this.vn(1)), 2.5);
    this.lead(2, 16, 20); D.line(16, 20, -8, 7, D.vc(this.vn(2)), 2.5);
    // Pfeil am Emitter
    const ax = pnp ? -4 : 12, ay = pnp ? 9 : 17.5, ang = Math.atan2(13, 24) + (pnp ? Math.PI : 0);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    D.poly([[0, 0], [-8, -4], [-8, 4]], null, 0, true, D.fg()); ctx.restore();
    if (D.showVals) T(pnp ? 'PNP' : 'NPN', -18, -20, { size: 9, color: D.colMut });
  }
  draw() { this.drawFixed(); }
  info() {
    const pol = this.pol();
    return [['Ic', fmtSI(this.Ic, 'A')], ['Ib', fmtSI(this.Ib, 'A')], ['Ube', fmtSI(this.vn(0) - this.vn(2), 'V')], ['Uce', fmtSI(this.vn(1) - this.vn(2), 'V')], ['β', this.p.beta]];
  }
  getV() { return this.vn(1) - this.vn(2); }
  getI() { return this.Ic; }
}
BJT.prototype.nonlinear = true; BJT.box = [-32, -32, 26, 32];
BJT.props = [{ k: 'beta', l: 'Stromverstärkung β' }, { k: 'Is', l: 'Sättigungsstrom', u: 'A' }, { k: 'flip', l: 'Gespiegelt', t: 'bool' }];
class NPN extends BJT { } NPN.title = 'NPN-Transistor'; NPN.pnp = false; NPN.props = BJT.props;
class PNP extends BJT { } PNP.title = 'PNP-Transistor'; PNP.pnp = true; PNP.props = BJT.props;
regEl('npn', NPN); regEl('pnp', PNP);

// ----- MOSFET -----
class MOS extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { vth: 1.5, K: 0.02, rot: 0, flip: false }; }
  terms() { return [[-32, 0], [16, -32], [16, 32]]; } // G, D, S
  pol() { return this.constructor.pmos ? -1 : 1; }
  reset() { this.id = 0; this.vgsL = 0; }
  calc(vgs, vds) {
    const vt = +this.p.vth, K = +this.p.K, lam = 0.01, vov = vgs - vt;
    if (vov <= 0) return [0, 0, 1e-9];
    if (vds < vov) {
      const f = 1 + lam * vds, base = vov * vds - vds * vds / 2;
      return [K * base * f, K * vds * f, K * (vov - vds) * f + K * base * lam + 1e-9];
    }
    const f = 1 + lam * vds;
    return [K / 2 * vov * vov * f, K * vov * f, K / 2 * vov * vov * lam + 1e-9];
  }
  stampNL(s) {
    const pol = this.pol(), [nG, nD, nS] = this.nodes;
    const vg = s.v(nG), vd = s.v(nD), vs = s.v(nS);
    let dp = nD, sp = nS, vdp = vd, vsp = vs;
    if (pol * (vd - vs) < 0) { dp = nS; sp = nD; vdp = vs; vsp = vd; }
    let vgs = pol * (vg - vsp);
    const vds = pol * (vdp - vsp);
    if (Math.abs(vgs - this.vgsL) > 1) { vgs = this.vgsL + Math.sign(vgs - this.vgsL); s.converged = false; }
    this.vgsL = vgs;
    const [id, gm, gds] = this.calc(vgs, vds);
    const c = pol * (id - gm * vgs - gds * vds);
    s.addM(dp, nG, gm); s.addM(dp, dp, gds); s.addM(dp, sp, -gm - gds); s.addR(dp, -c);
    s.addM(sp, nG, -gm); s.addM(sp, dp, -gds); s.addM(sp, sp, gm + gds); s.addR(sp, c);
  }
  update() {
    const pol = this.pol();
    let vd = this.vn(1), vs = this.vn(2), sw = false;
    if (pol * (vd - vs) < 0) { [vd, vs] = [vs, vd]; sw = true; }
    const id = this.calc(pol * (this.vn(0) - vs), pol * (vd - vs))[0] * pol;
    this.id = sw ? -id : id; this.cur = this.id;
  }
  termCurrent(k) { return k === 1 ? this.id : k === 2 ? -this.id : 0; }
  body(ctx, T) {
    const pm = this.constructor.pmos;
    D.circle(4, 0, 22, D.fg(), 1.5, D.colBody);
    this.lead(0, -10, 0);
    D.line(-10, -14, -10, 14, D.fg(), 2.5);
    for (const y of [-12, 0, 12]) D.line(-4, y - 5, -4, y + 5, D.fg(), 3);
    this.lead(1, 16, -12); D.line(16, -12, -4, -12, D.vc(this.vn(1)), 2.5);
    this.lead(2, 16, 12); D.line(16, 12, -4, 12, D.vc(this.vn(2)), 2.5);
    D.line(16, 0, -4, 0, D.vc(this.vn(2)), 2); D.line(16, 0, 16, 12, D.vc(this.vn(2)), 2);
    if (pm) D.poly([[10, 0], [3, -4], [3, 4]], null, 0, true, D.fg());
    else D.poly([[-2, 0], [5, -4], [5, 4]], null, 0, true, D.fg());
    if (D.showVals) T(pm ? 'P-MOS' : 'N-MOS', -18, -22, { size: 9, color: D.colMut });
  }
  draw() { this.drawFixed(); }
  info() { return [['Id', fmtSI(this.id, 'A')], ['Ugs', fmtSI(this.vn(0) - this.vn(2), 'V')], ['Uds', fmtSI(this.vn(1) - this.vn(2), 'V')]]; }
  getV() { return this.vn(1) - this.vn(2); }
}
MOS.prototype.nonlinear = true; MOS.box = [-32, -32, 26, 32];
MOS.props = [{ k: 'vth', l: 'Schwellspannung', u: 'V' }, { k: 'K', l: 'Steilheit K', u: 'A/V²' }, { k: 'flip', l: 'Gespiegelt', t: 'bool' }];
class NMOS extends MOS { } NMOS.title = 'N-MOSFET'; NMOS.pmos = false; NMOS.props = MOS.props;
class PMOS extends MOS { } PMOS.title = 'P-MOSFET'; PMOS.pmos = true; PMOS.props = MOS.props;
regEl('nmos', NMOS); regEl('pmos', PMOS);

// ----- Operationsverstärker -----
class OpAmp extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { vmax: 15, vmin: -15, gain: 100000, rot: 0, flip: false }; }
  terms() { return [[-32, -16], [-32, 16], [48, 0]]; } // -, +, out
  stamp(s) { const r = s.vsRow(this.vsBase), o = this.nodes[2]; if (o > 0) s.A0[o - 1][r] += 1; }
  stampNL(s) {
    const r = s.vsRow(this.vsBase), [nn, np, no] = this.nodes;
    const vd = s.v(np) - s.v(nn);
    const h = (this.p.vmax - this.p.vmin) / 2, c = (+this.p.vmax + +this.p.vmin) / 2, A = +this.p.gain;
    const th = Math.tanh(A * vd / h), f = c + h * th, df = A * (1 - th * th);
    if (no > 0) s.addRaw(r, no - 1, 1);
    if (np > 0) s.addRaw(r, np - 1, -df);
    if (nn > 0) s.addRaw(r, nn - 1, df);
    s.R[r] += f - df * vd;
  }
  update(s) { this.cur = s.vsI(this.vsBase); }
  termCurrent(k) { return k === 2 ? this.cur : 0; }
  body(ctx, T) {
    this.lead(0, -16, -16); this.lead(1, -16, 16); this.lead(2, 32, 0);
    D.poly([[-16, -30], [-16, 30], [32, 0]], D.fg(), 2, true, D.colBody);
    T('−', -9, -16, { size: 14, bold: true }); T('+', -9, 16, { size: 13, bold: true });
  }
  draw() { this.drawFixed(); }
  info() { return [['U+ − U−', fmtSI(this.vn(1) - this.vn(0), 'V')], ['Uaus', fmtSI(this.vn(2), 'V')], ['Iaus', fmtSI(-this.cur, 'A')]]; }
  getV() { return this.vn(2); }
}
OpAmp.prototype.nonlinear = true; OpAmp.prototype.vsCount = 1;
OpAmp.title = 'Operationsverstärker'; OpAmp.box = [-32, -30, 48, 30];
OpAmp.props = [{ k: 'vmax', l: 'Max. Ausgangsspannung', u: 'V' }, { k: 'vmin', l: 'Min. Ausgangsspannung', u: 'V' }, { k: 'gain', l: 'Leerlaufverstärkung' }, { k: 'flip', l: 'Eingänge tauschen (spiegeln)', t: 'bool' }];
regEl('opamp', OpAmp);

/* ===================== Digitaltechnik ===================== */
const LOGIC_PROPS = [{ k: 'vh', l: 'High-Pegel', u: 'V' }];
// Ausgangstreiber (Thevenin): Leitwert G nach Bezugsknoten, Leerlaufspannung V
function drvStamp(s, n, ref, G) { s.stampG(n, ref, G); }
function drvRHS(s, n, ref, G, V) { s.stampCur(n, ref, -G * V); }

class LogicIn extends El {
  static get kind() { return 'one'; }
  static defaults() { return { on: false, vh: 5, name: '' }; }
  stamp(s) { drvStamp(s, this.nodes[0], 0, 1 / 20); }
  stampRHS(s) { drvRHS(s, this.nodes[0], 0, 1 / 20, this.p.on ? +this.p.vh : 0); }
  update() { this.cur = (this.vn(0) - (this.p.on ? this.p.vh : 0)) / 20; }
  termCurrent() { return this.cur; }
  click() { this.p.on = !this.p.on; }
  draw() {
    D.line(this.x1, this.y1, this.x2, this.y2, D.vc(this.vn(0)), 2.5);
    D.rect(this.x2 - 10, this.y2 - 10, 20, 20, D.fg(), 2, this.p.on ? '#1f7a3a' : D.colBody);
    D.text(this.p.on ? '1' : '0', this.x2, this.y2 + 0.5, { bold: true, size: 13 });
    if (this.p.name) { const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1; D.text(this.p.name, this.x2 + dx / L * 22, this.y2 + dy / L * 18, { size: 10.5, color: D.colName }); }
  }
  info() { return [['Zustand', this.p.on ? '1 (High)' : '0 (Low)'], ['U', fmtSI(this.vn(0), 'V')]]; }
}
LogicIn.prototype.interactive = true; LogicIn.title = 'Logik-Eingang'; LogicIn.defDir = [-32, 0];
LogicIn.props = [{ k: 'on', l: 'Zustand High', t: 'bool' }, { k: 'vh', l: 'High-Pegel', u: 'V' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('logicin', LogicIn);

class LogicOut extends El {
  static get kind() { return 'one'; }
  static defaults() { return { vh: 5, name: '' }; }
  draw() {
    const on = this.vn(0) > this.p.vh / 2;
    D.line(this.x1, this.y1, this.x2, this.y2, D.vc(this.vn(0)), 2.5);
    if (on) D.glow(this.x2, this.y2, 18, 'rgba(255,80,60,A)', 0.8);
    D.circle(this.x2, this.y2, 10, D.fg(), 2, on ? '#ff5a3c' : D.colBody);
    D.text(on ? '1' : '0', this.x2, this.y2 + 0.5, { bold: true, size: 12, color: on ? '#fff' : undefined });
    if (this.p.name) { const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1; D.text(this.p.name, this.x2 + dx / L * 22, this.y2 + dy / L * 18, { size: 10.5, color: D.colName }); }
  }
  info() { return [['Zustand', this.vn(0) > this.p.vh / 2 ? '1' : '0'], ['U', fmtSI(this.vn(0), 'V')]]; }
}
LogicOut.title = 'Logik-Ausgang'; LogicOut.defDir = [32, 0];
LogicOut.props = [{ k: 'vh', l: 'High-Pegel', u: 'V' }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('logicout', LogicOut);

class Clock extends El {
  static get kind() { return 'one'; }
  static defaults() { return { f: 1, vh: 5 }; }
  st(t) { return ((t * this.p.f) % 1) < 0.5; }
  stamp(s) { drvStamp(s, this.nodes[0], 0, 1 / 20); }
  stampRHS(s) { drvRHS(s, this.nodes[0], 0, 1 / 20, this.st(s.t + s.dt) ? +this.p.vh : 0); }
  update() { this.cur = (this.vn(0) - (this.st(El.sim.t + El.sim.dt) ? this.p.vh : 0)) / 20; }
  termCurrent() { return this.cur; }
  draw() {
    D.line(this.x1, this.y1, this.x2, this.y2, D.vc(this.vn(0)), 2.5);
    D.rect(this.x2 - 12, this.y2 - 10, 24, 20, D.fg(), 2, D.colBody);
    D.poly([[this.x2 - 8, this.y2 + 5], [this.x2 - 4, this.y2 + 5], [this.x2 - 4, this.y2 - 5], [this.x2 + 3, this.y2 - 5], [this.x2 + 3, this.y2 + 5], [this.x2 + 8, this.y2 + 5]], D.fg(), 1.5);
    const dx = this.x2 - this.x1, dy = this.y2 - this.y1, L = Math.hypot(dx, dy) || 1;
    if (D.showVals) D.text(fmtSI(+this.p.f, 'Hz'), this.x2 + dx / L * 28, this.y2 + dy / L * 20 - (Math.abs(dy) < 1 ? 0 : 0), { size: 10, color: D.colVal });
  }
  info() { return [['f', fmtSI(+this.p.f, 'Hz')], ['U', fmtSI(this.vn(0), 'V')]]; }
}
Clock.title = 'Taktgeber'; Clock.defDir = [-32, 0];
Clock.props = [{ k: 'f', l: 'Frequenz', u: 'Hz' }, { k: 'vh', l: 'High-Pegel', u: 'V' }];
regEl('clock', Clock);

class Gate extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { vh: 5, rot: 0 }; }
  terms() { return this.constructor.nin === 1 ? [[-32, 0], [48, 0]] : [[-32, -16], [-32, 16], [48, 0]]; }
  reset() { this.out = false; this.cur = 0; }
  outIdx() { return this.constructor.nin; }
  inp(k) { return this.vn(k) > this.p.vh / 2; }
  startStep() { const n = this.constructor.nin, a = []; for (let i = 0; i < n; i++) a.push(this.inp(i)); this.out = this.constructor.fn(a); }
  stamp(s) { drvStamp(s, this.nodes[this.outIdx()], 0, 1 / 20); }
  stampRHS(s) { drvRHS(s, this.nodes[this.outIdx()], 0, 1 / 20, this.out ? +this.p.vh : 0); }
  update() { this.cur = (this.vn(this.outIdx()) - (this.out ? this.p.vh : 0)) / 20; }
  termCurrent(k) { return k === this.outIdx() ? this.cur : 0; }
  body(ctx, T) {
    const C = this.constructor, n = C.nin, inv = C.inv;
    if (n === 1) this.lead(0, -16, 0); else { this.lead(0, -16, -16); this.lead(1, -16, 16); }
    const ox = inv ? 38 : 32;
    this.lead(this.outIdx(), ox, 0);
    const fg = D.fg();
    if (D.sym === 'din') {
      D.rect(-16, -24, 48, 48, fg, 2, D.colBody);
      T(C.din, 8, 0, { bold: true, size: 15 });
      if (inv) D.circle(35, 0, 3.5, fg, 2, D.colBody);
    } else {
      ctx.beginPath(); ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.fillStyle = D.colBody;
      const sh = C.shape;
      if (sh === 'and') { ctx.moveTo(-16, -22); ctx.lineTo(8, -22); ctx.arc(8, 0, 22, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-16, 22); ctx.closePath(); }
      else if (sh === 'or' || sh === 'xor') { ctx.moveTo(-16, -22); ctx.quadraticCurveTo(14, -22, 32, 0); ctx.quadraticCurveTo(14, 22, -16, 22); ctx.quadraticCurveTo(-6, 0, -16, -22); }
      else { ctx.moveTo(-16, -18); ctx.lineTo(28, 0); ctx.lineTo(-16, 18); ctx.closePath(); }
      ctx.fill(); ctx.stroke();
      if (sh === 'xor') { ctx.beginPath(); ctx.moveTo(-22, -22); ctx.quadraticCurveTo(-12, 0, -22, 22); ctx.stroke(); }
      if (inv) D.circle(sh === 'not' ? 32 : 35, 0, 3.5, fg, 2, D.colBody);
    }
  }
  draw() { this.drawFixed(); }
  info() { const n = this.constructor.nin, r = []; for (let i = 0; i < n; i++) r.push(['Eingang ' + 'AB'[i], this.inp(i) ? '1' : '0']); r.push(['Ausgang', this.out ? '1' : '0']); return r; }
  getV() { return this.vn(this.outIdx()); }
}
Gate.box = [-32, -26, 48, 26]; Gate.props = LOGIC_PROPS;
function defGate(type, title, nin, fn, din, inv, shape) {
  const C = class extends Gate { };
  Object.assign(C, { title, nin, fn, din, inv, shape, box: Gate.box, props: LOGIC_PROPS });
  regEl(type, C);
}
defGate('and', 'AND', 2, a => a[0] && a[1], '&', false, 'and');
defGate('nand', 'NAND', 2, a => !(a[0] && a[1]), '&', true, 'and');
defGate('or', 'OR', 2, a => a[0] || a[1], '≥1', false, 'or');
defGate('nor', 'NOR', 2, a => !(a[0] || a[1]), '≥1', true, 'or');
defGate('xor', 'XOR', 2, a => a[0] !== a[1], '=1', false, 'xor');
defGate('not', 'NOT', 1, a => !a[0], '1', true, 'not');

class DFF extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { vh: 5, rot: 0 }; }
  terms() { return [[-32, -16], [-32, 16], [48, -16], [48, 16]]; } // D, C, Q, /Q
  reset() { this.q = false; this.lastC = false; this.c2 = 0; this.c3 = 0; }
  startStep() {
    const c = this.vn(1) > this.p.vh / 2;
    if (c && !this.lastC) this.q = this.vn(0) > this.p.vh / 2;
    this.lastC = c;
  }
  stamp(s) { drvStamp(s, this.nodes[2], 0, 0.05); drvStamp(s, this.nodes[3], 0, 0.05); }
  stampRHS(s) { drvRHS(s, this.nodes[2], 0, 0.05, this.q ? +this.p.vh : 0); drvRHS(s, this.nodes[3], 0, 0.05, this.q ? 0 : +this.p.vh); }
  update() { this.c2 = (this.vn(2) - (this.q ? this.p.vh : 0)) * 0.05; this.c3 = (this.vn(3) - (this.q ? 0 : this.p.vh)) * 0.05; }
  termCurrent(k) { return k === 2 ? this.c2 : k === 3 ? this.c3 : 0; }
  body(ctx, T) {
    this.lead(0, -16, -16); this.lead(1, -16, 16); this.lead(2, 32, -16); this.lead(3, 32, 16);
    D.rect(-16, -30, 48, 60, D.fg(), 2, D.colBody);
    D.poly([[-16, 10], [-9, 16], [-16, 22]], D.fg(), 1.5);
    T('D', -8, -16, { size: 11 }); T('C', -3, 16, { size: 10 }); T('Q', 24, -16, { size: 11 }); T('Q̄', 24, 16, { size: 11 });
  }
  draw() { this.drawFixed(); }
  info() { return [['Q', this.q ? '1' : '0']]; }
}
DFF.title = 'D-Flipflop'; DFF.box = [-32, -30, 48, 30]; DFF.props = LOGIC_PROPS;
regEl('dff', DFF);

class Seg7 extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { vh: 5, color: '#ff3b30', rot: 0 }; }
  terms() { const t = []; for (let i = 0; i < 7; i++) t.push([-32, -48 + i * 16]); return t; }
  body(ctx, T) {
    for (let i = 0; i < 7; i++) this.lead(i, -16, -48 + i * 16);
    D.rect(-16, -58, 64, 116, D.fg(), 2, '#0b0e12');
    for (let i = 0; i < 7; i++) T('abcdefg'[i], -10, -48 + i * 16, { size: 9, color: D.colMut });
    const on = i => this.vn(i) > this.p.vh / 2;
    const segs = [[6, -40, 36, -40], [38, -38, 38, -4], [38, 4, 38, 38], [6, 40, 36, 40], [4, 4, 4, 38], [4, -38, 4, -4], [6, 0, 36, 0]];
    segs.forEach((s, i) => {
      ctx.lineCap = 'round';
      D.line(s[0] + 4, s[1], s[2] + 4, s[3], on(i) ? this.p.color : '#222a33', 6);
      ctx.lineCap = 'butt';
    });
  }
  draw() { this.drawFixed(); }
}
Seg7.title = '7-Segment-Anzeige'; Seg7.box = [-32, -58, 48, 58];
Seg7.props = [{ k: 'vh', l: 'High-Pegel', u: 'V' }, { k: 'color', l: 'Farbe', t: 'sel', o: LED_COLORS }];
regEl('seg7', Seg7);

/* ===================== VPS: Relais, Schütze, Zeitrelais ===================== */
const RELAY_PROPS = [
  { k: 'name', l: 'Bezeichnung', t: 'text' },
  { k: 'Un', l: 'Spulen-Nennspannung', u: 'V' },
  { k: 'Rc', l: 'Spulenwiderstand', u: 'Ω' },
  { k: 'ts', l: 'Schaltzeit', u: 's' },
];
class RelayBase extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { name: '', Un: 24, Rc: 1000, ts: 0.005, rot: 0 }; }
  reset() { this.en = false; this.tch = null; this.ic = 0; this.cc = []; this.out = false; this.tt = null; }
  contacts() { return []; } // [[ti, tj, closedFn]]
  stamp(s) {
    s.stampG(this.nodes[0], this.nodes[1], 1 / +this.p.Rc);
    for (const [i, j, f] of this.contacts()) if (f()) s.stampG(this.nodes[i], this.nodes[j], 100);
  }
  coilLogic(s) {
    const I = Math.abs(this.vn(0) - this.vn(1)) / this.p.Rc, In = this.p.Un / this.p.Rc;
    const want = this.en ? I > 0.4 * In : I > 0.7 * In;
    if (want !== this.en) {
      if (this.tch === null) this.tch = s.t + (+this.p.ts || 0);
      if (s.t >= this.tch) { this.en = want; this.tch = null; return true; }
    } else this.tch = null;
    return false;
  }
  startStep(s) { if (this.coilLogic(s)) s.matrixDirty = true; }
  update() {
    this.ic = (this.vn(0) - this.vn(1)) / this.p.Rc;
    this.cc = this.contacts().map(([i, j, f]) => f() ? (this.vn(i) - this.vn(j)) * 100 : 0);
  }
  termCurrent(k) {
    if (k === 0) return this.ic; if (k === 1) return -this.ic;
    let c = 0;
    this.contacts().forEach(([i, j], n) => { if (i === k) c += this.cc[n] || 0; if (j === k) c -= this.cc[n] || 0; });
    return c;
  }
  drawCoil(x, T, label) {
    this.lead(0, x, -12); this.lead(1, x, 12);
    D.rect(x - 12, -12, 24, 24, D.fg(), 2, this.en ? '#2e7d32' : D.colBody);
    if (label) T(label, x, 0, { size: 9, bold: true });
    T('A1', x - 20, -26, { size: 8.5, color: D.colMut }); T('A2', x - 20, 26, { size: 8.5, color: D.colMut });
  }
  // Schließer/Öffner vertikal bei x zwischen Terminal i (oben) und j (unten)
  drawContact(x, i, j, closed, nc, ti, tj, T) {
    this.lead(i, x, -12); this.lead(j, x, 12);
    const c = D.fg();
    D.circle(x, 12, 2, c, 1.5, c);
    if (nc) D.line(x, -12, x + 9, -12, D.vc(this.vn(i)), 2);
    if (closed) D.line(x, 12, nc ? x + 8 : x + 1, -12, c, 2.5);
    else D.line(x, 12, nc ? x - 2 : x - 12, nc ? -6 : -9, c, 2.5);
    T(ti, x - 9, -26, { size: 8.5, color: D.colMut }); T(tj, x - 9, 26, { size: 8.5, color: D.colMut });
  }
  info() { return [['Spule', this.en ? 'angezogen' : 'abgefallen'], ['I Spule', fmtSI(this.ic, 'A')], ['U Spule', fmtSI(this.vn(0) - this.vn(1), 'V')]]; }
  getV() { return this.vn(0) - this.vn(1); }
  getI() { return this.ic; }
  draw() { this.drawFixed(); }
}

class Relay extends RelayBase {
  // A1, A2, 11 (COM), 12 (NC), 14 (NO)
  terms() { return [[-32, -32], [-32, 32], [48, 32], [32, -32], [64, -32]]; }
  contacts() { return [[2, 3, () => !this.en], [2, 4, () => this.en]]; }
  body(ctx, T) {
    this.drawCoil(-32, T, '');
    this.lead(2, 48, 12); this.lead(3, 32, -12); this.lead(4, 64, -12);
    const c = D.fg();
    D.circle(48, 12, 2, c, 1.5, c);
    D.line(48, 12, this.en ? 62 : 34, -10, c, 2.5);
    D.line(32, -12, 38, -12, D.vc(this.vn(3)), 2);
    ctx.setLineDash([3, 3]); D.line(-20, 0, this.en ? 55 : 41, 0, D.colMech, 1.2); ctx.setLineDash([]);
    T('11', 58, 30, { size: 8.5, color: D.colMut }); T('12', 22, -26, { size: 8.5, color: D.colMut }); T('14', 74, -26, { size: 8.5, color: D.colMut });
    this.nameText(T, -32, -46);
  }
}
Relay.title = 'Relais (1 Wechsler)'; Relay.box = [-46, -40, 70, 40]; Relay.namePrefix = 'K'; Relay.props = RELAY_PROPS;
regEl('relay', Relay);

class Contactor extends RelayBase {
  // A1, A2, 13,14 (NO), 23,24 (NO), 31,32 (NC)
  terms() { return [[-48, -32], [-48, 32], [0, -32], [0, 32], [32, -32], [32, 32], [64, -32], [64, 32]]; }
  contacts() { return [[2, 3, () => this.en], [4, 5, () => this.en], [6, 7, () => !this.en]]; }
  body(ctx, T) {
    this.drawCoil(-48, T, '');
    this.drawContact(0, 2, 3, this.en, false, '13', '14', T);
    this.drawContact(32, 4, 5, this.en, false, '23', '24', T);
    this.drawContact(64, 6, 7, !this.en, true, '31', '32', T);
    ctx.setLineDash([3, 3]); D.line(-36, 0, 70, 0, D.colMech, 1.2); ctx.setLineDash([]);
    this.nameText(T, -48, -46);
  }
}
Contactor.title = 'Schütz (2 S + 1 Ö)'; Contactor.box = [-62, -40, 76, 40]; Contactor.namePrefix = 'K'; Contactor.props = RELAY_PROPS;
regEl('contactor', Contactor);

class TimerRelay extends RelayBase {
  static defaults() { return { name: '', Un: 24, Rc: 1000, ts: 0.005, mode: 'ton', T: 2, rot: 0 }; }
  // A1, A2, 15 (COM), 16 (NC), 18 (NO)
  terms() { return [[-32, -32], [-32, 32], [48, 32], [32, -32], [64, -32]]; }
  contacts() { return [[2, 3, () => !this.out], [2, 4, () => this.out]]; }
  startStep(s) {
    const prev = this.en;
    this.coilLogic(s);
    let out = this.out;
    if (this.p.mode === 'ton') {
      if (this.en && !prev) this.tt = s.t;
      if (!this.en) { out = false; this.tt = null; }
      else if (this.tt !== null && s.t - this.tt >= this.p.T) out = true;
    } else {
      if (this.en) { out = true; this.tt = null; }
      else if (prev && !this.en) this.tt = s.t;
      if (!this.en && this.tt !== null && s.t - this.tt >= this.p.T) { out = false; this.tt = null; }
    }
    if (out !== this.out) { this.out = out; s.matrixDirty = true; }
  }
  remaining() { return this.tt !== null && El.sim ? Math.max(0, this.p.T - (El.sim.t - this.tt)) : null; }
  body(ctx, T) {
    this.drawCoil(-32, T, '');
    const c = D.fg();
    // Zeitglied-Kennzeichnung
    if (this.p.mode === 'ton') { D.rect(-40, -6, 16, 12, c, 1.5); D.line(-40, -6, -24, 6, c, 1); D.line(-40, 6, -24, -6, c, 1); }
    else { D.rect(-40, -6, 16, 12, c, 1.5, '#0b0e12'); }
    this.lead(2, 48, 12); this.lead(3, 32, -12); this.lead(4, 64, -12);
    D.circle(48, 12, 2, c, 1.5, c);
    D.line(48, 12, this.out ? 62 : 34, -10, c, 2.5);
    D.line(32, -12, 38, -12, D.vc(this.vn(3)), 2);
    ctx.setLineDash([3, 3]); D.line(-20, 0, this.out ? 55 : 41, 0, D.colMech, 1.2); ctx.setLineDash([]);
    T('15', 58, 30, { size: 8.5, color: D.colMut }); T('16', 22, -26, { size: 8.5, color: D.colMut }); T('18', 74, -26, { size: 8.5, color: D.colMut });
    this.nameText(T, -32, -46);
    const r = this.remaining();
    T((this.p.mode === 'ton' ? 'anzugsverz. ' : 'abfallverz. ') + fmtSI(+this.p.T, 's') + (r !== null && r > 0 ? '  ⏱ ' + r.toFixed(1) + ' s' : ''), 16, 46, { size: 9.5, color: D.colVal });
  }
  info() { const r = this.remaining(); return super.info().concat([['Kontakt', this.out ? 'geschaltet' : 'Ruhelage'], ['Restzeit', r === null ? '—' : r.toFixed(2) + ' s']]); }
}
TimerRelay.title = 'Zeitrelais'; TimerRelay.box = [-46, -40, 70, 52]; TimerRelay.namePrefix = 'K';
TimerRelay.props = RELAY_PROPS.concat([{ k: 'mode', l: 'Funktion', t: 'sel', o: [['ton', 'Anzugsverzögert (Einschaltverzögerung)'], ['tof', 'Abfallverzögert (Ausschaltverzögerung)']] }, { k: 'T', l: 'Verzögerungszeit', u: 's' }]);
regEl('timerrelay', TimerRelay);

/* ----- Aufgelöste Darstellung: Spule und Kontakte getrennt ----- */
class Coil extends El {
  static defaults() { return { name: 'K1', Un: 24, Rc: 1000, ts: 0.005, mode: 'std', T: 2 }; }
  reset() { this.en = false; this.tch = null; this.out = false; this.tt = null; this.cur = 0; }
  stamp(s) { s.stampG(this.nodes[0], this.nodes[1], 1 / +this.p.Rc); }
  update() { this.cur = this.vd() / this.p.Rc; }
  startStep(s) {
    const prev = this.en;
    if (RelayBase.prototype.coilLogic.call(this, s) && this.p.mode === 'std') { this.out = this.en; s.matrixDirty = true; }
    if (this.p.mode === 'std') return;
    let out = this.out;
    if (this.p.mode === 'ton') {
      if (this.en && !prev) this.tt = s.t;
      if (!this.en) { out = false; this.tt = null; }
      else if (this.tt !== null && s.t - this.tt >= this.p.T) out = true;
    } else {
      if (this.en) { out = true; this.tt = null; }
      else if (prev) this.tt = s.t;
      if (!this.en && this.tt !== null && s.t - this.tt >= this.p.T) { out = false; this.tt = null; }
    }
    if (out !== this.out) { this.out = out; s.matrixDirty = true; }
  }
  vn0() { return this.vn(0); }
  remaining() { return this.tt !== null && El.sim ? Math.max(0, this.p.T - (El.sim.t - this.tt)) : null; }
  draw() {
    this.draw2(28, (ctx, h) => {
      D.rect(-12, -14, 24, 28, D.fg(), 2, this.en ? '#2e7d32' : D.colBody);
      D.line(-h, 0, -12, 0, D.fg(), 2); D.line(12, 0, h, 0, D.fg(), 2);
      if (this.p.mode === 'ton') { D.rect(-12, 14, 24, 9, D.fg(), 1.5); D.line(-12, 14, 12, 23, D.fg(), 1); D.line(-12, 23, 12, 14, D.fg(), 1); }
      if (this.p.mode === 'tof') D.rect(-12, 14, 24, 9, D.fg(), 1.5, '#0b0e12');
    });
    const r = this.remaining();
    const mt = this.p.mode === 'ton' ? ' ⏵' + fmtSI(+this.p.T, 's') : this.p.mode === 'tof' ? ' ⏴' + fmtSI(+this.p.T, 's') : '';
    this.valText(this.p.name + (mt ? '\n' + mt.trim() : '') + (r !== null && r > 0 ? '\n' + r.toFixed(1) + ' s' : ''), 20);
  }
  info() {
    const r = this.remaining();
    return [['Spule', this.en ? 'angezogen' : 'abgefallen'], ['Kontakte', this.out ? 'geschaltet' : 'Ruhelage'], ['U', fmtSI(this.vd(), 'V')], ['I', fmtSI(this.cur, 'A')]].concat(this.p.mode !== 'std' ? [['Restzeit', r === null ? '—' : r.toFixed(2) + ' s']] : []);
  }
}
Coil.prototype.isCoil = true; Coil.title = 'Spule (Schütz/Relais/Zeitrelais)'; Coil.namePrefix = 'K';
Coil.props = [{ k: 'name', l: 'Bezeichnung (z. B. K1)', t: 'text' }, { k: 'mode', l: 'Funktion', t: 'sel', o: [['std', 'Schütz / Relais'], ['ton', 'Zeitrelais anzugsverzögert'], ['tof', 'Zeitrelais abfallverzögert']] }, { k: 'T', l: 'Verzögerungszeit', u: 's' },
{ k: 'Un', l: 'Nennspannung', u: 'V' }, { k: 'Rc', l: 'Spulenwiderstand', u: 'Ω' }, { k: 'ts', l: 'Schaltzeit', u: 's' }];
regEl('coil', Coil);

class Contact extends El {
  static defaults() { return { ref: 'K1', num: '13/14' }; }
  reset() { this.cur = 0; this.coil = null; }
  afterAnalyze(s) { this.coil = s.els.find(e => e.isCoil && e.p.name === this.p.ref) || null; }
  act() { return !!(this.coil && this.coil.out); }
  closed() { return this.constructor.nc ? !this.act() : this.act(); }
  stamp(s) { if (this.closed()) s.stampG(this.nodes[0], this.nodes[1], 100); }
  update() { this.cur = this.closed() ? this.vd() * 100 : 0; }
  draw() {
    const nc = this.constructor.nc, c = this.closed();
    this.draw2(28, (ctx, h, v0, v1) => {
      const col = D.fg();
      D.circle(-h, 0, 2, D.vc(v0), 1.5, D.vc(v0));
      if (nc) D.line(h, 0, h, 9, D.vc(v1), 2);
      if (c) D.line(-h, 0, h, nc ? 2 : 0, col, 2.5);
      else D.line(-h, 0, h - 2, nc ? -9 : 12, col, 2.5);
    });
    this.valText(this.p.ref + (this.coil ? '' : ' ?') + '\n' + this.p.num, 14);
  }
  info() { return [['gehört zu', this.p.ref + (this.coil ? '' : ' (Spule nicht gefunden!)')], ['Zustand', this.closed() ? 'geschlossen' : 'offen'], ['I', fmtSI(this.cur, 'A')]]; }
}
class ContactNO extends Contact { }
ContactNO.title = 'Schließer (Hilfs-/Hauptkontakt)'; ContactNO.nc = false;
ContactNO.props = [{ k: 'ref', l: 'Gehört zu Spule (z. B. K1)', t: 'text' }, { k: 'num', l: 'Klemmenbezeichnung', t: 'text' }];
regEl('contactno', ContactNO);
class ContactNC extends Contact { static defaults() { return { ref: 'K1', num: '21/22' }; } }
ContactNC.title = 'Öffner (Hilfskontakt)'; ContactNC.nc = true; ContactNC.props = ContactNO.props;
regEl('contactnc', ContactNC);

/* ===================== Freihand-Zeichnung (Stift) ===================== */
class Ink extends El {
  static get kind() { return 'ink'; }
  static defaults() { return { pts: [], color: '#ff5252', w: 3 }; }
  getPts() { return []; }
  pointsAbs() { const a = this.p.pts, o = []; for (let i = 0; i < a.length; i += 2) o.push([this.x1 + a[i], this.y1 + a[i + 1]]); return o; }
  bbox() {
    let b = [this.x1, this.y1, this.x1, this.y1];
    for (const [x, y] of this.pointsAbs()) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
    const w = (+this.p.w || 3) / 2 + 2;
    return [b[0] - w, b[1] - w, b[2] + w, b[3] + w];
  }
  hitDist(x, y) {
    const q = this.pointsAbs();
    if (q.length === 1) return Math.hypot(x - q[0][0], y - q[0][1]) - this.p.w / 2;
    let d = 1e9;
    for (let i = 1; i < q.length; i++) d = Math.min(d, segDist(x, y, q[i - 1][0], q[i - 1][1], q[i][0], q[i][1]));
    return Math.max(0, d - this.p.w / 2);
  }
  move(dx, dy) { this.x1 += dx; this.y1 += dy; this.x2 += dx; this.y2 += dy; }
  rotate() { const a = this.p.pts; for (let i = 0; i < a.length; i += 2) { const x = a[i]; a[i] = -a[i + 1]; a[i + 1] = x; } }
  flip() { const a = this.p.pts; for (let i = 0; i < a.length; i += 2) a[i] = -a[i]; }
  draw() {
    const q = this.pointsAbs(), ctx = D.ctx;
    if (!q.length) return;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (D.sel) { ctx.strokeStyle = 'rgba(79,195,255,0.45)'; ctx.lineWidth = +this.p.w + 6; strokeInk(ctx, q); }
    ctx.strokeStyle = this.p.color; ctx.fillStyle = this.p.color; ctx.lineWidth = +this.p.w;
    if (q.length === 1) { ctx.beginPath(); ctx.arc(q[0][0], q[0][1], this.p.w / 2, 0, 7); ctx.fill(); }
    else strokeInk(ctx, q);
    ctx.restore();
  }
  info() { return [['Punkte', String(this.p.pts.length / 2)], ['Farbe', this.p.color]]; }
}
function strokeInk(ctx, q) {
  ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]);
  if (q.length === 2) ctx.lineTo(q[1][0], q[1][1]);
  for (let i = 1; i < q.length - 1; i++) { const mx = (q[i][0] + q[i + 1][0]) / 2, my = (q[i][1] + q[i + 1][1]) / 2; ctx.quadraticCurveTo(q[i][0], q[i][1], mx, my); }
  if (q.length > 2) ctx.lineTo(q[q.length - 1][0], q[q.length - 1][1]);
  ctx.stroke();
}
Ink.prototype.noConn = true; Ink.title = 'Zeichnung (Stift)';
Ink.props = [{ k: 'color', l: 'Farbe', t: 'color' }, { k: 'w', l: 'Strichstärke (px)' }];
regEl('ink', Ink);

/* ===================== Messtechnik ===================== */
// Blockweise Statistik: Mittelwert, Effektivwert, Min/Max, Spitze-Spitze, Frequenz
class Meas {
  constructor() { this.res = null; this.armed = false; this.xs = []; this.reset(); }
  reset() { this.n = 0; this.min = Infinity; this.max = -Infinity; this.sum = 0; this.sq = 0; this.t0 = null; this.t = 0; }
  add(t, v) {
    if (!isFinite(v)) return;
    if (this.t0 === null) this.t0 = t;
    this.n++; this.t = t; this.sum += v; this.sq += v * v;
    if (v < this.min) this.min = v; if (v > this.max) this.max = v;
    const r = this.res;
    if (r && r.pp > 1e-6 * Math.max(1, Math.abs(r.avg))) {
      const L = r.avg, hy = r.pp * 0.1;
      if (v < L - hy) this.armed = true;
      else if (this.armed && v >= L && this.lv !== undefined && this.lv < L) {
        // Nulldurchgang linear interpoliert
        this.armed = false;
        this.xs.push(this.lt + (L - this.lv) / (v - this.lv) * (t - this.lt));
        if (this.xs.length > 6) this.xs.shift();
      }
    }
    this.lt = t; this.lv = v;
  }
  ready(win) { return this.t0 !== null && this.n >= 2 && this.t - this.t0 >= win; }
  finish() {
    const n = this.n || 1, avg = this.sum / n, ms = this.sq / n, pp = this.max - this.min;
    const x = this.xs;
    let f = 0;
    if (x.length >= 2) {
      const per = (x[x.length - 1] - x[0]) / (x.length - 1);
      if (this.t - x[x.length - 1] < 3 * per && pp > 1e-6 * Math.max(1, Math.abs(avg))) f = 1 / per;
      else if (this.t - x[x.length - 1] >= 3 * per) this.xs = [];
    }
    this.res = { min: this.min, max: this.max, avg, rms: Math.sqrt(ms), ac: Math.sqrt(Math.max(0, ms - avg * avg)), pp, f, T: this.t - this.t0 };
    this.reset();
    return this.res;
  }
}
// Messfenster: ~0,3 s Echtzeit, mindestens 50 Schritte, bei Wechselgrößen mindestens 2 Perioden
function measWindow(s, m) {
  let w = Math.max(50 * s.dt, Math.min(1, (s.speedHint || 1) * 0.3));
  // Wechselgröße ohne erkannte Frequenz: Fenster verdoppeln, bis mindestens zwei Perioden hineinpassen
  if (m && m.res) {
    const r = m.res, dyn = r.pp > 1e-3 * Math.max(1e-3, Math.abs(r.avg), r.rms);
    if (dyn && !r.f) { if (m._gT !== r) { m._gT = r; m._g = Math.min((m._g || 1) * 2, 64); } w *= m._g; }
    else m._g = 1;
  }
  if (m && m.res && m.res.f > 0) { const f = m.res.f; w = Math.max(w, 2 / f); if (w * f < 400) w = Math.ceil(w * f - 0.02) / f; w = Math.min(w, 2); } // ganze Perioden
  return w;
}

const MM_MODES = [['vdc', 'V ⎓ Gleichspannung'], ['vac', 'V ~ Wechselspannung (eff.)'], ['adc', 'A ⎓ Gleichstrom'], ['aac', 'A ~ Wechselstrom (eff.)'], ['ohm', 'Ω Widerstand'], ['cont', '🔊 Durchgangsprüfung']];
class Multimeter extends El {
  static defaults() { return { mode: 'vdc', name: '' }; }
  get vsCount() { return this.p.mode === 'adc' || this.p.mode === 'aac' ? 1 : 0; }
  reset() { this.cur = 0; this.m = new Meas(); this.val = 0; this.unit = 'V'; }
  isA() { return this.p.mode === 'adc' || this.p.mode === 'aac'; }
  isR() { return this.p.mode === 'ohm' || this.p.mode === 'cont'; }
  stamp(s) {
    if (this.isA()) s.stampVSmat(this.nodes[0], this.nodes[1], this.vsBase);
    else if (this.isR()) s.stampG(this.nodes[0], this.nodes[1], 1 / 10000);
    else s.stampG(this.nodes[0], this.nodes[1], 1e-7); // 10 MΩ Innenwiderstand
  }
  stampRHS(s) { if (this.isR()) s.stampCur(this.nodes[1], this.nodes[0], 1 / 10000); } // 1 V über 10 kΩ (Norton)
  update(s) {
    const v = this.vd();
    if (this.isA()) this.cur = -s.vsI(this.vsBase);
    else if (this.isR()) this.cur = (1 - v) / 10000 * -1;
    else this.cur = v * 1e-7;
    const x = this.isA() ? this.cur : v;
    this.m.add(s.t, x);
    if (this.m.ready(measWindow(s, this.m))) this.m.finish();
  }
  reading() {
    const r = this.m.res, mode = this.p.mode;
    if (this.isR()) {
      const v = this.vd();
      if (v > 0.99999) return { txt: 'OL', unit: 'Ω', val: Infinity };
      if (v < -0.001) return { txt: 'Fremdsp.!', unit: '', val: NaN };
      const R = 10000 * Math.max(0, v) / (1 - v);
      return { txt: fmtSI(R, 'Ω', 4), unit: 'Ω', val: R };
    }
    const unit = this.isA() ? 'A' : 'V';
    const inst = this.isA() ? this.cur : this.vd();
    let val = mode === 'vdc' || mode === 'adc' ? (r ? r.avg : inst) : (r ? r.ac : 0);
    return { txt: fmtSI(val, unit, 4), unit, val };
  }
  getV() { return this.vd(); }
  draw() {
    const { x1, y1, x2, y2 } = this;
    const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
    D.line(x1, y1, cx, cy, D.vc(this.vn(0)), 2.5);
    D.line(cx, cy, x2, y2, D.vc(this.vn(1)), 2.5);
    const rd = this.reading(), beep = this.p.mode === 'cont' && rd.val < 30;
    if (beep) D.glow(cx, cy, 44, 'rgba(255,200,0,A)', 0.7);
    D.rect(cx - 30, cy - 19, 60, 38, D.sel ? D.colSel : '#d99a00', 2, D.sel ? D.colBody : '#f2b705');
    D.rect(cx - 25, cy - 14, 50, 17, null, 0, '#c9d8b6');
    D.text(rd.txt, cx, cy - 5.5, { size: rd.txt.length > 8 ? 8.5 : 10, bold: true, mono: true, color: '#1b2a12' });
    const ml = { vdc: 'V⎓', vac: 'V~', adc: 'A⎓', aac: 'A~', ohm: 'Ω', cont: '🔊' }[this.p.mode];
    D.text(ml + (this.p.name ? ' ' + this.p.name : ''), cx, cy + 11, { size: 9.5, bold: true, color: '#2b2200' });
    // Messspitzen-Kennzeichnung
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    if (L > 70) {
      D.circle(x1 + dx / L * 8, y1 + dy / L * 8, 3, null, 0, '#e53935');
      D.circle(x2 - dx / L * 8, y2 - dy / L * 8, 3, null, 0, '#222');
    }
  }
  info() {
    const rd = this.reading(), r = this.m.res;
    const out = [['Anzeige', rd.txt], ['Modus', MM_MODES.find(m => m[0] === this.p.mode)[1]]];
    if (r && !this.isR()) { const u = this.isA() ? 'A' : 'V'; out.push(['Mittelwert', fmtSI(r.avg, u)], ['Effektivwert (AC)', fmtSI(r.ac, u)], ['Echt-Effektivwert', fmtSI(r.rms, u)], ['Spitze-Spitze', fmtSI(r.pp, u)]); if (r.f) out.push(['Frequenz', fmtSI(r.f, 'Hz')]); }
    if (this.isR()) out.push(['Hinweis', 'nur im spannungsfreien Zustand messen']);
    return out;
  }
}
Multimeter.title = 'Multimeter'; Multimeter.ownMeas = true; Multimeter.termNames = ['+ (VΩA, rot)', 'COM (schwarz)'];
Multimeter.props = [{ k: 'mode', l: 'Messbereich', t: 'sel', o: MM_MODES }, { k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('multimeter', Multimeter);

class Wattmeter extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { rot: 0, name: '' }; }
  terms() { return [[-48, 0], [48, 0], [0, 48]]; } // I ein, I aus, N (U−)
  reset() { this.cur = 0; this.mu = new Meas(); this.mi = new Meas(); this.mp = new Meas(); }
  stamp(s) { s.stampVSmat(this.nodes[0], this.nodes[1], this.vsBase); s.stampG(this.nodes[1], this.nodes[2], 1e-7); }
  update(s) {
    this.cur = -s.vsI(this.vsBase);
    const u = this.vn(1) - this.vn(2);
    this.mu.add(s.t, u); this.mi.add(s.t, this.cur); this.mp.add(s.t, u * this.cur);
    if (this.mp.ready(measWindow(s, this.mu))) { this.mu.finish(); this.mi.finish(); this.mp.finish(); }
  }
  termCurrent(k) { return k === 0 ? this.cur : k === 1 ? -this.cur : 0; }
  vals() {
    const u = this.mu.res, i = this.mi.res, p = this.mp.res;
    if (!p) { const uu = this.vn(1) - this.vn(2); return { P: uu * this.cur, U: uu, I: this.cur, S: Math.abs(uu * this.cur), pf: 1 }; }
    const S = u.rms * i.rms;
    return { P: p.avg, U: u.rms, I: i.rms, S, pf: S > 1e-12 ? p.avg / S : 1, f: u.f };
  }
  body(ctx, T) {
    this.lead(0, -30, 0); this.lead(1, 30, 0); this.lead(2, 0, 22);
    D.rect(-30, -22, 60, 44, D.fg(), 2, D.colBody);
    D.circle(0, 0, 14, D.fg(), 1.5);
    const v = this.vals();
    T('W', 0, -8, { bold: true, size: 11 });
    T(fmtSI(v.P, 'W', 3), 0, 6, { size: 9.5, mono: true, bold: true });
    T('I→', -40, -9, { size: 8.5, color: D.colMut }); T('N', 9, 34, { size: 8.5, color: D.colMut });
    this.nameText(T, 0, -32);
  }
  draw() { this.drawFixed(); }
  info() { const v = this.vals(); const r = [['Wirkleistung P', fmtSI(v.P, 'W')], ['Spannung U (eff.)', fmtSI(v.U, 'V')], ['Strom I (eff.)', fmtSI(v.I, 'A')], ['Scheinleistung S', fmtSI(v.S, 'VA')], ['Leistungsfaktor cos φ', v.pf.toFixed(3)]]; if (v.f) r.push(['Frequenz', fmtSI(v.f, 'Hz')]); return r; }
  getV() { return this.vn(1) - this.vn(2); }
}
Wattmeter.prototype.vsCount = 1;
Wattmeter.title = 'Wattmeter'; Wattmeter.ownMeas = true; Wattmeter.box = [-48, -30, 48, 48]; Wattmeter.termNames = ['I ein (Quelle)', 'I aus (Last)', 'N / U− (Bezug)'];
Wattmeter.props = [{ k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('wattmeter', Wattmeter);

class FreqCounter extends El {
  static get kind() { return 'one'; }
  static defaults() { return { name: '' }; }
  reset() { this.m = new Meas(); }
  update(s) { this.m.add(s.t, this.vn(0)); if (this.m.ready(measWindow(s, this.m))) this.m.finish(); }
  draw() {
    const { x1, y1, x2, y2 } = this;
    D.line(x1, y1, x2, y2, D.vc(this.vn(0)), 2.5);
    const r = this.m.res;
    D.rect(x2 - 34, y2 - 13, 68, 26, D.fg(), 2, '#0b0e12');
    D.text(r && r.f ? fmtSI(r.f, 'Hz', 4) : '— Hz', x2, y2 - 2, { size: 10, bold: true, mono: true, color: '#7dff9a' });
    D.text('f' + (this.p.name ? ' ' + this.p.name : ''), x2, y2 + 8, { size: 7.5, color: '#7f8b99' });
  }
  info() {
    const r = this.m.res;
    if (!r) return [['Frequenz', 'misst …']];
    const duty = r.pp > 1e-6 ? null : null;
    return [['Frequenz', r.f ? fmtSI(r.f, 'Hz') : '— (kein Wechselsignal)'], ['Periodendauer', r.f ? fmtSI(1 / r.f, 's') : '—'], ['Spitze-Spitze', fmtSI(r.pp, 'V')], ['Mittelwert', fmtSI(r.avg, 'V')], ['Effektivwert', fmtSI(r.rms, 'V')], ['Min / Max', fmtSI(r.min, 'V') + ' / ' + fmtSI(r.max, 'V')]];
  }
}
FreqCounter.title = 'Frequenzzähler'; FreqCounter.ownMeas = true; FreqCounter.defDir = [0, -48]; FreqCounter.termNames = ['Messeingang'];
FreqCounter.props = [{ k: 'name', l: 'Bezeichnung', t: 'text' }];
regEl('freqcounter', FreqCounter);

const PROBE_COLS = { dark: ['#ffd54f', '#4fc3ff', '#ff8a80', '#a5d6a7'], light: ['#d97706', '#0a6cd6', '#d32f2f', '#2e7d32'] };
class Probe extends El {
  static get kind() { return 'one'; }
  static defaults() { return { ch: 1, q: 'v' }; }
  col() { return (PROBE_COLS[D.theme] || PROBE_COLS.dark)[((this.p.ch || 1) - 1) & 3]; }
  draw() {
    const { x1, y1, x2, y2 } = this;
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const c = D.sel ? D.colSel : this.col();
    D.line(x1, y1, x1 + ux * 10, y1 + uy * 10, D.vc(this.vn(0)), 2.5);
    D.line(x1 + ux * 10, y1 + uy * 10, x2, y2, c, 4);
    D.circle(x1, y1, 3, c, 2);
    D.rect(x2 - 15, y2 - 9, 30, 18, c, 2, D.colBody);
    D.text('CH' + this.p.ch, x2, y2 + 0.5, { size: 9.5, bold: true, color: c });
  }
  info() { return [['Kanal', 'CH' + this.p.ch], ['U gegen Masse', fmtSI(this.vn(0), 'V')]]; }
}
Probe.prototype.isProbe = true; Probe.title = 'Oszilloskop-Tastkopf'; Probe.defDir = [32, -32]; Probe.termNames = ['Tastspitze'];
Probe.props = [{ k: 'ch', l: 'Kanal', t: 'sel', o: [[1, 'CH1'], [2, 'CH2'], [3, 'CH3'], [4, 'CH4']] }];
regEl('probe', Probe);

// Anschlussnamen für die Datenbox
SrcDC.termNames = SrcAC.termNames = ['−', '+'];
Diode.termNames = Zener.termNames = LED.termNames = ['Anode', 'Kathode'];
Pot.termNames = ['A', 'B', 'Schleifer'];
SPDT.termNames = ['COM', 'oben', 'unten'];
NPN.termNames = PNP.termNames = ['B (Basis)', 'C (Kollektor)', 'E (Emitter)'];
NMOS.termNames = PMOS.termNames = ['G (Gate)', 'D (Drain)', 'S (Source)'];
OpAmp.termNames = ['− (invertierend)', '+ (nicht invert.)', 'Ausgang'];
DFF.termNames = ['D', 'C (Takt)', 'Q', 'Q̄'];
Seg7.termNames = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
Relay.termNames = ['A1', 'A2', '11 (COM)', '12 (Öffner)', '14 (Schließer)'];
Contactor.termNames = ['A1', 'A2', '13', '14', '23', '24', '31', '32'];
TimerRelay.termNames = ['A1', 'A2', '15 (COM)', '16 (Öffner)', '18 (Schließer)'];
Coil.termNames = ['A1', 'A2'];
for (const t of ['and', 'nand', 'or', 'nor', 'xor']) ELS[t].termNames = ['A', 'B', 'Y'];
ELS.not.termNames = ['A', 'Y'];

if (typeof module !== 'undefined') module.exports = { ELS, El, D };
