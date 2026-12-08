set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell pm grant $P android.permission.ACCESS_FINE_LOCATION 2>/dev/null
adb shell pm grant $P android.permission.ACCESS_COARSE_LOCATION 2>/dev/null
timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open home > /dev/null; sleep 60
adb logcat -c
shot() { n=$1; o=$2; timeout 15 adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es open '$o'" > /dev/null; sleep ${3:-14}; timeout 25 adb exec-out screencap -p > shots/$n.png; }
i=10
for o in home recitations quran adhkar community library fiqh live about timeline prayer '#prayer' '#qibla' '#notices' '#theme' '#wird' widgets studio kahf haram live/mk imams/mk player watch fadail friday makerimage readtrack mosques drawer; do
  shot "$i-$(echo $o | tr '/#' '__')" "$o"; i=$((i+1))
done
# a theme change and the language in English: the home page again
shot 90-home-en home 14
timeout 20 adb logcat -d | grep -E "FATAL EXCEPTION|ANR in|AndroidRuntime" -A12 > shots/crashes.txt
timeout 20 adb logcat -d '*:E' | tail -400 > shots/errors.txt
