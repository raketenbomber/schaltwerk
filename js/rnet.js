'use strict';
/* =====================================================================
 * Schaltwerk – Ersatzwiderstand von Reihen- und Parallelschaltungen
 * Reduziert ausgewählte Widerstände schrittweise (Reihe/Parallel) und
 * liefert Rechenweg + Formel. Brückenschaltungen werden numerisch gelöst.
 * ===================================================================== */

// Bauteile, die nur messen und deshalb keinen „Anschlusspunkt“ der Widerstandsgruppe bilden
const RNET_PASSIVE = new Set(['wire', 'text', 'ink', 'voltmeter', 'freqcounter', 'probe', 'logicout']);

function rnetIsMeterOnly(e) {
  if (RNET_PASSIVE.has(e.type)) return true;
  if (e.type === 'multimeter' && (e.p.mode === 'vdc' || e.p.mode === 'vac')) return true;
  return false;
}

function rnetAutoName(sim, rs) {
  let n = 0;
  for (const e of sim.els) { const m = String(e.p.name || '').match(/^R(\d+)$/); if (m) n = Math.max(n, +m[1]); }
  for (const r of rs) if (!r.p.name) r.p.name = 'R' + (++n);
}

function equivResistance(sim, els) {
  if (sim.needAnalyze) sim.analyze();
  const rs = els.filter(e => e.type === 'resistor');
  if (rs.length < 1) return { ok: false, msg: 'Bitte mindestens einen Widerstand auswählen.' };
  rnetAutoName(sim, rs);
  const rset = new Set(rs);

  // Knoten der Widerstandsgruppe
  const deg = new Map();
  for (const r of rs) for (const n of r.nodes.slice(0, 2)) deg.set(n, (deg.get(n) || 0) + 1);
  // äußere Anschlüsse: Knoten, an denen andere (nicht nur messende) Bauteile hängen
  const ext = new Set();
  for (const e of sim.els) {
    if (rset.has(e) || rnetIsMeterOnly(e) || !e.nodes) continue;
    for (const n of e.nodes) if (deg.has(n)) ext.add(n);
    if (e.isGround && deg.has(0)) ext.add(0);
  }
  let terms = [...ext];
  if (terms.length < 2) {
    const ends = [...deg.entries()].filter(([n, d]) => d === 1 && !ext.has(n)).map(([n]) => n);
    terms = terms.concat(ends);
  }
  if (terms.length !== 2) {
    if (terms.length > 2) return { ok: false, msg: `Die ausgewählten Widerstände haben ${terms.length} Anschlusspunkte nach außen. Für einen Ersatzwiderstand genau eine Gruppe zwischen zwei Punkten auswählen.` };
    return { ok: false, msg: 'Kein eindeutiges Klemmenpaar gefunden – die Widerstände müssen zwischen zwei Anschlusspunkten liegen.' };
  }
  const [A, B] = terms;

  // Kanten: {a, b, ex} – ex = Ausdrucksbaum
  let edges = rs.map(r => ({ a: r.nodes[0], b: r.nodes[1], ex: { t: 'R', name: r.p.name, val: +r.p.R } }));
  const steps = [], notes = [];
  let lbl = 0;
  const LBL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const mk = (t, items) => {
    const val = t === 'ser' ? items.reduce((s, x) => s + x.val, 0) : 1 / items.reduce((s, x) => s + 1 / x.val, 0);
    const name = 'R' + (LBL[lbl++] || lbl);
    const node = { t, items, val, name };
    steps.push(node);
    return node;
  };

  // kurzgeschlossene Widerstände (beide Enden am selben Knoten)
  edges = edges.filter(e => { if (e.a === e.b) { notes.push(`${e.ex.name} ist kurzgeschlossen (beide Anschlüsse am selben Knoten) und trägt nichts bei.`); return false; } return true; });

  for (let guard = 0; guard < 500; guard++) {
    let changed = false;
    // tote Enden (Knoten mit nur einem Widerstand, kein Anschluss)
    const dg = new Map();
    for (const e of edges) { dg.set(e.a, (dg.get(e.a) || 0) + 1); dg.set(e.b, (dg.get(e.b) || 0) + 1); }
    for (const e of edges) {
      for (const n of [e.a, e.b]) if (n !== A && n !== B && dg.get(n) === 1) {
        notes.push(`${e.ex.name} hat ein offenes Ende – durch ihn fließt kein Strom, er zählt nicht mit.`);
        edges = edges.filter(x => x !== e); changed = true; break;
      }
      if (changed) break;
    }
    if (changed) continue;
    // parallel: gleiche Knotenpaare
    const groups = new Map();
    for (const e of edges) { const k = Math.min(e.a, e.b) + '|' + Math.max(e.a, e.b); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    for (const g of groups.values()) if (g.length > 1) {
      const items = [];
      for (const e of g) { if (e.ex.t === 'par') items.push(...e.ex.items); else items.push(e.ex); }
      const ex = mk('par', g.map(e => e.ex));
      edges = edges.filter(x => !g.includes(x));
      edges.push({ a: g[0].a, b: g[0].b, ex });
      changed = true; break;
    }
    if (changed) continue;
    // Reihe: innerer Knoten mit genau zwei Widerständen
    const dg2 = new Map();
    for (const e of edges) { for (const n of [e.a, e.b]) { if (!dg2.has(n)) dg2.set(n, []); dg2.get(n).push(e); } }
    for (const [n, es] of dg2) {
      if (n === A || n === B || es.length !== 2) continue;
      // längere Ketten am Stück zusammenfassen
      const chain = [es[0], es[1]];
      const other = (e, k) => e.a === k ? e.b : e.a;
      let ends = [other(es[0], n), other(es[1], n)];
      const used = new Set([n]);
      for (let side = 0; side < 2; side++) {
        let k = ends[side];
        while (k !== A && k !== B && !used.has(k) && dg2.get(k).length === 2) {
          used.add(k);
          const nx = dg2.get(k).find(e => !chain.includes(e));
          if (!nx) break;
          if (side === 0) chain.unshift(nx); else chain.push(nx);
          k = other(nx, k);
          ends[side] = k;
        }
      }
      const ex = mk('ser', chain.map(e => e.ex));
      edges = edges.filter(x => !chain.includes(x));
      edges.push({ a: ends[0], b: ends[1], ex });
      changed = true; break;
    }
    if (!changed) break;
  }

  const U = Math.abs(sim.v(A) - sim.v(B));
  if (edges.length === 1 && ((edges[0].a === A && edges[0].b === B) || (edges[0].a === B && edges[0].b === A))) {
    const ex = edges[0].ex;
    return { ok: true, sp: true, Req: ex.val, ex, steps, notes, A, B, U, I: U / ex.val, names: rs.map(r => r.p.name) };
  }
  if (!edges.length) return { ok: false, msg: 'Zwischen den Anschlusspunkten liegt kein wirksamer Widerstand.', notes };

  // keine reine Reihen-/Parallelschaltung → Knotenanalyse
  const nodes = [...new Set(edges.flatMap(e => [e.a, e.b]))].filter(n => n !== B);
  const idx = new Map(nodes.map((n, i) => [n, i]));
  const N = nodes.length, G = [];
  for (let i = 0; i < N; i++) G.push(new Float64Array(N));
  for (const e of edges) {
    const g = 1 / e.ex.val, i = idx.get(e.a), j = idx.get(e.b);
    if (i !== undefined) G[i][i] += g; if (j !== undefined) G[j][j] += g;
    if (i !== undefined && j !== undefined) { G[i][j] -= g; G[j][i] -= g; }
  }
  for (let i = 0; i < N; i++) G[i][i] += 1e-15;
  const b = new Float64Array(N); b[idx.get(A)] = 1;
  const piv = new Int32Array(N);
  if (!luFactor(G, N, piv)) return { ok: false, msg: 'Netzwerk nicht lösbar.' };
  luSolve(G, N, piv, b);
  const Req = b[idx.get(A)];
  return { ok: true, sp: false, Req, steps, notes, A, B, U, I: U / Req, rest: edges.map(e => e.ex), names: rs.map(r => r.p.name) };
}

// Ausdruck als Text, z. B. "R1 + (R2 ∥ R3)"
function rnetExpr(ex, top = true) {
  if (ex.t === 'R') return ex.name;
  const s = ex.items.map(x => rnetExpr(x, false)).join(ex.t === 'ser' ? ' + ' : ' ∥ ');
  return top ? s : '(' + s + ')';
}

if (typeof module !== 'undefined') module.exports = { equivResistance, rnetExpr };
