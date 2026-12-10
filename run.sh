set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 40
timeout 15 adb shell am force-stop $P
F=/data/data/$P/shared_prefs/badr.xml
adb shell "sed -i 's#</map>#<string name=\"onboarded\">1</string><string name=\"exactAskAt\">9999999999999</string></map>#' $F"
cold() { timeout 15 adb shell am force-stop $P; }
op() { cold; adb logcat -c; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang $1 --es open '$2'" > shots/start-$1-$3.txt 2>&1; sleep 4; timeout 25 adb exec-out screencap -p > shots/P-$1-$3-a.png; sleep 8; timeout 25 adb exec-out screencap -p > shots/P-$1-$3-b.png; adb shell dumpsys activity activities | grep -m2 -E "topResumedActivity|mFocusedApp" > shots/top-$1-$3.txt; adb logcat -d -v brief | grep -E "AndroidRuntime|FATAL|ActivityTaskManager|$P|BZ" | tail -80 > shots/log-$1-$3.txt; }
op ar prayer prayer
op en prayer prayer
op ar "#prayer" sprayer
op ar "#theme" stheme
op ar "#lang" slang
op ar "#notices" snotices
# the prayer tab reached as a person does: the app open, then its tab tapped (no shot mode)
cold; timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 20
adb logcat -c; adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/prayer -p $P > /dev/null; sleep 12
timeout 25 adb exec-out screencap -p > shots/P-real-prayer.png; adb logcat -d -v brief | grep -E "AndroidRuntime|FATAL|ActivityTaskManager|$P" | tail -60 > shots/log-real-prayer.txt
# titles in English after the fix (the timeline, the recitations)
for r in timeline recitations; do cold; timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang en --es open $r > /dev/null; sleep 40; timeout 25 adb exec-out screencap -p > shots/T-en-$r.png; done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
