set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; timeout 300 sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
true || timeout 300 python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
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
op "readplay/track-mxiv0lxgg6gr/60" "--es theme silver --es tj 0"; sleep 12; rec hashr-silver 6
op "readplay/track-mxiv0lxgg6gr/240" "--es theme silver --es tj 0"; sleep 12; rec taghabun-silver 6
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
