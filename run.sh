set -x
P=com.bawazirquran.app
S=https://bawazirquran.com
mkdir -p shots
# --- the live site: what a phone gets
{
echo "== theme version"; curl -s -m 30 "$S/wp-content/themes/bawazir-library-premium-v2/style.css" | grep -m1 Version
for ua in "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1" "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36" "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0"; do
  echo "== /app as: ${ua:0:40}"; curl -s -m 30 -o /dev/null -w "%{http_code} -> %{redirect_url}\n" -A "$ua" "$S/app"; done
echo "== AASA"; curl -s -m 30 -w "\nHTTP %{http_code} %{content_type}\n" "$S/.well-known/apple-app-site-association" | head -12
echo "== Apple CDN copy"; curl -s -m 30 -w "\nHTTP %{http_code}\n" "https://app-site-association.cdn-apple.com/a/v1/bawazirquran.com" | head -12
echo "== assetlinks"; curl -s -m 30 "$S/.well-known/assetlinks.json"
echo "== Google's check"; curl -s -m 30 "https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=$S&relation=delegate_permission/common.handle_all_urls"
echo "== smart banner meta on a track page"; curl -s -m 30 -A "Mozilla/5.0 (iPhone)" "$S/track/track-1" | grep -o '<meta name="apple-itunes-app"[^>]*>'
echo "== Play page"; curl -s -m 30 -o /dev/null -w "%{http_code}\n" "https://play.google.com/store/apps/details?id=$P&hl=ar"
echo "== App Store page"; curl -s -m 30 -o /dev/null -w "%{http_code}\n" "https://apps.apple.com/app/id6835216585"
} > shots/site.txt 2>&1
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
adb install -r app.apk > shots/install.txt 2>&1
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell pm list packages | grep -i -E "chrome|browser|vending" > shots/browsers.txt
# a first run: the site's data is saved, then «onboarded» so the screens are the real ones (no shot mode)
timeout 40 adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 40
timeout 15 adb shell am force-stop $P
F=/data/data/$P/shared_prefs/badr.xml
adb shell "sed -i 's#</map>#<string name=\"onboarded\">1</string><string name=\"exactAskAt\">9999999999999</string></map>#' $F"
adb shell "grep -c onboarded $F" > shots/prefs.txt
shot() { timeout 25 adb exec-out screencap -p > shots/$1.png; adb shell dumpsys activity activities | grep -m2 -E "topResumedActivity|mResumedActivity" > shots/$1.txt; }
cold() { timeout 15 adb shell am force-stop $P; }
link() { timeout 40 adb shell am start -W -a android.intent.action.VIEW -d "$1" $2 > /dev/null; }
# 1. a recitation link, app closed → it plays, the player opens
cold; link "$S/track/track-1" "-p $P"; sleep 30; shot 01-track-audio-cold
# 2. a video recitation link, app open → its page
link "$S/track/track-mvx1cimsbi0b" "-p $P"; sleep 20; shot 02-track-video-warm
# 3. a reciter, 4. a post, 5. the live stream — the app open
link "$S/reciter/badr" "-p $P"; sleep 15; shot 03-reciter
link "$S/community/p/85" "-p $P"; sleep 20; shot 04-post
link "$S/live" "-p $P"; sleep 15; shot 05-live
# 6. a notification's tap (what the FCM notice carries: «open» = track/…), app closed
cold; timeout 40 adb shell am start -W -n $P/.MainActivity -f 0x30000000 --es open track/track-2 > /dev/null; sleep 30; shot 06-notif-track-cold
# 7. the same, app open
timeout 40 adb shell am start -W -n $P/.MainActivity -f 0x30000000 --es open track/track-mw1scxt3dvmz > /dev/null; sleep 20; shot 07-notif-video-warm
# 8. a live-stream notice
timeout 40 adb shell am start -W -n $P/.MainActivity -f 0x30000000 --es open live/md > /dev/null; sleep 15; shot 08-notif-live
# 10. the links as a person taps them (no package: Android chooses — the app when verified, else the browser)
adb shell pm get-app-links $P > shots/applinks.txt 2>&1
adb shell pm verify-app-links --re-verify $P; sleep 25
adb shell pm get-app-links $P >> shots/applinks.txt 2>&1
cold; link "$S/track/track-3" ""; sleep 25; shot 10-track-tapped
link "$S/app" ""; sleep 25; shot 11-app-link-tapped
# 12. the app's own «شارك التطبيق» text
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
