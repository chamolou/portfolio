// Vérifie qu'aucun signal n'utilise l'avenir : recalcul sur une séance coupée à la minute t,
// puis comparaison avec ce que la page affiche à la même minute depuis la séance complète.
const { load } = require('./load.js'), dir = process.argv[2], assert = require('assert'); let n = 0, live = 0;
const cut = (d, t) => ({ o: d.o.slice(0, t), h: d.h.slice(0, t), l: d.l.slice(0, t), c: d.c.slice(0, t) });
const view = (A, t) => ({
  lev: A.lev.filter(v => v.t < t).map(v => [v.name, v.p, v.hit <= t]),
  bos: [A.bos1, A.bos5].map(b => b.filter(x => x.t <= t && x.t > 0).map(x => [x.dir, x.p, x.t])),
  gap: [A.gap1, A.gap5].map(b => b.filter(x => x.t <= t).map(x => [x.dir, x.lo, x.t, x.filled <= t, x.inv <= t])),
  set: A.setups.map(u => [u, MS.progress(u, t)]).filter(x => x[1]).map(([u, p]) => [u.dir, u.level.p, p.n, p.dead, p.n > 2 ? u.k3 : 0, p.n > 3 ? u.k4 : 0, p.n > 4 ? u.k5 : 0, p.n > 5 ? [u.entry, u.stop, u.target] : 0]),
});
for (const k of ['es', 'nq', 'gc']) {
  const S = load(dir, k), tick = MS.MARKETS[k].tick;
  for (let i = 12; i < S.length; i += 97) {
    const past = S.slice(i - 5, i), full = MS.analyse(past, S[i], tick);
    for (const t of [545, 931, 940, 947, 968, 1003, 1055, 1111, 1190, 1290]) { // toute minute, y compris en cours de bougie 5 min
      const a = view(MS.analyse(past, cut(S[i], t), tick), t), b = view(full, t); if (t % 5) { a.gap[1] = b.gap[1] = 0; a.bos[1] = b.bos[1] = 0; }
      if (t % 5 === 0) assert.deepStrictEqual(a, b, `${k} ${S[i].date} ${t}`); else assert.deepStrictEqual(a.lev, b.lev, `${k} ${S[i].date} ${t}`);
      if (k === 'nq' && i > 14) { const p14 = S.slice(i - 14, i), e = N => N ? [N.up.slice(0, Math.max(0, t - 930)), N.trades.filter(x => x.t < t).map(x => [x.dir, x.t, x.entry, x.out < t ? x.out : 0])] : 0; if (t > 930) assert.deepStrictEqual(e(MS.noise(p14, cut(S[i], t))), e(MS.noise(p14, S[i])), `zone ${S[i].date} ${t}`); }
      n++; live += b.set.filter(x => x[2] === 6).length;
    }
  }
}
console.log('sans avenir :', n, 'instants vérifiés,', live, 'setups complets vus');
