// Quiz : reconnaître ce qui vient de se passer sur la dernière bougie de 5 minutes. Les réponses viennent du même moteur que la page.
(function (root) {
  const KINDS = {
    bosUp: ['BOS haussier', 'La bougie clôture au-dessus du dernier sommet. Une simple mèche au-dessus ne suffit pas.'],
    bosDn: ['BOS baissier', 'La bougie clôture sous le dernier creux. Une simple mèche en dessous ne suffit pas.'],
    fvgUp: ['FVG haussier', 'Le bas de cette bougie reste au-dessus du haut de l’avant-dernière. Entre les deux, il y a un vide.'],
    fvgDn: ['FVG baissier', 'Le haut de cette bougie reste sous le bas de l’avant-dernière. Entre les deux, il y a un vide.'],
    swUp: ['Balayage d’un haut', 'La mèche dépasse le niveau, puis la bougie clôture en dessous. Le niveau a été pris, sans vraie cassure.'],
    swDn: ['Balayage d’un bas', 'La mèche passe sous le niveau, puis la bougie clôture au-dessus. Le niveau a été pris, sans vraie cassure.'],
    none: ['Rien de particulier', 'Aucun sommet ni creux cassé en clôture, aucun vide, aucun niveau pris. Savoir ne rien voir fait partie du métier.'],
  };
  // Toutes les questions possibles d'une séance analysée : une bougie n'est gardée que si elle porte un seul signal.
  function find(A) {
    const b = A.b5, out = [];
    for (let j = 60; j < b.o.length; j++) {
      const T = b.end[j], S = T - 5; if (S < 540 || T > 1320) continue;
      const e = []; let muddy = false;
      for (const x of A.bos5) if (x.i === j) { if (x.from >= j - 40) e.push({ k: x.dir > 0 ? 'bosUp' : 'bosDn', bos: x }); else muddy = true; }
      for (const g of A.gap5) if (g.t === T) e.push({ k: g.dir > 0 ? 'fvgUp' : 'fvgDn', gap: g });
      const hit = A.lev.filter(v => v.t <= S && v.hit > S && v.hit <= T);
      for (const v of hit) if (v.dir > 0 ? b.c[j] < v.p : b.c[j] > v.p) e.push({ k: v.dir > 0 ? 'swUp' : 'swDn', lev: v }); else muddy = true;
      if (muddy || e.length > 1) continue;
      out.push({ j, T, ...(e[0] || { k: 'none' }) });
    }
    return out;
  }
  // Tire une question en insistant sur les types les moins réussis.
  function draw(A, score, rnd = Math.random) {
    const all = find(A), kinds = Object.keys(KINDS).filter(k => all.some(q => q.k === k)); if (!kinds.length) return null;
    const w = kinds.map(k => { const s = score[k] || { ok: 0, n: 0 }; return 1 + 3 * (1 - (s.ok + 1) / (s.n + 2)); }); let r = rnd() * w.reduce((a, x) => a + x, 0), k = kinds.at(-1);
    for (let i = 0; i < kinds.length; i++) if ((r -= w[i]) < 0) { k = kinds[i]; break; }
    const L = all.filter(q => q.k === k), q = L[Math.floor(rnd() * L.length)], twin = { bosUp: 'bosDn', bosDn: 'bosUp', fvgUp: 'fvgDn', fvgDn: 'fvgUp', swUp: 'swDn', swDn: 'swUp' }[k];
    const pick = new Set([k, 'none', ...(twin ? [twin] : [])]), rest = Object.keys(KINDS).filter(x => !pick.has(x)); while (pick.size < 4) pick.add(rest.splice(Math.floor(rnd() * rest.length), 1)[0]);
    return { ...q, choices: Object.keys(KINDS).filter(x => pick.has(x)) };
  }
  // Ce que le graphique montre avant (`shown` faux) puis après la réponse.
  function view(A, q, shown) {
    const b = A.b5, a = Math.max(0, q.j - 47), n = q.j + 1, cut = k => b[k].slice(a, n), S = q.T - 5, px = b.o[q.j];
    const lev = A.lev.filter(v => v.t <= S && v.hit > S), near = d => lev.filter(v => v.dir === d).sort((x, y) => Math.abs(x.p - px) - Math.abs(y.p - px)).slice(0, 2);
    const show = [...new Set([...near(1), ...near(-1), ...(q.lev ? [q.lev] : [])])];
    return { b: { tf: 5, o: cut('o'), h: cut('h'), l: cut('l'), c: cut('c'), end: cut('end') }, lines: [], levels: show.map(v => ({ ...v, end: Infinity })),
      gaps: shown && q.gap ? [{ ...q.gap, i: q.gap.i - a, end: Infinity, name: 'FVG' }] : [], breaks: shown && q.bos ? [{ ...q.bos, from: q.bos.from - a, i: q.bos.i - a }] : [],
      marks: shown && q.lev ? [{ i: q.j - a, p: q.lev.dir > 0 ? b.h[q.j] : b.l[q.j], dir: -q.lev.dir, name: '!' }] : [] };
  }
  root.QUIZ = { KINDS, find, draw, view };
})(typeof window === 'undefined' ? globalThis : window);
