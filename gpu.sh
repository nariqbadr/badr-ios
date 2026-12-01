set -x
P=com.bawazirquran.app
mkdir -p shots
adb install -r -g new.apk > shots/install.txt 2>&1
{ echo "== machine: $(uname -m) $(sw_vers -productVersion 2>/dev/null)"; adb shell getprop ro.hardware.egl; adb shell dumpsys SurfaceFlinger | grep -m3 -iE "GLES|EGL implementation|renderer"; } >> shots/gpu.txt 2>&1
run() { # $1 label $2 extra extras $3 max seconds
  adb logcat -c; adb shell am force-stop $P
  adb shell "am start -W -n $P/.MainActivity --ez shot true $2 --es open makervideo --es mk '46|13|16|sea|shine|بدر التركي'" > /dev/null
  t=0; while [ $t -lt $3 ]; do sleep 15; t=$((t+15)); adb logcat -d -s BZMK | grep -qE "video done|video failed" && break; done
  adb exec-out screencap -p > "shots/$1.png"
  echo "===== $1 after ${t}s" >> shots/gpu.txt
  adb logcat -d -s BZMK:* | grep -E "start|audio|frame [0-9]+/|done|failed|unavailable|W BZMK" | grep -vE "frame [0-9]*[1-9]0/" | tail -30 >> shots/gpu.txt
}
run gpu "" 1500
run cpu "--ez mkcpu true" 300
