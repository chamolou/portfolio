{
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nf = (d, sign) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: sign ? 'exceptZero' : 'auto' });
const num = (v, d = 0, s) => nf(d, s).format(v), usd = (v, s) => num(v, Math.abs(v) < 100 && v % 1 ? 2 : 0, s) + '\u00a0$', pct = (v, d = 0) => num(v * 100, d) + '\u00a0%', R = v => num(v, 2, true) + '\u00a0R';
const hm = m => { m = ((m + 1080) % 1440 + 1440) % 1440; return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const nice = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const parse = s => { const v = parseFloat(String(s).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')); return isFinite(v) ? v : null; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ms-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ms-' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } } };
const FED = new Set('2018-01-31 2018-03-21 2018-05-02 2018-06-13 2018-08-01 2018-09-26 2018-11-08 2018-12-19 2019-01-30 2019-03-20 2019-05-01 2019-06-19 2019-07-31 2019-09-18 2019-10-30 2019-12-11 2020-01-29 2020-04-29 2020-06-10 2020-07-29 2020-09-16 2020-11-05 2020-12-16 2021-01-27 2021-03-17 2021-04-28 2021-06-16 2021-07-28 2021-09-22 2021-11-03 2021-12-15 2022-01-26 2022-03-16 2022-05-04 2022-06-15 2022-07-27 2022-09-21 2022-11-02 2022-12-14 2023-02-01 2023-03-22 2023-05-03 2023-06-14 2023-07-26 2023-09-20 2023-11-01 2023-12-13 2024-01-31 2024-03-20 2024-05-01 2024-06-12 2024-07-31 2024-09-18 2024-11-07 2024-12-18 2025-01-29 2025-03-19 2025-05-07 2025-06-18 2025-07-30 2025-09-17 2025-10-29 2025-12-10 2026-01-28 2026-03-18 2026-04-29 2026-06-17 2026-07-29 2026-09-16 2026-10-28'.split(' '));
const DEF = { start: 5000, risk: 1, maxR: 2, maxN: 3, hide: true, pause: true, beep: false };
let set = { ...DEF, ...store.get('set', {}) }, trades = store.get('trades', []), index = null, truth = null, db = null, uid = null;
let S = null;                       // séance en cours : { mk, date, day, A, B, t, sim }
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
const half = d => d.slice(0, 4) + 's' + Math.ceil(+d.slice(5, 7) / 6), dates = mk => index.flat[mk];
const session = async (mk, d) => ({ date: d, ...MS.unpack((await chunk(mk, half(d))).get(d), MS.MARKETS[mk].tick) });
async function analysed(mk, d) {
  const L = dates(mk), i = L.indexOf(d), days = await Promise.all(L.slice(Math.max(0, i - 5), i + 1).map(x => session(mk, x))), day = days.pop();
  return { day, A: MS.analyse(days, day, MS.MARKETS[mk].tick), past: days };
}

async function open(mk, date, keep) {
  const my = ++seq; stop(); $('load').hidden = false; $('load').textContent = 'Chargement des cotations…';
  try {
    const L = dates(mk); if (!date || !L.includes(date)) date = L[6 + Math.floor(Math.random() * (L.length - 6))];
    const x = await analysed(mk, date), other = mk === 'es' ? 'nq' : mk === 'nq' ? 'es' : null;
    const o = other && dates(other).includes(date) ? (await analysed(other, date)).A : null; if (my !== seq) return;
    S = { mk, date, m: MS.MARKETS[mk], ...x, o, t: keep?.t ?? 900, sim: keep?.sim ?? blank(), rep: trades.some(z => z.mk === mk && z.date === date) };
    const b = S.A; S.v = { 1: { b: b.b1, g: b.gap1, k: b.bos1 }, 5: { b: b.b5, g: b.gap5, k: b.bos5 }, 15: { b: MS.bars(S.past, S.day, 15) }, 60: { b: b.b60 } };
    for (const q of [15, 60]) { S.v[q].g = MS.gaps(S.v[q].b); S.v[q].k = MS.breaks(S.v[q].b, MS.swings(S.v[q].b)); }
    told = new Set(b.setups.filter(u => u.t6 <= S.t)); T = { dir: T.dir, type: 'market', limit: null, stop: null, target: null }; field = 'stop'; big.off = small.off = 0;
    $('load').hidden = true; suggest(); render();
  } catch (e) { if (my === seq) { $('load').textContent = 'Les cotations n’ont pas pu être chargées. '; const b = document.createElement('button'); b.textContent = 'Réessayer'; b.onclick = () => open(mk, date, keep); $('load').append(b); } }
}

