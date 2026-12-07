set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 60
i=0
for o in '#notices' home recitations quran adhkar prayer fiqh community library live about timeline imams widgets studio makerimage '#theme' '#lang' '#prayer' '#qibla' '#wird' player readtrack fadail search reciter collection kahf 'page/1' haram watch drawer friday quranSearch '#notices'; do
  i=$((i+1)); n=$(printf "%02d" $i)-$(echo "$o" | tr -d '#/')
  timeout 60 adb wait-for-device; echo "$n $(adb get-state 2>&1)" >> shots/state.txt
  timeout 15 adb shell am force-stop $P
  timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open '$o'" > /dev/null; sleep 14
  timeout 25 adb exec-out screencap -p > shots/$n.png
  adb shell input swipe 540 1700 540 700 500; sleep 3
  timeout 25 adb exec-out screencap -p > shots/$n-b.png
done
adb shell dumpsys package $P | grep versionName > shots/version.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d '*:E' | grep -i "bawazir\|AndroidRuntime\|ANR" | tail -200 > shots/errors.txt 2>&1 || true
