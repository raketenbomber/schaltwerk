'use strict';
/* =====================================================================
 * Schaltwerk – Speichern, Teilen-Links und Falstad-Import
 * ===================================================================== */

const FORMAT_VERSION = 1;

function serialize(els, settings) {
  const out = { app: 'schaltwerk', v: FORMAT_VERSION, s: settings || {}, e: [] };
  for (const el of els) {
    const def = el.constructor.defaults();
    const p = {};
    for (const k in el.p) if (JSON.stringify(el.p[k]) !== JSON.stringify(def[k])) p[k] = el.p[k];
    const k = el.kind;
    const row = [el.type, el.x1, el.y1];
    if (k === 'two' || k === 'one') row.push(el.x2, el.y2);
    if (Object.keys(p).length) row.push(p);
    out.e.push(row);
  }
  return out;
}

function deserialize(obj) {
  if (typeof obj === 'string') obj = JSON.parse(obj);
  if (!obj || !Array.isArray(obj.e)) throw new Error('Keine gültige Schaltwerk-Datei');
  const els = [], skipped = [];
  for (const row of obj.e) {
    const [type, x1, y1] = row;
    const C = ELS[type];
    if (!C) { skipped.push(type); continue; }
    let x2, y2, p;
    if (C.kind === 'two' || C.kind === 'one') { x2 = row[3]; y2 = row[4]; p = row[5]; }
    else p = row[3];
    els.push(new C(x1, y1, x2, y2, p || {}));
  }
  return { els, settings: obj.s || {}, skipped };
}

// ---------- Base64url ----------
function bytesToB64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function streamBytes(bytes, stream) {
  const r = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(r).arrayBuffer());
}

async function encodeShare(obj) {
  const json = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== 'undefined') {
    try { return 'c=' + bytesToB64url(await streamBytes(json, new CompressionStream('deflate-raw'))); } catch (e) { }
  }
  return 'j=' + bytesToB64url(json);
}

async function decodeShare(hash) {
  hash = hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  if (params.get('c')) {
    const bytes = b64urlToBytes(params.get('c'));
    const out = await streamBytes(bytes, new DecompressionStream('deflate-raw'));
    return JSON.parse(new TextDecoder().decode(out));
  }
  if (params.get('j')) return JSON.parse(new TextDecoder().decode(b64urlToBytes(params.get('j'))));
  return null;
}

// ---------- LZ-String (nur Dekompression, für Falstad-Links ?ctz=) ----------
function lzDecompressURI(input) {
  if (input == null) return '';
  if (input === '') return null;
  input = input.replace(/ /g, '+');
  const key = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$';
  const rev = {};
  for (let i = 0; i < key.length; i++) rev[key.charAt(i)] = i;
  return lzDecompress(input.length, 32, idx => rev[input.charAt(idx)]);
}
function lzDecompress(length, resetValue, getNextValue) {
  const dictionary = [];
  let enlargeIn = 4, dictSize = 4, numBits = 3, entry = '', w, c;
  const result = [];
  const data = { val: getNextValue(0), position: resetValue, index: 1 };
  const readBits = n => {
    let bits = 0, maxpower = Math.pow(2, n), power = 1;
    while (power !== maxpower) {
      const resb = data.val & data.position;
      data.position >>= 1;
      if (data.position === 0) { data.position = resetValue; data.val = getNextValue(data.index++); }
      bits |= (resb > 0 ? 1 : 0) * power;
      power <<= 1;
    }
    return bits;
  };
  for (let i = 0; i < 3; i++) dictionary[i] = i;
  const next = readBits(2);
  switch (next) {
    case 0: c = String.fromCharCode(readBits(8)); break;
    case 1: c = String.fromCharCode(readBits(16)); break;
    case 2: return '';
  }
  dictionary[3] = c; w = c; result.push(c);
  for (; ;) {
    if (data.index > length) return '';
    let cc = readBits(numBits);
    switch (cc) {
      case 0: dictionary[dictSize++] = String.fromCharCode(readBits(8)); cc = dictSize - 1; enlargeIn--; break;
      case 1: dictionary[dictSize++] = String.fromCharCode(readBits(16)); cc = dictSize - 1; enlargeIn--; break;
      case 2: return result.join('');
    }
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
    if (dictionary[cc]) entry = dictionary[cc];
    else if (cc === dictSize) entry = w + w.charAt(0);
    else return null;
    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;
    w = entry;
    if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
  }
}