// ---------- graphiques ----------
function cut(q) { // bougies connues à la minute t, plus celle en formation
  const { b } = S.v[q], t = S.t; let n = b.end.findIndex(e => e > t); if (n < 0) n = b.end.length;
  const c = { tf: q, o: b.o.slice(0, n), h: b.h.slice(0, n), l: b.l.slice(0, n), c: b.c.slice(0, n), end: b.end.slice(0, n) }, a = Math.max(0, n ? b.end[n - 1] : 0);
  if (a < t) { let h = -Infinity, l = Infinity; for (let i = a; i < t; i++) { h = Math.max(h, S.day.h[i]); l = Math.min(l, S.day.l[i]); } c.o.push(S.day.o[a]); c.h.push(h); c.l.push(l); c.c.push(S.day.c[t - 1]); c.end.push(b.end[n]); c.partial = true; }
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
  return { b, gaps, levels, marks, lines: L, breaks: v.k.filter(x => x.t <= t).slice(-4), partial: b.partial, fmt: x => num(x, S.m.dec), time: m => hm(m) };
}
const tap = p => { if (!S || S.sim.pos || S.sim.order) return; T.auto = false; T[field] = Math.round(p / S.m.tick) * S.m.tick; put(); render(); };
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
function news(t) {
  const d = new Date(S.date + 'T12:00'), jobs = d.getDay() === 5 && d.getDate() <= 7;
  if (FED.has(S.date) && t >= 1170 && t < 1260) return t < 1200 ? `Décision de la Fed à 14 h, dans ${1200 - t} min. Évite d’être en position.` : 'La Fed vient de parler. Mouvements violents possibles.';
  if (t >= 840 && t < 885) return jobs ? 'Rapport sur l’emploi américain attendu à 8 h 30. Très forte volatilité possible.' : '8 h 30 est l’heure habituelle des chiffres américains.';
  if (t >= 950 && t < 970) return '10 h est l’heure habituelle de plusieurs chiffres américains (ISM, confiance).';
  return '';
}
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
}
$('send').onclick = () => {
  const p = plan(); if (!p.ok) return; const u = current();
  S.sim.msg = ''; S.sim.order = { dir: T.dir, type: T.type, limit: T.limit, stop: T.stop, target: T.target, qty: p.z.qty, sent: S.t, steps: u && u.dir === T.dir && !(u.dead <= S.t) ? MS.progress(u, S.t).n : 0 };
  render();
};
$('buy').onclick = () => { T.dir = 1; suggest(); render(); }; $('sell').onclick = () => { T.dir = -1; suggest(); render(); };
$('mkt').onclick = () => { T.type = 'market'; field = 'stop'; render(); }; $('lim').onclick = () => { T.type = 'limit'; field = 'limit'; T.auto = false; if (T.limit == null) { T.limit = S.day.c[S.t - 1]; put(); } render(); };
for (const k of ['limit', 'stop', 'target']) { $('i-' + k).onfocus = () => { field = k; render(); }; $('i-' + k).oninput = e => { T.auto = false; T[k] = parse(e.target.value); ticket(); draw(); }; $('i-' + k).onchange = () => { if (T[k] != null) T[k] = Math.round(T[k] / S.m.tick) * S.m.tick; put(); render(); }; }

