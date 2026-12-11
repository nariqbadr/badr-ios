set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 60); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; [ $i = 20 ] && { adb shell svc wifi disable; sleep 3; adb shell svc wifi enable; }; sleep 8; done
[ -f shots/net.txt ] || echo "NO NETWORK" > shots/net.txt
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell cmd appops set $P SCHEDULE_EXACT_ALARM allow 2>/dev/null
adb shell settings put system screen_off_timeout 15000
adb shell locksettings set-disabled false 2>/dev/null
X="--ez shot true --es lang ar --ez makkah true"
playing() { adb shell dumpsys audio | grep -c "state:started attr:AudioAttributes: usage=USAGE_ALARM"; }
adb shell am start -W -n $P/.MainActivity $X > /dev/null; sleep 40   # the adhan voices fetched
# one case: $1 prayer, $2 state (off = locked, screen off | on = home screen, screen on | app = the app open), $3 press power at (s, 0 = never)
one() {
  adb logcat -c; adb shell am force-stop $P; sleep 2
  adb shell input keyevent KEYCODE_WAKEUP; sleep 1; adb shell wm dismiss-keyguard; sleep 1
  adb shell am start -W -n $P/.MainActivity $X --ei adhanin 10 --es alarmkind adhan --es alarmkey $1 > /dev/null; sleep 2
  case $2 in off) adb shell input keyevent KEYCODE_HOME; sleep 1; adb shell input keyevent KEYCODE_SLEEP;; on) adb shell input keyevent KEYCODE_HOME;; app) ;; esac
  sleep 12   # the adhan starts at 10 s
  r="$1 $2:"
  for t in 10 25 40 60 90; do
    if [ "$3" != 0 ] && [ $t -ge $3 ] && [ -z "$pressed" ]; then adb shell input keyevent KEYCODE_POWER; pressed=1; sleep 3; r="$r [power]"; fi
    sleep 10; r="$r t+$t=$(playing)"
  done; pressed=
  echo "$r" >> shots/adhan.txt
  adb logcat -d -s BZADHAN | grep -v "^-" | grep -iE "play|voice|file|fail|error" | head -5 | sed "s/^/   # /" >> shots/adhan.txt
  adb logcat -d -s BZADHAN | grep -v "^-" | grep -viE "play|voice|file|fail|error" | sed "s/^/   /" >> shots/adhan.txt
}
for p in dhuhr asr maghrib; do for s in off on app; do one $p $s 0; done; done
for p in asr fajr; do for s in off on app; do one $p $s 25; done; done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