// ---------- Falstad-Import ----------
function falstadTextFromInput(txt) {
  txt = txt.trim();
  const m = txt.match(/[?&#](ctz|cct)=([^&\s]+)/);
  if (m) {
    if (m[1] === 'ctz') return lzDecompressURI(decodeURIComponent(m[2]));
    return decodeURIComponent(m[2].replace(/\+/g, ' '));
  }
  return txt;
}

function importFalstad(txt) {
  txt = falstadTextFromInput(txt);
  if (!txt) throw new Error('Leerer oder ungültiger Falstad-Text');
  const els = [], settings = {}, skipped = {};
  const num = (a, i, d) => { const v = parseFloat(a[i]); return isNaN(v) ? d : v; };
  for (const raw of txt.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const a = line.split(/\s+/);
    const t = a[0];
    if (t === '$') { settings.dt = num(a, 2, 5e-6); continue; }
    if (t === 'o' || t === 'h' || t === '%' || t === '?' || t === 'B' || t === '38') continue;
    const x1 = +a[1], y1 = +a[2], x2 = +a[3], y2 = +a[4];
    const P = a.slice(6); // nach flags
    const add = (type, p, X1 = x1, Y1 = y1, X2 = x2, Y2 = y2) => els.push(new ELS[type](X1, Y1, X2, Y2, p || {}));
    const wave = (wf, extra = {}) => {
      const wfMap = { 0: 'dc', 1: 'sine', 2: 'square', 3: 'tri', 4: 'saw', 5: 'pulse' };
      return Object.assign({ wf: wfMap[+P[0]] || 'dc', f: num(P, 1, 40), V: num(P, 2, 5), bias: num(P, 3, 0), phase: num(P, 4, 0) * (Math.abs(num(P, 4, 0)) <= 6.3 ? 180 / Math.PI : 1), duty: num(P, 5, 0.5) }, extra);
    };
    switch (t) {
      case 'w': add('wire'); break;
      case 'r': add('resistor', { R: num(P, 0, 1000) }); break;
      case 'c': add('capacitor', { C: num(P, 0, 1e-5), v0: num(P, 1, 0) }); break;
      case 'l': add('inductor', { L: num(P, 0, 1), i0: num(P, 1, 0) }); break;
      case 'd': add('diode'); break;
      case 'z': add('zener', { vz: num(P, 1, 5.6) }); break;
      case '162': add('led'); break;
      case 's': add('switch', { on: +P[0] === 0 }); break;
      case 'S': skipped['Wechselschalter'] = (skipped['Wechselschalter'] || 0) + 1; break;
      case 'v': add(+P[0] === 0 ? 'dcsrc' : 'acsrc', wave()); break;
      case 'R': add('rail', wave()); break;
      case '172': add('rail', { V: num(P, 2, 5) }); break;
      case 'g': add('ground'); break;
      case 'i': add('isrc', { I: num(P, 0, 0.01) }); break;
      case '181': add('lamp', { Pn: num(P, 1, 100), Vn: num(P, 2, 120) }); break;
      case 'L': add('logicin', { on: P[0] === '1' || P[0] === 'true' }); break;
      case 'M': add('logicout'); break;
      case 'p': add('voltmeter'); break;
      case '370': add('ammeter'); break;
      case 'x': {
        let s = a.slice(7).join(' ');
        try { s = decodeURIComponent(s.replace(/\\s/g, ' ')); } catch (e) { }
        els.push(new ELS.text(x1, y1, x1, y1, { text: s, size: num(a, 6, 14) }));
        break;
      }
      default: {
        const names = { t: 'Transistor', f: 'MOSFET', a: 'OPV', 150: 'AND', 151: 'NAND', 152: 'OR', 153: 'NOR', 154: 'XOR', I: 'NOT', O: 'Oszilloskop', 174: 'Potentiometer' };
        const n = names[t] || ('Typ ' + t);
        skipped[n] = (skipped[n] || 0) + 1;
      }
    }
  }
  return { els, settings, skipped };
}

if (typeof module !== 'undefined') module.exports = { serialize, deserialize, importFalstad, lzDecompressURI };