function position() {
  const s = S.sim, p = s.pos, o = s.order, m = S.m; $('pos').hidden = !p && !o; $('ticket').hidden = !!(p || o); if (!p && !o) return;
  if (o) { $('pos').innerHTML = `<h2>Ordre en attente</h2><p>${o.dir > 0 ? 'Achat' : 'Vente'} de ${num(o.qty)} ${m.micro}, ${o.type === 'limit' ? 'limite à ' + num(o.limit, m.dec) : 'exécuté à l’ouverture de la prochaine minute'}.</p><button id="cancel">Annuler l’ordre</button>`; $('cancel').onclick = () => { s.order = null; render(); }; return; }
  const px = S.day.c[S.t - 1], v = (p.dir * (px - p.entry) - m.cost) * m.point * p.qty, r = v / ((Math.abs(p.entry - p.stop0) + m.cost) * m.point * p.qty), be = p.dir * (px - p.entry) > m.cost * 2 && p.dir * (p.entry - p.stop) > 0;
  $('pos').innerHTML = `<h2>${p.dir > 0 ? 'Acheteur' : 'Vendeur'} de ${num(p.qty)} ${m.micro}</h2><div class="kpi" style="margin:0 0 12px"><div><b class="${v >= 0 ? 'up' : 'dn'}">${usd(v, true)}</b><span>${R(r)}, frais compris</span></div></div><dl><div><dt>Entrée</dt><dd>${num(p.entry, m.dec)}</dd></div><div><dt>Stop</dt><dd>${num(p.stop, m.dec)}</dd></div><div><dt>Objectif</dt><dd>${num(p.target, m.dec)}</dd></div></dl><div class="row"><button id="flat" class="main"${s.exitNext ? ' disabled' : ''}>${s.exitNext ? 'Fermeture à la prochaine minute' : 'Fermer la position'}</button><button id="be"${be ? '' : ' disabled'}>Stop à l’entrée</button></div><p class="hint">Le stop peut se rapprocher, jamais s’éloigner.</p>`;
  $('flat').onclick = () => { s.exitNext = true; render(); }; $('be').onclick = () => { p.stop = p.entry; render(); };
}
function account() {
  const d = S.sim.done, r = d.reduce((a, x) => a + x.r, 0), left = Math.max(0, set.maxR + Math.min(0, r));
  $('acc').innerHTML = `<h2>Compte fictif</h2><dl><div><dt>Solde</dt><dd>${usd(balance())}</dd></div><div><dt>Cette séance</dt><dd class="${r < 0 ? 'dn' : r > 0 ? 'up' : ''}">${R(r)}</dd></div><div><dt>Trades</dt><dd>${d.length} sur ${set.maxN}</dd></div><div><dt>Perte encore permise</dt><dd>${num(left, 1)} R</dd></div></dl>`;
}

// ---------- lecture ----------
function tick() {
  if (!S || S.t >= 1320) { stop(); render(); return false; }
  S.sim.msg = ''; const x = SIM.step(S.sim, S.day, S.t, S.m); S.t++;
  if (x) { stop(); record(x); }
  if (!x) for (const u of S.A.setups) if (u.t6 <= S.t && !(u.dead <= S.t) && !told.has(u)) { told.add(u); S.ready = S.t; if (!S.sim.pos && set.pause) stop(); if (set.beep) beep(); }
  if (T.auto && T.type === 'market' && !S.sim.pos && !S.sim.order) suggest(); render(); return !x;
}
const stop = () => { clearInterval(timer); timer = 0; $('play').textContent = 'Lecture'; };
const play = () => { if (!S || S.t >= 1320) return; clearInterval(timer); timer = setInterval(tick, +$('speed').value); $('play').textContent = 'Pause'; };
$('play').onclick = () => timer ? stop() : play(); $('speed').onchange = () => timer && play();
$('s1').onclick = () => { stop(); tick(); }; $('s5').onclick = () => { stop(); const r = S?.ready; for (let i = 0; i < 5; i++) if (!tick() || S.ready !== r) break; };
$('next').onclick = () => { if (S?.sim.pos) return flash('Ferme d’abord ta position.'); open(S?.mk || 'nq'); };
let ac = null; const beep = () => { try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + .5); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + .5); } catch { /* son refusé */ } };
let fm = ''; const flash = s => { fm = s; render(); setTimeout(() => { fm = ''; render(); }, 3500); };

