"""Prépare les cotations 1 minute pour la page (fichiers non versionnés).

Entrée : un .npz avec, par marché (es, nq, gc) : *_a [séance, 1380 min, OHLC], *_d dates, *_ok validité.
Une séance va de 18 h à 17 h, heure de New York. Sortie : un CSV par marché et par semestre, une ligne
par séance « date,texte ». Le texte code, en ticks, l'écart d'ouverture, le corps et les deux mèches.
"""
import json, sys, pathlib
import numpy as np

A = [chr(c) for c in range(35, 127) if chr(c) not in ',"\\<&`']      # 86 signes sûrs en CSV
TICK = dict(es=.25, nq=.25, gc=.1)
assert len(A) == 87 or len(A) == 86

def enc(n):
    if n < 60: return A[n]
    n -= 60
    return A[60 + n % 26] + enc(n // 26)

zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1

def pack(bars, tick):
    q = np.rint(bars / tick).astype(int); prev = 0; out = []
    for o, h, l, c in q.tolist():
        h = max(h, o, c); l = min(l, o, c)
        out += [enc(zig(o - prev)), enc(zig(c - o)), enc(h - max(o, c)), enc(min(o, c) - l)]; prev = c
    return ''.join(out)

if __name__ == '__main__':
    src, dst = sys.argv[1], pathlib.Path(sys.argv[2]); z = np.load(src); idx = {}
    for k, t in TICK.items():
        files = {}
        for a, d, ok in zip(z[k + '_a'], z[k + '_d'], z[k + '_ok']):
            if ok:
                d = str(d)[:10]; files.setdefault(f"{d[:4]}s{(int(d[5:7]) + 5) // 6}", []).append((d, pack(a, t)))
        for f, rows in files.items():
            (dst / f'{k}-{f}.csv').write_text('date,bars\n' + '\n'.join(f'{d},{s}' for d, s in rows) + '\n')
        idx[k] = {f: [d for d, _ in rows] for f, rows in files.items()}
    (dst / 'index.json').write_text(json.dumps(idx, separators=(',', ':')).replace('],', '],\n'))
