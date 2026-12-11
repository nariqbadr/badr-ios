set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; timeout 300 sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
true || timeout 300 python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
OFF=$(cut -d' ' -f1 shots/offset.txt); [ -z "$OFF" ] && OFF=0
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 40); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; [ $i = 12 ] && { adb shell svc wifi disable; sleep 3; adb shell svc wifi enable; }; sleep 8; done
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
# warm (data + the track) once
op "readplay/track-mxiv0lxgg6gr/180" "--es theme silver --es tj 0"; sleep 25
# 1) the band and the word's mark — sizes, themes, tajweed; Al-Najm, Al-Hashr, At-Taghabun
sh() { rec $1 12; }
op "readplay/track-mx93da4hxj9j/362" "--es theme silver --es tj 0"; sleep 12; sh najm-silver
op "readplay/track-mxiv0lxgg6gr/60" "--es theme silver --es tj 0"; sleep 12; sh hashr-silver
op "readplay/track-mxiv0lxgg6gr/60" "--es theme default --es tj 1"; sleep 12; sh hashr-default-tj
op "readplay/track-mxiv0lxgg6gr/60" "--es theme silver --es tj 0 --ef rsize 0.7"; sleep 12; sh hashr-small
op "readplay/track-mxiv0lxgg6gr/60" "--es theme silver --es tj 0 --ef rsize 1.5"; sleep 12; sh hashr-large
op "readplay/track-mxiv0lxgg6gr/250" "--es theme silver --es tj 0"; sleep 12; sh tagh-silver
op "readplay/track-mxiv0lxgg6gr/250" "--es theme light --es tj 1 --ef rsize 1.3"; sleep 12; sh tagh-light-tj
# «وضع الحفظ» on, the voice going past al-Hashr's last ayah (192 s) into at-Taghabun: the screen follows; ayah 24's number not alone
op "readplay/track-mxiv0lxgg6gr/180" "--es theme silver --es tj 0 --ez rhifz true"; sleep 4; rec hifz-cross 18
op "readplay/track-mxiv0lxgg6gr/186" "--es theme default --es tj 1"; sleep 6; rec hashr-end-tj 4
# the app in other languages (the Quran text stays right to left)
op "readplay/track-mxiv0lxgg6gr/60" "--es theme silver --es tj 0 --es lang en"; sleep 12; sh hashr-en
op "readplay/track-mxiv0lxgg6gr/250" "--es theme silver --es tj 0 --es lang ur"; sleep 12; sh tagh-ur
op "readplay/track-mxiv0lxgg6gr/100" "--es theme silver --es tj 0"; sleep 10; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es theme silver --es open player" > /dev/null; sleep 6; rec player 3
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d -s BZRD > shots/bzrd.txt 2>&1 || true
