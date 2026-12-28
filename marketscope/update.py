"""Prépare les nouvelles séances (1 minute) et les clôtures journalières pour la page. Bibliothèque standard seulement.

    python3 update.py SORTIE [jour.json]

Lit les prix publics de Yahoo Finance (ES=F, NQ=F, GC=F, ^GSPC, ^NDX). `jour.json` est le document infos/jour déjà
enregistré : ses dates ne sont pas réécrites. Écrit SORTIE/<date>.json par nouvelle séance complète et SORTIE/jour.json,
puis affiche la liste. Mêmes règles que les données d'origine : séance de 18 h à 17 h (New York), assez de minutes cotées.
"""
import json, pathlib, re, sys, time, urllib.request, urllib.parse
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

NY = ZoneInfo('America/New_York')
MARKETS = {'es': ('ES=F', .25), 'nq': ('NQ=F', .25), 'gc': ('GC=F', .1)}
SIGNS = [chr(c) for c in range(35, 127) if chr(c) not in ',"\\<&`']   # même codage que pack_data.py

def enc(n):
    if n < 60: return SIGNS[n]
    n -= 60
    return SIGNS[60 + n % 26] + enc(n // 26)

def pack(bars, tick):
    out, prev = [], 0
    zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1
    for b in bars:
        o, h, l, c = (round(x / tick) for x in b); h, l = max(h, o, c), min(l, o, c)
        out += [enc(zig(o - prev)), enc(zig(c - o)), enc(h - max(o, c)), enc(min(o, c) - l)]; prev = c
    return ''.join(out)

def chart(symbol, **q):
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}?{urllib.parse.urlencode(q)}'
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=40) as r:
                x = json.load(r)['chart']['result'][0]; return x.get('timestamp') or [], x['indicators']['quote'][0]
        except Exception as e:
            err = e; time.sleep(3 * (k + 1))
    raise SystemExit(f'{symbol} : {err}')

def sessions(symbol, now):
    """Séances complètes {date: [1380 bougies]} des quatre dernières semaines."""
    days, end = {}, int(now.timestamp())
    for k in range(4):
        ts, q = chart(symbol, interval='1m', includePrePost='true', period1=end - 86400 * 7 * (k + 1), period2=end - 86400 * 7 * k)
        for t, *v in zip(ts, q['open'], q['high'], q['low'], q['close']):
            if None in v or t % 60: continue
            d = datetime.fromtimestamp(t, NY).replace(tzinfo=None) + timedelta(hours=6); m = d.hour * 60 + d.minute
            if m < 1380 and d.weekday() < 5: days.setdefault(d.date().isoformat(), {})[m] = v
    out = {}
    for d, x in days.items():
        done = datetime.fromisoformat(d).replace(hour=17, minute=15, tzinfo=NY) <= now
        if not done or sum(930 <= m < 1320 for m in x) < 370 or sum(m < 870 for m in x) < 400: continue
        last = x[min(x)][0]; bars = []
        for m in range(1380):
            b = x.get(m) or [last] * 4; bars.append(b); last = b[3]
        out[d] = bars
    return out

def closes(now, old=''):
    rows = {d: list(v) for d, *v in re.findall(r'(\d{4}-\d\d-\d\d),([\d.]*),([\d.]*),([\d.]*)', old)}   # on garde ce qui sort de la fenêtre d'un an
    for i, s in enumerate(('^GSPC', '^NDX', 'GC=F')):
        ts, q = chart(s, interval='1d', range='1y')
        for t, c in zip(ts, q['close']):
            d = datetime.fromtimestamp(t, NY).date()
            if c is not None and datetime(d.year, d.month, d.day, 17, 15, tzinfo=NY) <= now: rows.setdefault(d.isoformat(), ['', '', ''])[i] = f'{c:.2f}'
    return '\n'.join(','.join([d, *v]) for d, v in sorted(rows.items()))

def main():
    out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); now = datetime.now(NY)
    old = sys.argv[2] if len(sys.argv) > 2 else ''
    if old:
        old = pathlib.Path(old).read_text(); m = re.search(r'\\?"dates\\?"\s*:\s*\[(.*?)\]', old, re.S)
        if not m: raise SystemExit('jour.json illisible : aucune liste de dates')
        known = set(re.findall(r'\d{4}-\d\d-\d\d', m[1]))
    else: known = set()
    got = {k: sessions(s, now) for k, (s, _) in MARKETS.items()}
    new = [d for d in sorted(set.intersection(*(set(v) for v in got.values()))) if d not in known]
    for d in new:
        (out / f'{d}.json').write_text(json.dumps({'date': d, **{k: pack(got[k][d], t) for k, (_, t) in MARKETS.items()}}))
    (out / 'jour.json').write_text(json.dumps({'maj': now.strftime('%Y-%m-%d %H:%M'), 'dates': sorted(known | set(new)), 'clotures': closes(now, old)}))
    print('nouvelles séances :', ' '.join(new) or 'aucune'); print('total :', len(known | set(new)))

if __name__ == '__main__': main()
