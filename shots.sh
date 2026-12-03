set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -q "Application Not Responding"; then adb shell input keyevent KEYCODE_BACK; sleep 6; fi; done; }
shot() { noanr; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
# the live site (no Community 2.0 yet): the community must look as in 2.10.171
run --es lang ar --es theme light; sleep 40
run --es lang ar --es theme light --es open community; sleep 20; shot live-ar-feed
run --es lang ar --es theme light --es open community/p/1; sleep 15; shot live-ar-thread
run --es lang en --es theme dark --es open community; sleep 20; shot live-en-feed
# Community 2.0 on the phone's sample answers (debug build, --ez cmdemo true)
dm() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true --ez cmdemo true "$@" > /dev/null; }
cm() { dm --es lang $1 --es theme $2 --es open cm/$3; sleep ${4:-14}; shot $1-$2-$3; }
for k in feed bookmarks thread compose-att compose-poll compose-images compose-video; do cm ar light $k; done
cm ar light poll; adb shell input tap 460 800; sleep 3; shot ar-light-voted
dm --es lang ar --es theme light --es open cm/feed; sleep 14; adb shell input swipe 540 1800 540 400 600; sleep 2; adb shell input swipe 540 1800 540 400 600; sleep 3; shot ar-light-feed3
for k in feed bookmarks thread compose-att compose-poll explore edits tag compose-drafts compose-alt compose-close share; do cm en light $k; done
for k in feed compose-video compose-images thread; do cm en dark $k; done
for k in feed compose-att; do cm ur light $k; done
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
