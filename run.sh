set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 40
for k in "track:track-mxgorv8gamty" "track:track-1" "watch:track-mvx1cimsbi0b" "reciter:badr" "live" "app" "ayah"; do
  timeout 15 adb shell am force-stop $P
  timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home --es sharetest '$k'" > /dev/null; sleep 22
  n=$(echo "$k" | tr ':' '-'); timeout 25 adb exec-out screencap -p > shots/S-$n.png
  adb shell input keyevent KEYCODE_BACK
done
# English too
timeout 15 adb shell am force-stop $P
timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang en --es open home --es sharetest 'track:track-1'" > /dev/null; sleep 22
timeout 25 adb exec-out screencap -p > shots/S-en-track.png
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
