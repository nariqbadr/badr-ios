set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
grant() { for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done; }
grant
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr $1; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
loc() { adb shell cmd locale set-app-locales $P --locales $1 || true; }
loc ar
run --es theme light --es tj 1; sleep 45
for pg in 1 2 3 50 106 293 426 600 604; do run --es theme light --es tj 1 --es open page/$pg --es msize 1; sleep 20; shot ar-m$pg-light; done
for pg in 1 426; do run --es theme dark --es tj 0 --es open page/$pg --es msize 1; sleep 20; shot ar-m$pg-dark-plain; done
for pg in 1 426; do run --es theme light --es tj 1 --es open page/$pg --es msize 2; sleep 20; shot ar-m$pg-z2; done
run --es theme light --es tj 1 --es open page/1 --es msize 1 --ez mfull true; sleep 22; shot ar-full1; adb shell input tap 540 1500; sleep 4; shot ar-full1-tap
run --es theme dark --es tj 1 --es open page/426 --es msize 1 --ez mfull true; sleep 22; shot ar-full426; adb shell input tap 540 1200; sleep 4; shot ar-full426-tap
run --es theme light --es tj 1 --es open page/426 --es msize 1; sleep 20; adb shell input tap 960 420; sleep 3; shot ar-m426-more
for o in home prayer recitations adhkar community; do run --es theme light --es open $o; sleep 18; shot ar-$o; done
loc en
run --es theme dark; sleep 30
for o in home prayer recitations; do run --es theme dark --es open $o; sleep 18; shot en-$o; done
run --es theme dark --es tj 1 --es open page/1 --es msize 1; sleep 20; shot en-m1
loc ur
run --es theme light; sleep 30
for o in home prayer; do run --es theme light --es open $o; sleep 18; shot ur-$o; done
run --es theme light --es tj 1 --es open page/426 --es msize 1; sleep 20; shot ur-m426
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
