set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
grant() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done; }
grant
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
adb shell cmd locale set-app-locales $P --locales ar || true
run --es tj 1 --es theme parchment; sleep 45
# F) the page follows the recitation: page 7 enlarged, from al-Baqarah 42 (g 49) on, past 44 -> 45
adb logcat -c
run --es tj 1 --es theme parchment --es open page/7 --es msize 1.5 --ei mplay 49; sleep 12
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do sleep 6; shot follow15-$i; done
adb logcat -d | grep -E "BZFOLLOW" > shots/follow15.txt
adb logcat -c
run --es tj 1 --es theme parchment --es open page/7 --es msize 2 --ei mplay 49; sleep 12
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 7; shot follow2-$i; done
adb logcat -d | grep -E "BZFOLLOW" > shots/follow2.txt
# A) the pages: header, title, page number, legend (light and dark)
for pg in 1 2 3 50 106 293 426 600 604; do run --es tj 1 --es theme parchment --es open page/$pg --es msize 1; sleep 20; shot p-$pg; done
for pg in 1 426; do run --es tj 1 --es theme dark --es open page/$pg --es msize 1; sleep 20; shot d-$pg; done
run --es tj 0 --es theme parchment --es open page/106 --es msize 1; sleep 20; shot p-106-notj
run --es tj 1 --es theme parchment --es open page/426 --es msize 2; sleep 20; shot z2-426
# C) full screen: an ayah's menu
run --es tj 1 --es theme parchment --es open page/1 --es msize 1 --ez mfull true --ei tapayah 5; sleep 24; shot full-menu-1
run --es tj 1 --es theme parchment --es open page/426 --es msize 1 --ez mfull true; sleep 22; shot full-426
# E) the other screens
for t in home prayer recitations adhkar community library; do run --es theme parchment --es open $t; sleep 18; shot s-$t; done
run --es theme dark --es open home; sleep 18; shot sd-home
adb shell cmd locale set-app-locales $P --locales en || true
for t in home prayer quran; do run --es theme parchment --es open $t; sleep 20; shot en-$t; done
run --es tj 1 --es theme parchment --es open page/426 --es msize 1; sleep 20; shot en-p426
adb shell cmd locale set-app-locales $P --locales ur || true
for t in home prayer; do run --es theme parchment --es open $t; sleep 20; shot ur-$t; done
run --es tj 1 --es theme parchment --es open page/1 --es msize 1; sleep 20; shot ur-p1
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
