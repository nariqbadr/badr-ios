set -x
P=com.bawazirquran.app
mkdir -p shots
ID=106
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done; adb shell ping -c1 -W3 8.8.8.8 > shots/net.txt 2>&1
adb install -r app.apk > shots/install.txt 2>&1
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -o "<node[^>]*text=\"$1\"[^>]*>" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
findbox() { timeout 25 adb exec-out screencap > raw.bin; python3 - <<'PY'
import struct
d=open('raw.bin','rb').read(); w,h,f=struct.unpack('<III',d[:12]); off=len(d)-w*h*4; px=d[off:]
rows=[]
for y in range(0,h,4):
    r=px[y*w*4:(y+1)*w*4]; xs=[x for x in range(0,w,4) if r[x*4]<6 and r[x*4+1]<6 and r[x*4+2]<6]
    if len(xs)>w//4//3: rows.append((y,min(xs),max(xs)))
rows=[r for r in rows if 250<r[0]<h-300]
if rows:
    y0=rows[0][0]; y1=y0
    for r in rows:
        if r[0]-y1<=12: y1=r[0]
        else: break
    xa,xb=rows[0][1],rows[0][2]; sx=sy=n=0
    bw=xb-xa
    for y in range(y0,min(y1,h-520),2):
        r=px[y*w*4:(y+1)*w*4]
        for x in range(xa+int(bw*0.35),xb-int(bw*0.35),2):
            i=x*4
            if r[i]>170 and r[i+1]>170 and r[i+2]>170: sx+=x; sy+=y; n+=1
    if n: print(sx//n, sy//n, y0, y1)
    else: print((xa+xb)//2, (y0+y1)//2, y0, y1)
else: print("none")
PY
}
rec() { # $1 name: record 40 s from the tap on the play button
  findbox > shots/$1-tap.txt; cat shots/$1-tap.txt; set -- $1 $(cat shots/$1-tap.txt)
  adb shell screenrecord --time-limit 40 --bit-rate 6000000 /sdcard/$1.mp4 & RP=$!; sleep 1
  [ "$2" != "none" ] && adb shell input tap $2 $3
  sleep 20; adb shell input tap $2 $(( $3 + 200 )); sleep 21; wait $RP; sleep 2
  adb pull /sdcard/$1.mp4 shots/$1.mp4
}
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 20
tapt "Later"; sleep 5; tapt "Later"; sleep 3
# the feed: play the video, then open its post — the video goes on (as on X)
timeout 40 adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/community $P > /dev/null; sleep 15
adb shell input swipe 540 1700 540 700 600; sleep 2; adb shell input swipe 540 1700 540 1100 600; sleep 3
timeout 25 adb exec-out screencap -p > shots/feed-0.png
findbox > shots/tap.txt; cat shots/tap.txt; set -- $(cat shots/tap.txt)
adb shell screenrecord --time-limit 60 --bit-rate 6000000 /sdcard/x.mp4 & RP=$!; sleep 1
adb shell input tap $1 $2; sleep 15
timeout 25 adb exec-out screencap -p > shots/feed-1.png
adb shell input tap 800 $(( $3 - 50 )); sleep 4
timeout 25 adb exec-out screencap -p > shots/post-1.png; sleep 5; timeout 25 adb exec-out screencap -p > shots/post-1b.png; sleep 5
timeout 25 adb exec-out screencap -p > shots/post-2.png
adb shell input keyevent KEYCODE_BACK; sleep 8
timeout 25 adb exec-out screencap -p > shots/back-1.png; sleep 6; timeout 25 adb exec-out screencap -p > shots/back-2.png
wait $RP; sleep 2; adb pull /sdcard/x.mp4 shots/x.mp4
adb logcat -d -v time | grep -iE "ExoPlayer|PlaybackException" | grep -iE "error|exception" | tail -60 > shots/err-log.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