const seg = (id, L, cur, on) => { $(id).innerHTML = L.map(([v, n]) => `<button data-v="${v}" aria-pressed="${String(v) === String(cur)}">${n}</button>`).join(''); $(id).onclick = e => { const b = e.target.closest('button'); if (b) on(b.dataset.v); }; };
const mkts = cur => Object.entries(MS.MARKETS).map(([k, m]) => [k, k === 'es' ? 'S&amp;P 500' : k === 'nq' ? 'Nasdaq' : m.name]);
const draw = () => { big.draw(); small.draw(); };
function render() {
  if (!S) return; const t = S.t, u = current(), full = u && u.t6 <= t && !(u.dead <= t) && t - u.t6 < 20 && !S.sim.pos, n = news(t);
  $('clock').textContent = hm(t); $('day').textContent = `New York${set.hide ? '' : ', ' + nice(S.date)}`;
  const end = t >= 1320, msg = fm || S.sim.msg || (end ? `Séance terminée${set.hide ? ' : c’était le ' + nice(S.date) : ''}.` : full ? `Checklist complète : ${u.dir > 0 ? 'achat' : 'vente'} depuis ${u.level.name}. À toi de juger.` : n || (S.rep && t < 945 ? 'Tu as déjà tradé cette séance : tes résultats risquent d’être faussés.' : ''));
  $('alert').hidden = !msg; if ($('alert').textContent !== msg) $('alert').textContent = msg; $('alert').className = 'alert' + (full && !fm && !S.sim.msg || end ? ' good' : '');
  for (const i of ['play', 's1', 's5']) $(i).disabled = end;
  ticket(); position(); checklist(); account(); draw(); store.set('replay', { mk: S.mk, date: S.date, t, sim: S.sim, tf });
}
seg('tf', [[1, '1 min'], [5, '5 min'], [15, '15 min'], [60, '1 h']], tf, v => { tf = +v; big.off = 0; for (const b of $('tf').children) b.setAttribute('aria-pressed', b.dataset.v === v); draw(); });
const market = mk => { for (const b of $('mk').children) b.setAttribute('aria-pressed', b.dataset.v === mk); };
seg('mk', mkts(), 'nq', v => { if (S?.sim.pos) return flash('Ferme d’abord ta position.'); if (v === S?.mk) return; market(v); open(v, S && !S.sim.done.length && S.t < 945 ? S.date : null); });

// ---------- journal (privé, gardé dans la page) ----------
const col = () => db.collection('data/users/' + uid), clean = x => { const { s, ...d } = x; return d; };
const keep = () => { store.set('trades', trades); journal(); if (S) { account(); ticket(); } };
async function save(x) { keep(); if (!db) return; try { await col().doc(x.id).set(clean(x)); x.s = 1; store.set('trades', trades); sync(); } catch { sync('Ce trade n’est gardé que sur cet appareil pour l’instant.'); } }
let ask = null;
function record(x) {
  const d = { id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), mk: S.mk, date: S.date, rep: S.rep, dir: x.dir, type: x.type, qty: x.qty, entry: x.entry, stop: x.stop0, target: x.target, exit: x.exit, in: x.in, out: x.out, why: x.why, usd: x.usd, r: x.r, steps: x.steps, plan: null, note: '' };
  trades.push(d); ask = d; $('d-t').textContent = `${x.usd >= 0 ? 'Gain' : 'Perte'} de ${usd(Math.abs(x.usd))} (${R(x.r)})`; $('d-p').textContent = { stop: 'Ton stop a été touché.', objectif: 'Ton objectif a été atteint.' }[x.why] || `Position fermée : ${x.why}.`; $('d-note').value = ''; $('dlg').showModal(); save(d); suggest();
}
const answer = v => { if (ask) { ask.plan = v; ask.note = $('d-note').value.trim(); ask.s = 0; save(ask); ask = null; } $('dlg').close(); };
$('d-yes').onclick = () => answer(true); $('d-no').onclick = () => answer(false); $('dlg').onclose = () => { if (ask) answer(null); };
const sync = m => $('sync').textContent = m || (db ? 'Journal privé, sauvegardé dans ton compte.' : 'Journal gardé dans ce navigateur seulement.');
async function connect() {
  sync(); if (!window.claude?.use) return;
  const [d, us] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = d && us && await us.id(); if (!id) return;
  db = d; uid = id; let first = true;
  col().onSnapshot(q => {
    if (q.metadata?.fromCache) return; const local = trades.filter(x => !x.s), ids = new Set(local.map(x => x.id));
    trades = [...q.docs.filter(x => !ids.has(x.id)).map(x => ({ ...x.data(), id: x.id, s: 1 })), ...local].sort((a, b) => a.at - b.at); if (ask) ask = trades.find(x => x.id === ask.id) || ask; keep(); sync();
    if (first) { first = false; for (const x of local) save(x); }
  }, () => sync('Le journal en ligne ne répond pas. Tes trades restent sur cet appareil.'));
  const sd = db.doc('data/users/' + uid + '/lists/reglages/main');
  try { const g = await sd.get(); if (g.exists && !g.metadata?.fromCache) { set = { ...DEF, ...g.data() }; store.set('set', set); form(); if (S) render(); } setDoc = sd; } catch { /* réglages locaux */ }
}
let setDoc = null;

