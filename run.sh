set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
shot() { n=$1; shift; timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar $*" > /dev/null; sleep 15; timeout 25 adb exec-out screencap -p > shots/$n.png; }
for v in 206 208; do
  [ $v = 206 ] && adb install -r app206.apk > shots/install$v.txt 2>&1 || { adb uninstall $P; adb install -r app.apk > shots/install$v.txt 2>&1; }
  timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 50
  shot $v-1prayer "--es open '#prayer'"; shot $v-2qibla "--es open '#qibla'"; shot $v-3notices "--es open '#notices'"
  timeout 20 adb logcat -d '*:E' | grep -E "ANR in" > shots/anr$v.txt; adb logcat -c
done
