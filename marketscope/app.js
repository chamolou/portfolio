{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nf = (d, sign) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: sign ? 'exceptZero' : 'auto' });
const num = (v, d = 0, s) => nf(d, s).format(v), usd = (v, s) => num(v, Math.abs(v) < 100 && v % 1 ? 2 : 0, s) + '\u00a0$', pct = (v, d = 0) => num(v * 100, d) + '\u00a0%', R = v => num(v, 2, true) + '\u00a0R';
const hm = m => { m = ((m + 1080) % 1440 + 1440) % 1440; return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const nice = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const parse = s => { const v = parseFloat(String(s).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')); return isFinite(v) ? v : null; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ms-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ms-' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } } };
const DEF = { start: 5000, risk: 1, maxR: 2, maxN: 3, hide: true, pause: true, beep: false, mom: true };
let set = { ...DEF, ...store.get('set', {}) }, trades = store.get('trades', []), index = null, truth = null, db = null, uid = null;
let S = null;                       // séance en cours : { mk, date, day, A, B, t, sim }
const recent = new Map(), seen = new Set([...store.get('vus', []), ...trades.map(x => x.date)]); let day0 = null, notes = store.get('avis', []), sample = null;
let timer = 0, tf = 5, field = 'stop', T = { dir: 1, type: 'market', limit: null, stop: null, target: null }, told = new Set(), seq = 0;
const blank = () => ({ pos: null, order: null, exitNext: false, done: [], msg: '' });

// ---------- cotations ----------
const files = new Map();
async function get(url, note) { // lecture avec progression
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const rd = r.body.getReader(), dec = new TextDecoder(); let s = '', n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; s += dec.decode(value, { stream: true }); if (note) $('load').textContent = `${note} : ${num(n / 1024)} Ko reçus`; }
  return s + dec.decode();
}
function chunk(mk, q) {
  const k = mk + '-' + q;
  if (!files.has(k)) files.set(k, get(`data/${k}.csv`, 'Chargement des cotations').then(x => new Map(x.trim().split('\n').slice(1).map(r => { const i = r.indexOf(','); return [r.slice(0, i), r.slice(i + 1)]; }))).catch(e => { files.delete(k); throw e; }));
  return files.get(k);
}
const days = (a, b) => (new Date(b) - new Date(a)) / 864e5;
const half = d => d.slice(0, 4) + 's' + Math.ceil(+d.slice(5, 7) / 6), dates = mk => index.flat[mk];
const late = d => { let x = recent.get(d); if (!x) recent.set(d, x = db.doc('seances/' + d).get().then(q => { if (!q.exists) throw new Error('séance absente'); return q.data(); }).catch(e => { recent.set(d, null); throw e; })); return x; };
const session = async (mk, d) => ({ date: d, ...MS.unpack(recent.has(d) ? (await late(d))[mk] : (await chunk(mk, half(d))).get(d), MS.MARKETS[mk].tick) });
function merge() { // ajoute les séances de la base à celles livrées avec la page
  if (!index || !day0) return; const news = day0.dates.filter(d => !index.flat.nq.includes(d) && !recent.has(d)); for (const d of news) recent.set(d, null);
  for (const k of Object.keys(MS.MARKETS)) index.flat[k] = [...new Set([...index.flat[k], ...news])].sort();
  daily = null; if (!$('signal').hidden) slow();
}
// Séances rejouables : il faut les cinq précédentes, sans trou, pour tracer les niveaux.
const playable = mk => dates(mk).filter((d, i, L) => i > 5 && days(L[i - 5], d) <= 12);
async function analysed(mk, d) {
  const L = dates(mk), i = L.indexOf(d), all = await Promise.all(L.slice(Math.max(0, i - (mk === 'nq' ? 14 : 5)), i + 1).map(x => session(mk, x))), day = all.pop(), past = all.slice(-5);
  return { day, A: MS.analyse(past, day, MS.MARKETS[mk].tick), past, N: mk === 'nq' ? MS.noise(all, day) : null };
}

async function open(mk, date, keep) {
  const my = ++seq; stop(); $('load').hidden = false; $('load').textContent = 'Chargement des cotations…';
  try {
    const L = playable(mk); if (!date || !L.includes(date)) { const P = L.filter(d => !seen.has(d) && d !== S?.date), Q = P.length ? P : L; date = Q[Math.floor(Math.random() * Q.length)]; keep = null; }
    const x = await analysed(mk, date), other = mk === 'es' ? 'nq' : mk === 'nq' ? 'es' : null;
    const o = other && dates(other).includes(date) ? (await analysed(other, date)).A : null; if (my !== seq) return;
    aiMsg = ''; place = false; S = { mk, date, m: MS.MARKETS[mk], ...x, o, t: keep?.t ?? 900, sim: keep?.sim ?? blank(), rep: keep?.rep ?? seen.has(date), avis: null };
    const old = S.sim.pos; if (old && !old.parts) Object.assign(old, { parts: [], qty0: old.qty, best: old.entry }); // position ouverte avant la mise à jour
    const b = S.A; S.v = { 1: { b: b.b1, g: b.gap1, k: b.bos1 }, 5: { b: b.b5, g: b.gap5, k: b.bos5 }, 15: { b: MS.bars(S.past, S.day, 15) }, 60: { b: b.b60 } };
    for (const q of [15, 60]) { S.v[q].g = MS.gaps(S.v[q].b); S.v[q].k = MS.breaks(S.v[q].b, MS.swings(S.v[q].b)); }
    told = new Set(b.setups.filter(u => u.t6 <= S.t)); T = { dir: T.dir, type: 'market', limit: null, stop: null, target: null }; field = 'stop'; big.off = small.off = 0;
    $('load').hidden = true; suggest(); render();
  } catch (e) { if (my === seq) { $('load').textContent = 'Les cotations n’ont pas pu être chargées. '; const b = document.createElement('button'); b.textContent = 'Réessayer'; b.onclick = () => open(mk, date, keep); $('load').append(b); } }
}

// ---------- graphiques ----------
const cut = q => slice(S.v[q].b, S.day, q, S.t);
function slice(b, day, q, t) { // bougies connues à la minute t, plus celle en formation
  let n = b.end.findIndex(e => e > t); if (n < 0) n = b.end.length;
  const c = { tf: q, o: b.o.slice(0, n), h: b.h.slice(0, n), l: b.l.slice(0, n), c: b.c.slice(0, n), end: b.end.slice(0, n) }, a = Math.max(0, n ? b.end[n - 1] : 0);
  if (a < t) { let h = -Infinity, l = Infinity; for (let i = a; i < t; i++) { h = Math.max(h, day.h[i]); l = Math.min(l, day.l[i]); } c.o.push(day.o[a]); c.h.push(h); c.l.push(l); c.c.push(day.c[t - 1]); c.end.push(b.end[n]); c.partial = true; }
  return c;
}
function data(q) {
  if (!S) return null; const t = S.t, v = S.v[q], b = cut(q), at = m => { const i = b.end.findIndex(e => e >= m); return i < 0 ? b.end.length - 1 : i; }, px = S.day.c[t - 1];
  const gaps = v.g.filter(g => g.t <= t && (g.filled > t || g.inv <= t && t - g.inv < 12 * q) && Math.abs((g.lo + g.hi) / 2 / px - 1) < .012).slice(-5).map(g => ({ ...g, end: Infinity, name: g.inv <= t ? 'iFVG' : 'FVG', dir: g.inv <= t ? -g.dir : g.dir }));
  const near = s => S.A.lev.filter(l => l.dir === s && l.t < Math.max(t, 1) && l.hit > t).sort((a, c) => Math.abs(a.p - px) - Math.abs(c.p - px)).slice(0, 4), hit = S.A.lev.filter(l => l.hit <= t && l.rank > 3 && t - l.hit < 300);
  const levels = [...near(1), ...near(-1).reverse()].map(l => ({ ...l, end: Infinity })).concat(q < 60 ? hit.map(l => ({ ...l, end: at(l.hit) })) : []);
  const u = current(), marks = []; if (u && q <= 5) { const add = (m, name) => { if (m && m <= t) { const i = at(m); marks.push({ i, p: u.dir > 0 ? b.h[i] : b.l[i], dir: -u.dir, name }); } }; add(u.sweep, '2'); add(u.t3, '3'); add(u.t4, '4'); add(u.t5, '5'); }
  const p = S.sim.pos, o = S.sim.order, L = []; const ln = (y, name, kind, draft) => y != null && L.push({ p: y, name, kind, draft });
  if (p) { ln(p.entry, 'Entrée', 'entry'); ln(p.stop, 'Stop', 'stop'); ln(p.target, 'Objectif', 'target'); } else if (o) { ln(o.limit, 'Limite', 'entry'); ln(o.stop, 'Stop', 'stop', 1); ln(o.target, 'Objectif', 'target', 1); } else if (!SIM.block(S.sim, set, t)) { if (T.type === 'limit') ln(T.limit, 'Limite ?', 'entry', 1); ln(T.stop, 'Stop ?', 'stop', 1); ln(T.target, 'Objectif ?', 'target', 1); }
  const bands = []; if (S.N && set.mom && t > 930 && q < 60) for (const k of ['up', 'lo']) { const pts = []; for (let i = 0; i < b.end.length; i++) if (b.end[i] > 930) pts.push([i, S.N[k][Math.min(b.end[i], t) - 931]]); bands.push(pts); }
  return { b, gaps, levels, marks, bands, lines: L, breaks: v.k.filter(x => x.t <= t).slice(-4), partial: b.partial, fmt: x => num(x, S.m.dec), time: m => hm(m) };
}
let place = false;
const tap = p => { if (S?.sim.pos && place) { place = false; return flash(SIM.tighten(S.sim.pos, p, S.m) ? 'Stop rapproché.' : 'Refusé : le stop peut seulement se rapprocher.'); } if (!S || S.sim.pos || S.sim.order) return; T.auto = false; T[field] = Math.round(p / S.m.tick) * S.m.tick; put(); render(); };
const big = new Charts.Candles($('c0'), () => data(tf), { tap, info: s => $('inf0').textContent = s }), small = new Charts.Candles($('c1'), () => data(1), { tap, info: s => $('inf1').textContent = s });

