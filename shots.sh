set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
shot() { adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
# a first launch to fetch the site's data
run; sleep 40
# 2.10.163: the magnified page (words laid in edge-to-edge lines), in full screen too; the prayer page's photographed skies
run --es open page/293 --es msize 2; sleep 22; shot zoom2-293
run --es open page/293 --es msize 3; sleep 18; shot zoom3-293
run --es open page/293 --es msize 2 --ez mfull true; sleep 16; shot full-zoom2-293
run --es open prayer; sleep 20; shot prayer-a
adb shell input swipe 540 1700 540 500 400; sleep 2; shot prayer-b
adb shell input swipe 540 1700 540 500 400; sleep 2; shot prayer-c
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
