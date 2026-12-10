set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
tapt() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -o "<node[^>]*text=\"$1\"[^>]*>" | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 )); }
shot() { timeout 25 adb exec-out screencap -p > shots/$1.png; adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > shots/$1.xml; }
# a first-time person taps a post's link: the welcome, «لاحقًا», then the post
timeout 40 adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/community/p/103 $P > shots/start.txt; sleep 20
shot P-0
tapt "Later"; sleep 12
shot P-1
# the link again, the app open
timeout 15 adb shell input keyevent KEYCODE_HOME; sleep 3
timeout 40 adb shell am start -W -a android.intent.action.VIEW -d https://bawazirquran.com/community/p/103 $P > shots/start2.txt; sleep 15
shot P-2
tapt "Later"; sleep 3
adb shell input tap 990 1593; sleep 4
shot S-1
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; b=$(adb shell cat /sdcard/u.xml | grep -o '<node[^>]*text="[^"]*via[^"]*"[^>]*>' | head -1 | grep -o 'bounds="[^"]*"' | grep -o '[0-9]*' | tr '\n' ' '); echo "via: $b" > shots/via.txt; set -- $b; [ -n "$4" ] && adb shell input tap $(( ($1+$3)/2 )) $(( ($2+$4)/2 ))
sleep 5; shot S-2
sleep 5; shot S-3
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
