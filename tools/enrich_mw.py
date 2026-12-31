#!/usr/bin/env python3
"""Merge MakerWorld listing details (picture link, print time, license, designer) into catalog.json.
Input lines: id|status|picture path|print seconds|license|designer"""
import json, re, sys
cat_path, src = sys.argv[1], sys.argv[2]
BASE = 'https://makerworld.bblmw.com/makerworld/model/'
SUF = '?x-oss-process=image/resize,w_600/ignore-error,1'
def tm(s):
    s = int(s)
    if s < 3600: return f'{round(s/60)} min'
    h = s / 3600
    return f'{round(h)} h' if h >= 10 else f'{h:.1f} h'
def lic(x): return ('CC ' + x) if x.startswith('BY') else x
info = {}
for line in open(src):
    f = line.rstrip('\n').split('|')
    if len(f) >= 6: info[f[0]] = f
c = json.load(open(cat_path)); keep = []; n = gone = 0
for p in c['parts']:
    m = re.search(r'makerworld\.com/(?:en/)?models/(\d+)', p['url'])
    f = info.get(m.group(1)) if m else None
    if f:
        if f[1] == 'GONE': gone += 1; continue
        if f[2]: p['img'] = (f[2] if f[2].startswith('http') else BASE + f[2] + SUF)
        if f[3]: p['time'] = tm(f[3])
        if f[4] and not p.get('lic'): p['lic'] = lic(f[4])
        if f[5] and not p.get('by'): p['by'] = f[5]
        n += 1
    keep.append(p)
c['parts'] = keep
json.dump(c, open(cat_path, 'w'), ensure_ascii=False, separators=(',', ':'))
print('updated', n, 'removed', gone, 'parts now', len(keep), 'with img', sum(1 for p in keep if p.get('img')), 'with time', sum(1 for p in keep if p.get('time')))
