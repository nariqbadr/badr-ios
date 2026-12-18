import json, urllib.request, urllib.parse, re, sys, time
AJ = 'https://bawazirquran.com/wp-admin/admin-ajax.php'
def get(u, hdr=None, n=None, method='GET'):
    rq = urllib.request.Request(u, headers={'User-Agent': 'BadrProbe/1', **(hdr or {})}, method=method)
    t = time.time()
    try:
        with urllib.request.urlopen(rq, timeout=60) as r:
            b = r.read(n) if n else r.read()
            return r.status, dict(r.headers), b, time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read(400), time.time() - t
st, h, b, _ = get(AJ + '?action=bz&do=data')
d = json.loads(b); d = d.get('data', d)
tracks = d.get('tracks') or d.get('items') or []
rt = (d.get('readable') or {}).get('tracks') or {}
S, A = 64, 15
hits = [k for k, v in rt.items() if len(v) >= 3 and v[0] == S and v[1] <= A <= v[2]]
byid = {str(t.get('id')): t for t in tracks}
print('readable tracks covering 64:15 ->', len(hits))
for k in hits:
    base = re.sub(r'~.*$', '', k); t = byid.get(k) or byid.get(base) or {}
    print('\n==', k, '|', t.get('reciterId'), '|', (t.get('title') or '')[:90], '|', t.get('createdAt'), '| range', rt[k])
    u = f'{AJ}?action=bz&do=track_clip&id={urllib.parse.quote(k)}&from={A}&to={A}'
    st, h, b, dt_ = get(u)
    ct = h.get('Content-Type', '')
    print(f'  track_clip: {st} {ct} len={len(b)} in {dt_:.1f}s X-BZ-Start={h.get("X-BZ-Start")}')
    if 'json' in ct:
        j = json.loads(b); print('  json:', {x: j.get(x) for x in ('error', 'start', 'end')}, 'url=', j.get('url'))
        w = j.get('url')
        if w:
            w = urllib.parse.urljoin(AJ, w)
            print('  url has non-ascii:', any(ord(c) > 127 for c in w))
            st2, h2, b2, dt2 = get(urllib.parse.quote(w, safe=':/?&=%~+'), {'Range': 'bytes=0-1'})
            print(f'  whole file bytes=0-1: {st2} {h2.get("Content-Type")} Content-Range={h2.get("Content-Range")} Accept-Ranges={h2.get("Accept-Ranges")} in {dt2:.1f}s')
            st3, h3, b3, _ = get(urllib.parse.quote(w, safe=':/?&=%~+'), {'Range': 'bytes=0-1048575'})
            print('  first MB: ftyp' if b3[4:8] == b'ftyp' else f'  first bytes {b3[:12]!r}', '| moov in first MB:', b'moov' in b3, '| mdat in first MB:', b'mdat' in b3)
    else:
        print('  starts', b[:4])
    st4, h4, b4, dt4 = get(u, {'Range': 'bytes=0-1'})
    print(f'  track_clip bytes=0-1: {st4} Content-Range={h4.get("Content-Range")} len={len(b4)}')