// ---------- checklist ----------
function current() { // le scénario le plus avancé encore vivant, sinon le dernier arrêté
  const L = S.A.setups.map(u => ({ u, p: MS.progress(u, S.t) })).filter(x => x.p), life = L.filter(x => !x.p.dead && S.t - (x.u.t6 ?? 1e9) < 20);
  const pick = life.sort((a, b) => b.p.n - a.p.n || b.u.hit - a.u.hit)[0] || L.filter(x => x.p.dead && S.t - x.u.dead < 30).sort((a, b) => b.u.dead - a.u.dead)[0];
  return pick ? pick.u : null;
}
function smt(u) { // l'autre indice a-t-il pris le même niveau ?
  if (!S.o) return null; const v = u.level.rank > 3 && S.o.lev.find(l => l.name === u.level.name); return v ? v.hit > Math.min(u.sweep ?? S.t, S.t) : null;
}
function checklist() {
  const u = current(), t = S.t, ok = [], put = (name, done, info) => ok.push([name, done, info]), k = (h, s) => h <= t ? `${s} à ${hm(h)}` : '';
  const act = S.A.lev.filter(l => l.t < t && l.hit > t).length; put('1. Niveaux tracés', act > 0, `${act} niveaux encore intacts`);
  if (!u) { ['2. Niveau balayé', '3. Confirmation 5 min', '4. Continuation 5 min', '5. Confirmation 1 min', '6. Entrée possible'].forEach(x => put(x, false, '')); }
  else {
    const p = MS.progress(u, t), s = u.sweep <= t ? smt(u) : null;
    put('2. Niveau balayé', p.n >= 2, u.sweep <= t ? `${u.level.name}, ${hm(u.sweep)}${s === true ? ' · SMT oui' : s === false ? ' · pas de SMT' : ''}` : `${u.level.name} touché, on attend la clôture`);
    if (u.pre && u.sweep <= t) put('3b. Manipulation après 9 h 30', u.manip <= t, k(u.manip, 'vue'));
    put('3. Confirmation 5 min', p.n >= 3, k(u.t3, u.k3)); put('4. Continuation 5 min', p.n >= 4, k(u.t4, u.k4)); put('5. Confirmation 1 min', p.n >= 5, k(u.t5, u.k5)); put('6. Entrée possible', p.n >= 6, k(u.t6, 'prête'));
  }
  const dead = u && u.dead <= t, now = dead ? -1 : ok.findIndex(x => !x[1]), z = truth?.[S.mk];
  $('steps').innerHTML = `<p class="scn">${!u ? 'Aucun niveau important balayé pour l’instant.' : dead ? `Scénario ${u.dir > 0 ? 'd’achat' : 'de vente'} arrêté : ${esc(u.why || 'condition perdue')}.` : `Scénario <b>${u.dir > 0 ? 'd’achat' : 'de vente'}</b>, ${MS.progress(u, t).n} étapes sur 6.`}</p>`
    + ok.map((x, i) => `<div class="step${x[1] ? ' ok' : i === now ? ' now' : ''}"><i></i><span>${x[0]}<span hidden>${x[1] ? ' (validée)' : ' (pas encore)'}</span>${x[2] ? `<small>${esc(x[2])}</small>` : ''}</span></div>`).join('')
    + (u && !dead && u.t6 <= t && !S.sim.pos && !S.sim.order ? '<button id="use">Reprendre son stop et son objectif</button>' : '')
    + (z ? `<p class="fact">Appliquée seule sur ${num(z.all.n)} cas, cette checklist gagne <b>${num(z.all.win, 1)} %</b> du temps à 1 R. Le hasard : ${num(z.all.rand, 1)} %. Elle organise, elle ne prédit pas.</p>` : '');
  if ($('use')) $('use').onclick = () => { T = { dir: u.dir, type: 'market', limit: null, stop: u.stop, target: u.target }; put2(); };
}
const put2 = () => { put(); render(); };

