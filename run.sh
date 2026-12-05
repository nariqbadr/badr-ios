set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
unanr() { for t in 1 2 3; do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -oE 'text="(Wait|انتظار)"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '\[[0-9]+,[0-9]+\]' | head -1 | tr -d '[]' | tr ',' ' '); [ -z "$b" ] && return; adb shell input tap $b; sleep 5; done; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
dump() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > "shots/$1.xml"; }
# tap the Nth node whose text contains $1
tapn() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -F "text=\"" | grep -F "$1" | sed -n "${2:-1}p" | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | grep -oE '[0-9]+' | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )) && echo "tapped $*" >> shots/taps.txt || echo "no match" >> shots/taps.txt; }
open() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --ez cmdemo true --es theme silver --es open "$1" > /dev/null; sleep "$2"; unanr; }
# warm up (data, fonts)
open home 40
adb logcat -c
# «الدروس العلمية»: the series, one series, a lesson played
open fiqh 16; shot ls1-hub; dump ls1
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -F 'text="' | grep -F 'فقه' | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 ))
sleep 4; shot ls2-series
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -F 'text="' | grep -F 'مرئي' | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 - 200 )) $(( ($2+$4)/2 ))
sleep 6; shot ls3-video
open "imamAlerts" 12; shot ia1
adb logcat -d -b crash > shots/crash-ls.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
adb logcat -d | grep -iE "AndroidRuntime|FATAL|bawazir.*(Exception|Error)" | tail -100 > shots/log.txt 2>&1 || true
ls -la shots
