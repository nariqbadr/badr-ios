set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 60
shot() { n=$1; shift; timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar $*" > /dev/null; sleep 16; timeout 25 adb exec-out screencap -p > shots/$n.png; }
shot 01-maker "--es open maker --es mk '24|35|36|night|fade|بدر التركي'"
adb shell input swipe 540 1500 540 1000 400; sleep 4; timeout 25 adb exec-out screencap -p > shots/01-maker-b.png
shot 02-community "--es open community --es sug nariq,mb1234567,testnariq --es sugblue testnariq"
sleep 6; timeout 25 adb exec-out screencap -p > shots/02-community-c.png
i=2
for o in home recitations quran adhkar prayer fiqh community library live about timeline imams widgets studio '#notices' '#theme' '#lang' '#prayer' '#qibla' player readtrack fadail search reciter collection kahf 'page/1' haram watch drawer friday; do
  i=$((i+1)); shot $(printf "%02d" $i)-$(echo "$o" | tr -d '#/') "--es open '$o'"
done
adb shell dumpsys package $P | grep versionName > shots/version.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d '*:E' | grep -i "bawazir\|AndroidRuntime\|ANR" | tail -200 > shots/errors.txt 2>&1 || true
