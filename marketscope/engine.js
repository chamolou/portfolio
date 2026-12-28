// Moteur de lecture du marché. Fonctionne dans la page et sous Node (voir test/).
// Règle de base : chaque élément porte l'heure `t` à laquelle on pouvait le connaître.
// La page n'affiche que ce qui est connu à l'instant rejoué. test/causal.js le vérifie.
// Les heures sont en minutes depuis 18 h (New York) : 930 = 9 h 30, 945 = 9 h 45, 1320 = 16 h.
(function (root) {
  const DAY = 1380;
  const MARKETS = {
    es: { name: 'S&P 500', micro: 'MES', tick: .25, point: 5, cost: .5, dec: 2 },
    nq: { name: 'Nasdaq 100', micro: 'MNQ', tick: .25, point: 2, cost: 1.2, dec: 2 },
    gc: { name: 'Or', micro: 'MGC', tick: .1, point: 10, cost: .35, dec: 1 },
  };

  // ---------- lecture des fichiers compacts (voir pack_data.py) ----------
  const VAL = {};
  { let n = 0; for (let c = 35; c < 127; c++) { const s = String.fromCharCode(c); if (!',"\\<&`'.includes(s)) VAL[s] = n++; } }
  function unpack(text, tick) {
    let p = 0, prev = 0;
    const read = () => { let v = VAL[text[p++]], add = 0, mul = 1; while (v >= 60) { add += (60 + 0) * mul + (v - 60) * mul; mul *= 26; v = VAL[text[p++]]; } return add + v * mul; };
    const zag = n => n & 1 ? -(n + 1) / 2 : n / 2;
    const o = [], h = [], l = [], c = [];
    while (p < text.length) {
      const op = prev + zag(read()), cl = op + zag(read()), up = read(), dn = read();
      o.push(op * tick); c.push(cl * tick); h.push((Math.max(op, cl) + up) * tick); l.push((Math.min(op, cl) - dn) * tick); prev = cl;
    }
    return { o, h, l, c };
  }

  // ---------- bougies d'une autre durée ; `end` = minute de clôture ----------
  // `past` : séances précédentes (de la plus ancienne à la veille). La veille se termine à la minute 0.
  function bars(past, day, tf) {
    const b = { tf, o: [], h: [], l: [], c: [], end: [] };
    const list = [...past, day];
    list.forEach((s, k) => {
      const base = (k - past.length) * DAY;
      for (let i = 0; i < s.o.length; i += tf) {
        const z = Math.min(i + tf, s.o.length); let h = -Infinity, l = Infinity;
        for (let j = i; j < z; j++) { if (s.h[j] > h) h = s.h[j]; if (s.l[j] < l) l = s.l[j]; }
        b.o.push(s.o[i]); b.h.push(h); b.l.push(l); b.c.push(s.c[z - 1]); b.end.push(base + z);
      }
    });
    return b;
  }

  // Sommets et creux : 2 bougies plus basses (ou plus hautes) de chaque côté, connus 2 bougies plus tard.
  function swings(b, k = 2) {
    const out = [];
    for (let i = k; i < b.o.length - k; i++) {
      let H = true, L = true;
      for (let j = 1; j <= k; j++) {
        if (b.h[i] <= b.h[i - j] || b.h[i] < b.h[i + j]) H = false;
        if (b.l[i] >= b.l[i - j] || b.l[i] > b.l[i + j]) L = false;
      }
      if (H) out.push({ i, p: b.h[i], dir: 1, t: b.end[i + k] });
      if (L) out.push({ i, p: b.l[i], dir: -1, t: b.end[i + k] });
    }
    return out;
  }

  // BOS : une bougie clôture au-delà du dernier sommet (dir 1) ou creux (dir -1) confirmé.
  function breaks(b, sw) {
    const out = []; let n = 0, hi = null, lo = null;
    for (let i = 0; i < b.o.length; i++) {
      if (hi && b.c[i] > hi.p) { out.push({ dir: 1, p: hi.p, from: hi.i, i, t: b.end[i] }); hi = null; }
      if (lo && b.c[i] < lo.p) { out.push({ dir: -1, p: lo.p, from: lo.i, i, t: b.end[i] }); lo = null; }
      while (n < sw.length && sw[n].t <= b.end[i]) { const s = sw[n++]; if (s.dir > 0) hi = s; else lo = s; }
    }
    return out;
  }

  // FVG : vide entre les mèches des bougies 1 et 3. `filled` : entièrement traversé. `inv` : clôture de l'autre côté (iFVG).
  function gaps(b) {
    const out = [], live = []; let avg = 0;
    for (let i = 0; i < b.o.length; i++) {
      for (let q = live.length - 1; q >= 0; q--) {
        const g = live[q];
        if (g.filled === Infinity && (g.dir > 0 ? b.l[i] <= g.lo : b.h[i] >= g.hi)) g.filled = b.end[i];
        if (g.dir > 0 ? b.c[i] < g.lo : b.c[i] > g.hi) { g.inv = b.end[i]; live.splice(q, 1); }
      }
      avg = i ? avg * .95 + (b.h[i] - b.l[i]) * .05 : b.h[i] - b.l[i];
      if (i < 2) continue;
      const up = b.l[i] - b.h[i - 2], dn = b.l[i - 2] - b.h[i], min = avg * .15;
      if (up > min || dn > min) {
        const g = up > min ? { dir: 1, lo: b.h[i - 2], hi: b.l[i] } : { dir: -1, lo: b.h[i], hi: b.l[i - 2] };
        Object.assign(g, { i: i - 1, t: b.end[i], filled: Infinity, inv: Infinity }); out.push(g); live.push(g);
        if (live.length > 60) live.shift();
      }
    }
    return out;
  }

  // Niveaux de liquidité de la séance. `t` : connu à partir de. `hit` : première minute où le prix le dépasse.
  function levels(past, day, b60, b240) {
    const L = [], prev = past[past.length - 1];
    const add = (name, dir, p, t, rank) => L.push({ name, dir, p, t, rank, hit: Infinity });
    const ext = (s, a, z, dir) => { let v = -dir * Infinity; for (let i = a; i < Math.min(z, s.o.length); i++) v = dir > 0 ? Math.max(v, s.h[i]) : Math.min(v, s.l[i]); return v; };
    if (prev) { add('Haut veille', 1, ext(prev, 0, DAY, 1), 0, 5); add('Bas veille', -1, ext(prev, 0, DAY, -1), 0, 5); }
    if (day.o.length >= 540) { add('Haut Asie', 1, ext(day, 120, 540, 1), 540, 4); add('Bas Asie', -1, ext(day, 120, 540, -1), 540, 4); }
    if (day.o.length >= 930) { add('Haut Londres', 1, ext(day, 540, 930, 1), 930, 4); add('Bas Londres', -1, ext(day, 540, 930, -1), 930, 4); }
    for (const [b, n, r] of [[b240, '4 h', 3], [b60, '1 h', 2]]) for (const s of swings(b)) {
      let gone = false; // déjà dépassé avant d'être utile ?
      for (let i = s.i + 1; i < b.o.length && b.end[i] <= Math.max(s.t, 0); i++) if (s.dir > 0 ? b.h[i] > s.p : b.l[i] < s.p) { gone = true; break; }
      if (!gone) add((s.dir > 0 ? 'Haut ' : 'Bas ') + n, s.dir, s.p, Math.max(s.t, 0), r);
    }
    L.sort((a, b) => b.rank - a.rank);
    const keep = [], tol = day.o[0] * 1e-4;
    for (const v of L) if (!keep.some(k => k.dir === v.dir && Math.abs(k.p - v.p) < tol && k.t <= v.t)) keep.push(v);
    for (const v of keep) for (let i = v.t; i < day.o.length; i++) if (v.dir > 0 ? day.h[i] > v.p : day.l[i] < v.p) { v.hit = i + 1; break; }
    return keep;
  }

  // ---------- la checklist ----------
  // Tout est calculé « à l'achat » ; pour une vente on retourne les prix (s = -1).
  function setups(A) {
    const { day, b5, sw1, sw5, bos1, bos5, gap1, gap5, lev, tick } = A, out = [], n = day.o.length;
    for (const s of [1, -1]) {
      const lo5 = i => s > 0 ? b5.l[i] : -b5.h[i], hi5 = i => s > 0 ? b5.h[i] : -b5.l[i], cl5 = i => s * b5.c[i];
      const lo1 = i => s > 0 ? day.l[i] : -day.h[i], hi1 = i => s > 0 ? day.h[i] : -day.l[i], cl1 = i => s * day.c[i];
      const first5 = b5.end.findIndex(e => e > 0), at5 = t => first5 + Math.floor(t / 5); // bougie 5 min contenant la minute t
      const lows5 = sw5.filter(w => w.dir === -s), lows1 = sw1.filter(w => w.dir === -s), highs1 = sw1.filter(w => w.dir === s);
      for (const v of lev) {
        if (v.dir !== -s || v.hit === Infinity || v.hit < 540 || v.hit > 1230) continue;
        const u = { dir: s, level: v, hit: v.hit, dead: Infinity }, j0 = at5(v.hit - 1), P = s * v.p; out.push(u);
        let ext = Infinity, j = j0, back = -1;
        for (; j < b5.o.length && j <= j0 + 3; j++) { ext = Math.min(ext, lo5(j)); if (cl5(j) > P) { back = j; break; } }
        if (back < 0) { u.dead = j - 1 < b5.o.length && j > j0 + 3 ? b5.end[j - 1] : Infinity; u.why = 'cassure franche du niveau'; continue; }
        u.sweep = b5.end[back]; u.pre = u.sweep < 930;
        let ref = back; // bougie à partir de laquelle on cherche la confirmation
        if (u.pre) { // étape 3b : manipulation 5 min après l'ouverture
          ref = -1;
          for (let q = back + 1; q < b5.o.length && b5.end[q] <= 1020; q++) {
            ext = Math.min(ext, lo5(q)); if (b5.end[q] <= 930) continue;
            const w = lows5.findLast(w => w.t < b5.end[q] && w.i < q);
            if (w && lo5(q) < s * w.p && cl5(q) > s * w.p) { ref = q; u.manip = b5.end[q]; break; }
          }
          if (ref < 0) { u.dead = b5.end[b5.o.length - 1] >= 1020 ? 1020 : Infinity; u.why = 'pas de manipulation 5 min'; continue; }
        }
        // étape 3 : BOS, iFVG ou 79 % en 5 min
        let c3 = -1;
        for (let q = ref; q < b5.o.length && q <= ref + 24; q++) {
          ext = Math.min(ext, lo5(q)); const T = b5.end[q];
          let e = ref; for (let i = Math.max(0, ref - 6); i <= q; i++) if (lo5(i) <= lo5(e)) e = i;
          let top = -Infinity; for (let i = Math.max(0, e - 12); i <= e; i++) top = Math.max(top, hi5(i));
          if (q > e && bos5.some(x => x.dir === s && x.t === T)) u.k3 = 'BOS';
          else if (q > e && gap5.some(g => g.dir === -s && g.inv === T && g.i >= e - 12)) u.k3 = 'iFVG';
          else if (q > e && cl5(q) >= lo5(e) + .79 * (top - lo5(e))) u.k3 = '79 %';
          if (u.k3) { c3 = q; u.t3 = T; u.e5 = e; ext = lo5(e); break; }
        }
        if (c3 < 0) { u.dead = ref + 24 < b5.o.length ? b5.end[ref + 24] : Infinity; u.why = 'pas de confirmation en 2 h'; continue; }
        u.ext = s * ext;
        // étape 4 : retour vers 50 % ou dans un FVG 5 min
        let HH = -Infinity; for (let i = u.e5; i <= c3; i++) HH = Math.max(HH, hi5(i));
        const zone = gap5.filter(g => g.dir === s && g.i >= u.e5 && g.t <= u.t3 + 90);
        let t = u.t3;
        for (; t < n && t < u.t3 + 90; t++) {
          if (lo1(t) < ext) break;
          const g = zone.find(g => g.t <= t && lo1(t) <= s * (s > 0 ? g.hi : g.lo) && g.inv > t);
          if (g || lo1(t) <= (ext + HH) / 2) { u.k4 = g ? 'FVG' : 'EQ 50 %'; u.t4 = t + 1; break; }
          HH = Math.max(HH, hi1(t));
        }
        if (!u.t4) { u.dead = t < n ? t + 1 : Infinity; u.why = t < n && lo1(t) < ext ? 'extrême repris' : 'pas de retour en 90 min'; continue; }
        // étape 5 : confirmation 1 min
        let low = lo1(u.t4 - 1);
        for (t = u.t4; t < n && t < u.t4 + 45; t++) {
          low = Math.min(low, lo1(t)); if (low < ext) break; const T = t + 1;
          if (bos1.some(x => x.dir === s && x.t === T)) u.k5 = 'BOS';
          else if (gap1.some(g => g.dir === -s && g.inv === T && g.t > u.t4 - 15)) u.k5 = 'iFVG';
          else if (cl1(t) >= low + .79 * (HH - low)) u.k5 = '79 %';
          if (u.k5) { u.t5 = T; break; }
        }
        if (!u.t5) { u.dead = t < n ? t + 1 : Infinity; u.why = low < ext ? 'extrême repris' : 'pas de confirmation 1 min'; continue; }
        // étape 6 : après 9 h 45, l'extrême tient toujours
        let T6 = Math.max(u.t5, 945), bad = -1;
        for (let i = u.t5; i < Math.min(T6, n); i++) if (lo1(i) < ext) { bad = i + 1; break; }
        if (bad > 0) { u.dead = bad; u.why = 'extrême repris avant 9 h 45'; continue; }
        if (T6 > n || T6 > 1260) { if (T6 > 1260) { u.dead = u.t5; u.why = 'trop tard dans la séance'; } continue; }
        // stop : au-delà du 2e creux 1 min, au plus loin sous l'extrême
        const two = lows1.filter(w => w.t <= T6 && w.t > u.t4 - 10).slice(-2).map(w => s * w.p); let st = Math.min(low, ...two); st = Math.max(st, ext) - tick;
        const px = cl1(T6 - 1), risk = px - st;
        if (!(risk > 0)) { u.dead = T6; u.why = 'stop déjà dépassé'; continue; }
        const goal = lev.filter(x => x.dir === s && x.t <= T6 && x.hit > T6 && s * x.p - px >= risk).sort((a, b) => s * (a.p - b.p))[0];
        Object.assign(u, { t6: T6, entry: s * px, stop: s * st, target: goal ? goal.p : s * (px + 2 * risk), goal: goal ? goal.name : '2 R' });
      }
    }
    return out.sort((a, b) => a.hit - b.hit);
  }

  function analyse(past, day, tick) {
    const b5 = bars(past.slice(-1), day, 5), b1 = bars(past.slice(-1), day, 1);
    const A = { day, tick, b1, b5, b60: bars(past, day, 60), b240: bars(past, day, 240) };
    A.sw1 = swings(A.b1); A.sw5 = swings(b5); A.bos1 = breaks(A.b1, A.sw1); A.bos5 = breaks(b5, A.sw5);
    A.gap1 = gaps(A.b1); A.gap5 = gaps(b5); A.lev = levels(past, day, A.b60, A.b240); A.setups = setups(A);
    return A;
  }

  // Avancement d'un setup à la minute t : nombre d'étapes validées (0 à 6) et état.
  function progress(u, t) {
    if (u.hit > t) return null;
    const done = [true, u.hit <= t && u.sweep <= t, u.t3 <= t, u.t4 <= t, u.t5 <= t, u.t6 <= t];
    let n = 0; while (n < 6 && done[n]) n++;
    return { n, done, dead: u.dead <= t };
  }

  // « Forte journée » (Zarattini, Aziz et Barbon, 2024) : zone habituelle = écart moyen à l'ouverture, minute par minute,
  // sur 14 séances. Toutes les 30 minutes, on suit le prix s'il en est sorti. Sortie : retour dans la zone ou sous le prix moyen, sinon 16 h.
  function noise(past, day, n = 14) {
    const P = past.slice(-n), O = day.o[930], base = P.at(-1)?.c[1319]; if (P.length < n || O === undefined) return null;
    if (P[0].date && day.date && (new Date(day.date) - new Date(P[0].date)) / 864e5 > 35) return null;
    const a = Math.max(O, base), z = Math.min(O, base), up = [], lo = [], avg = [], trades = []; let sum = 0, pos = null;
    for (let k = 0; k < 390; k++) {
      let g = 0; for (const d of P) g += Math.abs(d.c[930 + k] / d.o[930] - 1); g /= n; up.push(a * (1 + g)); lo.push(z * (1 - g));
      const i = 930 + k; if (i >= day.o.length) continue; sum += (day.h[i] + day.l[i] + day.c[i]) / 3; avg.push(sum / (k + 1));
      if (k % 30 !== 29 || k > 360 || i + 1 >= day.o.length) continue;
      const p = day.c[i], t = i + 1, x = day.o[t];
      if (pos && (pos.dir > 0 ? p < Math.max(up[k], avg[k]) : p > Math.min(lo[k], avg[k]))) { Object.assign(pos, { out: t, exit: x }); pos = null; }
      if (!pos && (p > up[k] || p < lo[k])) trades.push(pos = { dir: p > up[k] ? 1 : -1, t, entry: x, out: Infinity, exit: null });
    }
    if (pos && day.o.length >= 1320) Object.assign(pos, { out: 1320, exit: day.c[1319] });
    return { up, lo, avg, trades };
  }

  // Issue d'un trade : entrée à l'ouverture de la minute t, stop compté avant l'objectif dans une même bougie.
  function outcome(day, t, dir, stop, target, last = 1320) {
    const entry = day.o[t];
    for (let i = t; i < Math.min(last, day.o.length); i++) {
      if (dir > 0 ? day.l[i] <= stop : day.h[i] >= stop) return { entry, exit: dir > 0 ? Math.min(stop, day.o[i]) : Math.max(stop, day.o[i]), i, why: 'stop' };
      if (dir > 0 ? day.h[i] > target : day.l[i] < target) return { entry, exit: target, i, why: 'objectif' };
    }
    const i = Math.min(last, day.o.length) - 1; return { entry, exit: day.c[i], i, why: 'fin de séance' };
  }

  // Taille et seuil de rentabilité d'un trade.
  function size(m, entry, stop, target, budget) {
    const dist = Math.abs(entry - stop), gain = Math.abs(target - entry), one = (dist + m.cost) * m.point;
    return { dist, gain, one, qty: dist > 0 ? Math.floor(budget / one + 1e-9) : 0, share: m.cost / dist, need: (dist + m.cost) / (dist + gain), rr: (gain - m.cost) / (dist + m.cost) };
  }

  root.MS = { DAY, MARKETS, unpack, bars, swings, breaks, gaps, levels, setups, analyse, progress, noise, outcome, size };
})(typeof window === 'undefined' ? globalThis : window);
