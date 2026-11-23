const X = require('./load.js');
const { Sim, ELS, El, EXAMPLES, deserialize } = X;
let bad = 0;
for (const ex of EXAMPLES) {
  const { els } = deserialize({ e: ex.e });
  const s = new Sim(); El.sim = s; s.els = els; s.dt = ex.s.dt; s.analyze();
  const unc = [];
  for (const e of els) { if (e.isWire || e.noConn || e.type === 'mcu' || e.type === 'plc') continue; e._keys.forEach((k, i) => { if ((s.ptCount.get(k) || 0) < 2) unc.push(e.type + '#' + i + '@' + k); }); }
  for (const w of els.filter(e => e.isWire)) w._keys.forEach(k => { if ((s.ptCount.get(k) || 0) < 2) unc.push('wire@' + k); });
  const steps = Math.round(0.5 / ex.s.dt * ex.s.speed) || 200;
  let ok = true; const t0 = Date.now();
  for (let i = 0; i < Math.min(steps, 3000); i++) if (!s.step()) { ok = false; break; }
  console.log((unc.length || !ok || s.warn ? '✗ ' : '✓ ') + ex.name, unc.join(' '), s.err || '', s.warn || '', (Date.now() - t0) + 'ms');
  if (unc.length || !ok) bad++;
}

// ---- Funktionstests ----
function load(name) { const ex = EXAMPLES.find(e => e.name.startsWith(name)); const { els } = deserialize({ e: ex.e }); const s = new Sim(); El.sim = s; s.els = els; s.dt = ex.s.dt; s.analyze(); return s; }
const run = (s, sec) => { const n = Math.round(sec / s.dt); for (let i = 0; i < n; i++) if (!s.step()) throw new Error(s.err); };
const by = (s, t, k = 'name', v) => s.els.find(e => e.type === t && (v === undefined || e.p[k] === v));
const chk = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
let s = load('VPS: Schütz');
const S1 = by(s, 'pushno', 'name', 'S1'), S0 = by(s, 'pushnc', 'name', 'S0'), K1 = by(s, 'coil');
run(s, 0.1); chk(!K1.en, 'K1 aus');
S1.press(); run(s, 0.1); S1.release(); run(s, 0.2); chk(K1.en, 'K1 hält sich selbst');
chk(by(s, 'motor').cur > 0.9, 'Motor läuft ' + by(s, 'motor').cur.toFixed(2) + ' A');
S0.press(); run(s, 0.1); S0.release(); run(s, 0.2); chk(!K1.en, 'K1 nach Stopp aus');
s = load('VPS: Wende');
const K = n => s.els.find(e => e.type === 'coil' && e.p.name === n), Sx = n => s.els.find(e => e.p.name === n);
Sx('S1').press(); run(s, 0.1); Sx('S1').release(); run(s, 0.1);
const m = by(s, 'motor'); chk(K('K1').en && !K('K2').en && m.cur > 0.9, 'Rechtslauf ' + m.cur.toFixed(2));
Sx('S2').press(); run(s, 0.1); Sx('S2').release(); run(s, 0.1); chk(K('K1').en && !K('K2').en, 'Verriegelung blockiert K2');
Sx('S0').press(); run(s, 0.1); Sx('S0').release(); Sx('S2').press(); run(s, 0.1); Sx('S2').release(); run(s, 0.1);
chk(!K('K1').en && K('K2').en && m.cur < -0.9, 'Linkslauf ' + m.cur.toFixed(2));
s = load('VPS: Treppen');
by(s, 'pushno').press(); run(s, 0.1); by(s, 'pushno').release(); run(s, 3); chk(by(s, 'lamp').bright() > 0.9, 'Licht nach 3 s an');
run(s, 2.5); chk(by(s, 'lamp').bright() < 0.1, 'Licht nach 5 s aus');
s = load('MCU schaltet'); run(s, 0.5); chk(by(s, 'lamp').bright() > 0.9, 'Relais-Lampe an (MCU)'); run(s, 1.5); chk(by(s, 'lamp').bright() < 0.1, 'Relais-Lampe aus');
s = load('SPS: Ampel'); const L = n => s.els.find(e => e.p.name === n).bright() > 0.5;
run(s, 1); chk(L('Rot') && !L('Gelb') && !L('Grün'), 'Ampel rot'); run(s, 2.5); chk(L('Rot') && L('Gelb'), 'Ampel rot-gelb'); run(s, 2); chk(L('Grün') && !L('Rot'), 'Ampel grün');
s = load('SPS: Zähler'); const plc = by(s, 'plc'); const S1z = by(s, 'pushno', 'name', 'S1');
for (let i = 0; i < 5; i++) { S1z.press(); run(s, 0.05); S1z.release(); run(s, 0.05); }
chk(s.els.find(e => e.p.name === 'H1').bright() > 0.5, 'Zähler voll nach 5 Impulsen, CV=' + plc.V.ZAEHLER.CV);
chk(plc.IO.IW[0] > 7800 && plc.IO.IW[0] < 8600, 'AI0 = ' + plc.IO.IW[0] + ' (≈3 V)');
s = load('MCU: Lauflicht'); run(s, 1.2); chk(s.els.filter(e => e.type === 'led').filter(l => l.cur > 0.005).length === 1, 'genau eine LED an');
s = load('MCU: Taster'); const st = by(s, 'pushno'); st.press(); run(s, 0.1); chk(s.els.find(e => e.type === 'led').cur > 0.005, 'LED bei gedrücktem Taster');
process.exit(bad ? 1 : 0);
