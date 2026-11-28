import json, urllib.request, urllib.parse, subprocess, re
B="https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do="
d=json.load(urllib.request.urlopen(B+"data", timeout=60)); d=d.get('data',d)
tr=[t for t in d.get('tracks',d.get('recitations',[])) if isinstance(t,dict) and t.get('video')]
print('video tracks', len(tr))
def curl(url, rng):
    out=subprocess.run(['curl','-s','-o','/dev/null','-r',rng,'-D','/tmp/h.txt','-w','%{http_code} dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total} size=%{size_download} speed=%{speed_download}',url],capture_output=True,text=True,timeout=120).stdout
    h=open('/tmp/h.txt').read()
    keep=[l for l in h.splitlines() if re.match(r'(?i)(server|cf-|cache-control|x-cache|content-range|content-type|age|via|x-litespeed|accept-ranges|cdn)',l)]
    return out, keep
for t in tr[:3]:
    v=t['video']; print('==', t.get('title','')[:60], [q.get('h') for q in v.get('q',[])])
    for q in v.get('q',[]):
        u=q['url'];
        if not u.startswith('http'): u='https://bawazirquran.com/'+urllib.parse.quote(u.lstrip('/'))
        o,k=curl(u,'0-1048575'); print('  ',q.get('h'),'first 1MB:',o); 
        if q is v['q'][0]: print('    headers:',k); print('    url host:', u.split('/')[2])
        o,_=curl(u,'50000000-51048575'); print('  ',q.get('h'),'1MB at 50MB:',o)
