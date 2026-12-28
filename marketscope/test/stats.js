// Mesure honnête de la checklist sur tout l'historique, et comparaison avec des entrées au hasard. Écrit stats.json.
const { load } = require('./load.js'), fs = require('fs'), dir = process.argv[2], out = {};
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
for (const k of ['es', 'nq', 'gc']) {
  const S = load(dir, k), m = MS.MARKETS[k], T = [], step = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 5; i < S.length; i++) {
    const A = MS.analyse(S.slice(i - 5, i), S[i], m.tick), seen = new Set();
    for (const u of A.setups) {
      const p = MS.progress(u, 1380); for (let q = 0; q <= p.n; q++) step[q]++;
      if (!u.t6 || u.t6 >= 1320 || seen.has(u.dir + '/' + u.t6)) continue; seen.add(u.dir + '/' + u.t6);
      const e = S[i].o[u.t6], risk = u.dir * (e - u.stop); if (!(risk > 0)) continue;
      const R = (d, st, tg) => { const x = MS.outcome(S[i], u.t6, d, st, tg); return [d * (x.exit - x.entry) / risk, x.why]; }, c = m.cost / risk;
      const one = R(u.dir, u.stop, e + u.dir * risk), liq = R(u.dir, u.stop, u.target);
      const r = rnd() < .5 ? 1 : -1, alea = R(r, e - r * risk, e + r * risk);
      T.push({ y: +S[i].date.slice(0, 4), one: one[0], liq: liq[0], al: alea[0], c, risk, k5: u.k5, pre: u.pre });
    }
  }
  const sum = L => { const n = L.length, w = f => L.filter(f).length / n, av = f => L.reduce((a, x) => a + f(x), 0) / n; return { n, win: +(100 * w(x => x.one > 0)).toFixed(1), rand: +(100 * w(x => x.al > 0)).toFixed(1), net: +av(x => x.one - x.c).toFixed(3), liqWin: +(100 * w(x => x.liq > 0)).toFixed(1), liqNet: +av(x => x.liq - x.c).toFixed(3), cost: +av(x => x.c).toFixed(3), risk: +[...L].sort((a, b) => a.risk - b.risk)[n >> 1].risk.toFixed(1) }; };
  const cheap = T.filter(x => x.c <= .1);
  out[k] = { from: S[5].date, to: S[S.length - 1].date, days: S.length - 5, steps: step, all: sum(T), cheap: sum(cheap) };
  console.log(k, step.join(' '), '\n ', out[k].all, '\n  frais<=10%', out[k].cheap, '\n ', [2018, 2020, 2022, 2024].map(y => { const q = T.filter(x => x.y >= y && x.y < y + 2 + (y === 2024)); const s = sum(q); return y + ':' + s.win + '/' + s.net; }).join('  '));
}
fs.writeFileSync(__dirname + '/../stats.json', JSON.stringify(out, null, 1) + '\n');