// ---------- préparation du trade ----------
const put = () => { for (const k of ['limit', 'stop', 'target']) $('i-' + k).value = T[k] == null ? '' : num(T[k], S.m.dec); };
function suggest() { // stop derrière le dernier creux ou sommet 1 min, objectif à 1,5 R : un point de départ, à corriger
  if (!S) return; const px = S.day.c[S.t - 1], w = S.A.sw1.filter(x => x.dir === -T.dir && x.t <= S.t && T.dir * (px - x.p) > S.m.cost * 8).at(-1);
  T.stop = w ? w.p - T.dir * S.m.tick : null; T.target = T.stop == null ? null : Math.round((px + 1.5 * (px - T.stop)) / S.m.tick) * S.m.tick; T.limit = T.type === 'limit' ? px : null; T.auto = true; put();
}
const balance = () => set.start + trades.reduce((a, x) => a + x.usd, 0);
function plan() {
  const m = S.m, px = T.type === 'limit' ? T.limit : S.day.c[S.t - 1], b = SIM.block(S.sim, set, S.t), out = { ok: false, why: b, px };
  if (T.stop == null || T.target == null || px == null) { out.why ||= 'Place le stop et l’objectif.'; return out; }
  if (T.dir * (px - T.stop) <= 0) { out.why ||= `Pour ${T.dir > 0 ? 'un achat, le stop va sous' : 'une vente, le stop va au-dessus de'} l’entrée.`; return out; }
  if (T.dir * (T.target - px) <= 0) { out.why ||= `Pour ${T.dir > 0 ? 'un achat, l’objectif va au-dessus de' : 'une vente, l’objectif va sous'} l’entrée.`; return out; }
  if (T.type === 'limit' && T.dir * (S.day.c[S.t - 1] - T.limit) <= 0) out.why ||= 'Une limite se place à un meilleur prix que le cours actuel.';
  const bud = balance() * set.risk / 100, z = MS.size(m, px, T.stop, T.target, bud); Object.assign(out, { z, bud });
  if (!out.why && z.qty < 1) out.why = `Trop gros : 1 ${m.micro} risque ${usd(z.one)}, ton budget est de ${usd(bud)}. Rapproche le stop si ton idée le permet, sinon passe.`;
  out.ok = !out.why; return out;
}
function ticket() {
  const p = plan(), z = p.z, m = S.m, press = (i, v) => $(i).setAttribute('aria-pressed', v);
  press('buy', T.dir > 0); press('sell', T.dir < 0); press('mkt', T.type === 'market'); press('lim', T.type === 'limit'); $('l-limit').hidden = T.type !== 'limit';
  for (const k of ['limit', 'stop', 'target']) $('i-' + k).classList.toggle('on', field === k);
  const row = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`;
  $('calc').innerHTML = z ? row('Taille', z.qty ? `${num(z.qty)} ${m.micro}` : '0') + row('Risque, frais compris', z.qty ? usd(z.qty * z.one) : usd(z.one) + ' par contrat') + row('Gain si objectif', usd((z.gain - m.cost) * m.point * Math.max(1, z.qty))) + row('Rapport gain / risque', num(z.rr, 2)) + row('Frais dans le stop', `<span class="${z.share > .1 ? 'dn' : ''}">${pct(z.share)}${z.share > .1 ? ', lourd' : ''}</span>`) + row('Réussite nécessaire', pct(z.need)) : '';
  $('why').textContent = p.why; $('send').disabled = !p.ok; $('send').textContent = `${T.dir > 0 ? 'Acheter' : 'Vendre'}${p.ok ? ` ${num(z.qty)} ${m.micro}` : ''} (fictif)`;
  $('ask').hidden = !sample; $('ask').disabled = !p.ok || asking; $('ask').textContent = asking ? 'Claude regarde le graphique…' : 'Avis de Claude'; showOpinion();
}
$('send').onclick = () => {
  const p = plan(); if (!p.ok) return; const u = current();
  S.sim.msg = ''; S.sim.order = { dir: T.dir, type: T.type, limit: T.limit, stop: T.stop, target: T.target, qty: p.z.qty, sent: S.t, steps: u && u.dir === T.dir && !(u.dead <= S.t) ? MS.progress(u, S.t).n : 0, avis: S.avis && S.avis.dir === T.dir && S.t - S.avis.t <= 5 ? S.avis.v : null };
  render();
};
$('buy').onclick = () => { T.dir = 1; suggest(); render(); }; $('sell').onclick = () => { T.dir = -1; suggest(); render(); };
$('mkt').onclick = () => { T.type = 'market'; field = 'stop'; render(); }; $('lim').onclick = () => { T.type = 'limit'; field = 'limit'; T.auto = false; if (T.limit == null) { T.limit = S.day.c[S.t - 1]; put(); } render(); };
for (const k of ['limit', 'stop', 'target']) { $('i-' + k).onfocus = () => { field = k; render(); }; $('i-' + k).oninput = e => { T.auto = false; T[k] = parse(e.target.value); ticket(); draw(); }; $('i-' + k).onchange = () => { if (T[k] != null) T[k] = Math.round(T[k] / S.m.tick) * S.m.tick; put(); render(); }; }

// ---------- avis de Claude ----------
let asking = false, aiMsg = '';
function facing(u) { return !u ? 'aucun scénario en cours.' : u.dead <= S.t ? `scénario ${u.dir > 0 ? 'd’achat' : 'de vente'} arrêté (${u.why || 'condition perdue'}).` : `scénario ${u.dir > 0 ? 'd’achat' : 'de vente'}, ${MS.progress(u, S.t).n} étapes sur 6, niveau balayé : ${u.sweep <= S.t ? u.level.name : 'pas encore'}.`; }
async function opinion() {
  const p = plan(), s = S, t = S.t, m = S.m; if (!p.ok || asking || !sample) return; stop(); asking = true; aiMsg = ''; S.avis = null; ticket();
  const order = { dir: T.dir, type: T.type, limit: T.limit, stop: T.stop, target: T.target, qty: 1 }, px = p.px, near = S.A.lev.filter(l => l.t <= t && Math.abs(l.p / px - 1) < .012).sort((a, b) => Math.abs(a.p - px) - Math.abs(b.p - px)).slice(0, 10).map(l => ({ name: l.name, p: l.p, taken: l.hit <= t }));
  const N = S.N && t > 930 ? (k => `haut ${(S.N.up[k] - px).toFixed(m.dec)}, bas ${(S.N.lo[k] - px).toFixed(m.dec)}`)(t - 931) : '';
  try {
    const v = AI.readOpinion(await sample.json(AI.opinion({ market: m.name, t, dir: T.dir, type: T.type, entry: px, stop: T.stop, target: T.target, cost: m.cost, need: p.z.need, base: p.z.dist / (p.z.dist + p.z.gain), dec: m.dec, check: facing(current()), mom: N, news: NEWS.of(S.date).join(', '), levels: near, b5: cut(5), b1: cut(1) }), { cache: false }), p.z.need);
    if (!v) throw {}; const d = { id: 'a' + Date.now().toString(36), at: Date.now(), mk: s.mk, date: s.date, t, ...order, entry: px, need: p.z.need, proba: v.proba, v: v.v, rep: s.rep, r: SIM.alone(s.day, t, order, m) }; s.avis = { ...v, t, dir: order.dir, need: p.z.need };
    notes.push(d); store.set('avis', notes); sendNote(d);
  } catch (e) { aiMsg = AI.fail(e); }
  asking = false; if (S) ticket();
}
function showOpinion() {
  const a = S.avis, el = $('avis'); if (a && S.t - a.t > 10) S.avis = null; el.hidden = !S.avis && !aiMsg; if (el.hidden) return;
  if (!S.avis) { el.textContent = aiMsg; return; }
  const li = (t, L) => L.length ? `<b>${t}</b><ul>${L.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  el.innerHTML = `<p><b>${a.v === 'pour' ? 'Plutôt pour' : 'Plutôt contre'}</b> cet${a.dir > 0 ? ' achat' : 'te vente'}, à ${hm(a.t)}. Claude lui donne ${a.proba} % de chances ; il en faut ${pct(a.need)}.</p>${li('Pour', a.pour)}${li('Contre', a.contre)}<p>${esc(a.resume)}</p><p class="hint">Un avis, pas une prédiction. Le Journal compte s’il a raison.</p>`;
}
$('ask').onclick = opinion;

// ---------- règle « forte journée » (Nasdaq) ----------
function strong() {
  const N = S.N, t = S.t, el = $('mom'), z = truth?.mom; el.hidden = !(S.mk === 'nq' && set.mom); if (el.hidden) return; const f = v => num(v);
  let h = '<h2>Forte journée</h2>'; if (!N) { el.innerHTML = h + '<p class="scn">Pas assez de séances de suite avant celle-ci pour calculer la zone habituelle.</p>'; return; }
  if (t <= 930) h += '<p class="scn">La zone habituelle se trace à partir de 9 h 30. Premier contrôle à 10 h.</p>';
  else {
    const k = t - 931, px = S.day.c[t - 1], on = N.trades.find(x => x.t <= t && x.out > t), next = [...Array(12)].map((_, i) => 960 + 30 * i).find(x => x > t), past = N.trades.filter(x => x.out <= t);
    h += `<p class="scn">Le prix est <b>${px > N.up[k] ? 'au-dessus de' : px < N.lo[k] ? 'sous' : 'dans'} sa zone habituelle</b> (${f(N.lo[k])} à ${f(N.up[k])}). ${on ? `La règle est <b>${on.dir > 0 ? 'acheteuse' : 'vendeuse'}</b> depuis ${hm(on.t)}, à ${f(on.entry)}.` : 'La règle ne fait rien.'}</p>${past.length ? `<p class="hint">Déjà fini aujourd’hui : ${past.map(x => `${x.dir > 0 ? 'achat' : 'vente'} de ${hm(x.t)} à ${hm(x.out)}, ${num(x.dir * (x.exit - x.entry) - S.m.cost, 1, true)} points`).join(' ; ')}.</p>` : ''}${next ? `<p class="hint">Prochain contrôle à ${hm(next)}.</p>` : ''}`;
  }
  el.innerHTML = h + (z ? `<p class="fact">Sur ${num(z.n)} cas : <b>${num(z.win, 1)} %</b> de gagnants, mais un gain moyen de ${num(z.up, 2)} % contre ${num(-z.down, 2)} % de perte. <a href="#signal">Voir ses limites</a></p>` : '');
}

function position() {
  const s = S.sim, p = s.pos, o = s.order, m = S.m; $('pos').hidden = !p && !o; $('ticket').hidden = !!(p || o); if (!p && !o) return;
  if (o) { $('pos').innerHTML = `<h2>Ordre en attente</h2><p>${o.dir > 0 ? 'Achat' : 'Vente'} de ${num(o.qty)} ${m.micro}, ${o.type === 'limit' ? 'limite à ' + num(o.limit, m.dec) : 'exécuté à l’ouverture de la prochaine minute'}.</p><button id="cancel">Annuler l’ordre</button>`; $('cancel').onclick = () => { s.order = null; render(); }; return; }
  const px = S.day.c[S.t - 1], got = (x, n) => (p.dir * (x - p.entry) - m.cost) * m.point * n, v = got(px, p.qty) + p.parts.reduce((a, x) => a + got(x.p, x.qty), 0), r = v / ((Math.abs(p.entry - p.stop0) + m.cost) * m.point * p.qty0), be = p.dir * (px - p.entry) > m.cost * 2 && p.dir * (p.entry - p.stop) > 0;
  $('pos').innerHTML = `<h2>${p.dir > 0 ? 'Acheteur' : 'Vendeur'} de ${num(p.qty)} ${m.micro}${p.qty < p.qty0 ? ` sur ${num(p.qty0)}` : ''}</h2><div class="kpi" style="margin:0 0 12px"><div><b class="${v >= 0 ? 'up' : 'dn'}">${usd(v, true)}</b><span>${R(r)}, frais compris</span></div></div><dl><div><dt>Entrée</dt><dd>${num(p.entry, m.dec)}</dd></div><div><dt>Stop</dt><dd>${num(p.stop, m.dec)}</dd></div><div><dt>Objectif</dt><dd>${num(p.target, m.dec)}</dd></div></dl><div class="two-b"><button id="flat" class="main"${s.exitNext ? ' disabled' : ''}>${s.exitNext ? 'Fermeture en cours' : 'Tout fermer'}</button><button id="cutq"${p.qty > 1 && !s.halfNext ? '' : ' disabled'}>${s.halfNext ? 'Vente en cours' : 'Fermer la moitié'}</button><button id="be"${be ? '' : ' disabled'}>Stop à l’entrée</button><button id="mv" aria-pressed="${place}">${place ? 'Touche le graphique' : 'Déplacer le stop'}</button><button id="trail" class="wide2" aria-pressed="${!!p.trail}">${p.trail ? 'Stop suiveur actif' : 'Activer le stop suiveur'}</button></div><p class="hint">${p.trail ? `Le stop suit le meilleur prix à ${num(p.trail, m.dec)} points, ta distance de départ.` : 'Le stop peut se rapprocher, jamais s’éloigner.'}${p.parts.length ? ` Déjà fermé : ${p.parts.map(x => `${x.qty} à ${num(x.p, m.dec)}`).join(', ')}.` : ''}</p>`;
  $('cutq').onclick = () => { s.halfNext = true; render(); }; $('mv').onclick = () => { place = !place; render(); }; $('trail').onclick = () => { p.trail = p.trail ? null : Math.abs(p.entry - p.stop0); render(); };
  $('flat').onclick = () => { s.exitNext = true; render(); }; $('be').onclick = () => { SIM.tighten(p, p.entry, m); render(); };
}
function account() {
  const d = S.sim.done, r = d.reduce((a, x) => a + x.r, 0), left = Math.max(0, set.maxR + Math.min(0, r));
  $('acc').innerHTML = `<h2>Compte fictif</h2><dl><div><dt>Solde</dt><dd>${usd(balance())}</dd></div><div><dt>Cette séance</dt><dd class="${r < 0 ? 'dn' : r > 0 ? 'up' : ''}">${R(r)}</dd></div><div><dt>Trades</dt><dd>${d.length} sur ${set.maxN}</dd></div><div><dt>Perte encore permise</dt><dd>${num(left, 1)} R</dd></div></dl>`;
}

// ---------- lecture ----------
function tick() {
  if (!S || S.t >= 1320) { stop(); render(); return false; }
  S.sim.msg = ''; const x = SIM.step(S.sim, S.day, S.t, S.m); S.t++; if (S.t === 945) saw(S.date); if (x) place = false;
  if (x) { stop(); record(x); }
  if (!x) for (const u of S.A.setups) if (u.t6 <= S.t && !(u.dead <= S.t) && !told.has(u)) { told.add(u); S.ready = S.t; if (!S.sim.pos && set.pause) stop(); if (set.beep) beep(); }
  if (T.auto && T.type === 'market' && !S.sim.pos && !S.sim.order) suggest(); render(); return !x;
}
const stop = () => { clearInterval(timer); timer = 0; $('play').textContent = 'Lecture'; };
const play = () => { if (!S || S.t >= 1320) return; clearInterval(timer); timer = setInterval(tick, +$('speed').value); $('play').textContent = 'Pause'; };
$('play').onclick = () => timer ? stop() : play(); $('speed').onchange = () => timer && play();
$('s1').onclick = () => { stop(); tick(); }; $('s5').onclick = () => { stop(); const r = S?.ready; for (let i = 0; i < 5; i++) if (!tick() || S.ready !== r) break; };
function saw(d) { if (seen.has(d)) return; seen.add(d); store.set('vus', [...seen]); setDoc?.vus.set({ d: [...seen] }).catch(() => {}); }
// ---------- choix de la séance ----------
$('next').onclick = () => {
  if (S?.sim.pos) return flash('Ferme d’abord ta position.'); if (!index) return; stop(); const mk = S?.mk || 'nq', L = playable(mk), last = L.at(-1), n = L.filter(d => !seen.has(d)).length;
  $('pk-n').textContent = `${num(n)} séances jamais vues sur ${num(L.length)}.`; $('pk-l').textContent = `La plus récente : ${nice(last)}${seen.has(last) ? ' (déjà vue)' : ''}`; $('g-date').min = L[0]; $('g-date').max = last; $('pk-m').textContent = ''; $('pick').showModal();
};
const goto = d => { $('pick').close(); open(S?.mk || 'nq', d); };
$('pk-r').onclick = () => goto(); $('pk-l').onclick = () => goto(playable(S?.mk || 'nq').at(-1)); $('pk-x').onclick = () => $('pick').close();
$('g-go').onclick = () => { const v = $('g-date').value, L = playable(S?.mk || 'nq'); if (!v) { $('pk-m').textContent = 'Choisis une date.'; return; } const d = L.find(x => x >= v) || L.at(-1); if (d !== v) { $('pk-m').textContent = `Pas de séance complète ce jour-là. La plus proche : ${nice(d)}.`; $('g-date').value = d; return; } goto(d); };
let ac = null; const beep = () => { try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .5); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + .5); } catch { /* son refusé */ } };
let fm = ''; const flash = s => { fm = s; render(); setTimeout(() => { fm = ''; render(); }, 3500); };

