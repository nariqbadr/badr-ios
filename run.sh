set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
( for i in $(seq 1 600); do adb emu geo fix 39.8262 21.4225 >/dev/null 2>&1; sleep 3; done ) &
GEO=$!
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
go() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es tj "$4" --es open "$2" > /dev/null; sleep "$3"; unanr; sleep 3; adb exec-out screencap -p > "shots/$1.png"; }
sc() { # name, extra flags
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true $2 --es open intro > /dev/null; sleep 5; adb exec-out screencap -p > "shots/$1-i1.png"; sleep 3; adb exec-out screencap -p > "shots/$1-i2.png"
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true $2 --es open home > /dev/null; sleep 25; unanr; sleep 2; adb exec-out screencap -p > "shots/$1-home.png"
}
adb shell am start -W -n $P/.MainActivity --ez shot true --es open home > /dev/null; sleep 40; unanr
adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open home > /dev/null; sleep 40; unanr
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -F "$1" | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1 | grep -oE '[0-9]+' | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )) && echo "tapped $1" >> shots/taps.txt || echo "no $1" >> shots/taps.txt; }
adb logcat -c
# «صمّم آية»: a picture, then a video, made by the app itself and saved
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open makerimage > /dev/null; sleep 12; unanr; adb exec-out screencap -p > shots/mk-1-image.png
sleep 20; adb exec-out screencap -p > shots/mk-2-image-saved.png
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open makervideo > /dev/null; sleep 12; unanr; adb exec-out screencap -p > shots/mk-3-video.png
sleep 40; adb exec-out screencap -p > shots/mk-4-video-working.png
sleep 60; adb exec-out screencap -p > shots/mk-5-video-done.png
adb logcat -d -s BZMK > shots/maker-log.txt 2>&1
adb shell ls -la /sdcard/Pictures /sdcard/Movies /sdcard/DCIM 2>&1 | grep -i -E 'badr|bz|mp4|png|jpg' | head -20 > shots/saved-files.txt
# «اقرأ واستمع واحفظ»: the page, the memorising mode, then playing
adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open readtrack > /dev/null; sleep 20; unanr; adb exec-out screencap -p > shots/rd-1.png
tapt 'وضع الحفظ'; sleep 3; adb exec-out screencap -p > shots/rd-2-hifz.png
tapt 'فتح خيارات الحفظ'; sleep 3; adb exec-out screencap -p > shots/rd-3-options.png
tapt 'تشغيل'; sleep 15; adb exec-out screencap -p > shots/rd-4-playing.png
sleep 15; adb exec-out screencap -p > shots/rd-5-playing.png
adb shell wm size > shots/size.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
kill $GEO 2>/dev/null || true
ls -la shots
