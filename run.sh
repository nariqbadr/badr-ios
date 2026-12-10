set -x
P=com.bawazirquran.app
mkdir -p shots
# the latest post with a video, from the site
curl -s "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=c_feed&tab=latest&before=0" > shots/feed.json
python3 - > shots/post.txt <<'PY'
import json
j=json.load(open('shots/feed.json'))
for it in j.get('items',[]):
    p=it['post']
    for m in p.get('media') or []:
        if m.get('type')=='video':
            print(p['id'], m.get('url'), m.get('w'), m.get('h')); raise SystemExit
PY
cat shots/post.txt
ID=$(cut -d' ' -f1 shots/post.txt); URL=$(cut -d' ' -f2 shots/post.txt)
curl -sIL "$URL" > shots/video-head.txt
curl -sL "$URL" -o v.mp4; ls -la v.mp4 > shots/video-size.txt
(which ffprobe && ffprobe -v error -show_entries format=duration,bit_rate,size:stream=codec_name,profile,width,height,r_frame_rate,bit_rate,pix_fmt,level -of default=nw=1 v.mp4) > shots/ffprobe.txt 2>&1
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -o "<node[^>]*text=\"$1\"[^>]*>" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 20
tapt "Later"; sleep 5; tapt "Later"; sleep 3
timeout 40 adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/community/p/$ID $P > /dev/null; sleep 15
tapt "Later"; sleep 3
timeout 25 adb exec-out screencap -p > shots/V-0.png
# where the video's black box is: its middle is the play button
timeout 25 adb exec-out screencap > raw.bin
python3 - > shots/tap.txt <<'PY'
import struct
d=open('raw.bin','rb').read(); w,h,f=struct.unpack('<III',d[:12]); off=len(d)-w*h*4
px=d[off:]
rows=[]
for y in range(0,h,4):
    r=px[y*w*4:(y+1)*w*4]; n=0; xs=[]
    for x in range(0,w,4):
        i=x*4
        if r[i]<6 and r[i+1]<6 and r[i+2]<6: n+=1; xs.append(x)
    if n>w//4//3: rows.append((y,min(xs),max(xs)))
rows=[r for r in rows if r[0]>250]
if rows:
    y0=rows[0][0]; y1=y0
    for r in rows:
        if r[0]-y1<=12: y1=r[0]
        else: break
    print((rows[0][1]+rows[0][2])//2, (y0+y1)//2, y0, y1)
else: print("none")
PY
cat shots/tap.txt
set -- $(cat shots/tap.txt)
# record from the tap: 45 seconds
adb shell screenrecord --time-limit 45 --bit-rate 6000000 /sdcard/rec.mp4 &
RP=$!; sleep 1
[ "$1" != "none" ] && adb shell input tap $1 $2
sleep 46; wait $RP; sleep 2
adb pull /sdcard/rec.mp4 shots/play.mp4
timeout 25 adb exec-out screencap -p > shots/V-1.png
adb logcat -d -v time | grep -iE "MediaPlayer|NuPlayer|VideoView|Codec|buffering|OMX|c2\." | tail -150 > shots/media-log.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