const seg = (id, L, cur, on) => { $(id).innerHTML = L.map(([v, n]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${n}</button>`).join(''); $(id).onclick = e => { const b = e.target.closest('button'); if (b) on(b.dataset.v); }; };
const mkts = cur => Object.entries(MS.MARKETS).map(([k, m]) => [k, k === 'es' ? 'S&amp;P 500' : k === 'nq' ? 'Nasdaq' : m.name]);
const draw = () => { big.draw(); small.draw(); };
function render() {
  if (!S) return; const t = S.t, u = current(), full = u && u.t6 <= t && !(u.dead <= t) && t - u.t6 < 20 && !S.sim.pos, n = NEWS.at(S.date, t), g = S.N && set.mom && S.N.trades.find(x => x.t <= t && t - x.t < 5);
  $('clock').textContent = hm(t); $('day').textContent = `New York${set.hide ? '' : ', ' + nice(S.date)}`;
  const end = t >= 1320, msg = fm || S.sim.msg || (end ? `Séance terminée${set.hide ? ' : c’était le ' + nice(S.date) : ''}.` : full ? `Checklist complète : ${u.dir > 0 ? 'achat' : 'vente'} depuis ${u.level.name}. À toi de juger.` : n || (g ? `Forte journée : la règle passe ${g.dir > 0 ? 'acheteuse' : 'vendeuse'}.` : S.rep && t < 945 ? 'Tu connais déjà cette séance : ces trades ne compteront pas dans tes statistiques.' : ''));
  $('alert').hidden = !msg; if ($('alert').textContent !== msg) $('alert').textContent = msg; $('alert').className = 'alert' + (full && !fm && !S.sim.msg || end ? ' good' : '');
  for (const i of ['play', 's1', 's5']) $(i).disabled = end;
  ticket(); position(); checklist(); strong(); account(); draw(); store.set('replay', { mk: S.mk, date: S.date, t, sim: S.sim, rep: S.rep, tf });
}
seg('tf', [[1, '1 min'], [5, '5 min'], [15, '15 min'], [60, '1 h']], tf, v => { tf = +v; big.off = 0; for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.v === v); draw(); });
const market = mk => { for (const b of $('mk').children) b.setAttribute('aria-pressed', b.dataset.v === mk); };
seg('mk', mkts(), 'nq', v => { if (S?.sim.pos) return flash('Ferme d’abord ta position.'); if (v === S?.mk) return; market(v); open(v, S && !S.sim.done.length && S.t < 945 ? S.date : null); });

// ---------- journal (privé, gardé dans la page) ----------
const col = () => db.collection('data/users/' + uid), shelf = n => db.collection('data/users/' + uid + '/lists/' + n), sendNote = d => uid && shelf('avis').doc(d.id).set(clean(d)).then(() => { d.s = 1; store.set('avis', notes); }, () => {}), clean = x => { const { s, ...d } = x; return d; };
const keep = () => { store.set('trades', trades); journal(); if (S) { account(); ticket(); } };
async function save(x) { keep(); if (!uid) return; try { await col().doc(x.id).set(clean(x)); x.s = 1; store.set('trades', trades); sync(); } catch { sync('Ce trade n’est gardé que sur cet appareil pour l’instant.'); } }
let ask = null;
function record(x) {
  const d = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), mk: S.mk, date: S.date, rep: S.rep, dir: x.dir, type: x.type, qty: x.qty, entry: x.entry, stop: x.stop0, target: x.target, exit: x.exit, in: x.in, out: x.out, why: x.why, usd: x.usd, r: x.r, steps: x.steps, parts: x.parts, trail: !!x.trail, avis: x.avis ?? null, ...SIM.path(S.day, { ...x, stop: x.stop0 }), plan: null, note: '' };
  trades.push(d); ask = d; $('d-t').textContent = `${x.usd >= 0 ? 'Gain' : 'Perte'} de ${usd(Math.abs(x.usd))} (${R(x.r)})`; $('d-p').textContent = ({ stop: 'Ton stop a été touché.', objectif: 'Ton objectif a été atteint.' }[x.why] || `Position fermée : ${x.why}.`) + ` Au mieux ${R(d.up)}, au pire ${R(-d.dn)}.`; $('d-note').value = ''; $('dlg').showModal(); save(d); suggest();
}
const answer = v => { if (ask) { ask.plan = v; ask.note = $('d-note').value.trim(); ask.s = 0; save(ask); ask = null; } $('dlg').close(); };
$('d-yes').onclick = () => answer(true); $('d-no').onclick = () => answer(false); $('dlg').onclose = () => { if (ask) answer(null); };
const sync = m => $('sync').textContent = m || (uid ? 'Journal privé, sauvegardé dans ton compte.' : 'Journal gardé dans ce navigateur seulement.');
async function connect() {
  sync(); if (!window.claude?.use) return;
  window.claude.use('sample').then(x => { sample = x; if (S) ticket(); journal(); }, () => {});
  const d = await window.claude.use('db'); if (!d) return;
  await d.doc('infos/jour').get().then(q => { if (!q.exists) return; const x = q.data(); if (Array.isArray(x.dates)) { db ||= d; day0 = { dates: x.dates.filter(v => /^\d{4}-\d\d-\d\d$/.test(v)), clotures: String(x.clotures || ''), maj: String(x.maj || '') }; merge(); } }).catch(() => {});
  mine(d).catch(() => sync());
}
async function mine(d) { // journal, réglages et progrès : privés
  const us = await window.claude.use('user'), id = us && await us.id(); if (!id) return; db = d; uid = id; let first = true;
  col().onSnapshot(q => {
    if (q.metadata?.fromCache) return; const local = trades.filter(x => !x.s), ids = new Set(local.map(x => x.id));
    trades = [...q.docs.filter(x => !ids.has(x.id)).map(x => ({ ...x.data(), id: x.id, s: 1 })), ...local].sort((a, b) => a.at - b.at); if (ask) ask = trades.find(x => x.id === ask.id) || ask; keep(); sync();
    if (first) { first = false; for (const x of local) save(x); }
  }, () => sync('Le journal en ligne ne répond pas. Tes trades restent sur cet appareil.'));
  const box = shelf('reglages'), D = Object.fromEntries(['main', 'vus', 'quiz', 'coach'].map(k => [k, box.doc(k)])), read = async k => { const q = await D[k].get(); if (q.metadata?.fromCache) throw 0; return q.exists ? q.data() : null; };
  try { const g = await read('main'); if (g) { set = { ...DEF, ...g }; store.set('set', set); form(); if (S) render(); } setDoc = D; } catch { return; /* réglages locaux */ }
  try {
    const v = (await read('vus'))?.d || [], n = v.length; for (const x of v) seen.add(x); store.set('vus', [...seen]); if (seen.size > n) D.vus.set({ d: [...seen] }).catch(() => {});
    if (S && S.t <= 900 && !S.sim.done.length) { S.rep ||= seen.has(S.date); render(); }
    const q = await read('quiz'); if (q && Object.values(q).reduce((a, x) => a + (x.n || 0), 0) > Object.values(score).reduce((a, x) => a + x.n, 0)) { score = { ...q }; store.set('quiz', score); quizScore(); }
    const c = await read('coach'); if (c && c.at > (report?.at || 0)) { report = c; store.set('coach', c); }
    const old = await shelf('avis').get(), ids = new Set(notes.map(x => x.id)); notes = [...old.docs.filter(x => !ids.has(x.id)).map(x => ({ ...x.data(), id: x.id, s: 1 })), ...notes].sort((a, b) => a.at - b.at); store.set('avis', notes); for (const x of notes) if (!x.s) sendNote(x);
    journal();
  } catch { /* on garde les copies locales */ }
}
let setDoc = null;

function journal() {
  const L = trades.filter(x => !x.rep), s = SIM.stats(L), out = trades.length - L.length; if ($('journal').hidden) return;
  $('eq').hidden = L.length < 2; $('copy').hidden = !trades.length; $('j-out').textContent = out ? `${num(out)} ${out > 1 ? 'trades sur des séances déjà connues ne sont pas comptés' : 'trade sur une séance déjà connue n’est pas compté'} dans ces chiffres.` : '';
  coachCard(L); opinions();
  if (!s.n) { $('jstats').innerHTML = `<p class="lead">${out ? 'Aucun trade compté pour l’instant. Prends une séance jamais vue avec « Autre séance ».' : 'Aucun trade pour l’instant. Ouvre l’onglet Trader, lance la lecture et prends ton premier trade fictif : il s’ajoutera ici tout seul.'}</p>`; $('cuts').innerHTML = $('leak').textContent = ''; }
  else {
    const verdict = s.n < 200 ? `Encore ${200 - s.n} trades avant de conclure.` : s.exp - s.err > 0 ? 'Avantage probable sur ces trades. Vérifie-le en direct, toujours en fictif.' : s.exp + s.err < 0 ? 'Cette façon de trader perd de l’argent. Change une règle et recommence.' : 'Rien de clair : le résultat peut venir du hasard.';
    $('jstats').innerHTML = `<p class="lead">${verdict}</p><div class="meter" role="img" aria-label="${Math.min(200, s.n)} trades sur 200"><i style="width:${Math.min(100, s.n / 2)}%"></i></div><div class="kpi"><div><b>${num(s.n)}</b><span>trades sur 200</span></div><div><b class="${s.exp < 0 ? 'dn' : 'up'}">${R(s.exp)}</b><span>en moyenne par trade, ± ${num(s.err, 2)}</span></div><div><b>${pct(s.win)}</b><span>gagnants (entre ${pct(s.lo)} et ${pct(s.hi)})</span></div><div><b>${usd(s.usd, true)}</b><span>frais compris</span></div><div><b>${num(s.up, 2)} / ${num(-s.down || 0, 2)}</b><span>gain et perte moyens, en R</span></div><div><b>${s.worst}</b><span>pertes de suite au pire</span></div></div>`;
    let a = 0; Charts.line($('eq'), [0, ...L.map(x => a += x.r)], { zero: true, fmt: v => num(v, Number.isInteger(v) ? 0 : 1) + ' R', labels: [[0, 'début'], [L.length, `trade ${L.length}`]] });
    $('leak').textContent = leak(L); $('cuts').className = 'cuts';
    $('cuts').innerHTML = CUTS.map(([t, f]) => `<section><h2>${t}</h2><dl>${groups(L, f).map(([k, v]) => `<div><dt>${esc(k)} (${v.length})</dt><dd>${R(SIM.stats(v).exp)}</dd></div>`).join('')}</dl></section>`).join('');
  }
  $('list').innerHTML = [...trades].reverse().slice(0, 200).map(x => { const m = MS.MARKETS[x.mk] || MS.MARKETS.nq; return `<div class="tr" data-id="${esc(x.id)}"><span><b>${x.dir > 0 ? 'Achat' : 'Vente'} ${num(x.qty)} ${m.micro}</b>, ${nice(x.date)}, ${hm(x.in)}</span><b class="${x.r > 0 ? 'up' : 'dn'}">${R(x.r)}</b><p>${num(x.entry, m.dec)} vers ${num(x.exit, m.dec)}, ${esc(x.why)}, ${usd(x.usd, true)}${x.up == null ? '' : `. Au mieux ${R(+x.up)}, au pire ${R(-x.dn)}`}${x.rep ? '. Séance déjà connue, non compté' : ''}</p>${x.note ? `<p>${esc(x.note)}</p>` : ''}<div class="act"><button data-a="see">Revoir</button><button data-a="plan">Plan suivi : ${x.plan === true ? 'oui' : x.plan === false ? 'non' : 'à dire'}</button><button data-a="del">Supprimer</button></div></div>`; }).join('');
}
const CUTS = [['Plan suivi ?', x => x.plan === true ? 'Oui' : x.plan === false ? 'Non' : 'Pas répondu'], ['Checklist', x => x.steps >= 6 ? 'Complète' : 'Incomplète'], ['Marché', x => MS.MARKETS[x.mk]?.name || x.mk], ['Heure d’entrée', x => (h => `${h} h à ${h + 1} h`)(Math.floor((x.in + 1080) % 1440 / 60))], ['Jour d’annonce', x => NEWS.of(x.date).length ? 'Oui' : 'Non'], ['Sortie', x => x.why]];
const groups = (L, f) => { const g = new Map(); for (const x of L) { const k = f(x); g.set(k, [...(g.get(k) || []), x]); } return [...g]; };
function leak(L) { // ce que les perdants avaient gagné avant de se retourner
  const l = L.filter(x => x.r <= 0 && x.up != null), n = l.filter(x => x.up >= 1).length; if (l.length < 5) return '';
  return `${num(n)} de tes ${num(l.length)} trades perdants avaient d’abord gagné 1 R ou plus.${n / l.length >= .3 ? ' Teste une sortie partielle à 1 R.' : ' Tes sorties ne sont pas le problème principal.'}`;
}

// ---------- revoir un trade ----------
let RV = null; const film = new Charts.Candles($('c2'), () => RV, { info: s => $('inf2').textContent = s });
async function review(x) {
  RV = null; const m = MS.MARKETS[x.mk]; $('rv-t').textContent = `${x.dir > 0 ? 'Achat' : 'Vente'} ${m.name}, ${R(x.r)}`; $('rv-b').textContent = 'Chargement…'; $('rv-n').textContent = x.note || ''; $('rev').showModal(); film.draw();
  try {
    const { day, A, past } = await analysed(x.mk, x.date); if (!$('rev').open) return;
    const live = S && S.date === x.date && S.t < 1320, end = Math.min(x.out + 91, 1380, live ? Math.max(S.t, x.out + 1) : 1380), q = x.out - x.in > 240 ? 5 : 1, b = slice(q === 1 ? A.b1 : A.b5, day, q, end), at = i => b.end.findIndex(e => e >= i + 1);
    const p = x.up == null ? SIM.path(day, x) : x, lev = A.lev.filter(l => l.t <= x.in && l.hit > x.in), near = s => lev.filter(l => l.dir === s).sort((a, c) => Math.abs(a.p - x.entry) - Math.abs(c.p - x.entry)).slice(0, 2);
    const mark = (i, name, side) => { const k = at(i); return { i: k, p: side > 0 ? b.l[k] : b.h[k], dir: side, name }; };
    RV = { b, gaps: [], breaks: [], partial: false, fmt: v => num(v, m.dec), time: hm, levels: [...near(1), ...near(-1)].map(l => ({ ...l, end: l.hit < end ? at(l.hit - 1) : Infinity })), lines: [{ p: x.entry, name: 'Entrée', kind: 'entry' }, { p: x.stop, name: 'Stop de départ', kind: 'stop', draft: 1 }, { p: x.target, name: 'Objectif', kind: 'target', draft: 1 }],
      marks: [mark(x.in, 'E', x.dir), ...(Array.isArray(x.parts) ? x.parts.map(z => mark(z.i, '½', -x.dir)) : []), mark(x.out, 'S', -x.dir)] };
    film.n = Math.max(40, Math.min(400, (end - x.in + 60) / q)); film.off = 0; film.draw();
    const z = live ? null : SIM.alone(day, x.in, { dir: x.dir, type: x.type, limit: x.entry, stop: x.stop, target: x.target, qty: 1 }, m), hand = x.why === 'fermé à la main' || x.trail || x.parts?.length;
    $('rv-b').textContent = `Le prix est allé jusqu’à ${R(+p.up)} en ta faveur et ${R(-p.dn)} contre toi, avant frais.${x.r <= 0 && p.up >= 1 ? ' Ce trade avait gagné ton risque avant de se retourner.' : ''}${z != null && hand ? ` Sans rien toucher, il aurait fini à ${R(z)}.` : ''}${live ? ' La suite s’affichera quand la séance sera terminée.' : ''}`;
  } catch { $('rv-b').textContent = 'Cette séance n’a pas pu être chargée. Réessaie.'; }
}
$('rv-x').onclick = () => $('rev').close();

// ---------- Claude dans le journal ----------
let report = store.get('coach', null), coaching = false, coachMsg = '';
const NEED = 10, known = x => !(S && S.date === x.date && S.t < 1320); // pas de résultat affiché avant la fin de la séance
function judged() { const L = notes.filter(x => !x.rep && x.r != null && known(x)), f = v => SIM.stats(L.filter(x => x.v === v).map(x => ({ r: x.r, usd: 0 }))); return { L, yes: f('pour'), no: f('contre'), said: L.reduce((a, x) => a + x.proba, 0) / L.length / 100, real: L.filter(x => x.r > 0).length / L.length }; }
function opinions() {
  const z = judged(), n = z.L.length; $('ops').hidden = !n; if (!n) return; const c = (t, s) => `<tr><td>${t}</td><td>${s.n || 0}</td><td>${s.n ? pct(s.win) : '–'}</td><td>${s.n ? R(s.exp) : '–'}</td></tr>`;
  $('ops').innerHTML = `<h2>Claude a-t-il raison ?</h2><p>Chaque avis est rejoué comme si tu avais pris le trade sans y toucher.</p><div class="scroll"><table><tr><th>Avis</th><th>Cas</th><th>Gagnants</th><th>Par trade, après frais</th></tr>${c('Plutôt pour', z.yes)}${c('Plutôt contre', z.no)}</table></div><p class="hint">${n < 50 ? `Trop peu de cas pour juger : attends-en 50 au moins.` : `Il annonçait ${pct(z.said)} de réussite en moyenne, il y en a eu ${pct(z.real)}.`}</p>`;
}
function coachCard(L) {
  const el = $('coach'); el.hidden = !sample && !report; if (el.hidden) return; const lack = NEED - L.length, c = report;
  el.innerHTML = `<div class="row"><h2>Coach</h2>${sample ? `<button id="co" class="main"${coaching || lack > 0 ? ' disabled' : ''}>${coaching ? 'Claude lit ton journal…' : c ? 'Nouvelle analyse' : 'Analyser mon journal'}</button>` : ''}</div>${coachMsg ? `<p>${esc(coachMsg)}</p>` : ''}${lack > 0 ? `<p>Encore ${lack} trade${lack > 1 ? 's' : ''} compté${lack > 1 ? 's' : ''} avant la première analyse.</p>` : ''}${c ? `<p class="hint">Analyse du ${new Date(c.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, sur ${num(c.n)} trades.</p><p class="lead">${esc(c.constat)}</p>${c.points.map(p => `<h3>${esc(p.titre)}</h3><p>${esc(p.preuve)}</p><p><b>À essayer :</b> ${esc(p.action)}</p>`).join('')}${c.force ? `<h3>Ce qui marche</h3><p>${esc(c.force)}</p>` : ''}${c.exercice ? `<h3>Exercice</h3><p>${esc(c.exercice)}</p>` : ''}` : lack > 0 ? '' : '<p>Claude lit tes trades et tes notes, puis te dit ce qui te coûte le plus.</p>'}`;
  if ($('co')) $('co').onclick = coach;
}
async function coach() {
  const L = trades.filter(x => !x.rep), s = SIM.stats(L), f = v => num(v, 2, true); if (coaching || !sample || L.length < NEED) return; coaching = true; coachMsg = ''; coachCard(L);
  const facts = [`${s.n} trades. ${pct(s.win)} gagnants (intervalle à 95 % : ${pct(s.lo)} à ${pct(s.hi)}). Moyenne ${f(s.exp)} R par trade, marge d'erreur ${num(s.err, 2)}. Gain moyen ${f(s.up)} R, perte moyenne ${f(s.down)} R. Pire suite : ${s.worst} pertes.`, ...CUTS.map(([t, g]) => `${t} ${groups(L, g).map(([k, v]) => `${k} : ${v.length} trades, ${f(SIM.stats(v).exp)} R`).join(' ; ')}`), leak(L)].filter(Boolean);
  try { const v = AI.readCoach(await sample.json(AI.coach({ facts, trades: L.slice(-60), total: L.length }), { modelTier: 'complex', cache: false })); if (!v) throw {}; report = { at: Date.now(), n: L.length, ...v }; store.set('coach', report); setDoc?.coach.set(report).catch(() => {}); } catch (e) { coachMsg = AI.fail(e); }
  coaching = false; coachCard(trades.filter(x => !x.rep));
}

$('list').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const id = b.closest('.tr').dataset.id, x = trades.find(z => z.id === id); if (!x) return;
  if (b.dataset.a === 'see') review(x); else if (b.dataset.a === 'plan') { x.plan = x.plan !== true; x.s = 0; save(x); } else if (b.dataset.sure) { try { if (uid && x.s) await col().doc(id).delete(); trades = trades.filter(z => z.id !== id); keep(); } catch { sync('La suppression a échoué. Réessaie.'); } } else { b.dataset.sure = 1; b.textContent = 'Confirmer la suppression'; }
};
$('copy').onclick = async () => { const k = ['date', 'mk', 'dir', 'type', 'qty', 'in', 'entry', 'stop', 'target', 'out', 'exit', 'why', 'usd', 'r', 'steps', 'up', 'dn', 'rep', 'plan', 'note'], q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; try { await navigator.clipboard.writeText([k.join(','), ...trades.map(x => k.map(c => q(c === 'in' || c === 'out' ? hm(x[c]) : x[c])).join(','))].join('\n')); $('copy').textContent = 'Copié'; } catch { $('copy').textContent = 'Copie refusée'; } setTimeout(() => $('copy').textContent = 'Copier en CSV', 1800); };

// ---------- signal lent : RSI 2 jours ----------
let daily = null, smk = 'spx';
seg('smk', [['spx', 'S&amp;P 500'], ['ndx', 'Nasdaq 100'], ['gold', 'Or']], smk, v => { smk = v; for (const b of $('smk').children) b.setAttribute('aria-pressed', b.dataset.v === v); slow(); });
async function slow() {
  try { if (!daily) { const M = new Map((await get('daily.csv')).trim().split('\n').slice(1).map(r => r.split(',')).map(r => [r[0], r])); for (const q of (day0?.clotures || '').split('\n').map(r => r.split(','))) if (/^\d{4}-\d\d-\d\d$/.test(q[0]) && q.length === 4) { const o = M.get(q[0]) || ['', '', '', '']; M.set(q[0], [q[0], ...[1, 2, 3].map(i => +q[i] > 0 ? q[i] : o[i])]); } daily = [...M.values()].sort((a, b) => a[0] < b[0] ? -1 : 1); } strongFacts(); } catch { $('sig').innerHTML = '<p>Les cours journaliers n’ont pas pu être chargés. Recharge la page.</p>'; return; }
  const k = { spx: 1, ndx: 2, gold: 3 }[smk], D = daily.filter(r => r[k]).map(r => [r[0], +r[k]]), c = D.map(r => r[1]), n = c.length; let g = 0, l = 0, pos = null; const rsi = [], T2 = [], avg = (i, m) => { let s = 0; for (let j = i - m + 1; j <= i; j++) s += c[j]; return s / m; };
  for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1]; g = i < 3 ? g + Math.max(d, 0) / 2 : (g + Math.max(d, 0)) / 2; l = i < 3 ? l + Math.max(-d, 0) / 2 : (l + Math.max(-d, 0)) / 2; rsi[i] = l ? 100 - 100 / (1 + g / l) : 100; if (i < 200) continue; if (pos != null) { if (c[i] > avg(i, 5)) { T2.push([pos, i, c[i] / c[pos] - 1]); pos = null; } } else if (rsi[i] < 5 && c[i] > avg(i, 200) && D[i][0] >= '2009') pos = i; }
  const z = n - 1, up = c[z] > avg(z, 200), w = T2.filter(x => x[2] > 0), mean = a => a.reduce((s, x) => s + x[2], 0) / a.length, lo = T2.filter(x => x[2] <= 0);
  $('sig').innerHTML = `<p class="fact">Au ${nice(D[z][0])}, dernière clôture enregistrée : <b>${pos != null ? 'signal actif, position ouverte depuis le ' + nice(D[pos][0]) : 'pas de signal'}</b>. RSI 2 jours à ${num(rsi[z])} (il faut moins de 5), cours ${up ? 'au-dessus' : 'au-dessous'} de sa moyenne de 200 jours.${day0?.maj ? '' : ' Les cours récents ne sont pas chargés.'}</p><div class="kpi"><div><b>${pct(w.length / T2.length)}</b><span>de trades gagnants depuis 2009, avant frais</span></div><div><b>${T2.length}</b><span>trades, soit ${num(T2.length / 18, 1)} par an</span></div><div><b>${num(100 * mean(w), 1, true)} % / ${num(100 * mean(lo), 1, true)} %</b><span>gain et perte moyens</span></div><div><b class="dn">${num(100 * Math.min(...T2.map(x => x[2])), 1)} %</b><span>pire trade</span></div></div>`;
  const a = Math.max(0, n - 504); Charts.line($('sc'), c.slice(a), { fmt: v => num(v), marks: T2.filter(x => x[0] >= a).map(x => x[0] - a), labels: [[0, D[a][0].slice(0, 7)], [252, D[a + 252][0].slice(0, 7)], [503, D[z][0].slice(0, 7)]] });
  $('slist').innerHTML = `<p class="hint">Deux dernières années. Chaque point est un achat du signal.</p><h2>Dix derniers trades</h2><table><tr><th>Achat</th><th>Vente</th><th>Résultat</th></tr>${T2.slice(-10).reverse().map(x => `<tr><td>${D[x[0]][0].split('-').reverse().join('/')}</td><td>${D[x[1]][0].split('-').reverse().join('/')}</td><td class="${x[2] > 0 ? 'up' : 'dn'}">${num(100 * x[2], 2, true)}\u00a0%</td></tr>`).join('')}</table>`;
}

