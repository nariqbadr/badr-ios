set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell "setprop persist.sys.locale ar-EG; setprop ctl.restart zygote"; sleep 40
adb wait-for-device
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
adb shell wm size > shots/size.txt; adb shell wm density >> shots/size.txt
shot() { timeout 20 adb exec-out screencap -p > "shots/$1.png"; }
open() { timeout 15 adb shell am force-stop $P; timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es theme silver --es open "$1" > /dev/null; sleep "$2"; }
swipe_up() { W=$(timeout 10 adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); w=${W%x*}; h=${W#*x}; timeout 10 adb shell input swipe $((w/2)) $((h*3/4)) $((w/2)) $((h/4)) 500; sleep 2; }
alive() { timeout 10 adb shell echo ok >/dev/null 2>&1 || { echo "DEVICE GONE at $1" >> shots/notes.txt; exit 0; }; }
open home 40
for pg in home recitations quran page/50 adhkar readtrack; do
  alive $pg; n=$(echo $pg | tr '/' '-')
  open $pg 10; shot "$n-a"; swipe_up; shot "$n-b"
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d | grep -iE "AndroidRuntime|FATAL" | tail -60 > shots/log.txt 2>&1 || true
