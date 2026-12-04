set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
sleep 5
# What's New, scrolled through, on a normal phone and on a small narrow one
shoot() {
  adb shell am force-stop $P; adb shell am start -W -n $P/.MainActivity --ez shot true --es open whatsnew > /dev/null; sleep 40
  for k in 1 2 3 4 5 6 7; do adb exec-out screencap -p > "shots/wn-$1-$k.png"; adb shell input swipe 540 1700 540 700 500; sleep 3; done
}
shoot normal
adb shell wm size 720x1280; adb shell wm density 320; sleep 3
shoot small
adb shell wm size reset; adb shell wm density reset
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
