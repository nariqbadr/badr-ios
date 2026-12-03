set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb shell appops set $P SCHEDULE_EXACT_ALARM allow
adb shell settings put system screen_off_timeout 600000
adb shell cmd locale set-app-locales $P --locales ar || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
run; sleep 50
# the iqama with a chosen voice (played by the adhan service): its notification says «لإيقاف الإقامة»
adb shell am force-stop $P; sleep 1
adb shell "run-as $P sh -c 'sed -i \"s#</map>#<string name=\\\"iqamaVoice\\\">q-mwk74l0k5u8j</string></map>#\" shared_prefs/badr.xml; grep -o iqamaVoice.......................... shared_prefs/badr.xml'" > shots/iq-pref.txt 2>&1
run --ei adhanin 20 --es alarmkind iqama --es alarmkey dhuhr; sleep 5
adb shell input keyevent KEYCODE_HOME; sleep 24
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > shots/iq-0.png
adb shell dumpsys notification --noredact | grep -A40 "pkg=$P" | grep -E "NotificationRecord|android.text=|android.title=" | head -30 > shots/iq-notes.txt
adb shell dumpsys audio | sed -n '/players:/,/ducked players/p' | grep "state:started" | grep -oE "usage=USAGE_[A-Z_]+" | sort -u >> shots/iq-notes.txt
adb shell cmd statusbar collapse; adb shell input keyevent KEYCODE_POWER; sleep 3
echo "after power: $(adb shell dumpsys audio | sed -n '/players:/,/ducked players/p' | grep 'state:started' | grep -oE 'usage=USAGE_[A-Z_]+' | sort -u | paste -sd' ' -)" >> shots/iq-notes.txt
exit 0
