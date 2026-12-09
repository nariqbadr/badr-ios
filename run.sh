set -x
P=com.bawazirquran.app
S=https://bawazirquran.com
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
# Chrome without its first-run pages (a person's Chrome is set up already)
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 40
timeout 15 adb shell am force-stop $P
F=/data/data/$P/shared_prefs/badr.xml
adb shell "sed -i 's#</map>#<string name=\"onboarded\">1</string><string name=\"exactAskAt\">9999999999999</string></map>#' $F"
shot() { timeout 25 adb exec-out screencap -p > shots/$1.png; adb shell dumpsys activity activities | grep -m1 -E "topResumedActivity" > shots/$1.txt; }
cold() { timeout 15 adb shell am force-stop $P; }
link() { timeout 40 adb shell am start -W -a android.intent.action.VIEW -d "$1" $2 > /dev/null; }
# links again: a recitation (cold), then — the player open — a video, a reciter, a post, the live stream, notices
cold; link "$S/track/track-1" "-p $P"; sleep 30; shot k01-track-audio-cold
link "$S/track/track-mvx1cimsbi0b" "-p $P"; sleep 20; shot k02-video-over-player
link "$S/track/track-1" "-p $P"; sleep 15
link "$S/reciter/badr" "-p $P"; sleep 15; shot k03-reciter-over-player
link "$S/community/p/85" "-p $P"; sleep 20; shot k04-post
link "$S/live" "-p $P"; sleep 15; shot k05-live
timeout 40 adb shell am start -W -n $P/.MainActivity -f 0x30000000 --es open track/track-2 > /dev/null; sleep 20; shot k06-notif-track
timeout 40 adb shell am start -W -n $P/.MainActivity -f 0x30000000 --es open live/md > /dev/null; sleep 15; shot k07-notif-live-over-player
# as a person taps them in a browser (the app not verified here: the site, its «افتح في التطبيق» bar)
cold; link "$S/track/track-3" "-p com.android.chrome"; sleep 30; shot k08-chrome-track
adb shell input keyevent KEYCODE_BACK
link "$S/app" "-p com.android.chrome"; sleep 25; shot k09-chrome-app
adb shell pm get-app-links $P > shots/applinks.txt 2>&1
timeout 15 adb shell am force-stop com.android.chrome
# every tab, every language (screenshot mode: straight to the screen)
for lg in ar en ur hi bn id tr fr ms fa ru; do
  for r in home recitations quran mushaf adhkar community library fiqh live about timeline prayer "#prayer" "#theme" "#lang" "#notices" wird drawer widgets mosques "imams/mk" player; do
    cold
    timeout 40 adb shell am start -W -n $P/.MainActivity --ez shot true --es lang $lg --es open "$r" > /dev/null; sleep 9
    n=$(echo "$r" | tr -d '#/'); timeout 25 adb exec-out screencap -p > shots/L-$lg-$n.png
    adb shell pidof $P > /dev/null || echo "$lg $r NOT RUNNING" >> shots/dead.txt
  done
done
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
