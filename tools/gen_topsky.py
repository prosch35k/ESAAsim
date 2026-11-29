#!/usr/bin/env python3
"""Build data/topsky.js (the TopSky ESAA_TWR_APP radar map) from a EuroScope .asr and the sector .sct.
Only the items the .asr lists are kept. Coordinates are converted to the simulator's local frame
(metres around ESGG, same as js/radar.js) and stored in units of 100 m.
Usage: gen_topsky.py <ESAA_TWR_APP.asr> <file.sct> <out.js>"""
import sys, json, re, math
asr, sct, out = sys.argv[1:4]
LON0, LAT0 = 12.2832, 57.6629
KX = 111320 * math.cos(math.radians(LAT0)); KY = 111132
U = 100  # metres per stored unit

def loc(la, lo): return [round((lo - LON0) * KX / U), round((la - LAT0) * KY / U)]

def dms(s):
    m = re.match(r'([NSEW])(\d+)\.(\d+)\.(\d+)\.(\d+)', s)
    if not m: return None
    h, d, mi, se, ms = m.groups()
    v = int(d) + int(mi) / 60 + (int(se) + int(ms) / 1000) / 3600
    return -v if h in 'SW' else v

want = {'high': set(), 'low': set(), 'geo': set(), 'fix': set(), 'ndb': set(), 'vor': set()}
key = {'ARTCC high boundary': 'high', 'ARTCC low boundary': 'low', 'Geo': 'geo', 'Fixes': 'fix', 'NDBs': 'ndb', 'VORs': 'vor'}
view = {}
for l in open(asr, encoding='latin-1'):
    l = l.strip(); t = l.split(':')
    if t[0] in key and len(t) >= 2: want[key[t[0]]].add(t[1])
    elif t[0] == 'WINDOWAREA': view['area'] = [float(x) for x in t[1:5]]
    elif t[0] == 'DisplayRotation': view['rot'] = float(t[1])

cols = {}; sec = None; segs = {'high': {}, 'low': {}, 'geo': {}}; pts = {'fix': {}, 'ndb': {}, 'vor': {}}
SEC = {'[ARTCC HIGH]': 'high', '[ARTCC LOW]': 'low', '[GEO]': 'geo', '[FIXES]': 'fix', '[NDB]': 'ndb', '[VOR]': 'vor'}
cur = None
for raw in open(sct, encoding='latin-1'):
    l = raw.rstrip('\r\n')
    if l.startswith('#define'):
        p = l.split(); cols[p[1]] = int(p[2]); continue
    if l.startswith('['): sec = SEC.get(l.strip()); continue
    if not sec or not l.strip() or l.lstrip().startswith(';'): continue
    if sec in segs:
        m = re.search(r'([NS]\d{3}\.\d\d\.\d\d\.\d{3})\s+([EW]\d{3}\.\d\d\.\d\d\.\d{3})\s+([NS]\d{3}\.\d\d\.\d\d\.\d{3})\s+([EW]\d{3}\.\d\d\.\d\d\.\d{3})\s*(\S*)', l)
        if not m: continue
        if not l[0].isspace(): cur = l[:m.start()].strip()
        if cur not in want[sec]: continue
        a = (dms(m.group(1)), dms(m.group(2))); b = (dms(m.group(3)), dms(m.group(4)))
        segs[sec].setdefault(cur, []).append((a, b, m.group(5)))
    else:
        p = l.split()
        if p[0] not in want[sec]: continue
        c = [x for x in p if re.match(r'[NS]\d{3}\.', x)]; e = [x for x in p if re.match(r'[EW]\d{3}\.', x)]
        if c and e: pts[sec][p[0]] = loc(dms(c[0]), dms(e[0]))

def rgb(name):
    v = cols.get(name)
    if v is None: return None
    return '#%02x%02x%02x' % (v & 255, (v >> 8) & 255, (v >> 16) & 255)

def rdp(P, eps):
    if len(P) < 3: return P
    (x1, y1), (x2, y2) = P[0], P[-1]; dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy)
    i, dm = 0, -1
    for k in range(1, len(P) - 1):
        d = abs(dy * (P[k][0] - x1) - dx * (P[k][1] - y1)) / L if L > 1e-6 else math.hypot(P[k][0] - x1, P[k][1] - y1)
        if d > dm: i, dm = k, d
    if dm <= eps: return [P[0], P[-1]]
    return rdp(P[:i + 1], eps)[:-1] + rdp(P[i:], eps)

def chains(sl, eps):
    """join consecutive segments into polylines, grouped by colour"""
    by = {}
    for a, b, c in sl:
        A, B = loc(*a), loc(*b)
        L = by.setdefault(c, [])
        if L and L[-1][-1] == A: L[-1].append(B)
        elif A != B: L.append([A, B])
    res = []
    for c, L in by.items():
        for line in L:
            if eps: line = rdp(line, eps)
            res.append([rgb(c) or '', [v for q in line for v in q]])
    return res

sys.setrecursionlimit(100000)
d = {'u': U, 'view': view,
     'high': {n: chains(s, 0) for n, s in sorted(segs['high'].items())},
     'low': {n: chains(s, 0) for n, s in sorted(segs['low'].items())},
     'geo': {n: chains(s, 2) for n, s in sorted(segs['geo'].items())},
     'fix': pts['fix'], 'ndb': pts['ndb'], 'vor': pts['vor']}
missing = {k: sorted(want[k] - set(d[k])) for k in want if want[k] - set(d[k])}
open(out, 'w').write('const TSKY=' + json.dumps(d, separators=(',', ':')) + ';\n')
import os
print({k: len(d[k]) for k in ('high', 'low', 'geo', 'fix', 'ndb', 'vor')}, os.path.getsize(out) // 1024, 'KB', 'missing:', missing)
