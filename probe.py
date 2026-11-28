import json, urllib.request
B="https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do="
d=json.load(urllib.request.urlopen(B+"data", timeout=60)); d=d.get('data',d)
print('keys', list(d.keys()))
rs=d.get('reciters',[])
for r in rs: print('reciter', r.get('id'), r.get('name'))
tr=d.get('tracks',d.get('recitations',[]))
rd=d.get('readable') or d.get('readableTracks') or {}
print('readable type', type(rd), list(rd.keys())[:5] if isinstance(rd,dict) else '')
for k in ('tk','tracks'):
    if isinstance(rd,dict) and k in rd: print(k, len(rd[k]))
byrec={}
for t in tr:
    if 'شريم' in json.dumps(t,ensure_ascii=False) or 'الأنعام' in t.get('title',''): print('track', t.get('id'), t.get('reciterId'), t.get('title','')[:60])
site=d.get('site',{})
print('site keys', list(site.keys())[:40])
for k in ('reciterNames','ayahReciters','everyayah'):
    if k in site: print(k, json.dumps(site[k],ensure_ascii=False)[:1500])
print('surahReciters', json.dumps(d.get('surahReciters'),ensure_ascii=False)[:600])
