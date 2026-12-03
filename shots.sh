set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
players() { adb shell dumpsys audio | sed -n '/players:/,/ducked players/p' | grep -E "state:started|usage=USAGE_(NOTIFICATION|ALARM|MEDIA)" | grep -i "started" | head -5; }
run; sleep 40
# A) «قيام الليل» notification with its voice: is it heard, and does it stop with the power key?
adb shell am broadcast -n $P/.prayer.AdhanReceiver --es kind notify --es key qiyam --es name x > /dev/null; sleep 3
{ echo "== qiyam after 3s"; players; adb shell dumpsys audio | grep -c "state:started"; } >> shots/notif.txt
adb shell input keyevent KEYCODE_POWER; sleep 3
{ echo "== qiyam 3s after power"; players; } >> shots/notif.txt
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
adb shell cmd notification cancel_all 2>/dev/null; adb shell service call notification 1 >/dev/null 2>&1
# B) the adhan (service, alarm stream): starts, and stops with the power key
adb shell am broadcast -n $P/.prayer.AdhanReceiver --es kind adhan --es key dhuhr --es name x > /dev/null; sleep 12
{ echo "== adhan after 12s"; players; adb shell dumpsys activity services $P | grep -c AdhanService; } >> shots/notif.txt
adb exec-out screencap -p > shots/adhan.png
adb shell input keyevent KEYCODE_POWER; sleep 3
{ echo "== adhan 3s after power"; players; adb shell dumpsys activity services $P | grep -c "AdhanService"; } >> shots/notif.txt
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2
# C) the iqama (no voice chosen): the notification with the alert sound
adb shell am broadcast -n $P/.prayer.AdhanReceiver --es kind iqama --es key dhuhr --es name x > /dev/null; sleep 3
{ echo "== iqama after 3s"; players; adb shell dumpsys notification --noredact | grep -E "pkg=$P.*id=71|channel=" | grep -m3 -i "iqama\|id=71"; } >> shots/notif.txt
adb logcat -d | grep -iE "AdhanService|AndroidRuntime" | tail -20 > shots/notif-log.txt
# D) the mushaf: tajweed on, reading along page 7 (colours kept on the ayah being read; the legend; «مد لازم» colour)
run --es tj 1 --es theme dark --es open page/7 --es msize 1 --ei mplay 40; sleep 14
adb exec-out screencap -p > shots/p7-dark-read.png
run --es tj 1 --es theme parchment --es open page/7 --es msize 1 --ei mplay 40; sleep 14
adb exec-out screencap -p > shots/p7-light-read.png
# E) the radio still plays
adb logcat -c; run --es open live --ez radioplay true; sleep 25
adb shell dumpsys media_session | grep -m3 "state=PlaybackState" > shots/radio.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
