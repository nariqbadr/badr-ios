set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
for perm in ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION POST_NOTIFICATIONS; do adb shell pm grant $P android.permission.$perm || true; done
shot() { timeout 20 adb exec-out screencap -p > "shots/$1.png"; }
alive() { timeout 10 adb shell echo ok >/dev/null 2>&1 || { echo "DEVICE GONE at $1" >> shots/notes.txt; exit 0; }; }
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 45
for x in ar:518:dark ar:518:stars ar:518:marble ar:518:sky ar:518:nightblue ar:2:light ar:300:maroon ar:604:silver en:518:dark en:518:parchment; do IFS=: read lg pg th <<< "$x"
  alive $x
  timeout 15 adb shell am force-stop $P
  timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang $lg --es theme $th --ez mfull true --es msize 1 --es open "page/$pg" > /dev/null; sleep 14; timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null; sleep 2
  shot "MF-$lg-$pg-$th"
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
