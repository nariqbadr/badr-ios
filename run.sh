set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
# a clean status bar (9:41, full signal and battery)
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
go() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme silver --es open '$1'" > /dev/null; sleep $2; timeout 25 adb exec-out screencap -p > shots/S-$3.png; }
go home 22 home
go recitations 16 recitations
go mushaf 18 mushaf
go prayer 16 prayer
go adhkar 14 adhkar
go community 18 community
go widgets 16 widgets
go player 18 player
go live 20 live
# scrolling: home and recitations, slow swipes, recorded
rec() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity --ez shot true --es lang ar --es theme silver --es open '$1'" > /dev/null; sleep 18
  adb shell screenrecord --time-limit 22 --bit-rate 12000000 /sdcard/$1.mp4 & RP=$!; sleep 2
  for i in 1 2 3 4 5; do adb shell input swipe 540 1900 540 900 1400; sleep 1.6; done
  adb shell input swipe 540 700 540 2000 1200; sleep 2; wait $RP; sleep 2; adb pull /sdcard/$1.mp4 shots/R-$1.mp4; }
rec home
rec recitations
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
