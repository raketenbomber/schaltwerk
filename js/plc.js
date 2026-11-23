'use strict';
/* =====================================================================
 * Schaltwerk – SPS mit Strukturiertem Text (IEC 61131-3 / SCL-ähnlich)
 * 8 digitale Eingänge (24 V), 8 Transistorausgänge (plusschaltend),
 * 2 Analogeingänge (0–10 V -> 0…27648).
 * ===================================================================== */

const PLC_DEFAULT_CODE = `(* Selbsthaltung: Start an %I0.0, Stopp (Öffner) an %I0.1 *)
VAR
  Start  AT %I0.0 : BOOL;
  Stopp  AT %I0.1 : BOOL;   (* Öffner: TRUE = nicht betätigt *)
  Motor  AT %Q0.0 : BOOL;
  Lampe  AT %Q0.1 : BOOL;
  Blink  : TON;
  Takt   : BOOL;
END_VAR

Motor := (Start OR Motor) AND Stopp;

(* Blinklicht 1 Hz solange der Motor läuft *)
Blink(IN := Motor AND NOT Blink.Q, PT := T#500ms);
IF Blink.Q THEN
  Takt := NOT Takt;
END_IF;
Lampe := Motor AND Takt;
`;

// ---------- Funktionsbausteine ----------
class FB_TON { constructor() { this.IN = false; this.PT = 0; this.Q = false; this.ET = 0; this._p = false; this._t = 0; }
  call(a, now) { Object.assign(this, a); if (this.IN) { if (!this._p) this._t = now; this.ET = Math.min(now - this._t, this.PT); this.Q = this.ET >= this.PT; } else { this.ET = 0; this.Q = false; } this._p = !!this.IN; } }
class FB_TOF { constructor() { this.IN = false; this.PT = 0; this.Q = false; this.ET = 0; this._p = false; this._t = 0; this._r = false; }
  call(a, now) { Object.assign(this, a);
    if (this.IN) { this.Q = true; this.ET = 0; this._r = false; }
    else { if (this._p) { this._t = now; this._r = true; } if (this._r) { this.ET = Math.min(now - this._t, this.PT); if (this.ET >= this.PT) { this.Q = false; this._r = false; } } }
    this._p = !!this.IN; } }
class FB_TP { constructor() { this.IN = false; this.PT = 0; this.Q = false; this.ET = 0; this._p = false; this._t = 0; this._r = false; }
  call(a, now) { Object.assign(this, a);
    if (this.IN && !this._p && !this._r) { this._r = true; this._t = now; }
    if (this._r) { this.ET = Math.min(now - this._t, this.PT); if (this.ET >= this.PT) this._r = false; }
    else if (!this.IN) this.ET = 0;
    this.Q = this._r; this._p = !!this.IN; } }
class FB_CTU { constructor() { this.CU = false; this.R = false; this.PV = 0; this.Q = false; this.CV = 0; this._p = false; }
  call(a) { Object.assign(this, a); if (this.R) this.CV = 0; else if (this.CU && !this._p) this.CV++; this._p = !!this.CU; this.Q = this.CV >= this.PV; } }
class FB_CTD { constructor() { this.CD = false; this.LD = false; this.PV = 0; this.Q = false; this.CV = 0; this._p = false; }
  call(a) { Object.assign(this, a); if (this.LD) this.CV = this.PV; else if (this.CD && !this._p) this.CV--; this._p = !!this.CD; this.Q = this.CV <= 0; } }
class FB_CTUD { constructor() { this.CU = false; this.CD = false; this.R = false; this.LD = false; this.PV = 0; this.QU = false; this.QD = false; this.CV = 0; this._pu = false; this._pd = false; }
  call(a) { Object.assign(this, a);
    if (this.R) this.CV = 0; else if (this.LD) this.CV = this.PV;
    else { if (this.CU && !this._pu) this.CV++; if (this.CD && !this._pd) this.CV--; }
    this._pu = !!this.CU; this._pd = !!this.CD; this.QU = this.CV >= this.PV; this.QD = this.CV <= 0; } }
