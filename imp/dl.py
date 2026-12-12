import json, urllib.request, urllib.parse, os, time
H={'User-Agent':'BadrTilawatBot/1.0 (https://bawazirquran.com)'}
L={'khayyat':["Usama Khayyat, Imam and Khatib.png"],'maher':["Maher Al Mueaqly.jpg","Mahir Al-Muaiqly.png"],
'sudais':["Abdul-Rahman Al-Sudais (Cropped, 2011).jpg"],'juhany':["Abdullah Al Juhany (Cropped).png"],
'ghazzawi':["Faisal bin Jameel Ghazzawi 1, Masjid al-Haram.png","Faisal bin Jameel Ghazzawi 2, Masjid al-Haram.png"],
'muhanna':["Khalid al-Muhanna.png"],'buayjan':["Abdullah_Al-Baijan.jpg","Abdullah bin Abdur Rahman Al-Buayjan Imam of Masjid an-Nabawi meets Sheikh Hasina 2023-10-29 (PID-0012739).jpg"],
'hudhaifi':["Ahmad Ali al-Hudhaify 2.png","Ahmad Ali al-Hudhaify 1.png"],'qasim':["Abdulmohsen Al-Qasim 1.png","Abdulmohsen Al-Qasim 3.png","الشيخ_عبدالمحسن_القاسم.jpg"],
'qarafi':["Al_Qarafi.png","Abdullah Al-Qarafi 2026.png"],'budair':["Salah Ibn Mohammed Al Budair.jpg"],'alihudhaifi':["Ali al-Hudhayfi.jpg"],
'maghamsi':["Saleh Al-Maghamsi 1.png","Saleh Al-Maghamsi 2.png","Saleh Al-Maghamsi 3.png"],'barhaji':["Muhammad Barhaji.png"],
'thubaiti':["Abdulbari ath-Thubaity delivering sermon at Prophet's Mosque Medina.jpg"],'humaid':["Salih bin Abdullah al-Humaid.jpg"]}
os.makedirs('p',exist_ok=True); meta={}
for k,fs in L.items():
    for i,f in enumerate(fs):
        for t in range(4):
            try:
                r=json.load(urllib.request.urlopen(urllib.request.Request('https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&titles='+urllib.parse.quote('File:'+f),headers=H),timeout=30))
                ii=list(r['query']['pages'].values())[0]['imageinfo'][0]; em=ii.get('extmetadata',{})
                b=urllib.request.urlopen(urllib.request.Request(ii['url'],headers=H),timeout=60).read()
                ext=os.path.splitext(ii['url'])[1].lower(); fn=f'p/{k}-{i+1}{ext}'; open(fn,'wb').write(b)
                meta[fn]={'file':f,'page':ii.get('descriptionurl',''),'lic':em.get('LicenseShortName',{}).get('value',''),'artist':em.get('Artist',{}).get('value','')[:200]}
                print('OK',fn,len(b)); break
            except Exception as e:
                print('retry',k,f,e); time.sleep(8*(t+1))
        time.sleep(4)
json.dump(meta,open('p/meta.json','w'),ensure_ascii=False,indent=1)
