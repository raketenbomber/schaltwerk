'use strict';
/* =====================================================================
 * Schaltwerk – Basic-Mikrocontroller (Arduino-ähnlich)
 * Arduino-C wird in JavaScript-Generatoren übersetzt, damit delay()
 * die Simulation nicht blockiert.
 * ===================================================================== */

const MCU_PIN_NAMES = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13', 'A0', 'A1', '5V', 'GND'];
const MCU_IO = 14, MCU_5V = 14, MCU_GND = 15;
const MCU_R_OUT = 25, MCU_R_PULLUP = 30000;

function pinToIdx(pin) {
  pin = Number(pin);
  if (pin >= 2 && pin <= 13) return pin - 2;
  if (pin === 14 || pin === 15) return pin - 2; // A0, A1
  return -1;
}

const MCU_DEFAULT_CODE = `// Blink – die eingebaute LED an Pin 13 blinkt
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("an");
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`;

// ---------- Arduino-C -> JS ----------
function matchParen(s, i) {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    const ch = s[j];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch; j++;
      while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; }
      continue;
    }
    if (ch === '/' && s[j + 1] === '/') { while (j < s.length && s[j] !== '\n') j++; continue; }
    if (ch === '/' && s[j + 1] === '*') { const e = s.indexOf('*/', j + 2); j = e < 0 ? s.length : e + 1; continue; }
    if (ch === '(') d++;
    else if (ch === ')') { d--; if (d === 0) return j; }
  }
  return -1;
}

function splitTop(s, sep) {
  const out = []; let d = 0, last = 0;
  for (let j = 0; j < s.length; j++) {
    const ch = s[j];
    if (ch === '"' || ch === "'") { const q = ch; j++; while (j < s.length && s[j] !== q) { if (s[j] === '\\') j++; j++; } continue; }
    if (ch === '(' || ch === '[' || ch === '{') d++;
    else if (ch === ')' || ch === ']' || ch === '}') d--;
    else if (ch === sep && d === 0) { out.push(s.slice(last, j)); last = j + 1; }
  }
  out.push(s.slice(last));
  return out;
}

function wrapCalls(src, names, wrapper) {
  if (!names.length) return src;
  const re = new RegExp('(^|[^\\w.$])(' + names.join('|') + ')\\s*\\(', 'g');
  const hits = []; let m;
  while ((m = re.exec(src))) {
    hits.push({ start: m.index + m[1].length, name: m[2], paren: m.index + m[0].length - 1 });
    re.lastIndex = m.index + m[0].length - 1;
  }
  for (let k = hits.length - 1; k >= 0; k--) {
    const h = hits[k];
    const before = src.slice(Math.max(0, h.start - 14), h.start);
    if (/function\*?\s*$/.test(before)) continue;
    const end = matchParen(src, h.paren);
    if (end < 0) continue;
    src = src.slice(0, h.start) + wrapper(h.name, src.slice(h.start, end + 1), src.slice(h.paren + 1, end)) + src.slice(end + 1);
  }
  return src;
}