function strongFacts() {
  const z = truth?.mom, c = +(daily || []).filter(r => r[2]).at(-1)?.[2]; if (!z || !c) return;
  $('momx').innerHTML = `<div class="kpi"><div><b>${num(z.win, 1)} %</b><span>de trades gagnants, sur ${num(z.n)} depuis 2018</span></div><div><b>${num(z.up, 2, true)} / ${num(z.down, 2, true)} %</b><span>gain et perte moyens, après frais</span></div><div><b class="dn">-${num(z.dd, 1)} %</b><span>pire baisse, soit environ ${usd(Math.round(c * 2 * z.dd / 1e4) * 100)} avec 1 MNQ aujourd’hui</span></div><div><b>${num(z.min)} min</b><span>durée moyenne d’un trade</span></div></div>
    <ul><li>Elle perd plus souvent qu’elle ne gagne. Son gain vient de quelques grosses journées : les 10 meilleures font ${pct(z.best10 / z.sum)} du total.</li><li>Garder simplement le Nasdaq aurait rapporté plus sur la même période : ${num(z.hold)} % contre ${num(z.grow)} %.</li><li>Sur le S&amp;P 500, l’effet est trop faible pour être sûr. Sur l’or, la règle perd.</li></ul>
    <h3>Par année, en % du prix</h3><div class="scroll"><table><tr>${Object.keys(z.years).map(y => `<th>${y}</th>`).join('')}</tr><tr>${Object.values(z.years).map(v => `<td class="${v < 0 ? 'dn' : 'up'}">${num(v, 1, true)}</td>`).join('')}</tr></table></div>`;
}