class FB_R_TRIG { constructor() { this.CLK = false; this.Q = false; this._p = false; } call(a) { Object.assign(this, a); this.Q = !!this.CLK && !this._p; this._p = !!this.CLK; } }
class FB_F_TRIG { constructor() { this.CLK = false; this.Q = false; this._p = false; } call(a) { Object.assign(this, a); this.Q = !this.CLK && this._p; this._p = !!this.CLK; } }
class FB_SR { constructor() { this.S1 = false; this.R = false; this.Q1 = false; } call(a) { Object.assign(this, a); this.Q1 = !!this.S1 || (!this.R && this.Q1); } }
class FB_RS { constructor() { this.S = false; this.R1 = false; this.Q1 = false; } call(a) { Object.assign(this, a); this.Q1 = !this.R1 && (!!this.S || this.Q1); } }
const PLC_FBS = { TON: FB_TON, TOF: FB_TOF, TP: FB_TP, CTU: FB_CTU, CTD: FB_CTD, CTUD: FB_CTUD, R_TRIG: FB_R_TRIG, F_TRIG: FB_F_TRIG, SR: FB_SR, RS: FB_RS };
const PLC_TYPES = { BOOL: 'b', INT: 'i', DINT: 'i', SINT: 'i', LINT: 'i', UINT: 'i', UDINT: 'i', USINT: 'i', WORD: 'i', DWORD: 'i', BYTE: 'i', REAL: 'r', LREAL: 'r', TIME: 'r', STRING: 's' };

// Laufzeit-Hilfsfunktionen
const PLC_F = {
  B: x => !!x,
  OR: (a, b) => (typeof a === 'boolean' || typeof b === 'boolean') ? (!!a || !!b) : (a | b),
  AND: (a, b) => (typeof a === 'boolean' || typeof b === 'boolean') ? (!!a && !!b) : (a & b),
  XOR: (a, b) => (typeof a === 'boolean' || typeof b === 'boolean') ? (!!a !== !!b) : (a ^ b),
  NOT: a => typeof a === 'boolean' ? !a : ~a,
  ABS: Math.abs, SQRT: Math.sqrt, SIN: Math.sin, COS: Math.cos, TAN: Math.tan, EXP: Math.exp, LN: Math.log, LOG: Math.log10,
  ASIN: Math.asin, ACOS: Math.acos, ATAN: Math.atan, TRUNC: Math.trunc, ROUND: Math.round, FLOOR: Math.floor, CEIL: Math.ceil,
  MIN: Math.min, MAX: Math.max, LIMIT: (mn, x, mx) => Math.min(mx, Math.max(mn, x)), SEL: (g, a, b) => g ? b : a,
  MUX: (k, ...a) => a[k], MOVE: x => x,
  CONV: (t, x) => { const k = PLC_TYPES[t]; return k === 'b' ? !!x : k === 'i' ? Math.trunc(Number(x)) : k === 's' ? String(x) : Number(x); },
};

class STError extends Error { constructor(msg, line) { super(msg); this.line = line; } }

function stTokenize(src) {
  const re = /(\s+)|(\(\*[\s\S]*?\*\))|(\/\/[^\n]*)|(%[IQM][XWBD]?\d+(?:\.\d+)?)|\b([IQM]\d+\.\d+)\b|((?:T|TIME|t|time)#[0-9a-zA-Z_.]+)|(\d+#[0-9A-Fa-f_]+)|(\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)|([A-Za-z_]\w*)|('(?:[^'$]|\$.)*')|(:=|=>|<>|<=|>=|\*\*|\.\.|[-+*\/()<>=,;:.\[\]&])/y;
  const toks = []; let line = 1, m, pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    m = re.exec(src);
    if (!m) throw new STError(`Unbekanntes Zeichen '${src[pos]}'`, line);
    const t = m[0];
    if (m[1] || m[2] || m[3]) { line += (t.match(/\n/g) || []).length; pos = re.lastIndex; continue; }
    let tok;
    if (m[4] || m[5]) tok = { t: 'addr', v: (m[4] || '%' + m[5]).toUpperCase() };
    else if (m[6]) tok = { t: 'time', v: parseTime(m[6], line) };
    else if (m[7]) { const [b, d] = m[7].split('#'); tok = { t: 'num', v: parseInt(d.replace(/_/g, ''), +b) }; }
    else if (m[8]) tok = { t: 'num', v: parseFloat(m[8]), int: !/[.eE]/.test(m[8]) };
    else if (m[9]) tok = { t: 'id', v: m[9].toUpperCase(), raw: m[9] };
    else if (m[10]) tok = { t: 'str', v: m[10].slice(1, -1) };
    else tok = { t: 'op', v: t };
    tok.line = line; toks.push(tok);
    pos = re.lastIndex;
  }
  toks.push({ t: 'eof', v: '', line });
  return toks;
}

