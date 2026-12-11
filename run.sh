set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
OFF=$(cut -d' ' -f1 shots/offset.txt)
# the analysis (its ayah timings) must be there before the mushaf can follow it
for i in $(seq 1 60); do
  r=$(curl -fsSL "https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=data&nocache=$RANDOM" | python3 -c "
import json,sys; d=json.load(sys.stdin); d=d.get('data',d); r=(d.get('readable') or {}).get('tracks')
ids=set(r if isinstance(r,list) else (r or {}).keys()); print('yes' if 'track-mxiv0lxgg6gr' in ids else 'no')")
  echo "ready $i $r" >> shots/wait.txt; [ "$r" = yes ] && break; sleep 30
done
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
SEC=$(python3 -c "print(max(0, round($OFF + 6.0, 1)))")
echo "start sec $SEC" >> shots/wait.txt
X="--ez shot true --es lang ar --es theme silver --es tj 1 --ez makkah true --es uname 'عبدالرحمن بدر'"
# warm the app (data, the track) then the real take
adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open 'mushafplay/track-mxiv0lxgg6gr/$SEC'" > /dev/null; sleep 25
adb logcat -c; adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open 'mushafplay/track-mxiv0lxgg6gr/$SEC'" > /dev/null; sleep 6
adb shell cat /proc/uptime > shots/mus-uptime.txt
adb shell screenrecord --time-limit 22 --bit-rate 16000000 /sdcard/m.mp4; sleep 2; adb pull /sdcard/m.mp4 shots/R-tajmus.mp4
adb logcat -d -s BZRD > shots/bzrd.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
