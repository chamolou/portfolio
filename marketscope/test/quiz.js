// Chaque réponse du quiz est revérifiée à la main sur les bougies brutes.
const A = require('assert'), { load } = require('./load.js'); require('../quiz.js'); const n = {};
for (const k of ['es', 'nq', 'gc']) { const S = load(process.argv[2], k); for (let i = 5; i < S.length; i += 23) {
  const a = MS.analyse(S.slice(i - 5, i), S[i], MS.MARKETS[k].tick), b = a.b5;
  for (const q of QUIZ.find(a)) { const j = q.j; n[q.k] = (n[q.k] || 0) + 1; const v = QUIZ.view(a, q, false); A.equal(v.b.o.length, 48); A.equal(v.gaps.length + v.breaks.length + v.marks.length, 0); A.equal(v.b.end.at(-1), q.T);
    if (q.k === 'bosUp') A.ok(b.c[j] > b.h[q.bos.from]); if (q.k === 'bosDn') A.ok(b.c[j] < b.l[q.bos.from]);
    if (q.k === 'fvgUp') A.ok(b.l[j] > b.h[j - 2]); if (q.k === 'fvgDn') A.ok(b.h[j] < b.l[j - 2]);
    if (q.k === 'swUp') A.ok(b.h[j] > q.lev.p && b.c[j] < q.lev.p); if (q.k === 'swDn') A.ok(b.l[j] < q.lev.p && b.c[j] > q.lev.p); }
  for (let z = 0; z < 5; z++) { const q = QUIZ.draw(a, {}); A.ok(q.choices.includes(q.k) && q.choices.length === 4); }
} }
A.equal(Object.keys(n).length, 7); console.log('quiz : ok', JSON.stringify(n));