function guardLoops(src) {
  const re = /(^|[^\w.$])(while|for)\s*\(/g;
  const hits = []; let m;
  while ((m = re.exec(src))) { hits.push({ kw: m[2], paren: m.index + m[0].length - 1 }); re.lastIndex = m.index + m[0].length - 1; }
  const G = '__c++%2000===1999?(yield 0):0';
  for (let k = hits.length - 1; k >= 0; k--) {
    const h = hits[k], end = matchParen(src, h.paren);
    if (end < 0) continue;
    const inner = src.slice(h.paren + 1, end);
    let rep;
    if (h.kw === 'while') rep = `(${G}, (${inner}))`;
    else {
      const parts = splitTop(inner, ';');
      if (parts.length !== 3) continue;
      rep = `${parts[0]}; (${G}, (${parts[1].trim() || 'true'})); ${parts[2]}`;
    }
    src = src.slice(0, h.paren + 1) + rep + src.slice(end);
  }
  return src;
}

const C_TYPES = '(?:unsigned\\s+|signed\\s+)?(?:long\\s+long|long\\s+int|short\\s+int|int|long|short|float|double|bool|boolean|byte|char|word|String|size_t|u?int(?:8|16|32|64)_t)';

function arduinoToJS(src) {
  let s = '\n' + src.replace(/\r/g, '');
  // Präprozessor
  s = s.replace(/^[ \t]*#\s*include[^\n]*$/gm, '');
  s = s.replace(/^[ \t]*#\s*define\s+(\w+)\s+([^\n]+)$/gm, (a, n, v) => `const ${n} = ${v.replace(/\/\/.*$/, '').trim()};`);
  s = s.replace(/^[ \t]*#[^\n]*$/gm, '');
  // Zahlen-Endungen (1000UL, 2.5f) und Binärkonstanten (B1010)
  s = s.replace(/\b(0[xX][0-9a-fA-F]+|\d+)(?:UL|LU|ULL|LL|ul|lu|ull|ll|U|L|u|l)\b/g, '$1');
  s = s.replace(/\b(\d+\.\d*|\.\d+|\d+\.?\d*[eE][-+]?\d+)[fF]\b/g, '$1');
  s = s.replace(/\bB([01]{1,8})\b/g, '0b$1');
  // Prototypen entfernen
  s = s.replace(new RegExp(`^[ \\t]*(?:static\\s+|inline\\s+)*(?:void|${C_TYPES})\\s*[*&]?\\s+\\w+\\s*\\([^)]*\\)\\s*;`, 'gm'), '');
  // Funktionsdefinitionen
  const userFns = [];
  s = s.replace(new RegExp(`(^|[\\n;}])([ \\t]*)(?:static\\s+|inline\\s+)*(?:void|${C_TYPES})\\s*[*&]?\\s+(\\w+)\\s*\\(([^)]*)\\)\\s*(?=\\{)`, 'g'),
    (a, nl, ind, name, params) => {
      userFns.push(name);
      const ps = params.split(',').map(p => p.trim()).filter(p => p && p !== 'void')
        .map(p => { const q = p.replace(/=.*$/, '').replace(/\[\s*\d*\s*\]/g, '').trim(); const mm = q.match(/(\w+)\s*$/); return mm ? mm[1] : q; });
      return `${nl}${ind}function* ${name}(${ps.join(', ')}) `;
    });
  // Casts entfernen
  s = s.replace(/\(\s*(?:unsigned\s+)?(?:int|long|byte|float|double|char|word|bool|boolean|uint8_t|int8_t|int16_t|uint16_t|int32_t|uint32_t)\s*\)/g, '');
  // sizeof(a)/sizeof(a[0])
  s = s.replace(/sizeof\s*\(\s*(\w+)\s*\)\s*\/\s*sizeof\s*\(\s*\w+\s*\[\s*0\s*\]\s*\)/g, '$1.length');
  // Variablendeklarationen
  s = s.replace(new RegExp(`\\b(?:static\\s+|volatile\\s+|const\\s+)*${C_TYPES}\\s*[*&]?\\s+(?=[A-Za-z_])`, 'g'), 'let ');
  // Arrays
  s = s.replace(/let\s+(\w+)\s*\[\s*\w*\s*\]\s*=\s*\{([^}]*)\}/g, 'let $1 = [$2]');
  s = s.replace(/let\s+(\w+)\s*\[\s*(\w+)\s*\]\s*;/g, 'let $1 = new Array($2).fill(0);');
  // Aufrufe -> yield
  s = wrapCalls(s, ['delay', 'delayMicroseconds'], (n, call) => `(yield __${call})`);
  s = wrapCalls(s, userFns.filter(n => n !== 'delay'), (n, call) => `(yield* ${call})`);
  s = guardLoops(s);
  return { js: s, fns: userFns };
}

const MCU_API_NAMES = ['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'millis', 'micros', 'Serial',
  'map', 'constrain', 'random', 'randomSeed', 'abs', 'min', 'max', 'pow', 'sqrt', 'sq', 'sin', 'cos', 'tan', 'round', 'floor', 'ceil',
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'A0', 'A1', 'PI', 'F', 'bitRead', 'bitWrite', 'bitSet', 'bitClear', 'bit',
  'tone', 'noTone', '__delay', '__delayMicroseconds', 'print', 'lowByte', 'highByte',
  'DEC', 'HEX', 'BIN', 'OCT', 'attachInterrupt', 'detachInterrupt', 'digitalPinToInterrupt', 'interrupts', 'noInterrupts',
  'RISING', 'FALLING', 'CHANGE', 'isDigit', 'isAlpha', 'pulseIn', 'shiftOut', 'MSBFIRST', 'LSBFIRST', 'A2', 'A3', 'A4', 'A5'];

const mcuCompileCache = new Map();
function compileArduino(code) {
  if (mcuCompileCache.has(code)) return mcuCompileCache.get(code);
  const { js } = arduinoToJS(code);
  const body = `let __c = 0;\n${js}\n;return function* __main(){\n if (typeof setup === 'function') yield* setup();\n if (typeof loop !== 'function') throw new Error('Keine loop()-Funktion gefunden');\n while (true) { yield* loop(); yield 0; }\n};`;
  let factory;
  try { factory = new Function(...MCU_API_NAMES, body); }
  catch (e) { const r = { error: 'Syntaxfehler: ' + e.message, js: body }; return r; }
  const r = { factory, js: body };
  if (mcuCompileCache.size > 50) mcuCompileCache.clear();
  mcuCompileCache.set(code, r);
  return r;
}

let mcuLog = (el, txt) => { };

class MCU extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { name: 'U1', code: MCU_DEFAULT_CODE, rot: 0 }; }
  terms() {
    const t = [];
    for (let i = 0; i < 8; i++) t.push([-64, -112 + i * 32]);
    for (let i = 0; i < 8; i++) t.push([64, -112 + i * 32]);
    return t;
  }
  reset() {
    this.mode = new Array(MCU_IO).fill('in');
    this.outV = new Array(MCU_IO).fill(0);
    this.gen = null; this.err = null; this.wake = 0; this.t0 = 0; this.ser = '';
    this.ic = new Array(16).fill(0);
    this.halted = false;
    this.isr = []; this.isrOn = true;
  }
  G(i) { const m = this.mode[i]; return m === 'out' ? 1 / MCU_R_OUT : m === 'pu' ? 1 / MCU_R_PULLUP : 0; }
  Vset(i) { const m = this.mode[i]; return m === 'out' ? this.outV[i] : m === 'pu' ? 5 : 0; }
  stamp(s) {
    const g = this.nodes[MCU_GND];
    for (let i = 0; i < MCU_IO; i++) { const G = this.G(i); if (G) s.stampG(this.nodes[i], g, G); }
    s.stampG(this.nodes[MCU_5V], g, 10);
  }
  stampRHS(s) {
    const g = this.nodes[MCU_GND];
    for (let i = 0; i < MCU_IO; i++) { const G = this.G(i); if (G) s.stampCur(this.nodes[i], g, -G * this.Vset(i)); }
    s.stampCur(this.nodes[MCU_5V], g, -10 * 5);
  }
  update() {
    let sum = 0;
    for (let i = 0; i < MCU_IO; i++) { const c = this.G(i) * (this.pinV(i) - this.Vset(i)); this.ic[i] = c; sum += c; }
    const c5 = 10 * (this.pinV(MCU_5V) - 5); this.ic[MCU_5V] = c5; sum += c5;
    this.ic[MCU_GND] = -sum;
  }
  termCurrent(k) { return this.ic[k] || 0; }
  pinV(i) { return this.vn(i) - this.vn(MCU_GND); }

  boot(s) {
    const c = compileArduino(this.p.code);
    if (c.error) { this.fail(c.error); return; }
    try {
      this.gen = c.factory(...this.api(s))();
      this.t0 = s.t; this.wake = s.t;
    } catch (e) { this.fail(e.message); }
  }
  fail(msg) { this.err = msg; this.gen = null; mcuLog(this, '⚠ Fehler: ' + msg); }
  startStep(s) {
    if (this.err || this.halted) return;
    if (!this.gen) this.boot(s);
    if (this.gen && this.isr.length && this.isrOn) this.runISR();
    if (!this.gen || s.t < this.wake - 1e-12) return;
    this._sim = s;
    try {
      const r = this.gen.next();
      if (r.done) { this.halted = true; return; }
      const d = Number(r.value) || 0;
      this.wake = s.t + d;
    } catch (e) { this.fail(e.message || String(e)); }
  }
  runISR() {
    for (const r of this.isr) {
      const now = this.pinV(r.i) > 2.5, prev = r.last;
      r.last = now;
      const hit = r.mode === 3 ? (now && !prev) : r.mode === 2 ? (!now && prev) : r.mode === 1 ? now !== prev : !now;
      if (!hit) continue;
      try {
        const it = r.fn();
        if (it && typeof it.next === 'function') { let g = 0; while (!it.next().done && g++ < 100000); }
      } catch (e) { this.fail('Interrupt: ' + (e.message || e)); return; }
    }
  }
  setMode(i, m) { if (this.mode[i] !== m) { this.mode[i] = m; if (El.sim) El.sim.matrixDirty = true; } }
  api(s) {
    const self = this;
    const idx = p => { const i = pinToIdx(p); if (i < 0) throw new Error('Pin ' + p + ' existiert nicht (verfügbar: 2–13, A0, A1)'); return i; };
    const T = () => (El.sim.t - self.t0);
    const out = txt => { self.ser += txt; let nl; while ((nl = self.ser.indexOf('\n')) >= 0) { mcuLog(self, self.ser.slice(0, nl)); self.ser = self.ser.slice(nl + 1); } };
    const fmt = (v, d) => {
      if (typeof v === 'boolean') return v ? '1' : '0';
      if (typeof v !== 'number') return String(v);
      if (Number.isInteger(v) && (d === 2 || d === 8 || d === 16)) return (v >>> 0).toString(d).toUpperCase();
      if (Number.isInteger(v) && (d === undefined || d === 10)) return String(v);
      return v.toFixed(d === undefined || d === 10 ? 2 : d);
    };
    const Serial = {
      begin() { }, end() { }, available() { return 0; }, read() { return -1; }, flush() { },
      print(v, d) { out(fmt(v, d)); }, println(v, d) { out((v === undefined ? '' : fmt(v, d)) + '\n'); },
      write(v) { out(typeof v === 'number' ? String.fromCharCode(v) : String(v)); },
    };
    const api = {
      pinMode(p, m) { const i = idx(p); self.setMode(i, m === 'OUTPUT' || m === 1 ? 'out' : m === 'INPUT_PULLUP' || m === 2 ? 'pu' : 'in'); },
      digitalWrite(p, v) {
        const i = idx(p);
        if (self.mode[i] === 'out') self.outV[i] = v ? 5 : 0;
        else self.setMode(i, v ? 'pu' : 'in');
      },
      digitalRead(p) { return self.pinV(idx(p)) > 2.5 ? 1 : 0; },
      analogRead(p) { if (p >= 0 && p <= 1) p += 14; const v = self.pinV(idx(p)); return Math.max(0, Math.min(1023, Math.round(v / 5 * 1023))); },
      analogWrite(p, v) { const i = idx(p); self.setMode(i, 'out'); self.outV[i] = Math.max(0, Math.min(255, v)) / 255 * 5; },
      millis() { return Math.floor(T() * 1000); },
      micros() { return Math.floor(T() * 1e6); },
      Serial,
      map(x, a, b, c, d) { return Math.trunc((x - a) * (d - c) / (b - a) + c); },
      constrain(x, a, b) { return Math.min(b, Math.max(a, x)); },
      random(a, b) { if (b === undefined) { b = a; a = 0; } return Math.floor(a + Math.random() * (b - a)); },
      randomSeed() { }, abs: Math.abs, min: Math.min, max: Math.max, pow: Math.pow, sqrt: Math.sqrt, sq: x => x * x,
      sin: Math.sin, cos: Math.cos, tan: Math.tan, round: Math.round, floor: Math.floor, ceil: Math.ceil,
      HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, LED_BUILTIN: 13, A0: 14, A1: 15, PI: Math.PI,
      F: x => x, bitRead: (x, n) => (x >> n) & 1, bitWrite: (x, n, b) => b ? x | (1 << n) : x & ~(1 << n),
      bitSet: (x, n) => x | (1 << n), bitClear: (x, n) => x & ~(1 << n), bit: n => 1 << n,
      lowByte: x => x & 255, highByte: x => (x >> 8) & 255,
      tone() { }, noTone() { },
      __delay: ms => Math.max(0, Number(ms) || 0) / 1000,
      __delayMicroseconds: us => Math.max(0, Number(us) || 0) / 1e6,
      print: v => out(String(v) + '\n'),
      DEC: 10, HEX: 16, BIN: 2, OCT: 8, RISING: 3, FALLING: 2, CHANGE: 1, MSBFIRST: 1, LSBFIRST: 0,
      A2: 16, A3: 17, A4: 18, A5: 19,
      digitalPinToInterrupt: p => p,
      attachInterrupt(p, fn, mode) { const i = idx(p); self.isr = self.isr.filter(x => x.i !== i); self.isr.push({ i, fn, mode, last: self.pinV(i) > 2.5 }); },
      detachInterrupt(p) { const i = idx(p); self.isr = self.isr.filter(x => x.i !== i); },
      interrupts() { self.isrOn = true; }, noInterrupts() { self.isrOn = false; },
      isDigit: c => /[0-9]/.test(c), isAlpha: c => /[A-Za-z]/.test(c),
      pulseIn() { return 0; }, shiftOut() { },
    };
    return MCU_API_NAMES.map(n => api[n]);
  }
  body(ctx, T) {
    const fg = D.fg();
    D.rect(-48, -128, 96, 256, fg, 2, D.colChip);
    ctx.beginPath(); ctx.arc(0, -128, 9, 0, Math.PI); ctx.strokeStyle = fg; ctx.lineWidth = 1.5; ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const left = i < 8, y = -112 + (i % 8) * 32, x = left ? -48 : 48;
      this.lead(i, x, y);
      const io = i < MCU_IO;
      const on = io && this.mode[i] === 'out' && this.outV[i] > 0.1;
      const mx = left ? -40 : 40;
      if (io) D.circle(mx, y, 3.5, null, 0, on ? `rgba(255,170,40,${0.35 + 0.65 * this.outV[i] / 5})` : this.mode[i] === 'out' ? '#3a2a12' : D.colOff);
      T(MCU_PIN_NAMES[i], left ? -26 : 26, y, { size: 10, mono: true, color: i >= 14 ? D.colAcc : D.colPin });
    }
    // eingebaute LED (D13)
    const on13 = this.mode[11] === 'out' && this.outV[11] > 2;
    D.rect(-8, 92, 16, 9, null, 0, on13 ? '#ffb300' : '#3b2f12');
    if (on13) D.glow(0, 96, 18, 'rgba(255,180,0,A)', 0.8);
    T('L', 0, 110, { size: 8, color: D.colMut });
    T('MCU', 0, -88, { bold: true, size: 14 });
    T(this.p.name || '', 0, -70, { size: 11, color: D.colName });
    T(this.err ? '⚠ FEHLER' : this.halted ? 'beendet' : 'RUN', 0, 70, { size: 10, bold: true, color: this.err ? '#ff6b6b' : (D.theme === 'light' ? '#188a42' : '#5ee28a') });
  }
  draw() { this.drawFixed(); }
  info() {
    const r = [['Status', this.err ? 'Fehler: ' + this.err : 'läuft']];
    for (let i = 0; i < MCU_IO; i++) {
      if (this.mode[i] === 'in' && Math.abs(this.pinV(i)) < 0.01) continue;
      r.push([MCU_PIN_NAMES[i], (this.mode[i] === 'out' ? 'OUT ' : this.mode[i] === 'pu' ? 'IN↑ ' : 'IN ') + fmtSI(this.pinV(i), 'V')]);
    }
    return r;
  }
  getV() { return this.pinV(11); }
}
MCU.title = 'Mikrocontroller (Arduino-ähnlich)'; MCU.ownMeas = true; MCU.termNames = MCU_PIN_NAMES; MCU.box = [-64, -130, 64, 130]; MCU.namePrefix = 'U';
MCU.props = [{ k: 'name', l: 'Bezeichnung', t: 'text' }, { k: 'code', l: 'Programm (Arduino-C)', t: 'code', lang: 'arduino' }];
regEl('mcu', MCU);

if (typeof module !== 'undefined') module.exports = { arduinoToJS, compileArduino };
