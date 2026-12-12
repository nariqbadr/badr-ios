set -x
P=com.bawazirquran.app
mkdir -p shots
sudo apt-get -qq update >/dev/null 2>&1; timeout 300 sudo apt-get -qq install -y ffmpeg >/dev/null 2>&1
true || timeout 300 python3 off.py > shots/offset.txt 2> shots/offset-err.txt; cat shots/offset.txt
OFF=$(cut -d' ' -f1 shots/offset.txt); [ -z "$OFF" ] && OFF=0
adb root; sleep 3; adb logcat -P "" 2>/dev/null || true
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb shell svc wifi enable; adb shell svc data enable
for i in $(seq 1 60); do adb shell "echo | toybox nc -w 4 bawazirquran.com 443" >/dev/null 2>&1 && { echo "net ok $i" > shots/net.txt; break; }; if [ $i = 15 ] || [ $i = 35 ]; then adb shell svc wifi disable; adb shell svc data disable; sleep 4; adb shell svc wifi enable; adb shell svc data enable; fi; sleep 8; done
[ -f shots/net.txt ] || { echo "NO NETWORK" > shots/net-fail.txt; exit 0; }
adb shell getprop net.dns1 > shots/dns.txt; adb shell dumpsys connectivity | grep -m3 -i "NetworkAgentInfo" >> shots/dns.txt
# the screen is the AVD profile (pixel_5: 1080x2340 at 440 dpi); wm size made the emulator stop
adb shell wm size > shots/size.txt
adb install -r app.apk > shots/install.txt 2>&1
(adb logcat -v brief -s BZRD > shots/live.txt 2>&1 &)   # kept as it comes: the emulator here has stopped mid-run before
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es lang ar --ez makkah true"
op() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X $2 --es open '$1'" > /dev/null; }
rec() { sleep $2; }   # no recordings on this screen: the emulator stopped while recording (12 Dec)
timeout 20 adb logcat -G 16M || true
# warm (data + the track) once
op "readplay/track-mxiv0lxgg6gr/180" "--es theme silver --es tj 0"; sleep 25
# 1) the band, the word's mark, full lines — sizes, themes, tajweed, languages, memorizing; recitations and full-surah reciters
sh() { rec $1 12; }
T=track-mxiv0lxgg6gr
r() { adb shell log -t BZRD "=== $3"; op "$1" "$2"; sleep ${4:-12}; sh $3; }
r "readplay/track-mx93da4hxj9j/362" "--es theme silver --es tj 0" najm-silver
r "readplay/$T/60" "--es theme silver --es tj 0" hashr-silver
r "readplay/$T/60" "--es theme default --es tj 1" hashr-default-tj
r "readplay/$T/60" "--es theme silver --es tj 0 --ef rsize 0.7" hashr-small
r "readplay/$T/60" "--es theme light --es tj 1 --ef rsize 0.7" hashr-small-tj
r "readplay/$T/60" "--es theme silver --es tj 0 --ef rsize 1.5" hashr-large
r "readplay/$T/60" "--es theme default --es tj 1 --ef rsize 1.5" hashr-large-tj
r "readplay/$T/130" "--es theme light --es tj 0 --ef rsize 1.3" hashr-mid-light
r "readplay/$T/250" "--es theme silver --es tj 0" tagh-silver
r "readplay/$T/250" "--es theme light --es tj 1 --ef rsize 1.3" tagh-light-tj
r "readplay/$T/8" "--es theme silver --es tj 0" fatiha-part
r "readplay/$T/200" "--es theme default --es tj 1 --ef rsize 1.5" fatiha2-tj
r "readplay/$T/60" "--es theme silver --es tj 0 --ez rhifz true --es rhide all" hifz-all
r "readplay/$T/60" "--es theme default --es tj 1 --ez rhifz true --es rhide until" hifz-until-tj
adb shell log -t BZRD "=== hifz-cross"; op "readplay/$T/180" "--es theme silver --es tj 0 --ez rhifz true"; sleep 4; rec hifz-cross 18
r "readplay/$T/186" "--es theme default --es tj 1" hashr-end-tj 6
r "readsr/36/1" "--es theme silver --es tj 0" yasin-start 16
r "readsr/2/282" "--es theme silver --es tj 0" baqarah-long 16
r "readsr/2/255" "--es theme default --es tj 1 --ef rsize 1.3" baqarah-tj 40
r "readsr/112/1" "--es theme light --es tj 0 --ef rsize 1.5" ikhlas-large 16
r "readsr/1/1" "--es theme default --es tj 1" fatiha-sr 16
r "readsr/18/10" "--es theme silver --es tj 0 --ef rsize 0.7" kahf-small 16
# 11 Dec: al-Hijr in tajweed (a word was alone on a line on a phone): several sizes, so the lines break in many places
r "readsr/15/4" "--es theme silver --es tj 1" hijr-tj 16
r "readsr/15/4" "--es theme silver --es tj 1 --ef rsize 0.9" hijr-tj-09 16
r "readsr/15/4" "--es theme default --es tj 1 --ef rsize 1.1" hijr-tj-11 16
r "readsr/15/4" "--es theme light --es tj 1 --ef rsize 1.2" hijr-tj-12 25
r "readsr/15/4" "--es theme silver --es tj 0" hijr 16
r "readsr/3/7" "--es theme silver --es tj 1 --ef rsize 1.0" imran-tj 30
r "readsr/18/1" "--es theme default --es tj 1 --ef rsize 1.0" kahf-tj 14
r "readsr/20/1" "--es theme silver --es tj 1 --ef rsize 1.2" taha-tj-12 14
r "readsr/24/35" "--es theme light --es tj 1 --ef rsize 1.0" nur-tj 14
r "readsr/55/1" "--es theme silver --es tj 1 --ef rsize 1.0" rahman-tj 14
r "readsr/67/1" "--es theme default --es tj 1 --ef rsize 0.9" mulk-tj-09 14
r "readsr/73/1" "--es theme silver --es tj 0 --ef rsize 1.0" muzzammil 14
r "readsr/78/1" "--es theme light --es tj 1 --ef rsize 1.3" naba-tj-13 14
r "readsr/4/1" "--es theme silver --es tj 0 --ef rsize 1.5" nisa-15 14
# the app in other languages (the Quran text stays right to left)
r "readplay/$T/60" "--es theme silver --es tj 0 --es lang en" hashr-en
r "readplay/$T/60" "--es theme default --es tj 1 --es lang en --ef rsize 1.5" hashr-en-large-tj
r "readplay/$T/250" "--es theme silver --es tj 0 --es lang ur" tagh-ur
op "readplay/track-mxiv0lxgg6gr/100" "--es theme silver --es tj 0"; sleep 10; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es theme silver --es open player" > /dev/null; sleep 6; rec player 3
# every surah, start to end: each full line must end at the edge (tajweed at 1.3, and plain at 1.0)
timeout 20 adb logcat -G 16M || true
for s in $(seq 1 114); do timeout 20 adb wait-for-device; adb shell log -t BZRD "=== sweep-tj13 $s"; op "readsr/$s/1" "--es theme default --es tj 1 --ef rsize 1.3"; sleep 16; done
timeout 20 adb logcat -d -s BZRD > shots/sweep1.txt 2>&1 || true
timeout 20 adb logcat -d -s BZRD > shots/sweep2.txt 2>&1 || true
op "home" "--es theme silver --es geo '29.7836,31.2791;29.8366,31.2545;29.8513,31.2744;30.0626,31.3449;29.9792,31.1342;30.0444,31.2357;30.0911,31.3225;30.0875,31.3300;21.4225,39.8262;24.7136,46.6753;31.9539,35.9106;31.1328,30.1335'"; sleep 25
timeout 20 adb logcat -d -s BZGEO > shots/geo.txt
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
timeout 20 adb logcat -d -s BZRD > shots/bzrd.txt 2>&1 || true
