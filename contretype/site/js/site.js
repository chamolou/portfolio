/* Contretype, refonte conceptuelle : navigation fluide, chambre noire, loupe, archives.
   Sans dépendance. Le site reste lisible et navigable si ce script ne s'exécute pas. */
(() => {
  'use strict';
  const doc = document, html = doc.documentElement;
  const $ = (s, r = doc) => r.querySelector(s), $$ = (s, r = doc) => [...r.querySelectorAll(s)];
  const main = $('#contenu'), haut = $('.haut'), menu = $('.menu'), mot = $('.mot');
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const souris = matchMedia('(hover: hover) and (pointer: fine)');
  const memoire = {
    lit(k) { try { return localStorage.getItem(k); } catch { return null; } },
    ecrit(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } }
  };

  /* ---------- Chambre noire ---------- */
  const estNuit = () => html.classList.contains('nuit');
  let finMot;
  function dire(texte) {
    mot.textContent = texte; mot.classList.add('on');
    clearTimeout(finMot); finMot = setTimeout(() => mot.classList.remove('on'), 5200);
  }
  function lampes() {
    const n = estNuit();
    $$('.lampe').forEach(b => { b.innerHTML = `<span>${n ? 'Rallumer' : 'Éteindre'}<i> la lumière</i></span>`; b.setAttribute('aria-label', n ? 'Rallumer la lumière' : 'Éteindre la lumière'); });
    $('meta[name=theme-color]').content = n ? '#ec2b1b' : '#f1f3f2';
  }
  let enBascule = false;
  function basculer(bouton) {
    if (enBascule) return;
    const change = () => { html.classList.toggle('nuit'); lampes(); };
    const r = bouton.getBoundingClientRect(), x = r.left + 8, y = r.top + r.height / 2;
    const apres = () => {
      memoire.ecrit('nuit', estNuit() ? '1' : '0');
      if (estNuit()) dire(souris.matches ? 'Chambre noire. Passez sur une photo pour retrouver ses couleurs.' : 'Chambre noire. Glissez le doigt sur une photo pour retrouver ses couleurs.');
      else mot.classList.remove('on');
    };
    if (!doc.startViewTransition || calme.matches) { change(); apres(); return; }
    enBascule = true; html.classList.add('bascule');
    const vt = doc.startViewTransition(change);
    vt.ready.then(() => {
      const rayon = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      html.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rayon}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.5,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => {});
    vt.finished.finally(() => { enBascule = false; html.classList.remove('bascule'); apres(); });
  }

  /* ---------- Loupe au doigt : les vraies couleurs sous le doigt, en chambre noire (écrans tactiles).
     À la souris, c'est le curseur lui-même qui fait la loupe : voir plus bas. ---------- */
  let loupe = null;
  function lever() {
    if (!loupe) return;
    const img = loupe.img; loupe = null;
    img.style.setProperty('--rayon', '0px'); setTimeout(() => img.remove(), 300);
  }
  function toucher(e) {
    if (e.pointerType === 'mouse') return;
    const ph = estNuit() && e.target.closest?.('.ph:not(.mul)');
    if (!ph) { lever(); return; }
    const r = ph.getBoundingClientRect(), neuve = loupe?.ph !== ph;
    if (neuve) {
      lever();
      const src = $('img', ph); if (!src) return;
      const img = src.cloneNode(); img.className = 'lentille'; img.alt = ''; img.loading = 'eager'; img.removeAttribute('fetchpriority'); img.setAttribute('aria-hidden', 'true');
      ph.append(img); loupe = { ph, img };
    }
    const st = loupe.img.style;
    st.setProperty('--x', `${e.clientX - r.left}px`); st.setProperty('--y', `${e.clientY - r.top}px`);
    if (neuve) { loupe.img.getBoundingClientRect(); st.setProperty('--rayon', `${Math.max(64, Math.min(170, Math.min(r.width, r.height) * .2))}px`); }
  }
  addEventListener('pointerdown', toucher, { passive: true });
  addEventListener('pointermove', toucher, { passive: true });
  addEventListener('pointerup', lever, { passive: true });
  addEventListener('pointercancel', lever, { passive: true });

  /* ---------- Aperçu flottant des archives ---------- */
  const apercu = $('.apercu'), ap = { x: 0, y: 0, tx: 0, ty: 0, raf: 0, cle: '' };
  function suivreApercu() {
    ap.x += (ap.tx - ap.x) * .16; ap.y += (ap.ty - ap.y) * .16;
    apercu.style.transform = `translate3d(${ap.x.toFixed(1)}px,${ap.y.toFixed(1)}px,0)`;
    ap.raf = Math.abs(ap.tx - ap.x) + Math.abs(ap.ty - ap.y) > .3 ? requestAnimationFrame(suivreApercu) : 0;
  }
  addEventListener('pointermove', e => {
    if (!souris.matches || calme.matches) return;
    const rang = e.target.closest?.('button.rang'), lg = rang?.parentElement.closest('.lg');
    if (!lg || lg.classList.contains('on')) { apercu.classList.remove('on'); ap.cle = ''; return; }
    const src = $('.deplie img', lg);
    const cle = src.getAttribute('src');
    if (cle !== ap.cle) {
      ap.cle = cle; const i = $('img', apercu); i.src = cle; i.width = src.width; i.height = src.height;
      if (!apercu.classList.contains('on')) { ap.x = e.clientX + 24; ap.y = e.clientY - 60; }
      apercu.classList.add('on');
    }
    ap.tx = Math.min(e.clientX + 28, innerWidth - 264); ap.ty = Math.max(12, Math.min(e.clientY - 90, innerHeight - 330));
    if (!ap.raf) ap.raf = requestAnimationFrame(suivreApercu);
  }, { passive: true });

  /* ---------- Curseur : un seul rond, qui inverse ce qu'il survole et grandit sur les images (souris seulement) ---------- */
  const rond = doc.createElement('div'); rond.className = 'curseur'; rond.setAttribute('aria-hidden', 'true');
  const cacherRond = () => { rond.classList.remove('on', 'appui'); html.classList.remove('rond'); };
  function bougerRond(e) {
    if (e.pointerType !== 'mouse' || !souris.matches) { cacherRond(); return; }
    const hote = menu.open ? menu : doc.body;            // le menu passe au-dessus de toute la page
    if (rond.parentNode !== hote) hote.append(rond);
    rond.style.translate = `${e.clientX}px ${e.clientY + (menu.open ? menu.scrollTop : 0)}px`;
    rond.classList.toggle('lien', !!e.target.closest?.('a,button,summary,label,select'));
    const ph = e.target.closest?.('.ph');
    rond.classList.toggle('photo', !!ph);
    if (ph) rond.style.setProperty('--photo', (Math.max(90, Math.min(340, Math.min(ph.clientWidth, ph.clientHeight) * .4)) / 340).toFixed(3));
    rond.classList.add('on'); html.classList.add('rond');
  }
  addEventListener('pointermove', bougerRond, { passive: true });
  addEventListener('pointerover', bougerRond, { passive: true });
  addEventListener('pointerdown', e => { bougerRond(e); if (e.pointerType === 'mouse') rond.classList.add('appui'); }, { passive: true });
  addEventListener('pointerup', () => rond.classList.remove('appui'), { passive: true });
  addEventListener('pointercancel', cacherRond, { passive: true });
  addEventListener('dragend', cacherRond);
  html.addEventListener('pointerleave', cacherRond);
  menu.addEventListener('close', () => { if (rond.parentNode === menu) doc.body.append(rond); });

  /* ---------- Mise en route d'une page ---------- */
  const nettoie = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ').toLowerCase().trim();
  function preparer() {
    $$('.ph>img:first-child', main).forEach(i => {
      const ok = () => i.classList.add('ok');
      if (i.complete) ok(); else { i.addEventListener('load', ok, { once: true }); i.addEventListener('error', ok, { once: true }); }
    });
    const d = new Date(), jour = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    $$('[data-jour]', main).forEach(e => {
      if (e.dataset.jour >= jour) return;
      e.classList.add('passe'); const s = $('.etat', e); if (s) s.textContent = 'Ce rendez-vous est passé. ';
    });
    const champ = $('#recherche', main);
    if (champ) {
      const lignes = $$('[data-q]', main).map(e => [e, nettoie(e.dataset.q)]), blocs = $$('[data-annee]', main), etat = $('#resultat', main);
      champ.addEventListener('input', () => {
        const mots = nettoie(champ.value).split(/\s+/).filter(Boolean); let n = 0;
        lignes.forEach(([e, q]) => { const v = mots.every(m => q.includes(m)); e.hidden = !v; if (v) n++; });
        blocs.forEach(b => { b.hidden = !$('[data-q]:not([hidden])', b); });
        etat.textContent = !mots.length ? '' : n === 0 ? 'Aucun résultat. Essayez un nom de famille ou une année.' : n === 1 ? '1 résultat' : `${n} résultats`;
      });
    }
  }

  /* ---------- Clics ---------- */
  doc.addEventListener('click', e => {
    const l = e.target.closest('.lampe'); if (l) { basculer(l); return; }
    if (e.target.closest('.ouvre')) { menu.showModal(); return; }
    if (e.target.closest('.ferme')) { menu.close(); return; }
    const rang = e.target.closest('button.rang');
    if (rang) { const lg = rang.closest('.lg'), o = lg.classList.toggle('on'); rang.setAttribute('aria-expanded', o); apercu.classList.remove('on'); ap.cle = ''; return; }
    const b = e.target.closest('.bande button'); if (b) ouvrirBande(b);
  });
  function ouvrirBande(b) {
    const li = b.parentElement; if (li.classList.contains('on')) return;
    $$('.on', li.parentElement).forEach(x => { x.classList.remove('on'); $('button', x)?.setAttribute('aria-expanded', 'false'); });
    li.classList.add('on'); b.setAttribute('aria-expanded', 'true');
  }
  doc.addEventListener('pointerover', e => { if (souris.matches && innerWidth > 760) { const b = e.target.closest?.('.bande button'); if (b) ouvrirBande(b); } });
  doc.addEventListener('focusin', e => { if (innerWidth > 760 && e.target.matches('.bande button:focus-visible')) ouvrirBande(e.target); });

  /* L'en-tête s'efface quand on descend, revient quand on remonte */
  let dernier = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY; if (Math.abs(y - dernier) < 6) return;
    haut.classList.toggle('cache', y > dernier && y > 160); dernier = y;
  }, { passive: true });

  /* ---------- Navigation sans rechargement ---------- */
  const modele = !!$('template[data-page]');            // version en une seule page (aperçu)
  const web = !modele && location.protocol.startsWith('http');
  const cache = new Map(), defilement = new Map();
  let courante, clic = null, jeton = 0, enCours = null;
  const cleDe = u => modele ? (u.hash.slice(1) || 'index') : (u.pathname.split('/').pop().replace(/\.html$/, '') || 'index');
  if (modele) {
    cache.set('index', { titre: doc.title, html: main.innerHTML });
    $$('template[data-page]').forEach(t => cache.set(t.dataset.page, { titre: t.dataset.titre, html: t.innerHTML }));
  }
  courante = modele ? 'index' : cleDe(location);
  if (!modele) cache.set(courante, { titre: doc.title, html: main.innerHTML });

  async function chercher(cle, url) {
    if (cache.has(cle)) return cache.get(cle);
    if (modele) return null;
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const d = new DOMParser().parseFromString(await r.text(), 'text/html'), m = $('#contenu', d); if (!m) throw new Error('page');
    const p = { titre: d.title, html: m.innerHTML }; cache.set(cle, p); return p;
  }
  function marquer() {
    const c = courante.startsWith('livre-') ? 'editions' : ['leeskamer', 'brussels-gaze', 'earth-not-a-globe'].includes(courante) ? 'expositions' : courante;
    $$('[data-nav]').forEach(a => a.dataset.nav === c ? a.setAttribute('aria-current', a.dataset.nav === courante ? 'page' : 'true') : a.removeAttribute('aria-current'));
  }
  async function afficher(cle, url, retour) {
    const moi = ++jeton; let p;
    try { p = await chercher(cle, url); } catch { location.href = url; return; }
    if (moi !== jeton) return;
    if (!p) { cle = 'index'; p = cache.get('index'); }
    const source = clic; clic = null;
    const neuf = doc.createElement('div'); neuf.innerHTML = p.html;
    // la photo cliquée se transforme en photo de la page suivante
    let vieux = null, cible = null;
    if (source && !retour) {
      const vus = $$('[data-vt]', main).filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight; });
      const dans = vus.filter(e => source.contains(e) || e === source);
      for (const v of [...dans, ...vus]) { cible = $(`[data-vt="${v.dataset.vt}"]`, neuf); if (cible) { vieux = v; break; } }
      const im = cible && $('img', cible);
      if (im) { im.loading = 'eager'; await Promise.race([im.decode().catch(() => {}), new Promise(r => setTimeout(r, 350))]); im.classList.add('ok'); if (moi !== jeton) return; }
    }
    const change = () => {
      defilement.set(courante, scrollY);
      if (vieux) vieux.style.viewTransitionName = '';
      main.replaceChildren(...neuf.childNodes); courante = cle; doc.title = p.titre; marquer(); preparer();
      if (menu.open) menu.close();
      haut.classList.remove('cache');
      scrollTo({ top: retour ? defilement.get(cle) || 0 : 0, behavior: 'instant' }); dernier = scrollY;
      if (cible) { const r = cible.getBoundingClientRect(); if (r.top < innerHeight) cible.style.viewTransitionName = 'photo'; }
    };
    const fin = () => { if (cible) cible.style.viewTransitionName = ''; const h = $('h1', main); if (h && !retour) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
    if (!doc.startViewTransition || calme.matches || doc.hidden) { change(); fin(); return; }
    if (vieux) vieux.style.viewTransitionName = 'photo';
    enCours?.skipTransition();
    const vt = enCours = doc.startViewTransition(change); vt.ready.catch(() => {}); vt.updateCallbackDone.catch(() => {});
    vt.finished.then(fin, fin).then(() => { if (enCours === vt) enCours = null; });
  }
  /* Pendant l'animation, le navigateur adresse les clics à la racine : on les rejoue sur l'élément visé */
  let nClics = 0;
  doc.addEventListener('click', e => {
    const n = ++nClics;                                  // seul le dernier clic compte
    if (!enCours || e.target !== html) return;
    const vt = enCours, x = e.clientX, y = e.clientY;
    vt.skipTransition();
    vt.finished.catch(() => {}).then(() => requestAnimationFrame(() => { if (n === nClics) doc.elementFromPoint(x, y)?.closest('a,button')?.click(); }));
  });
  const interne = e => {
    const a = e.target.closest?.('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return null;
    const h = a.getAttribute('href');
    return modele ? (h.startsWith('#') ? a : null) : (/^[a-z0-9-]+\.html$/.test(h) ? a : null);
  };
  doc.addEventListener('click', e => {
    const a = interne(e);
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.classList.contains('saut')) { e.preventDefault(); main.tabIndex = -1; main.focus(); return; }
    const u = new URL(a.href);
    if (cleDe(u) === courante) { e.preventDefault(); if (menu.open) menu.close(); scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); return; }
    clic = a;
    if (modele) return;                                  // le changement de # déclenche l'affichage
    if (!web) return;                                    // ouvert depuis le disque : navigation classique
    e.preventDefault(); history.pushState(null, '', a.getAttribute('href')); afficher(cleDe(u), u.href, false);
  });
  if (web) {
    const precharger = e => { const a = interne(e); if (a && !a.classList.contains('saut')) { const u = new URL(a.href); chercher(cleDe(u), u.href).catch(() => {}); } };
    doc.addEventListener('pointerover', precharger, { passive: true });
    doc.addEventListener('focusin', precharger);
    addEventListener('popstate', () => { if (cleDe(location) !== courante) afficher(cleDe(location), location.href, true); });
  }
  if (web || modele) history.scrollRestoration = 'manual';
  if (modele) addEventListener('hashchange', () => { const c = cleDe(location); if (c !== courante) afficher(c, '', !clic); });

  /* ---------- Départ ---------- */
  if (memoire.lit('nuit') === '1') html.classList.add('nuit');
  lampes();
  if (modele && cleDe(location) !== 'index' && cache.has(cleDe(location))) {
    const c = cleDe(location), p = cache.get(c); main.innerHTML = p.html; courante = c; doc.title = p.titre;
  }
  html.classList.remove('attente');
  marquer(); preparer();
})();
