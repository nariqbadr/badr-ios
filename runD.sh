set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; timeout 300 sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
true || timeout 300 python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
OFF=$(cut -d' ' -f1 shots/offset.txt); [ -z "$OFF" ] && OFF=0
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 60); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; if [ $i = 15 ] || [ $i = 35 ]; then adb shell svc wifi disable; adb shell svc data disable; sleep 4; adb shell svc wifi enable; adb shell svc data enable; fi; sleep 8; done
[ -f shots/net.txt ] || { echo "NO NETWORK" > shots/net-fail.txt; exit 0; }
adb shell getprop net.dns1 > shots/dns.txt; adb shell dumpsys connectivity | grep -m3 -i "NetworkAgentInfo" >> shots/dns.txt
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es lang ar --ez makkah true"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X $2 --es open '$1'" > /dev/null; }
rec() { adb shell screenrecord --time-limit $2 --bit-rate 10000000 /sdcard/r.mp4; sleep 1; adb pull /sdcard/r.mp4 shots/$1.mp4; adb shell rm /sdcard/r.mp4; }
adb logcat -G 16M || true
adb shell getprop ro.build.version.release > shots/android.txt; adb shell wm size >> shots/android.txt; adb shell wm density >> shots/android.txt
X="--ez shot true --es lang ar --ez makkah true"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X $2 --es open '$1'" > /dev/null; }
cap() { timeout 30 adb exec-out screencap -p > shots/$1.png; }
T=track-mxiv0lxgg6gr
op "readplay/$T/180" "--es theme silver --es tj 1"; sleep 25
for c in "readsr/64/14|--es theme silver --es tj 1|taghabun-tj" "readsr/55/1|--es theme silver --es tj 1|rahman-tj" "readsr/55/1|--es theme silver --es tj 0|rahman-plain" \
         "readsr/59/18|--es theme default --es tj 1 --ef rsize 1.3|hashr-tj13" "readsr/20/1|--es theme silver --es tj 1 --ef rsize 1.2|taha-tj12" \
         "readsr/2/255|--es theme default --es tj 1 --ef rsize 0.9|baqarah-tj09" "readplay/$T/60|--es theme silver --es tj 1|hashr-play-tj" "readsr/64/14|--es theme silver --es tj 0|taghabun-plain"; do
  IFS='|' read -r o a n <<< "$c"; adb shell log -t BZRD "=== $n"; op "$o" "$a"; sleep 14; cap "$n"
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d -s BZRD > shots/bzrd.txt 2>&1 || true
