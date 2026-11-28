import json, urllib.request, urllib.parse, subprocess, struct, time
B="https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do="
d=json.load(urllib.request.urlopen(B+"data", timeout=60)); d=d.get('data',d)
tr=[t for t in d.get('tracks',d.get('recitations',[])) if isinstance(t,dict) and t.get('video')]
print('video tracks', len(tr))
def rng(u,a,b):
    r=urllib.request.Request(u,headers={'Range':'bytes=%d-%d'%(a,b)}); return urllib.request.urlopen(r,timeout=60).read()
def atoms(u,size):
    out=[];off=0
    while off<size and len(out)<8:
        h=rng(u,off,off+15); n,typ=struct.unpack('>I4s',h[:8])
        if n==1: n=struct.unpack('>Q',h[8:16])[0]
        out.append((typ.decode('latin1'),off,n)); 
        if n<8: break
        off+=n
    return out
def speed(u,a,mb):
    t=time.time(); r=urllib.request.Request(u,headers={'Range':'bytes=%d-%d'%(a,a+mb*1048576-1)}); f=urllib.request.urlopen(r,timeout=120)
    f.read(1); t1=time.time()-t; n=1
    while True:
        c=f.read(65536)
        if not c: break
        n+=len(c)
    tt=time.time()-t; return 'ttfb=%.2fs total=%.2fs %.2fMB/s'%(t1,tt,n/1048576/tt)
for t in tr:
    v=t['video']; print('==', t.get('title','')[:50], 'keys', list(v.keys()), 'dur', t.get('durationSec') or t.get('duration'))
    for q in v.get('q',[]):
        u=q['url']
        if not u.startswith('http'): u='https://bawazirquran.com/'+urllib.parse.quote(u.lstrip('/'))
        hd=urllib.request.urlopen(urllib.request.Request(u,headers={'Range':'bytes=0-0'}),timeout=60); size=int(hd.headers['Content-Range'].split('/')[1])
        print(' ',q.get('h'),'size %.1fMB'%(size/1048576), atoms(u,size))
        if q.get('h')==480:
            pr=subprocess.run(['ffprobe','-v','error','-show_entries','format=duration,bit_rate:stream=codec_name,profile,width,height,bit_rate,avg_frame_rate','-of','compact',u],capture_output=True,text=True,timeout=120).stdout
            print('   ffprobe:',pr.strip().replace('\n',' | '))
            kf=subprocess.run(['ffprobe','-v','error','-select_streams','v:0','-skip_frame','nokey','-show_entries','frame=pts_time','-read_intervals','%+60','-of','csv=p=0',u],capture_output=True,text=True,timeout=180).stdout.split()
            print('   keyframes first 60s:',kf[:15])
            pk=subprocess.run(['ffprobe','-v','error','-show_entries','packet=stream_index,pos,pts_time','-read_intervals','%+20','-of','csv=p=0',u],capture_output=True,text=True,timeout=180).stdout.split()
            # interleave: largest jump of byte positions between consecutive packets, and the stream order of the first 40
            rows=[r.split(',') for r in pk if r.count(',')>=2]
            pos=[int(r[2]) for r in rows if r[2].isdigit()]
            print('   packets first 20s:',len(rows),'streams order',''.join(r[0] for r in rows[:60]),'max byte gap',max((b-a for a,b in zip(pos,pos[1:])),default=0))
            print('   audio first pos', next((r for r in rows if r[0]=='1'),None), 'video first', next((r for r in rows if r[0]=='0'),None))
            print('   8MB from start:',speed(u,0,8))
            print('   8MB from 40%:',speed(u,int(size*0.4),8))
            print('   8MB from 40% again:',speed(u,int(size*0.4),8))