// ---------- quiz ----------
let score = store.get('quiz', {}), QZ = null, qn = 0;
const quizCv = new Charts.Candles($('c3'), () => QZ ? { ...QUIZ.view(QZ.A, QZ.q, !!QZ.pick), fmt: v => num(v, QZ.m.dec), time: hm, partial: false } : null, { info: s => $('inf3').textContent = s });
async function ask2() {
  const my = ++qn; QZ = null; $('q-a').innerHTML = ''; $('q-r').hidden = true; $('q-t').textContent = 'Chargement d’un graphique…'; quizCv.draw(); if (!index) return;
  try {
    for (let k = 0; k < 8; k++) { // surtout dans les fichiers déjà chargés, pour aller vite
      const have = [...files.keys()].map(x => x.split('-')), [mk, h] = have.length && Math.random() < .85 ? have[Math.floor(Math.random() * have.length)] : [Object.keys(MS.MARKETS)[Math.floor(Math.random() * 3)]];
      const L = playable(mk).filter(d => d !== S?.date && !recent.has(d) && (!h || half(d) === h)); if (!L.length) continue;
      const { A } = await analysed(mk, L[Math.floor(Math.random() * L.length)]), q = QUIZ.draw(A, score); if (my !== qn) return; if (!q) continue;
      QZ = { A, q, m: MS.MARKETS[mk], pick: null }; break;
    }
    if (!QZ) throw 0; $('q-t').textContent = 'Que vient-il de se passer sur la dernière bougie ?'; $('q-m').textContent = `${QZ.m.name}, bougies de 5 minutes`;
    $('q-a').innerHTML = QZ.q.choices.map(k => `<button data-k="${k}">${QUIZ.KINDS[k][0]}</button>`).join(''); quizCv.n = 48; quizCv.off = 0; quizCv.draw();
  } catch { if (my === qn) $('q-t').textContent = 'Le graphique n’a pas pu être chargé. Touche « Question suivante ».'; $('q-r').hidden = false; $('q-x').textContent = ''; }
}
$('q-a').onclick = e => {
  const b = e.target.closest('button'); if (!b || !QZ || QZ.pick) return; const k = QZ.q.k, good = (QZ.pick = b.dataset.k) === k, s = score[k] ||= { ok: 0, n: 0 }; s.n++; if (good) s.ok++;
  for (const x of $('q-a').children) { x.disabled = true; if (x.dataset.k === k) x.className = 'yes'; else if (x === b) x.className = 'no'; }
  $('q-x').innerHTML = `<b>${good ? 'Juste.' : `Non : ${QUIZ.KINDS[k][0].replace(/^R/, 'r')}.`}</b> ${QUIZ.KINDS[k][1]}${QZ.q.lev ? ` Niveau : ${esc(QZ.q.lev.name)}.` : ''}`; $('q-r').hidden = false; quizCv.draw(); store.set('quiz', score); quizScore(); setDoc?.quiz.set(JSON.parse(JSON.stringify(score))).catch(() => {}); $('q-n').focus({ preventScroll: true });
};
$('q-n').onclick = ask2;
function quizScore() {
  const L = Object.keys(QUIZ.KINDS).filter(k => score[k]?.n), n = L.reduce((a, k) => a + score[k].n, 0), ok = L.reduce((a, k) => a + score[k].ok, 0);
  $('q-s').innerHTML = n ? `<h2>Ton score : ${ok} sur ${n}</h2><dl>${L.map(k => `<div><dt>${QUIZ.KINDS[k][0]}</dt><dd>${score[k].ok} sur ${score[k].n}</dd></div>`).join('')}</dl><p class="hint">Les signaux que tu rates reviennent plus souvent.</p>` : '';
}

