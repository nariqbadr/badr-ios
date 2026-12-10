set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
which ffmpeg >/dev/null || (sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1)
# «صمّم آية»: a video made as a person makes it, then its size
adb logcat -c
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open makervideo" > /dev/null
t=0; while [ $t -lt 560 ]; do sleep 10; t=$((t+10)); [ $t -eq 40 ] && timeout 25 adb exec-out screencap -p > shots/mk-40.png; adb logcat -d -s BZMK | grep -qE "video done|video failed" && break; done
echo "after ${t}s" > shots/maker.txt
timeout 25 adb exec-out screencap -p > shots/mk-end.png
adb logcat -d -s BZMK:* AndroidRuntime:E | tail -30 >> shots/maker.txt
V=$(adb shell "ls -t /data/data/$P/cache/maker-out/*.mp4 2>/dev/null | head -1" | tr -d '\r')
[ -n "$V" ] && adb pull "$V" shots/maker.mp4
ffprobe -v error -show_entries format=duration,bit_rate,size:stream=codec_name,width,height,bit_rate -of default=nw=1 shots/maker.mp4 >> shots/maker.txt 2>&1
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