function parseTime(s, line) {
  const body = s.split('#')[1].toLowerCase().replace(/_/g, '');
  let ms = 0, any = false;
  const re = /(\d+(?:\.\d+)?)(ms|d|h|m|s)/g; let m;
  while ((m = re.exec(body))) { any = true; const v = parseFloat(m[1]); ms += v * { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]]; }
  if (!any) throw new STError('Ungültiges Zeitliteral ' + s, line);
  return ms;
}

function compileST(src) {
  const toks = stTokenize(src);
  let i = 0, tmp = 0;
  const vars = {};   // NAME -> {type, at}
  const peek = (o = 0) => toks[i + o];
  const next = () => toks[i++];
  const isKw = (kw, o = 0) => { const t = toks[i + o]; return t.t === 'id' && t.v === kw; };
  const isOp = (op, o = 0) => { const t = toks[i + o]; return t.t === 'op' && t.v === op; };
  const err = (msg, t = peek()) => { throw new STError(msg, t.line); };
  const expectOp = op => { if (!isOp(op)) err(`'${op}' erwartet, gefunden '${peek().v || 'Dateiende'}'`); return next(); };
  const expectKw = kw => { if (!isKw(kw)) err(`${kw} erwartet, gefunden '${peek().v || 'Dateiende'}'`); return next(); };
  const expectId = () => { if (peek().t !== 'id') err(`Bezeichner erwartet, gefunden '${peek().v}'`); return next(); };

  function addrJS(a, t) {
    const m = a.match(/^%([IQM])([XWBD]?)(\d+)(?:\.(\d+))?$/);
    if (!m) err('Ungültige Adresse ' + a, t);
    const [, area, size, byte, bit] = m;
    if (size === 'W' || size === 'D' || size === 'B') {
      if (area === 'I') { const n = +byte; if (n > 1) err(`Analogeingang ${a} nicht vorhanden (nur %IW0, %IW1)`, t); return `IO.IW[${n}]`; }
      if (area === 'M') return `IO.MW[${+byte}]`;
      err(`Adresse ${a} wird nicht unterstützt`, t);
    }
    if (bit === undefined) err(`Bitadresse erwartet, z. B. ${a}.0`, t);
    const idx = +byte * 8 + +bit;
    if (+bit > 7) err('Bitnummer muss 0…7 sein: ' + a, t);
    if (area === 'I') { if (idx > 7) err(`Eingang ${a} nicht vorhanden (nur %I0.0 … %I0.7)`, t); return `IO.I[${idx}]`; }
    if (area === 'Q') { if (idx > 7) err(`Ausgang ${a} nicht vorhanden (nur %Q0.0 … %Q0.7)`, t); return `IO.Q[${idx}]`; }
    if (idx > 255) err('Merker zu groß', t);
    return `IO.M[${idx}]`;
  }
  const addrKind = a => /^%[IQM][WDB]/.test(a) ? 'i' : 'b';

  // ---------- Deklarationen ----------
  function parseDecls() {
  if (isKw('PROGRAM')) { next(); if (peek().t === 'id') next(); }
  while (/^VAR/.test(peek().t === 'id' ? peek().v : '')) {
    next();
    while (isKw('CONSTANT') || isKw('RETAIN') || isKw('PERSISTENT')) next();
    while (!isKw('END_VAR')) {
      if (peek().t === 'eof') err('END_VAR fehlt');
      const names = [expectId()];
      while (isOp(',')) { next(); names.push(expectId()); }
      let at = null;
      if (isKw('AT')) { next(); const a = next(); if (a.t !== 'addr') err('Adresse nach AT erwartet', a); at = a.v; addrJS(at, a); }
      expectOp(':');
      if (isKw('ARRAY')) err('ARRAY wird (noch) nicht unterstützt');
      const tt = expectId();
      const type = tt.v;
      if (!PLC_TYPES[type] && !PLC_FBS[type]) err(`Unbekannter Datentyp ${tt.raw}`, tt);
      let init = null;
      if (isOp(':=')) { next(); init = parseExpr(); }
      expectOp(';');
      for (const n of names) {
        if (vars[n.v]) err(`Variable ${n.raw} doppelt deklariert`, n);
        vars[n.v] = { type, at, init, raw: n.raw };
      }
    }
    next();
  }
  }

  // ---------- Ausdrücke ----------
  function parseExpr() { return parseOr(); }
  function bin(sub, ops, fn) {
    return function () {
      let a = sub();
      for (; ;) {
        const t = peek();
        const op = (t.t === 'id' || t.t === 'op') ? t.v : null;
        if (!ops.includes(op)) return a;
        next();
        a = fn(op, a, sub());
      }
    };
  }
  const parsePrimary = () => {
    const t = next();
    if (t.t === 'num') return { js: String(t.v), k: t.int ? 'i' : 'r' };
    if (t.t === 'time') return { js: String(t.v), k: 'r' };
    if (t.t === 'str') return { js: JSON.stringify(t.v), k: 's' };
    if (t.t === 'addr') return { js: addrJS(t.v, t), k: addrKind(t.v) };
    if (t.t === 'op' && t.v === '(') { const e = parseExpr(); expectOp(')'); return { js: `(${e.js})`, k: e.k }; }
    if (t.t === 'id') {
      if (t.v === 'TRUE') return { js: 'true', k: 'b' };
      if (t.v === 'FALSE') return { js: 'false', k: 'b' };
      if (isOp('(')) { // Funktion
        next();
        const args = [];
        if (!isOp(')')) { args.push(parseExpr().js); while (isOp(',')) { next(); args.push(parseExpr().js); } }
        expectOp(')');
        const cm = t.v.match(/^\w+_TO_(\w+)$/);
        if (cm) { if (!PLC_TYPES[cm[1]]) err('Unbekannte Konvertierung ' + t.raw, t); return { js: `F.CONV(${JSON.stringify(cm[1])}, ${args[0]})`, k: PLC_TYPES[cm[1]] }; }
        if (!PLC_F[t.v] || ['B', 'OR', 'AND', 'XOR', 'NOT', 'CONV'].includes(t.v)) {
          if (vars[t.v] && PLC_FBS[vars[t.v].type]) err(`Baustein ${t.raw} kann nur als Anweisung aufgerufen werden`, t);
          err(`Unbekannte Funktion ${t.raw}`, t);
        }
        return { js: `F.${t.v}(${args.join(', ')})`, k: 'r' };
      }
      return varRef(t);
    }
    err(`Unerwartetes '${t.v || 'Dateiende'}'`, t);
  };
  function varRef(t) {
    const v = vars[t.v];
    if (!v) err(`Unbekannte Variable ${t.raw} (im VAR-Block deklarieren)`, t);
    if (PLC_FBS[v.type]) {
      if (!isOp('.')) err(`Bei Baustein ${t.raw} wird ein Ausgang erwartet, z. B. ${t.raw}.Q`, t);
      next(); const m = expectId();
      const inst = new PLC_FBS[v.type]();
      if (!(m.v in inst) || m.v.startsWith('_')) err(`${v.type} hat keinen Anschluss ${m.raw}`, m);
      return { js: `V.${t.v}.${m.v}`, k: typeof inst[m.v] === 'boolean' ? 'b' : 'r', fb: true };
    }
    if (v.at) return { js: addrJS(v.at, t), k: addrKind(v.at) };
    return { js: `V.${t.v}`, k: PLC_TYPES[v.type] };
  }
  const parseUnary = () => {
    if (isKw('NOT')) { next(); const e = parseUnary(); return { js: `F.NOT(${e.js})`, k: e.k }; }
    if (isOp('-')) { next(); const e = parseUnary(); return { js: `(-${e.js})`, k: e.k }; }
    if (isOp('+')) { next(); return parseUnary(); }
    return parsePrimary();
  };
  const parsePow = bin(parseUnary, ['**'], (o, a, b) => ({ js: `(${a.js} ** ${b.js})`, k: 'r' }));
  const parseMul = bin(parsePow, ['*', '/', 'MOD'], (o, a, b) => ({ js: o === 'MOD' ? `(${a.js} % ${b.js})` : o === '/' && a.k === 'i' && b.k === 'i' ? `Math.trunc(${a.js} / ${b.js})` : `(${a.js} ${o} ${b.js})`, k: a.k === 'i' && b.k === 'i' ? 'i' : 'r' }));
  const parseAdd = bin(parseMul, ['+', '-'], (o, a, b) => ({ js: `(${a.js} ${o} ${b.js})`, k: a.k === 'i' && b.k === 'i' ? 'i' : 'r' }));
  const parseRel = bin(parseAdd, ['<', '>', '<=', '>='], (o, a, b) => ({ js: `(${a.js} ${o} ${b.js})`, k: 'b' }));
  const parseEq = bin(parseRel, ['=', '<>'], (o, a, b) => ({ js: `(${a.js} ${o === '=' ? '==' : '!='} ${b.js})`, k: 'b' }));
  const parseAnd = bin(parseEq, ['AND', '&'], (o, a, b) => ({ js: `F.AND(${a.js}, ${b.js})`, k: a.k }));
  const parseXor = bin(parseAnd, ['XOR'], (o, a, b) => ({ js: `F.XOR(${a.js}, ${b.js})`, k: a.k }));
  const parseOr = bin(parseXor, ['OR'], (o, a, b) => ({ js: `F.OR(${a.js}, ${b.js})`, k: a.k }));

  function coerce(kind, js) { return kind === 'b' ? `!!(${js})` : kind === 'i' ? `Math.trunc(${js})` : kind === 's' ? `String(${js})` : `+(${js})`; }

  // ---------- Anweisungen ----------
  function parseStmts(ends) {
    const out = [];
    while (!(peek().t === 'id' && ends.includes(peek().v)) && peek().t !== 'eof') out.push(parseStmt());
    return out.join('\n');
  }
  const G = 'if (++__g > 200000) throw new Error("Endlosschleife (mehr als 200000 Durchläufe)");';
  function parseStmt() {
    const t = peek();
    if (t.t === 'op' && t.v === ';') { next(); return ''; }
    if (t.t === 'id') {
      switch (t.v) {
        case 'IF': {
          next(); let js = `if (F.B(${parseExpr().js})) {\n`; expectKw('THEN');
          js += parseStmts(['ELSIF', 'ELSE', 'END_IF']);
          while (isKw('ELSIF')) { next(); js += `\n} else if (F.B(${parseExpr().js})) {\n`; expectKw('THEN'); js += parseStmts(['ELSIF', 'ELSE', 'END_IF']); }
          if (isKw('ELSE')) { next(); js += '\n} else {\n' + parseStmts(['END_IF']); }
          expectKw('END_IF'); if (isOp(';')) next();
          return js + '\n}';
        }
        case 'CASE': {
          next(); const sel = parseExpr(); expectKw('OF');
          const tv = '__s' + (tmp++); let js = `{ const ${tv} = ${sel.js};\n`, first = true;
          const labelStart = () => { const a = peek(); return (a.t === 'num' || (a.t === 'op' && a.v === '-')) || (a.t === 'id' && vars[a.v] && !isKw('ELSE') && !isKw('END_CASE') && (isOp(':', 1) || isOp(',', 1) || isOp('..', 1))); };
          while (!isKw('ELSE') && !isKw('END_CASE')) {
            if (peek().t === 'eof') err('END_CASE fehlt');
            const conds = [];
            do {
              if (conds.length) next();
              const a = parseAdd();
              if (isOp('..')) { next(); const b = parseAdd(); conds.push(`(${tv} >= ${a.js} && ${tv} <= ${b.js})`); }
              else conds.push(`${tv} == ${a.js}`);
            } while (isOp(','));
            expectOp(':');
            const body = [];
            while (!isKw('ELSE') && !isKw('END_CASE') && !labelStart() && peek().t !== 'eof') body.push(parseStmt());
            js += (first ? 'if' : ' else if') + ` (${conds.join(' || ')}) {\n${body.join('\n')}\n}`; first = false;
          }
          if (isKw('ELSE')) { next(); const b = parseStmts(['END_CASE']); js += first ? `{\n${b}\n}` : ` else {\n${b}\n}`; }
          expectKw('END_CASE'); if (isOp(';')) next();
          return js + '\n}';
        }
        case 'FOR': {
          next(); const vt = expectId(); const v = vars[vt.v];
          if (!v || PLC_TYPES[v.type] !== 'i') err('FOR-Zählvariable muss als INT deklariert sein', vt);
          expectOp(':='); const a = parseExpr(); expectKw('TO'); const b = parseExpr();
          let st = '1'; if (isKw('BY')) { next(); st = parseExpr().js; }
          expectKw('DO'); const body = parseStmts(['END_FOR']); expectKw('END_FOR'); if (isOp(';')) next();
          const s = '__st' + (tmp++);
          return `{ const ${s} = ${st}; for (V.${vt.v} = ${a.js}; ${s} >= 0 ? V.${vt.v} <= ${b.js} : V.${vt.v} >= ${b.js}; V.${vt.v} += ${s}) { ${G}\n${body}\n} }`;
        }
        case 'WHILE': {
          next(); const c = parseExpr(); expectKw('DO'); const body = parseStmts(['END_WHILE']); expectKw('END_WHILE'); if (isOp(';')) next();
          return `while (F.B(${c.js})) { ${G}\n${body}\n}`;
        }
        case 'REPEAT': {
          next(); const body = parseStmts(['UNTIL']); expectKw('UNTIL'); const c = parseExpr(); expectKw('END_REPEAT'); if (isOp(';')) next();
          return `do { ${G}\n${body}\n} while (!F.B(${c.js}));`;
        }
        case 'EXIT': next(); if (isOp(';')) next(); return 'break;';
        case 'RETURN': next(); if (isOp(';')) next(); return 'return;';
      }
      const v = vars[t.v];
      if (v && PLC_FBS[v.type] && isOp('(', 1)) { // Bausteinaufruf
        next(); next();
        const inst = new PLC_FBS[v.type]();
        const ins = [], outs = [];
        while (!isOp(')')) {
          const pn = expectId();
          if (!(pn.v in inst) || pn.v.startsWith('_')) err(`${v.type} hat keinen Anschluss ${pn.raw}`, pn);
          if (isOp('=>')) { next(); const tg = next(); outs.push(assignTarget(tg) + ' = ' + `V.${t.v}.${pn.v};`); }
          else { expectOp(':='); const e = parseExpr(); ins.push(`${pn.v}: ${typeof inst[pn.v] === 'boolean' ? '!!(' + e.js + ')' : e.js}`); }
          if (isOp(',')) next(); else if (!isOp(')')) err("',' oder ')' erwartet");
        }
        next(); expectOp(';');
        return `V.${t.v}.call({${ins.join(', ')}}, T);` + (outs.length ? '\n' + outs.join('\n') : '');
      }
    }
    if (t.t === 'id' || t.t === 'addr') {
      next();
      const target = assignTarget(t);
      const kind = t.t === 'addr' ? addrKind(t.v) : lastKind;
      expectOp(':=');
      const e = parseExpr();
      expectOp(';');
      return `${target} = ${coerce(kind, e.js)};`;
    }
    err(`Anweisung erwartet, gefunden '${t.v || 'Dateiende'}'`);
  }
  let lastKind = 'r';
  function assignTarget(t) {
    if (t.t === 'addr') { if (/^%I/.test(t.v)) err('Auf Eingänge kann nicht geschrieben werden: ' + t.v, t); lastKind = addrKind(t.v); return addrJS(t.v, t); }
    if (t.t !== 'id') err('Zuweisungsziel erwartet', t);
    const v = vars[t.v];
    if (!v) err(`Unbekannte Variable ${t.raw} (im VAR-Block deklarieren)`, t);
    if (PLC_FBS[v.type]) {
      expectOp('.'); const m = expectId(); const inst = new PLC_FBS[v.type]();
      if (!(m.v in inst)) err(`${v.type} hat keinen Anschluss ${m.raw}`, m);
      lastKind = typeof inst[m.v] === 'boolean' ? 'b' : 'r';
      return `V.${t.v}.${m.v}`;
    }
    if (v.at) { if (/^%I/.test(v.at)) err(`${t.raw} ist ein Eingang (${v.at}) und kann nicht beschrieben werden`, t); lastKind = addrKind(v.at); return addrJS(v.at, t); }
    lastKind = PLC_TYPES[v.type];
    return `V.${t.v}`;
  }

  parseDecls();
  const body = parseStmts(['END_PROGRAM']);
  if (isKw('END_PROGRAM')) next();
  if (peek().t !== 'eof') err(`Unerwartetes '${peek().v}'`);

  // Initialisierung
  const initLines = [];
  for (const [n, v] of Object.entries(vars)) {
    if (PLC_FBS[v.type]) initLines.push(`V.${n} = new FB.${v.type}();`);
    else if (v.at) { if (v.init) initLines.push(`${addrJS(v.at, { line: 0 })} = ${coerce(addrKind(v.at), v.init.js)};`); }
    else { const k = PLC_TYPES[v.type]; initLines.push(`V.${n} = ${v.init ? coerce(k, v.init.js) : k === 'b' ? 'false' : k === 's' ? '""' : '0'};`); }
  }
  const initJS = initLines.join('\n');
  const runJS = `let __g = 0;\n${body}`;
  return {
    init: new Function('V', 'IO', 'F', 'FB', 'T', initJS),
    run: new Function('V', 'IO', 'F', 'FB', 'T', runJS),
    vars, js: initJS + '\n// ---\n' + runJS,
  };
}

