set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 40); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; sleep 8; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell cmd appops set $P SCHEDULE_EXACT_ALARM allow 2>/dev/null
adb shell settings put system screen_off_timeout 15000
X="--ez shot true --es lang ar --ez makkah true"
st() { adb shell dumpsys audio | grep -iE "state:started|USAGE_ALARM" | head -3 | tr '\n' ' '; }
# warm: the adhan voices fetched
adb shell am start -W -n $P/.MainActivity $X > /dev/null; sleep 40
for key in maghrib isha fajr; do
  adb logcat -c
  adb shell am force-stop $P
  adb shell am start -W -n $P/.MainActivity $X --ei adhanin 8 --es alarmkind adhan --es alarmkey $key > /dev/null; sleep 2
  adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell input keyevent 223   # the screen off (sleep), the phone locked
  for t in 15 30 45 60 75; do sleep 15; echo "$key t+$t: $(st)" >> shots/adhan.txt; done
  adb logcat -d -s BZADHAN AdhanService >> shots/adhan-$key.txt
done
# the power button stops it
adb logcat -c; adb shell am force-stop $P
adb shell am start -W -n $P/.MainActivity $X --ei adhanin 8 --es alarmkind adhan --es alarmkey isha > /dev/null; sleep 2
adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell input keyevent 223
sleep 30; echo "before power: $(st)" >> shots/adhan.txt
adb shell input keyevent KEYCODE_POWER; sleep 4; echo "after power: $(st)" >> shots/adhan.txt
adb logcat -d -s BZADHAN >> shots/adhan-power.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
