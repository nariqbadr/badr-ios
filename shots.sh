set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
# the emulator's own launcher stalls at times: its «isn't responding» box is kept off the screenshots
adb shell settings put global hide_error_dialogs 1 || true
noanr() { for i in 1 2 3; do if adb shell dumpsys window windows | grep -qiE "Application Not Responding|isn't responding"; then adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null; sleep 3; fi; done; }
shot() { noanr; adb exec-out screencap -p > "shots/$1.png"; }
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
# the live site (no Community 2.0 yet): the community must look as in 2.10.171
run --es lang ar --es theme light; sleep 40
run --es lang ar --es theme light --es open community; sleep 20; shot live-ar-feed
run --es lang en --es theme dark --es open community; sleep 20; shot live-en-feed
# Community 2.0 on the phone's sample answers (debug build, --ez cmdemo true)
dm() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true --ez cmdemo true "$@" > /dev/null; }
cm() { dm --es lang $1 --es theme $2 --es open cm/$3; sleep ${4:-14}; shot $1-$2-$3$N; }
for k in feed bookmarks; do cm ar light $k; done
cm en dark feed
cm ur light compose-att
# a narrow phone (360 dp): nothing pushed out of sight
adb shell wm density 480; sleep 3; N=-360
for k in feed bookmarks; do cm ar light $k; done
for k in feed explore; do cm en light $k; done
run --es lang ar --es theme light --es open community; sleep 20; shot live-ar-feed-360
run --es lang en --es theme dark --es open community; sleep 20; shot live-en-feed-360
adb shell wm density reset
adb logcat -d | grep -iE "ANR in|am_anr|FATAL" > shots/anr.txt 2>&1 || true
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
