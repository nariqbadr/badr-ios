import json, urllib.request, urllib.parse, os, io
from PIL import Image, ImageDraw
H={'User-Agent':'BadrTilawatBot/1.0 (https://bawazirquran.com; contact via site)'}
def get(u):
    return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=30))
IM={'shamsan':['الوليد الشمسان','Al-Waleed Al-Shamsan'],'khayyat':['أسامة خياط','Usama Khayyat'],'baleela':['بندر بليلة','Bandar Baleela'],
'maher':['ماهر المعيقلي','Maher Al-Muaiqly'],'sudais':['عبد الرحمن السديس','Abdul Rahman Al-Sudais'],'juhany':['عبد الله عواد الجهني','Abdullah Awad Al-Juhany'],
'ghazzawi':['فيصل غزاوي','Faisal Ghazzawi'],'muhanna':['خالد المهنا','Khalid Al-Muhanna'],'buayjan':['عبد الله البعيجان','Abdullah Al-Buayjan'],
'hudhaifi':['أحمد بن علي الحذيفي','Ahmed Al-Hudhaify'],'qasim':['عبد المحسن القاسم','Abdul Mohsen Al-Qasim'],'qarafi':['عبد الله القرافي','Abdullah Al-Qarafi'],
'budair':['صلاح البدير','Salah Al-Budair'],'alihudhaifi':['علي بن عبد الرحمن الحذيفي','Ali Al-Hudhaify'],'alsheikh':['حسين آل الشيخ','Hussain Al-Sheikh'],
'maghamsi':['صالح المغامسي','Saleh Al-Maghamsi'],'barhaji':['محمد برهجي','Muhammad Barhaji'],'thubaiti':['عبد الباري الثبيتي','Abdul Bari Al-Thubaiti'],
'humaid':['صالح بن عبد الله بن حميد','Saleh bin Abdullah bin Humaid']}
out={}
os.makedirs('o',exist_ok=True)
for k,(ar,en) in IM.items():
    cands=[]
    for wiki,t in (('ar',ar),('en',en)):
        try:
            r=get(f'https://{wiki}.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrsearch={urllib.parse.quote(t)}&gsrlimit=2&prop=pageimages&piprop=original|name')
            for p in (r.get('query',{}).get('pages',{}) or {}).values():
                if p.get('original'): cands.append(('wiki:'+wiki+':'+p.get('title',''), 'File:'+p['pageimage']))
        except Exception as e: print('ERR',k,wiki,e)
    try:
        r=get(f'https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=4&srsearch={urllib.parse.quote(en)}')
        for s in r.get('query',{}).get('search',[]): cands.append(('commons', s['title']))
    except Exception as e: print('ERR commons',k,e)
    seen=set(); res=[]
    for src,f in cands:
        if f in seen or not f.lower().endswith(('.jpg','.jpeg','.png','.webp')): continue
        seen.add(f)
        try:
            r=get('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=700&titles='+urllib.parse.quote(f))
            pg=list(r['query']['pages'].values())[0]; ii=(pg.get('imageinfo') or [None])[0]
            if not ii: continue
            lic=ii.get('extmetadata',{}).get('LicenseShortName',{}).get('value','')
            res.append({'src':src,'file':f,'w':ii['width'],'h':ii['height'],'thumb':ii.get('thumburl',''),'url':ii['url'],'lic':lic})
        except Exception as e: print('ERR info',k,f,e)
    out[k]=res
    print('C',k,len(res),[ (x['file'][:50],x['w'],x['h'],x['lic']) for x in res])
    # a sheet of the candidates
    ims=[]
    for x in res[:6]:
        try:
            b=urllib.request.urlopen(urllib.request.Request(x['thumb'] or x['url'],headers=H),timeout=30).read(); im=Image.open(io.BytesIO(b)).convert('RGB'); im.thumbnail((300,360)); ims.append(im)
            open(f"o/{k}-{len(ims)}.jpg",'wb').write(b)
        except Exception as e: print('ERR dl',k,e)
    if ims:
        s=Image.new('RGB',(300*len(ims),390),'white'); d=ImageDraw.Draw(s)
        for i,im in enumerate(ims): s.paste(im,(i*300,0)); d.text((i*300+5,368),f'{k}-{i+1}',fill='black')
        s.save(f'o/sheet-{k}.jpg',quality=80)
json.dump(out,open('o/cands.json','w'),ensure_ascii=False,indent=1)
