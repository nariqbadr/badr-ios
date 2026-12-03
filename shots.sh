set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr; adb exec-out screencap -p > "shots/$1.png"; }
# Community 2.0 on the phone's sample answers (debug build, --ez cmdemo true)
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true --ez cmdemo true "$@" > /dev/null; }
cm() { run --es lang $1 --es theme $2 --es open cm/$3; sleep ${4:-14}; shot $1-$2-$3; }
run --es lang ar --es theme light; sleep 40
for k in feed thread poll edits share bookmarks tag explore edit compose-video compose-images compose-att compose-poll compose-alt compose-drafts compose-mention compose-close; do cm ar light $k; done
cm ar light compose-vatt 9
adb shell input swipe 540 1700 540 500 400; sleep 2; run --es lang ar --es theme light --es open cm/feed; sleep 14; adb shell input swipe 540 1800 540 300 600; sleep 3; shot ar-light-feed2
adb shell input swipe 540 1800 540 300 600; sleep 3; shot ar-light-feed3
for k in feed thread compose-video compose-att compose-poll bookmarks explore compose-alt; do cm ar dark $k; done
for k in feed compose-images compose-poll explore edits tag; do cm en light $k; done
for k in feed compose-att thread compose-video bookmarks; do cm en dark $k; done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