function journal() {
  const L = trades, s = SIM.stats(L); if ($('journal').hidden) return;
  $('eq').hidden = L.length < 2; $('copy').hidden = !L.length;
  if (!s.n) { $('jstats').innerHTML = '<p class="lead">Aucun trade pour l’instant. Ouvre l’onglet Trader, lance la lecture et prends ton premier trade fictif : il s’ajoutera ici tout seul.</p>'; $('cuts').innerHTML = $('list').innerHTML = ''; return; }
  const verdict = s.n < 200 ? `Encore ${200 - s.n} trades avant de conclure.` : s.exp - s.err > 0 ? 'Avantage probable sur ces trades. Vérifie-le en direct, toujours en fictif.' : s.exp + s.err < 0 ? 'Cette façon de trader perd de l’argent. Change une règle et recommence.' : 'Rien de clair : le résultat peut venir du hasard.';
  $('jstats').innerHTML = `<p class="lead">${verdict}</p><div class="meter" role="img" aria-label="${Math.min(200, s.n)} trades sur 200"><i style="width:${Math.min(100, s.n / 2)}%"></i></div><div class="kpi"><div><b>${num(s.n)}</b><span>trades sur 200</span></div><div><b class="${s.exp < 0 ? 'dn' : 'up'}">${R(s.exp)}</b><span>en moyenne par trade, ± ${num(s.err, 2)}</span></div><div><b>${pct(s.win)}</b><span>gagnants (entre ${pct(s.lo)} et ${pct(s.hi)})</span></div><div><b>${usd(s.usd, true)}</b><span>frais compris</span></div><div><b>${num(s.up, 2)} / ${num(-s.down, 2)}</b><span>gain et perte moyens, en R</span></div><div><b>${s.worst}</b><span>pertes de suite au pire</span></div></div>`;
  let a = 0; Charts.line($('eq'), [0, ...L.map(x => a += x.r)], { zero: true, fmt: v => num(v, Number.isInteger(v) ? 0 : 1) + ' R', labels: [[0, 'début'], [L.length, `trade ${L.length}`]] });
  const group = (t, f) => { const g = new Map(); for (const x of L) { const k = f(x); g.set(k, [...(g.get(k) || []), x]); } return `<section><h2>${t}</h2><dl>${[...g].map(([k, v]) => `<div><dt>${esc(k)} (${v.length})</dt><dd>${R(SIM.stats(v).exp)}</dd></div>`).join('')}</dl></section>`; };
  $('cuts').className = 'cuts'; $('cuts').innerHTML = group('Plan suivi ?', x => x.plan === true ? 'Oui' : x.plan === false ? 'Non' : 'Pas répondu') + group('Checklist', x => x.steps >= 6 ? 'Complète' : 'Incomplète') + group('Marché', x => MS.MARKETS[x.mk]?.name || x.mk) + group('Heure d’entrée', x => (h => `${h} h à ${h + 1} h`)(Math.floor((x.in + 1080) % 1440 / 60)));
  $('list').innerHTML = [...L].reverse().slice(0, 200).map(x => { const m = MS.MARKETS[x.mk] || MS.MARKETS.nq; return `<div class="tr" data-id="${esc(x.id)}"><span><b>${x.dir > 0 ? 'Achat' : 'Vente'} ${num(x.qty)} ${m.micro}</b>, ${nice(x.date)}, ${hm(x.in)}</span><b class="${x.r > 0 ? 'up' : 'dn'}">${R(x.r)}</b><p>${num(x.entry, m.dec)} vers ${num(x.exit, m.dec)}, ${esc(x.why)}, ${usd(x.usd, true)}${x.rep ? ', séance déjà vue' : ''}</p>${x.note ? `<p>${esc(x.note)}</p>` : ''}<div class="act"><span class="hint">Plan suivi : ${x.plan === true ? 'oui' : x.plan === false ? 'non' : 'à dire'}</span><button data-a="plan">${x.plan === true ? 'Mettre non' : 'Mettre oui'}</button><button data-a="del">Supprimer</button></div></div>`; }).join('');
}
$('list').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const id = b.closest('.tr').dataset.id, x = trades.find(z => z.id === id); if (!x) return;
  if (b.dataset.a === 'plan') { x.plan = x.plan !== true; x.s = 0; save(x); } else if (b.dataset.sure) { try { if (db && x.s) await col().doc(id).delete(); trades = trades.filter(z => z.id !== id); keep(); } catch { sync('La suppression a échoué. Réessaie.'); } } else { b.dataset.sure = 1; b.textContent = 'Confirmer la suppression'; }
};
$('copy').onclick = async () => { const k = ['date', 'mk', 'dir', 'type', 'qty', 'in', 'entry', 'stop', 'target', 'out', 'exit', 'why', 'usd', 'r', 'steps', 'plan', 'note'], q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; try { await navigator.clipboard.writeText([k.join(','), ...trades.map(x => k.map(c => q(c === 'in' || c === 'out' ? hm(x[c]) : x[c])).join(','))].join('\n')); $('copy').textContent = 'Copié'; } catch { $('copy').textContent = 'Copie refusée'; } setTimeout(() => $('copy').textContent = 'Copier en CSV', 1800); };

