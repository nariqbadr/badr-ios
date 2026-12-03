set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 40
adb logcat -c
run --es open live --ez radioplay true; sleep 25
adb exec-out screencap -p > shots/radio-25s.png
sleep 15
adb exec-out screencap -p > shots/radio-40s.png
adb logcat -d > shots/logcat-radio.txt
grep -iE "ExoPlayerImplInternal|PlaybackException|InvalidResponseCode|Cleartext" shots/logcat-radio.txt | head -40 > shots/radio-errors.txt
adb shell dumpsys media_session | grep -B2 -A3 "bawazir" | grep -iE "state=" | head -5 > shots/session.txt
adb shell am force-stop $P
# the reading highlight moving between ayat: recorded
run --es tj 1 --es theme parchment --es open page/2 --es msize 1 --ei mplay 8; sleep 8
adb shell screenrecord --time-limit 20 --bit-rate 8000000 /sdcard/hl.mp4; adb pull /sdcard/hl.mp4 shots/hl.mp4
run --es tj 1 --es theme dark --es open page/7 --es msize 2 --ei mplay 50; sleep 8
adb shell screenrecord --time-limit 20 --bit-rate 8000000 /sdcard/hl2.mp4; adb pull /sdcard/hl2.mp4 shots/hl2-z2.mp4
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
