// Compte fictif. Aucune faveur : exécution à l'ouverture de la minute suivante, stop compté avant l'objectif,
// limite servie seulement si le prix la dépasse, coûts estimés (spread, commission, glissement) sur chaque contrat.
(function (root) {
  const close = (s, m, exit, i, why) => {
    const p = s.pos, pts = p.dir * (exit - p.entry), usd = (pts - m.cost) * m.point * p.qty, risk = (Math.abs(p.entry - p.stop0) + m.cost) * m.point * p.qty;
    s.pos = null; const tr = { ...p, exit, out: i, why, usd: Math.round(usd * 100) / 100, r: Math.round(usd / risk * 100) / 100 };
    s.done.push(tr); return tr;
  };
  // Fait avancer la simulation avec la bougie 1 min numéro i. Renvoie le trade fermé, sinon null.
  function step(s, day, i, m) {
    const o = day.o[i], h = day.h[i], l = day.l[i];
    if (s.exitNext && s.pos) { s.exitNext = false; return close(s, m, o, i, 'fermé à la main'); }
    let fresh = false;
    if (s.order) {
      const d = s.order, open = p => { s.order = null; s.pos = { ...d, entry: p, stop0: d.stop, in: i }; fresh = true; };
      const bad = d.dir > 0 ? o <= d.stop || o >= d.target : o >= d.stop || o <= d.target;
      if (d.type === 'market') { if (bad) { s.order = null; s.msg = 'Ordre annulé : le prix a déjà dépassé ton stop ou ton objectif.'; } else open(o); }
      else if (d.dir > 0 ? l < d.limit : h > d.limit) open(d.dir > 0 ? Math.min(o, d.limit) : Math.max(o, d.limit));
      else if (d.dir > 0 ? h >= d.target : l <= d.target) { s.order = null; s.msg = 'Ordre limite annulé : l’objectif a été touché sans toi.'; }
    }
    const p = s.pos; if (!p) return null;
    if (p.dir > 0 ? l <= p.stop : h >= p.stop) return close(s, m, fresh && p.type === 'limit' ? p.stop : p.dir > 0 ? Math.min(p.stop, o) : Math.max(p.stop, o), i, 'stop');
    // une limite servie dans cette bougie : on ignore si le haut est venu avant ou après, donc pas d'objectif
    if (!(fresh && p.type === 'limit') && (p.dir > 0 ? h > p.target : l < p.target)) return close(s, m, p.target, i, 'objectif');
    if (i >= 1319) return close(s, m, day.c[i], i, 'fin de séance');
    return null;
  }
  // Raison qui interdit un nouvel ordre, ou '' si tout va bien.
  function block(s, set, t) {
    const r = s.done.reduce((a, x) => a + x.r, 0);
    if (s.pos || s.order) return 'Une position ou un ordre est déjà en cours.';
    if (r <= -set.maxR) return `Limite de perte atteinte (${set.maxR} R). Séance terminée.`;
    if (s.done.length >= set.maxN) return `${set.maxN} trades pris : c’est ta limite. Séance terminée.`;
    if (t < 945) return 'Entrées ouvertes à partir de 9 h 45.';
    if (t >= 1305) return 'Trop tard : tout est fermé à 16 h.';
    return '';
  }
  function stats(L) {
    const n = L.length; if (!n) return { n: 0 };
    const w = L.filter(x => x.r > 0), av = a => a.length ? a.reduce((s, x) => s + x.r, 0) / a.length : 0, p = w.length / n, z = 1.96, k = 1 + z * z / n;
    const mid = (p + z * z / 2 / n) / k, half = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / k, e = av(L);
    const sd = Math.sqrt(L.reduce((s, x) => s + (x.r - e) ** 2, 0) / Math.max(1, n - 1)); let run = 0, worst = 0;
    for (const x of L) { run = x.r <= 0 ? run + 1 : 0; worst = Math.max(worst, run); }
    return { n, win: p, lo: mid - half, hi: mid + half, exp: e, err: 1.96 * sd / Math.sqrt(n), up: av(w), down: av(L.filter(x => x.r <= 0)), usd: L.reduce((s, x) => s + x.usd, 0), worst };
  }
  root.SIM = { step, block, stats };
})(typeof window === 'undefined' ? globalThis : window);
