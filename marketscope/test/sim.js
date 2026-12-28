require('../engine.js'); require('../sim.js'); const A = require('assert'), m = MS.MARKETS.nq;
const D = rows => ({ o: rows.map(r => r[0]), h: rows.map(r => r[1]), l: rows.map(r => r[2]), c: rows.map(r => r[3]) });
const S = o => ({ pos: null, order: { dir: 1, qty: 1, type: 'market', stop: 90, target: 120, ...o }, done: [] });
const run = (s, d) => { for (let i = 0; i < d.o.length; i++) SIM.step(s, d, i, m); return s.done[0]; };
let t = run(S(), D([[100, 101, 99, 100], [100, 121, 99, 118]])); A.equal(t.why, 'objectif'); A.equal(t.usd, 37.6); A.equal(t.r, 1.68);
t = run(S(), D([[100, 125, 89, 100]])); A.equal(t.why, 'stop'); A.equal(t.usd, -22.4); A.equal(t.r, -1);              // les deux dans la bougie : stop
t = run(S(), D([[100, 101, 99, 100], [80, 85, 79, 84]])); A.equal(t.exit, 80);                                         // trou : pire que le stop
let s = S({ type: 'limit', limit: 95 }); A.equal(run(s, D([[100, 101, 95, 100]])), undefined); A.ok(s.order);           // touchée, pas dépassée
t = run(S({ type: 'limit', limit: 95 }), D([[100, 125, 94, 100], [100, 121, 99, 118]])); A.equal(t.entry, 95); A.equal(t.out, 1);
s = S({ type: 'limit', limit: 95 }); run(s, D([[100, 121, 99, 118]])); A.equal(s.order, null);
s = S(); run(s, D([[121, 122, 119, 121]])); A.equal(s.pos, null);
t = run(S({ dir: -1, stop: 110, target: 80 }), D([[100, 101, 99, 100], [100, 102, 79, 80]])); A.equal(t.usd, 37.6);
A.match(SIM.block({ done: [{ r: -1 }, { r: -1.1 }] }, { maxR: 2, maxN: 3 }, 1000), /Limite/); A.equal(SIM.block({ done: [] }, { maxR: 2, maxN: 3 }, 1000), '');
const q = MS.size(m, 27000, 26980, 27030, 50); A.equal(q.qty, 1); A.ok(Math.abs(q.need - .424) < 1e-9); A.equal(Math.round(q.one * 10) / 10, 42.4);
A.deepEqual([20, 100].map(n => { const x = SIM.stats(Array.from({ length: n }, (_, i) => ({ r: i % 5 < 3 ? 1 : -1, usd: 1 }))); return [x.lo.toFixed(2), x.hi.toFixed(2)]; }), [['0.39', '0.78'], ['0.50', '0.69']]);
// moitié sortie à 110, reste stoppé à 90 : (10 - 1,2) * 2 et (-10 - 1,2) * 2 ; stop suiveur ; parcours
s = S({ qty: 2 }); let d = D([[100, 112, 99, 110], [110, 111, 100, 101], [101, 102, 89, 95]]); SIM.step(s, d, 0, m); s.halfNext = true; SIM.step(s, d, 1, m); A.equal(s.pos.qty, 1); t = SIM.step(s, d, 2, m); A.equal(t.qty, 2); A.equal(t.usd, -4.8); A.equal(t.r, -.11);
A.deepEqual(SIM.path(d, { ...t, stop: t.stop0 }), { up: 1.2, dn: 1 });
s = S({ target: 200 }); d = D([[100, 101, 99, 100], [100, 130, 100, 128], [128, 129, 118, 119]]); SIM.step(s, d, 0, m); s.pos.trail = 10; SIM.step(s, d, 1, m); A.equal(s.pos.stop, 120); t = SIM.step(s, d, 2, m); A.equal(t.exit, 120); A.equal(t.stop0, 90);
A.equal(SIM.tighten({ dir: 1, stop: 100 }, 95, m), false); A.equal(SIM.alone(D([[100, 101, 99, 100]]), 0, { dir: 1, qty: 1, type: 'limit', limit: 90, stop: 80, target: 110 }, m), null);
console.log('compte fictif : ok');