let plcLog = (el, txt) => { };

class PLC extends El {
  static get kind() { return 'fixed'; }
  static defaults() { return { name: 'A1', code: PLC_DEFAULT_CODE, cycle: 10, run: true, rot: 0 }; }
  // 0 L+, 1 M, 2..9 I0.0-I0.7, 10..17 Q0.0-Q0.7, 18 AI0, 19 AI1
  terms() {
    const t = [];
    for (let i = 0; i < 10; i++) t.push([-144 + i * 32, -64]);
    for (let i = 0; i < 10; i++) t.push([-144 + i * 32, 64]);
    return t;
  }
  reset() {
    this.IO = { I: new Array(8).fill(false), Q: new Array(8).fill(false), M: new Array(256).fill(false), IW: [0, 0], MW: new Array(64).fill(0) };
    this.V = {}; this.prog = null; this.err = null; this.next = 0; this.inited = false; this.powered = false; this.ic = new Array(20).fill(0);
    this.scanMs = 0;
  }
  compile() {
    this.inited = false; this._code = this.p.code;
    try { this.prog = compileST(this.p.code); this.err = null; }
    catch (e) { this.prog = null; this.err = (e.line ? 'Zeile ' + e.line + ': ' : '') + e.message; plcLog(this, '⚠ ' + this.err); }
  }
  stamp(s) {
    const [lp, m] = this.nodes;
    s.stampG(lp, m, 1 / 1000);
    for (let i = 0; i < 8; i++) s.stampG(this.nodes[2 + i], m, 1 / 4700);
    s.stampG(this.nodes[18], m, 1e-5); s.stampG(this.nodes[19], m, 1e-5);
    for (let i = 0; i < 8; i++) if (this.IO.Q[i] && this.powered) s.stampG(lp, this.nodes[10 + i], 10);
  }
  startStep(s) {
    if (s.t + 1e-12 < this.next) return;
    this.next = s.t + Math.max(1, +this.p.cycle || 10) / 1000;
    const vm = this.vn(1), sup = this.vn(0) - vm;
    const powered = sup > 18;
    const oldQ = this.IO.Q.slice(), oldP = this.powered;
    this.powered = powered;
    if (!this.prog && !this.err || this._code !== this.p.code) this.compile();
    if (powered && this.p.run && this.prog) {
      for (let i = 0; i < 8; i++) { const v = this.vn(2 + i) - vm; if (v > 15) this.IO.I[i] = true; else if (v < 5) this.IO.I[i] = false; }
      for (let i = 0; i < 2; i++) this.IO.IW[i] = Math.round(Math.max(0, Math.min(32767, (this.vn(18 + i) - vm) / 10 * 27648)));
      try {
        if (!this.inited) { this.V = {}; this.prog.init(this.V, this.IO, PLC_F, PLC_FBS, s.t * 1000); this.inited = true; }
        this.prog.run(this.V, this.IO, PLC_F, PLC_FBS, s.t * 1000);
      } catch (e) { this.err = 'Laufzeitfehler: ' + e.message; plcLog(this, '⚠ ' + this.err); this.prog = null; }
    }
    if (!powered || !this.p.run || this.err) { this.IO.Q.fill(false); if (!powered) this.inited = false; }
    if (oldP !== this.powered || this.IO.Q.some((q, i) => q !== oldQ[i])) s.matrixDirty = true;
  }
  update() {
    const vlp = this.vn(0), vm = this.vn(1);
    let sumQ = 0, sumI = 0;
    for (let i = 0; i < 8; i++) {
      const ci = (this.vn(2 + i) - vm) / 4700; this.ic[2 + i] = ci; sumI += ci;
      const cq = (this.IO.Q[i] && this.powered) ? (vlp - this.vn(10 + i)) * 10 : 0; this.ic[10 + i] = -cq; sumQ += cq;
    }
    for (let i = 0; i < 2; i++) { const c = (this.vn(18 + i) - vm) * 1e-5; this.ic[18 + i] = c; sumI += c; }
    const own = (vlp - vm) / 1000;
    this.ic[0] = sumQ + own; this.ic[1] = -(sumI + own);
  }
  termCurrent(k) { return this.ic[k] || 0; }
  body(ctx, T) {
    const fg = D.fg();
    D.rect(-160, -48, 320, 96, fg, 2, D.colChip);
    D.rect(-160, -48, 320, 14, null, 0, D.colChip2);
    const lbl = ['L+', 'M', 'I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7', 'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5', 'Q0.6', 'Q0.7', 'AI0', 'AI1'];
    for (let i = 0; i < 20; i++) {
      const top = i < 10, x = -144 + (i % 10) * 32;
      this.lead(i, x, top ? -48 : 48);
      T(lbl[i], x, top ? -40 : 40, { size: 8.5, mono: true, color: i < 2 ? D.colAcc : i >= 18 ? D.colAcc : D.colPin });
      let on = false;
      if (i >= 2 && i < 10) on = this.IO.I[i - 2];
      if (i >= 10 && i < 18) on = this.IO.Q[i - 10] && this.powered;
      if (i >= 2 && i < 18) D.circle(x, top ? -24 : 24, 4, null, 0, on ? (D.theme === 'light' ? '#1fbf4f' : '#4cff7a') : (D.theme === 'light' ? '#cfdcd2' : '#203126'));
    }
    const st = this.err ? 'FEHLER' : !this.powered ? 'AUS (keine 24 V)' : this.p.run ? 'RUN' : 'STOP';
    D.circle(-140, 0, 5, null, 0, this.err ? '#ff5252' : this.powered && this.p.run ? '#4cff7a' : this.powered ? '#ffb300' : '#333');
    T(st, -128, 0, { size: 10, bold: true, align: 'left', color: this.err ? '#ff6b6b' : D.colText });
    T('SPS', 0, -4, { bold: true, size: 16 });
    T((this.p.name || '') + '  · ST · Zyklus ' + this.p.cycle + ' ms', 0, 12, { size: 9.5, color: D.colVal });
    T('AI: ' + this.IO.IW[0] + ' / ' + this.IO.IW[1], 140, 0, { size: 9, align: 'right', color: D.colVal, mono: true });
  }
  draw() { this.drawFixed(); }
  info() {
    const b = a => a.map(x => x ? '1' : '0').join('');
    const r = [['Status', this.err ? this.err : !this.powered ? 'keine Versorgung (L+/M ≥ 18 V)' : this.p.run ? 'RUN' : 'STOP'],
    ['Versorgung', fmtSI(this.vn(0) - this.vn(1), 'V')], ['Eingänge I0.0–7', b(this.IO.I)], ['Ausgänge Q0.0–7', b(this.IO.Q)], ['AI0 / AI1', this.IO.IW.join(' / ')]];
    if (this.prog) for (const [n, v] of Object.entries(this.prog.vars)) {
      if (v.at || r.length > 14) continue;
      const val = this.V[n];
      if (val === undefined) continue;
      r.push([v.raw, typeof val === 'object' ? (('Q' in val ? 'Q=' + (val.Q ? 1 : 0) : '') + ('ET' in val ? ' ET=' + Math.round(val.ET) + 'ms' : '') + ('CV' in val ? ' CV=' + val.CV : '')) : typeof val === 'boolean' ? (val ? 'TRUE' : 'FALSE') : String(Math.round(val * 1000) / 1000)]);
    }
    return r;
  }
}
PLC.title = 'SPS (8 DE / 8 DA / 2 AE)'; PLC.ownMeas = true; PLC.termNames = ['L+', 'M', 'I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'I0.6', 'I0.7', 'Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5', 'Q0.6', 'Q0.7', 'AI0', 'AI1']; PLC.box = [-160, -64, 160, 64]; PLC.namePrefix = 'A';
PLC.props = [{ k: 'name', l: 'Bezeichnung', t: 'text' }, { k: 'run', l: 'RUN (sonst STOP)', t: 'bool' }, { k: 'cycle', l: 'Zykluszeit (ms)' }, { k: 'code', l: 'Programm (Strukturierter Text)', t: 'code', lang: 'st' }];
regEl('plc', PLC);

if (typeof module !== 'undefined') module.exports = { compileST };