// ---------- signal lent : RSI 2 jours ----------
let daily = null, smk = 'spx';
seg('smk', [['spx', 'S&amp;P 500'], ['ndx', 'Nasdaq 100'], ['gold', 'Or']], smk, v => { smk = v; for (const b of $('smk').children) b.setAttribute('aria-pressed', b.dataset.v === v); slow(); });
async function slow() {
  try { daily ||= (await get('daily.csv')).trim().split('\n').slice(1).map(r => r.split(',')); } catch { $('sig').innerHTML = '<p>Les cours journaliers n’ont pas pu être chargés. Recharge la page.</p>'; return; }
  const k = { spx: 1, ndx: 2, gold: 3 }[smk], D = daily.filter(r => r[k]).map(r => [r[0], +r[k]]), c = D.map(r => r[1]), n = c.length; let g = 0, l = 0, pos = null; const rsi = [], T2 = [], avg = (i, m) => { let s = 0; for (let j = i - m + 1; j <= i; j++) s += c[j]; return s / m; };
  for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1]; g = i < 3 ? g + Math.max(d, 0) / 2 : (g + Math.max(d, 0)) / 2; l = i < 3 ? l + Math.max(-d, 0) / 2 : (l + Math.max(-d, 0)) / 2; rsi[i] = l ? 100 - 100 / (1 + g / l) : 100; if (i < 200) continue; if (pos != null) { if (c[i] > avg(i, 5)) { T2.push([pos, i, c[i] / c[pos] - 1]); pos = null; } } else if (rsi[i] < 5 && c[i] > avg(i, 200) && D[i][0] >= '2009') pos = i; }
  const z = n - 1, up = c[z] > avg(z, 200), w = T2.filter(x => x[2] > 0), mean = a => a.reduce((s, x) => s + x[2], 0) / a.length, lo = T2.filter(x => x[2] <= 0);
  $('sig').innerHTML = `<p class="fact">Au ${nice(D[z][0])}, dernière clôture enregistrée : <b>${pos != null ? 'signal actif, position ouverte depuis le ' + nice(D[pos][0]) : 'pas de signal'}</b>. RSI 2 jours à ${num(rsi[z])} (il faut moins de 5), cours ${up ? 'au-dessus' : 'au-dessous'} de sa moyenne de 200 jours. Ces cours ne se mettent pas à jour seuls.</p><div class="kpi"><div><b>${pct(w.length / T2.length)}</b><span>de trades gagnants depuis 2009, avant frais</span></div><div><b>${T2.length}</b><span>trades, soit ${num(T2.length / 18, 1)} par an</span></div><div><b>${num(100 * mean(w), 1, true)} % / ${num(100 * mean(lo), 1, true)} %</b><span>gain et perte moyens</span></div><div><b class="dn">${num(100 * Math.min(...T2.map(x => x[2])), 1)} %</b><span>pire trade</span></div></div>`;
  const a = Math.max(0, n - 504); Charts.line($('sc'), c.slice(a), { fmt: v => num(v), marks: T2.filter(x => x[0] >= a).map(x => x[0] - a), labels: [[0, D[a][0].slice(0, 7)], [252, D[a + 252][0].slice(0, 7)], [503, D[z][0].slice(0, 7)]] });
  $('slist').innerHTML = `<p class="hint">Deux dernières années. Chaque point est un achat du signal.</p><h2>Dix derniers trades</h2><table><tr><th>Achat</th><th>Vente</th><th>Résultat</th></tr>${T2.slice(-10).reverse().map(x => `<tr><td>${D[x[0]][0].split('-').reverse().join('/')}</td><td>${D[x[1]][0].split('-').reverse().join('/')}</td><td class="${x[2] > 0 ? 'up' : 'dn'}">${num(100 * x[2], 2, true)}\u00a0%</td></tr>`).join('')}</table>`;
}

