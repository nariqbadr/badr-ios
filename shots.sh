set -x
P=com.bawazirquran.app
mkdir -p shots
U=https://n01.radiojar.com/0tpy1h0kxtzuv
curl -s -m 20 -o /dev/null -D - -L --max-time 8 -A "Mozilla/5.0 (Linux; Android 14) ExoPlayerLib/1.4.1" "$U" > shots/curl-redirects.txt 2>&1
curl -s -m 20 'https://bawazirquran.com/wp-admin/admin-ajax.php?action=bz&do=app' | python3 -c "import json,sys;d=json.load(sys.stdin);print(json.dumps((d.get('site') or {}).get('live',{}).get('radio'),ensure_ascii=False))" > shots/site-radio.txt 2>&1
adb install -r app-debug.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
run() { adb shell am force-stop $P; sleep 1; adb shell am start -W -n $P/.MainActivity --ez shot true "$@" > /dev/null; }
adb logcat -c
run --es open live --ez radioplay true; sleep 20
adb exec-out screencap -p > shots/radio-20s.png
sleep 20
adb exec-out screencap -p > shots/radio-40s.png
adb logcat -d > shots/logcat-all.txt
grep -iE "ExoPlayer|PlaybackException|HttpDataSource|MediaCodec|AudioTrack|Source error|bawazir|radiojar|InvalidResponseCode|Cleartext|SSL" shots/logcat-all.txt | tail -200 > shots/radio-log.txt
adb shell dumpsys media_session | grep -iE "state=|PlaybackState" | head > shots/session.txt
adb logcat -d -b crash > shots/crash.txt 2>&1 || true
ls -la shots
