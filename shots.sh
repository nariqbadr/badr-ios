set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell appops set $P SCHEDULE_EXACT_ALARM allow
adb shell settings put system screen_off_timeout 600000
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 4; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
players() { adb shell dumpsys audio | sed -n '/players:/,/ducked players/p' | grep "state:started" | grep -oE "usage=USAGE_[A-Z_]+" | sort -u | paste -sd' ' -; }
notes() { adb shell dumpsys notification --noredact | grep "NotificationRecord" | grep "pkg=$P" | grep -oE "id=[0-9]+|channel=[a-z_0-9]+" | paste -sd' ' -; }
R=shots/result.txt
run; sleep 70; noanr
# kind key state: locked = screen off + app killed; home = screen on, app in background (killed); app = app open in front
tcase() {
  K=$1; KEY=$2; ST=$3
  adb shell cmd notification cancel_all >/dev/null 2>&1; adb logcat -c
  run --ei adhanin 25 --es alarmkind $K --es alarmkey $KEY; sleep 4
  case $ST in
    locked) adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell am kill $P; adb shell input keyevent KEYCODE_SLEEP ;;
    home) adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell am kill $P ;;
    app) : ;;
  esac
  first=""; for t in $(seq 1 30); do sleep 2; p=$(players); if [ -n "$p" ]; then first="$((t*2))s $p"; break; fi; n=$(notes); if [ -n "$n" ] && [ $t -gt 18 ]; then break; fi; done
  sleep 1; nt=$(notes)
  sleep 20; later=$(players)
  echo "$K/$ST: sound@ $first | +20s: $later | notes: $nt | screen: $(adb shell dumpsys power | grep -m1 -oE 'mWakefulness=[A-Za-z]+')" >> $R
  if [ "$K" = adhan ]; then adb exec-out screencap -p > shots/adhan-$ST.png; adb shell input keyevent KEYCODE_POWER; sleep 3; echo "   after power key: [$(players)] notes: $(notes)" >> $R; fi
  adb logcat -d | grep -iE "FGS|ForegroundService|AdhanService|FATAL EXCEPTION" | grep -v "^--" | tail -3 | cut -c1-220 >> $R
  adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 1
  adb shell cmd notification cancel_all >/dev/null 2>&1; adb shell am force-stop $P; sleep 2
}
for st in locked home app; do
  tcase adhan dhuhr $st
  tcase iqama dhuhr $st
  tcase salawat x $st
  tcase notify qiyam $st
done
# the phone on vibrate: the adhan still sounds (on unless turned off), on the alarm's volume
adb shell cmd audio set-ringer-mode VIBRATE >> $R 2>&1 || true
echo "ringer: $(adb shell dumpsys audio | grep -m1 -oE 'mRingerMode=[A-Z_]+')" >> $R
tcase adhan dhuhr locked
tcase iqama dhuhr locked
adb shell cmd audio set-ringer-mode NORMAL >/dev/null 2>&1 || true
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