// ---------- réglages et navigation ----------
const FLAGS = ['hide', 'pause', 'beep', 'mom'], NUM = { start: [500, 1e7], risk: [.1, 2], maxR: [1, 5], maxN: [1, 10] };
function form() { for (const k in NUM) $('g-' + k).value = set[k]; for (const k of FLAGS) $('g-' + k).checked = !!set[k]; }
const saveSet = async () => { store.set('set', set); if (S) render(); try { await setDoc?.main.set({ ...set }); } catch { /* gardé localement */ } $('gmsg').textContent = 'Réglages enregistrés.'; };
for (const k in NUM) $('g-' + k).onchange = e => { if (k !== 'start' && S && (S.sim.pos || S.sim.order || S.sim.done.length) && S.t < 1320) { form(); $('gmsg').textContent = 'Pas de changement de limites en pleine séance. Termine-la ou ouvre-en une autre.'; return; } const v = parse(e.target.value); if (v != null) set[k] = Math.min(NUM[k][1], Math.max(NUM[k][0], k === 'maxN' ? Math.round(v) : v)); form(); saveSet(); };
for (const k of FLAGS) $('g-' + k).onchange = e => { set[k] = e.target.checked; saveSet(); };
const PAGES = ['trader', 'journal', 'quiz', 'signal', 'aide'];
function route() {
  const v = PAGES.find(x => x === location.hash.slice(1)) || 'trader';
  for (const x of PAGES) $(x).hidden = x !== v; for (const a of document.querySelectorAll('nav a')) a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (v !== 'trader') stop(); scrollTo(0, 0); if (v === 'journal') journal(); if (v === 'signal') slow(); if (v === 'trader') draw(); if (v === 'quiz') { quizScore(); QZ ? quizCv.draw() : ask2(); }
}
addEventListener('hashchange', route); addEventListener('resize', () => { if (!$('journal').hidden) journal(); if (!$('signal').hidden && daily) slow(); });
document.addEventListener('keydown', e => { if ($('trader').hidden || document.querySelector('dialog[open]') || /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if (e.key === 'n') $('s1').click(); });

async function start(state) {
  form(); route(); const live = connect().catch(() => sync());
  try {
    const [i, s] = await Promise.all([get('data/index.json'), get('stats.json')]); index = JSON.parse(i); truth = JSON.parse(s); index.flat = Object.fromEntries(Object.entries(index).map(([k, q]) => [k, Object.keys(q).sort().flatMap(x => q[x])]));
    $('truth').innerHTML = `<table><tr><th>Marché</th><th>Cas</th><th>Checklist</th><th>Hasard</th><th>Par trade, après frais</th></tr>${Object.keys(MS.MARKETS).map(k => `<tr><td>${esc(MS.MARKETS[k].name)}</td><td>${num(truth[k].all.n)}</td><td>${num(truth[k].all.win, 1)}\u00a0%</td><td>${num(truth[k].all.rand, 1)}\u00a0%</td><td>${R(truth[k].all.net)}</td></tr>`).join('')}</table>`;
    merge(); if (!$('signal').hidden) slow(); if (!$('quiz').hidden && !QZ) ask2();
    const r = state?.date ? state : store.get('replay', null), mk = MS.MARKETS[r?.mk] ? r.mk : 'nq'; market(mk);
    // une séance récente vient de la base : on l'attend un peu
    if (r?.date && !index.flat[mk].includes(r.date)) await Promise.race([live, new Promise(f => setTimeout(f, 8000))]);
    await open(mk, r?.date, r?.date && index.flat[mk].includes(r.date) ? r : null);
  } catch { $('load').hidden = false; $('load').textContent = 'Les données n’ont pas pu être chargées. Recharge la page.'; }
}
const hot = window.claude?.hot; hot?.snapshot?.(() => S ? { mk: S.mk, date: S.date, t: S.t, sim: S.sim, rep: S.rep } : {});
hot?.ready ? hot.ready(start) : start(hot?.data);
}
