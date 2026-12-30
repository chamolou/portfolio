/* ==========================================================================
   Menuiserie Willems Namêche — animations & interactions
   ========================================================================== */
(function () {
  'use strict';

  var doc = document.documentElement;
  var body = document.body;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  doc.classList.add('js');

  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function store(get, key, val) {
    try { return get ? sessionStorage.getItem(key) : sessionStorage.setItem(key, val); } catch (e) { return null; }
  }

  /* ---------- Split titles into words ---------- */
  $$('.split').forEach(function (el) {
    var delay = parseFloat(el.getAttribute('data-delay') || '0.25');
    var html = el.innerHTML.split(/<br\s*\/?>/i).map(function (line) {
      return line.trim().split(/\s+/).map(function (w) {
        var s = '<span class="w"><span style="transition-delay:' + delay.toFixed(2) + 's">' + w + '</span></span>';
        delay += 0.07;
        return s;
      }).join(' ');
    }).join('<br>');
    el.innerHTML = html;
  });

  /* ---------- Loader (first visit of the session only) ---------- */
  var loader = $('.loader');
  function ready() { body.classList.add('is-ready'); }
  /* pas d'intro si on arrive plus bas dans la page (rechargement, retour) */
  if (loader && !reduce && window.scrollY < 10 && !store(true, 'wn-loaded') && !/[?&]noloader/.test(location.search)) {
    var fill = $('.loader__fill', loader), pct = $('.loader__pct', loader);
    var heroImg = $('.hero__media img'), start = performance.now(), DURATION = 2100, MAX_WAIT = 5000;
    body.classList.add('is-loading');
    (function tick() {
      var t = performance.now() - start;
      /* on attend la photo d'accueil, mais jamais plus de 5 s */
      var loaded = !heroImg || heroImg.complete || t > MAX_WAIT;
      var k = Math.min(1, t / DURATION);
      k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      if (!loaded) k = Math.min(k, 0.9);
      if (fill) fill.style.transform = 'scaleX(' + k.toFixed(3) + ')';
      if (pct) pct.textContent = Math.round(k * 100);
      if (k < 1) { requestAnimationFrame(tick); return; }
      store(false, 'wn-loaded', '1');
      loader.classList.add('is-done');
      setTimeout(ready, 350);
      setTimeout(function () { body.classList.remove('is-loading'); }, 750);
      setTimeout(function () { loader.remove(); }, 1200);
    })();
  } else {
    if (loader) loader.remove();
    requestAnimationFrame(function () { requestAnimationFrame(ready); });
    setTimeout(ready, 120);
  }

  /* ---------- Page transitions ---------- */
  var curtain = $('.curtain');
  if (curtain && !reduce) {
    if (store(true, 'wn-leaving')) {
      body.classList.add('is-entering');
      store(false, 'wn-leaving', '');
      requestAnimationFrame(function () { requestAnimationFrame(function () { body.classList.add('is-entered'); }); });
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#' || /^(mailto|tel|https?):/i.test(href)) return;
      e.preventDefault();
      store(false, 'wn-leaving', '1');
      curtain.classList.add('is-leaving');
      setTimeout(function () { location.href = href; }, 520);
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) curtain.classList.remove('is-leaving'); });
  }

  /* ---------- Header: solid on scroll, hides on scroll down ---------- */
  var header = $('.header');
  var lastY = window.scrollY;
  var heroEl = $('.hero');
  function onScrollHeader() {
    var y = window.scrollY;
    var limit = heroEl ? heroEl.offsetHeight - 90 : 40;
    header.classList.toggle('is-solid', y > limit);
    if (!body.classList.contains('menu-open')) header.classList.toggle('is-hidden', y > lastY && y > 80);
    lastY = y;
  }

  /* ---------- Mobile menu ---------- */
  var burger = $('.burger');
  if (burger) {
    burger.addEventListener('click', function () {
      var open = body.classList.toggle('menu-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      header.classList.remove('is-hidden');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && body.classList.contains('menu-open')) burger.click();
    });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealEls = $$('.rv, [data-stagger], .img-rv, .split:not(.hero .split), .intro, .steps, .prestas');
  $$('[data-stagger]').forEach(function (group) {
    Array.prototype.forEach.call(group.children, function (child, i) {
      child.style.transitionDelay = (i * 0.09).toFixed(2) + 's';
    });
  });
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Parallax ---------- */
  var parallax = $$('[data-parallax]');
  var heroMedia = $('.hero__media');
  function onScrollParallax() {
    var vh = window.innerHeight;
    if (heroMedia) {
      var y = Math.min(window.scrollY, vh);
      heroMedia.style.transform = 'translate3d(0,' + (y * 0.28).toFixed(1) + 'px,0)';
    }
    parallax.forEach(function (el) {
      var r = el.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var speed = parseFloat(el.getAttribute('data-parallax')) || 0.12;
      var progress = (r.top + r.height / 2 - vh / 2) / vh;
      el.style.transform = 'translate3d(0,' + (progress * speed * -100).toFixed(2) + '%,0)';
    });
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      if (header) onScrollHeader();
      if (!reduce) onScrollParallax();
      updateRails();
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  /* ---------- Mini sliders ---------- */
  $$('[data-mini]').forEach(function (mini) {
    var imgs = $$('.mini__frame img', mini), i = 0, n = imgs.length;
    var count = $('.mini__count', mini);
    var timer;
    /* Grande photo : une copie de chaque vignette, dans le même ordre */
    var slides = mini.parentElement.querySelector('.showcase__slides'), big = [];
    if (slides) {
      imgs.slice(1).forEach(function (img) {
        var copy = document.createElement('img');
        copy.src = img.getAttribute('src');
        copy.alt = '';
        slides.appendChild(copy);
      });
      big = $$('img', slides);
    }
    /* La vignette est un aperçu : elle montre la photo qui suit la grande */
    function ahead(k) { return big.length ? (k + 1) % n : k; }
    function go(k) {
      imgs[ahead(i)].classList.remove('is-active');
      if (big[i]) big[i].classList.remove('is-active');
      i = (k + n) % n;
      imgs[ahead(i)].classList.add('is-active');
      if (big[i]) big[i].classList.add('is-active');
      if (count) count.textContent = (i + 1) + '/' + n;
    }
    function auto() { if (reduce) return; clearInterval(timer); timer = setInterval(function () { go(i + 1); }, 4500); }
    $('[data-prev]', mini).addEventListener('click', function () { go(i - 1); auto(); });
    $('[data-next]', mini).addEventListener('click', function () { go(i + 1); auto(); });
    $('.mini__frame', mini).addEventListener('click', function () { go(i + 1); auto(); });
    mini.addEventListener('mouseenter', function () { clearInterval(timer); });
    mini.addEventListener('mouseleave', auto);
    auto();
  });

  /* ---------- Rails: drag to scroll, arrows, progress ---------- */
  var rails = $$('[data-rail]');
  function updateRails() {
    rails.forEach(function (rail) {
      var bar = rail.parentElement.querySelector('.rail-progress span');
      if (!bar) return;
      var max = rail.scrollWidth - rail.clientWidth;
      var ratio = rail.clientWidth / rail.scrollWidth;
      bar.style.width = (ratio * 100) + '%';
      bar.style.transform = 'translateX(' + (max > 0 ? (rail.scrollLeft / max) * ((1 / ratio) - 1) * 100 : 0) + '%)';
    });
  }
  rails.forEach(function (rail) {
    var down = false, startX = 0, startL = 0, moved = false;
    rail.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = false; startX = e.clientX; startL = rail.scrollLeft;
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4) { moved = true; rail.classList.add('is-dragging'); }
      rail.scrollLeft = startL - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      setTimeout(function () { rail.classList.remove('is-dragging'); }, 0);
    });
    rail.addEventListener('click', function (e) { if (moved) { e.preventDefault(); moved = false; } }, true);
    rail.addEventListener('scroll', updateRails, { passive: true });
    var wrap = rail.closest('section');
    var step = function () { var c = rail.firstElementChild; return c ? c.getBoundingClientRect().width + 20 : 360; };
    var prev = wrap && $('[data-rail-prev]', wrap), next = wrap && $('[data-rail-next]', wrap);
    if (prev) prev.addEventListener('click', function () { rail.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }); });
    if (next) next.addEventListener('click', function () { rail.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }); });
  });

  /* ---------- Filters (réalisations) ---------- */
  var filterBtns = $$('[data-filter]');
  if (filterBtns.length) {
    var cards = $$('.filter-grid .card, .folio__item');
    var countEl = $('[data-count]');
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = btn.getAttribute('data-filter');
        filterBtns.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
        var shown = 0;
        cards.forEach(function (c) {
          var match = f === 'tous' || c.getAttribute('data-cat') === f;
          if (match) shown++;
          if (match) {
            c.classList.remove('is-gone');
            requestAnimationFrame(function () { requestAnimationFrame(function () { c.classList.remove('is-out'); }); });
          } else {
            c.classList.add('is-out');
            setTimeout(function () { if (c.classList.contains('is-out')) c.classList.add('is-gone'); }, reduce ? 0 : 420);
          }
        });
        var unit = (countEl && countEl.getAttribute('data-unit')) || 'projet';
        if (countEl) countEl.textContent = shown + ' ' + unit + (shown > 1 ? 's' : '');
      });
    });
  }

  /* ---------- Counters ---------- */
  $$('[data-count-to]').forEach(function (el) {
    var to = parseFloat(el.getAttribute('data-count-to')), suffix = el.getAttribute('data-suffix') || '';
    if (reduce || !('IntersectionObserver' in window)) { el.textContent = to + suffix; return; }
    el.textContent = '0' + suffix;
    var o = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      o.disconnect();
      var t0 = performance.now();
      (function step(t) {
        var k = Math.min(1, (t - t0) / 1600), e = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(to * e) + suffix;
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }, { threshold: 0.5 });
    o.observe(el);
  });

  /* ---------- FAQ accordion ---------- */
  $$('.faq__item').forEach(function (item) {
    var q = $('.faq__q', item), a = $('.faq__a', item);
    q.addEventListener('click', function () {
      var open = item.classList.toggle('is-open');
      q.setAttribute('aria-expanded', open ? 'true' : 'false');
      a.style.height = open ? a.scrollHeight + 'px' : '0px';
    });
  });

  /* ---------- Before / after slider ---------- */
  $$('.before-after').forEach(function (ba) {
    var range = $('input', ba), top = $('.before-after__top', ba), handle = $('.before-after__handle', ba);
    function set(v) { top.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)'; handle.style.left = v + '%'; }
    range.addEventListener('input', function () { set(range.value); });
    set(range.value);
  });

  /* ---------- Lightbox ---------- */
  var gallery = $$('[data-lightbox]');
  if (gallery.length) {
    var lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Galerie photo');
    lb.innerHTML = '<img class="lightbox__img" alt="">' +
      '<button class="lightbox__close" type="button" aria-label="Fermer"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<button class="lightbox__prev" type="button" aria-label="Photo précédente"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>' +
      '<button class="lightbox__next" type="button" aria-label="Photo suivante"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>' +
      '<p class="lightbox__cap"></p>';
    body.appendChild(lb);
    var lbImg = $('.lightbox__img', lb), cap = $('.lightbox__cap', lb), cur = 0, lastFocus = null;
    function show(k) {
      /* portfolio filtré : on saute les photos masquées */
      var list = gallery.filter(function (g) { return !g.classList.contains('is-out'); });
      var dir = k < cur ? -1 : 1;
      k = (k + gallery.length) % gallery.length;
      while (list.length && list.indexOf(gallery[k]) < 0) k = (k + dir + gallery.length) % gallery.length;
      cur = k;
      var img = $('img', gallery[cur]);
      lbImg.style.opacity = 0;
      setTimeout(function () { lbImg.src = img.currentSrc || img.src; lbImg.alt = img.alt; cap.textContent = img.alt + ' — ' + (list.indexOf(gallery[cur]) + 1) + '/' + list.length; lbImg.style.opacity = 1; }, 150);
    }
    function open(k) { lastFocus = document.activeElement; show(k); lb.classList.add('is-open'); $('.lightbox__close', lb).focus(); body.style.overflow = 'hidden'; }
    function close() { lb.classList.remove('is-open'); body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
    gallery.forEach(function (g, k) {
      g.addEventListener('click', function () { open(k); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(k); } });
    });
    $('.lightbox__close', lb).addEventListener('click', close);
    $('.lightbox__prev', lb).addEventListener('click', function () { show(cur - 1); });
    $('.lightbox__next', lb).addEventListener('click', function () { show(cur + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(cur - 1);
      if (e.key === 'ArrowRight') show(cur + 1);
    });
  }

  /* ---------- Contact form (demo validation) ---------- */
  var form = $('[data-form]');
  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true;
      $$('[required]', form).forEach(function (input) {
        var f = input.closest('.field');
        var bad = input.type === 'checkbox' ? !input.checked : !input.value.trim() || (input.type === 'email' && !/^\S+@\S+\.\S+$/.test(input.value));
        if (f) f.classList.toggle('is-invalid', bad);
        if (bad && ok) { input.focus(); ok = false; }
      });
      if (ok) { form.classList.add('is-sent'); form.reset(); }
    });
  }

  onScroll();
})();