// ---------- réglages et navigation ----------
const NUM = { start: [500, 1e7], risk: [.1, 2], maxR: [1, 5], maxN: [1, 10] };
function form() { for (const k in NUM) $('g-' + k).value = set[k]; for (const k of ['hide', 'pause', 'beep']) $('g-' + k).checked = !!set[k]; }
const saveSet = async () => { store.set('set', set); if (S) render(); try { await setDoc?.set({ ...set }); } catch { /* gardé localement */ } $('gmsg').textContent = 'Réglages enregistrés.'; };
for (const k in NUM) $('g-' + k).onchange = e => { if (k !== 'start' && S && (S.sim.pos || S.sim.order || S.sim.done.length) && S.t < 1320) { form(); $('gmsg').textContent = 'Pas de changement de limites en pleine séance. Termine-la ou ouvre-en une autre.'; return; } const v = parse(e.target.value); if (v != null) set[k] = Math.min(NUM[k][1], Math.max(NUM[k][0], k === 'maxN' ? Math.round(v) : v)); form(); saveSet(); };
for (const k of ['hide', 'pause', 'beep']) $('g-' + k).onchange = e => { set[k] = e.target.checked; saveSet(); };
$('g-go').onclick = () => { const v = $('g-date').value, L = index && dates(S?.mk || 'nq'); if (!v || !L) return; if (S?.sim.pos) { $('gmsg').textContent = 'Ferme d’abord ta position.'; return; } open(S?.mk || 'nq', L.find(d => d >= v) || L.at(-1)); location.hash = 'trader'; };
function route() {
  const v = ['trader', 'journal', 'signal', 'aide'].find(x => x === location.hash.slice(1)) || 'trader';
  for (const x of ['trader', 'journal', 'signal', 'aide']) $(x).hidden = x !== v; for (const a of document.querySelectorAll('nav a')) a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (v !== 'trader') stop(); scrollTo(0, 0); if (v === 'journal') journal(); if (v === 'signal') slow(); if (v === 'trader') draw();
}
addEventListener('hashchange', route); addEventListener('resize', () => { if (!$('journal').hidden) journal(); if (!$('signal').hidden && daily) slow(); });
document.addEventListener('keydown', e => { if ($('trader').hidden || $('dlg').open || /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('play').click(); } if (e.key === 'n') $('s1').click(); });

async function start(state) {
  form(); route(); connect().catch(() => sync());
  try {
    const [i, s] = await Promise.all([get('data/index.json'), get('stats.json')]); index = JSON.parse(i); truth = JSON.parse(s); index.flat = Object.fromEntries(Object.entries(index).map(([k, q]) => [k, Object.keys(q).sort().flatMap(x => q[x])]));
    $('truth').innerHTML = `<table><tr><th>Marché</th><th>Cas</th><th>Checklist</th><th>Hasard</th><th>Par trade, après frais</th></tr>${Object.keys(MS.MARKETS).map(k => `<tr><td>${esc(MS.MARKETS[k].name)}</td><td>${num(truth[k].all.n)}</td><td>${num(truth[k].all.win, 1)}\u00a0%</td><td>${num(truth[k].all.rand, 1)}\u00a0%</td><td>${R(truth[k].all.net)}</td></tr>`).join('')}</table>`;
    $('g-date').min = index.flat.nq[6]; $('g-date').max = index.flat.nq.at(-1);
    const r = state?.date ? state : store.get('replay', null), mk = MS.MARKETS[r?.mk] ? r.mk : 'nq'; market(mk); await open(mk, r?.date, r?.date && index.flat[mk].includes(r.date) ? r : null);
  } catch { $('load').hidden = false; $('load').textContent = 'Les données n’ont pas pu être chargées. Recharge la page.'; }
}
const hot = window.claude?.hot; hot?.snapshot?.(() => S ? { mk: S.mk, date: S.date, t: S.t, sim: S.sim } : {});
hot?.ready ? hot.ready(start) : start(hot?.data);
}
