set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 4; fi; done; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
players() { adb shell dumpsys audio | sed -n '/players:/,/ducked players/p' | grep "state:started" | grep -oE "u/pid:[0-9/]+|usage=USAGE_[A-Z_]+" | paste -sd' ' -; }
run; sleep 70; noanr
adb shell run-as $P ls -la files/adhan > shots/adhan-files.txt 2>&1
test_case() {
  NAME=$1; OP=$2
  adb shell appops set $P SCHEDULE_EXACT_ALARM $OP
  adb shell appops get $P SCHEDULE_EXACT_ALARM >> shots/result.txt
  adb logcat -c
  run --ei adhanin 40; sleep 5
  adb shell input keyevent KEYCODE_HOME; sleep 3; adb shell am kill $P; sleep 2
  echo "== $NAME: process after kill: $(adb shell pidof $P)" >> shots/result.txt
  for t in 1 2 3 4 5 6 7 8 9 10; do sleep 10; p=$(players); if [ -n "$p" ]; then echo "  t=${t}0s playing: $p" >> shots/result.txt; break; fi; done
  echo "  services: $(adb shell dumpsys activity services $P | grep -c AdhanService)" >> shots/result.txt
  adb shell dumpsys notification --noredact | grep -E "pkg=$P" | grep -oE "id=[0-9]+|channel=[a-z_0-9]+" | paste -sd' ' - >> shots/result.txt
  adb exec-out screencap -p > shots/$NAME.png
  adb logcat -d | grep -iE "ForegroundService|AdhanService|FATAL|bz.test" | tail -8 >> shots/result.txt
  adb shell cmd notification cancel_all >/dev/null 2>&1; adb shell am force-stop $P; sleep 2
}
test_case denied deny
test_case allowed allow
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
