set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; timeout 300 sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
pip install -q numpy >/dev/null 2>&1; timeout 300 python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
OFF=$(cut -d' ' -f1 shots/offset.txt); [ -z "$OFF" ] && OFF=0
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 30); do adb shell ping -c1 -W3 bawazirquran.com >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es lang ar --ez makkah true"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X $2 --es open '$1'" > /dev/null; }
rec() { adb shell screenrecord --time-limit $2 --bit-rate 10000000 /sdcard/r.mp4; sleep 1; adb pull /sdcard/r.mp4 shots/$1.mp4; adb shell rm /sdcard/r.mp4; }
# warm (data + the track) once
op "readplay/track-mxiv0lxgg6gr/180" "--es theme silver --es tj 0"; sleep 25
# 1) the band (silver, no tajweed): Al-Najm and Al-Hashr
op "readplay/track-mx93da4hxj9j/362" "--es theme silver --es tj 0"; sleep 12; rec najm-silver 6
op "readplay/track-mxiv0lxgg6gr/60" "--es theme default --es tj 1"; sleep 12; rec hashr-light-tj 6
# 2) the next surah by itself: Al-Hashr to 192 s, At-Taghabun from 232 s
op "readplay/track-mxiv0lxgg6gr/183" "--es theme silver --es tj 0"; sleep 6; rec next 62
# 3) the open player: the buttons' row and the tools under it; then the chapters sheet
op "readplay/track-mxiv0lxgg6gr/100" "--es theme silver --es tj 0"; sleep 10; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es theme silver --es open player" > /dev/null; sleep 6; rec player 4
op "player" "--es theme silver"; sleep 14; rec player-first 4
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/player-u.xml
b=$(grep -o '<node[^>]*text="سورة[^"]*من[^"]*"[^>]*>' shots/player-u.xml | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' ')
set -- $b; [ -n "$4" ] && { adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); sleep 3; rec chapters 3; }
# 4) the Tajweed mushaf following Sheikh Badr's Hashr at the ad's place (the ad's excerpt starts at OFF in this recording)
SEC=$(python3 -c "print(max(0, round($OFF - 1.0, 1)))"); echo "tj sec $SEC" > shots/tj.txt
adb logcat -c; op "mushafplay/track-mxiv0lxgg6gr/$SEC" "--es theme silver --es tj 1"; sleep 6
adb shell cat /proc/uptime > shots/mus-uptime.txt; rec R-tajmus 24; adb logcat -d -s BZRD > shots/bzrd.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
