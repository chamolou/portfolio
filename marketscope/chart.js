// Graphique en bougies sur canvas : glisser pour reculer, molette ou deux doigts pour zoomer, double-clic pour revenir.
(function () {
  const css = n => { const e = document.createElement('i'); e.style.color = `var(${n})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
  let P = null; const pal = () => P ||= Object.fromEntries(['bg', 'ink', 'mut', 'line', 'soft', 'up', 'dn'].map(k => [k, css('--' + k)]));
  const all = []; const fresh = () => { P = null; all.forEach(c => c.draw()); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', fresh);
  new MutationObserver(fresh).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const fit = cv => { const r = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); } const g = cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h }; };
  const nice = (a, n) => { const s = a / n, e = 10 ** Math.floor(Math.log10(s)), m = s / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };

  class Candles {
    constructor(cv, get, opt = {}) {
      this.cv = cv; this.get = get; this.opt = opt; this.n = 90; this.off = 0; this.hover = null; all.push(this);
      const pts = new Map(); let moved = 0, pinch = 0;
      cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, e.offsetX); cv.setPointerCapture(e.pointerId); if (pts.size === 1) moved = 0; pinch = 0; });
      cv.addEventListener('pointermove', e => {
        const was = pts.get(e.pointerId); this.hover = e.pointerType === 'mouse' ? [e.offsetX, e.offsetY] : null;
        if (was !== undefined) {
          pts.set(e.pointerId, e.offsetX);
          if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.abs(a - b); if (pinch) this.zoom(pinch / Math.max(d, 20)); pinch = Math.max(d, 20); moved = 99; }
          else { moved += Math.abs(e.offsetX - was); if (moved > 6) this.off = Math.max(0, Math.min((this.len || 0) - 10, this.off + (e.offsetX - was) / (this.bw || 6))); }
        }
        this.draw();
      });
      const up = e => { if (pts.has(e.pointerId) && e.type === 'pointerup' && moved <= 6 && this.price && opt.tap) opt.tap(this.price(e.offsetY)); pts.delete(e.pointerId); pinch = 0; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      cv.addEventListener('pointerleave', () => { this.hover = null; this.draw(); });
      cv.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) this.off = Math.max(0, this.off - e.deltaX / 12); else this.zoom(e.deltaY > 0 ? 1.12 : .89); this.draw(); }, { passive: false });
      cv.addEventListener('dblclick', () => { this.n = 90; this.off = 0; this.draw(); });
      cv.addEventListener('keydown', e => { const k = { ArrowLeft: 8, ArrowRight: -8 }[e.key]; if (k) this.off = Math.max(0, this.off + k); else if (e.key === '+') this.zoom(.85); else if (e.key === '-') this.zoom(1.18); else return; e.preventDefault(); this.draw(); });
      this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(cv);
    }
    zoom(k) { this.n = Math.max(25, Math.min(400, this.n * k)); }
    draw() {
      const cv = this.cv; if (!cv.clientWidth) return; const { g, w, h } = fit(cv), d = this.get(); if (!d || !d.b.o.length) return;
      const C = pal(), b = d.b, N = b.o.length, R = 66, B = 24, n = Math.min(this.n, w < 520 ? Math.max(this.n * .6, 25) : this.n); this.len = N;
      const pad = Math.max(3, n * .07), last = N - Math.floor(this.off), first = Math.max(0, Math.floor(last - n)), bw = this.bw = (w - R) / (n + pad), X = i => (i - (last - n) + .5) * bw;
      let hi = -Infinity, lo = Infinity; for (let i = first; i < last; i++) { hi = Math.max(hi, b.h[i]); lo = Math.min(lo, b.l[i]); }
      const mid = (hi + lo) / 2, span = hi - lo || 1; for (const t of d.lines) if (Math.abs(t.p - mid) < span * 1.6) { hi = Math.max(hi, t.p); lo = Math.min(lo, t.p); }
      const m = (hi - lo) * .07 || 1; hi += m; lo -= m; const Y = p => 6 + (hi - p) / (hi - lo) * (h - B - 6); this.price = y => hi - (y - 6) / (h - B - 6) * (hi - lo);
      g.font = '12px "Hanken Grotesk",system-ui,sans-serif'; g.textBaseline = 'middle'; const right = w - R;
      const st = nice(hi - lo, h / 62); g.lineWidth = 1; g.fillStyle = C.mut; g.strokeStyle = C.line;
      for (let p = Math.ceil(lo / st) * st; p < hi; p += st) { const y = Math.round(Y(p)) + .5; g.globalAlpha = .6; g.beginPath(); g.moveTo(0, y); g.lineTo(right, y); g.stroke(); g.globalAlpha = 1; g.fillText(d.fmt(p), right + 6, y); }
      const every = Math.ceil(86 / bw), tl = b.tf >= 60 ? 1380 : [5, 10, 15, 30, 60, 120, 180, 360].map(x => Math.max(x, b.tf)).find(x => x / b.tf >= every) || 360;
      g.textAlign = 'center'; for (let i = first; i < last; i++) { const s = b.end[i] - b.tf; if (((s % tl) + tl) % tl === 0) { const x = X(i); if (x > 20 && x < right - 16) { g.fillText(d.time(s), x, h - B / 2 + 2); } if (s % 1380 === 0) { g.globalAlpha = .9; g.beginPath(); g.moveTo(Math.round(x - bw / 2) + .5, 0); g.lineTo(Math.round(x - bw / 2) + .5, h - B); g.stroke(); g.globalAlpha = 1; } } }
      g.textAlign = 'left'; g.save(); g.beginPath(); g.rect(0, 0, right, h - B); g.clip();
      for (const z of d.gaps) { const x = X(z.i) - bw / 2, x2 = z.end < Infinity ? X(z.end) : right; if (x2 < 0 || x > right) continue; g.fillStyle = z.dir > 0 ? C.up : C.dn; g.globalAlpha = .17; g.fillRect(x, Y(z.hi), x2 - x, Y(z.lo) - Y(z.hi)); g.globalAlpha = 1; if (Y(z.lo) - Y(z.hi) > 11 && x2 - x > 44) { g.fillStyle = C.ink; g.textAlign = 'right'; g.fillText(z.name, Math.min(x2, right) - 6, (Y(z.lo) + Y(z.hi)) / 2); g.textAlign = 'left'; } }
      for (const z of d.bands || []) { g.strokeStyle = C.ink; g.globalAlpha = .55; g.lineWidth = 1.5; g.setLineDash([2, 3]); g.beginPath(); z.forEach(([i, p], k) => k ? g.lineTo(X(i), Y(p)) : g.moveTo(X(i), Y(p))); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      const cw = Math.max(1, Math.min(bw * .68, 16));
      for (let i = first; i < last; i++) { const u = b.c[i] >= b.o[i], x = X(i); g.fillStyle = g.strokeStyle = u ? C.up : C.dn; g.globalAlpha = i === N - 1 && d.partial ? .6 : 1; g.lineWidth = Math.max(1, Math.min(1.6, bw * .2)); g.beginPath(); g.moveTo(x, Y(b.h[i])); g.lineTo(x, Y(b.l[i])); g.stroke(); const y1 = Y(Math.max(b.o[i], b.c[i])), y2 = Y(Math.min(b.o[i], b.c[i])); g.fillRect(x - cw / 2, y1, cw, Math.max(1, y2 - y1)); }
      g.globalAlpha = 1; g.lineWidth = 1.3; g.strokeStyle = g.fillStyle = C.ink;
      for (const x of d.breaks) { const a = X(x.from), z = X(x.i), y = Y(x.p); if (z < 0) continue; g.beginPath(); g.moveTo(a, y); g.lineTo(z, y); g.stroke(); if (z - a > 22) { g.textAlign = 'center'; g.fillText('BOS', (a + z) / 2, y + (x.dir > 0 ? -8 : 9)); g.textAlign = 'left'; } }
      const used = []; for (const v of d.levels) { const y = Y(v.p); if (y < 4 || y > h - B - 2) continue; const e = v.end < Infinity ? X(v.end) : right; if (e < 0) continue; g.strokeStyle = C.mut; g.globalAlpha = v.end < Infinity ? .45 : .95; g.setLineDash(v.end < Infinity ? [3, 4] : []); g.beginPath(); g.moveTo(0, y); g.lineTo(e, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; if (v.end === Infinity && !used.some(q => Math.abs(q - y) < 15)) { used.push(y); g.font = '600 12px "Hanken Grotesk",system-ui,sans-serif'; g.fillStyle = C.bg; const tw = g.measureText(v.name).width; g.globalAlpha = .82; g.fillRect(5, y - 16, tw + 6, 14); g.globalAlpha = 1; g.fillStyle = C.ink; g.fillText(v.name, 8, y - 8); g.font = '12px "Hanken Grotesk",system-ui,sans-serif'; } }
      for (const k of d.marks) { const x = X(k.i); if (x < 0) continue; const y = Y(k.p) + (k.dir > 0 ? 15 : -15); g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = C.bg; g.textAlign = 'center'; g.font = '700 11px "Hanken Grotesk",system-ui,sans-serif'; g.fillText(k.name, x, y + .5); g.textAlign = 'left'; g.font = '12px "Hanken Grotesk",system-ui,sans-serif'; }
      g.restore();
      const tag = (p, t, c) => { const y = Math.max(8, Math.min(h - B - 8, Y(p))); g.fillStyle = c; g.fillRect(right, y - 9, R, 18); g.fillStyle = C.bg; g.font = '600 12px "Hanken Grotesk",system-ui,sans-serif'; g.fillText(t, right + 5, y + .5); g.font = '12px "Hanken Grotesk",system-ui,sans-serif'; };
      tag(b.c[N - 1], d.fmt(b.c[N - 1]), C.mut);
      for (const t of d.lines) { const y = Y(t.p), c = t.kind === 'stop' ? C.dn : t.kind === 'target' ? C.up : C.ink; g.strokeStyle = c; g.lineWidth = 1.8; g.setLineDash(t.draft ? [7, 4] : []); g.beginPath(); g.moveTo(0, y); g.lineTo(right, y); g.stroke(); g.setLineDash([]); if (y > 0 && y < h - B) { g.fillStyle = c; g.font = '600 12px "Hanken Grotesk",system-ui,sans-serif'; g.textAlign = 'right'; g.fillText(t.name, right - 6, y - 8); g.textAlign = 'left'; } tag(t.p, d.fmt(t.p), c); }
      if (this.hover && this.hover[0] < right && this.hover[1] < h - B) { const [x, y] = this.hover, i = Math.round(x / bw - .5 + (last - n)); g.strokeStyle = C.mut; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(0, y); g.lineTo(right, y); g.moveTo(x, 0); g.lineTo(x, h - B); g.stroke(); g.setLineDash([]); tag(this.price(y), d.fmt(this.price(y)), C.ink); if (b.o[i] !== undefined) this.opt.info?.(`${d.time(b.end[i] - b.tf)}  O ${d.fmt(b.o[i])}  H ${d.fmt(b.h[i])}  B ${d.fmt(b.l[i])}  C ${d.fmt(b.c[i])}`); } else this.opt.info?.('');
    }
  }
  // Courbe simple avec axe, pour le journal et le signal lent.
  function line(cv, ys, { zero, marks = [], fmt = String, labels = [] } = {}) {
    if (!cv.clientWidth) return; const { g, w, h } = fit(cv), C = pal(); if (ys.length < 2) return; let hi = Math.max(...ys), lo = Math.min(...ys); if (zero) { hi = Math.max(hi, 1); lo = Math.min(lo, -1); } const m = (hi - lo) * .08; hi += m; lo -= m;
    const X = i => 4 + i / (ys.length - 1) * (w - 70), Y = v => 8 + (hi - v) / (hi - lo) * (h - 34); g.font = '12px "Hanken Grotesk",system-ui,sans-serif'; g.textBaseline = 'middle'; const st = nice(hi - lo, 5);
    for (let p = Math.ceil(lo / st) * st; p < hi; p += st) { g.strokeStyle = zero && Math.abs(p) < st / 9 ? C.ink : C.line; g.beginPath(); g.moveTo(0, Y(p)); g.lineTo(w - 62, Y(p)); g.stroke(); g.fillStyle = C.mut; g.fillText(fmt(p), w - 56, Y(p)); }
    g.strokeStyle = C.up; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); ys.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))); g.stroke(); g.lineWidth = 1;
    for (const k of marks) { g.fillStyle = C.ink; g.strokeStyle = C.bg; g.lineWidth = 2; g.beginPath(); g.arc(X(k), Y(ys[k]), 5, 0, 7); g.fill(); g.stroke(); g.lineWidth = 1; }
    g.fillStyle = C.mut; g.textAlign = 'center'; for (const [i, t] of labels) g.fillText(t, Math.max(22, Math.min(w - 90, X(i))), h - 10); g.textAlign = 'left';
  }
  window.Charts = { Candles, line };
})();
