set -x
P=com.bawazirquran.app
mkdir -p shots
adb root; sleep 3
adb shell settings put secure immersive_mode_confirmations confirmed; sleep 20; adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS; adb shell input keyevent KEYCODE_HOME; sleep 5
for i in 1 2 3 4 5 6; do adb shell ping -c1 -W3 8.8.8.8 >/dev/null 2>&1 && break; sleep 10; done
adb install -r app.apk > shots/install.txt 2>&1
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command network -e mobile show -e datatype none -e level 4
adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
X="--ez shot true --es lang ar --es theme silver --ez makkah true --es uname 'عبدالرحمن بدر'"
go() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$1'" > /dev/null; sleep $2; timeout 25 adb exec-out screencap -p > shots/S-$3.png; }
go home 24 home
go prayer 16 prayer
go live 22 live
go community 18 community
go widgets 16 widgets
go adhkar 14 adhkar
go player 18 player
rec() { adb shell am force-stop $P; timeout 40 adb shell "am start -W -n $P/.MainActivity $X --es open '$1'" > /dev/null; sleep 20
  adb shell screenrecord --time-limit 20 --bit-rate 12000000 /sdcard/$1.mp4 & RP=$!; sleep 2
  for i in 1 2 3 4 5; do adb shell input swipe 540 1900 540 1000 1500; sleep 1.5; done
  sleep 3; wait $RP; sleep 2; adb pull /sdcard/$1.mp4 shots/R-$1.mp4; }
rec home
rec recitations
timeout 20 adb logcat -d -b crash > shots/crash.txt 2>&1 || true
