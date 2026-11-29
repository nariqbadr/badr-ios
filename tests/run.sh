#!/bin/bash
# the community's server side on a real WordPress: suggestions, «رد المتابعة», the language filter, videos in pieces
set -u
W=$PWD/wp; O=$PWD/out; mkdir -p $O
wpc() { php $PWD/wp-cli.phar --path=$W --allow-root "$@"; }
sudo systemctl start mysql.service; mysql -uroot -proot -e "CREATE DATABASE wp" 
curl -sSLo wp-cli.phar https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
wpc core download --quiet && wpc config create --dbname=wp --dbuser=root --dbpass=root --dbhost=127.0.0.1 --skip-check --quiet
wpc core install --url=http://127.0.0.1:8080 --title=t --admin_user=a --admin_password=a --admin_email=a@a.co --skip-email --quiet
cp -r theme $W/wp-content/themes/bawazir-v2 && wpc theme activate bawazir-v2
wpc rewrite structure '/%postname%/' --quiet; cp tests/router.php $PWD/router.php
(php -S 127.0.0.1:8080 router.php > $O/server.log 2>&1 &) ; sleep 2
echo "home: $(wpc option get home) site: $(wpc option get siteurl)"
wpc eval-file $PWD/tests/seed.php > $O/seed.json 2>$O/seed.err; cat $O/seed.json; echo
CK=$(python3 -c "import json;d=json.load(open('$O/seed.json'));print(d['cookie']+'='+d['tok'])")
CS=$(python3 -c "import json;d=json.load(open('$O/seed.json'));print(d['csrf'])")
A="http://127.0.0.1:8080/wp/wp-admin/admin-ajax.php?action=bz&do="
g() { curl -s -b "$CK" -H "X-BZC-CSRF: $CS" "$A$1"; }
echo "== c_me (alice)"; g c_me | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('me',{}).get('handle'),d.get('cfg'))"
echo "== suggestions (alice)"; g c_suggest | python3 -c "import json,sys;d=json.load(sys.stdin);[print(p['handle'],p['name'],'followsMe' if p.get('followsMe') else '', 'iFollow' if p.get('iFollow') else '') for p in d['people']];print('tags',d['tags'])"
echo "== suggestions, the earlier way (classic)"; wpc eval-file $PWD/tests/setsug.php classic; echo
g c_suggest | python3 -c "import json,sys;d=json.load(sys.stdin);[print(p['handle'],'followsMe' if p.get('followsMe') else '') for p in d['people']]"
echo "visitor (classic): $(curl -s "${A}c_suggest" | python3 -c "import json,sys;d=json.load(sys.stdin);print([p['handle'] for p in d['people']])")"
wpc eval-file $PWD/tests/setsug.php x; echo
echo "alice (new again): $(g c_suggest | python3 -c "import json,sys;d=json.load(sys.stdin);print([p['handle'] for p in d['people']])")"
echo "== suggestions (visitor)"; curl -s "${A}c_suggest" | python3 -c "import json,sys;d=json.load(sys.stdin);print([p['handle'] for p in d['people']])"
echo "== bob's posts (visitor): the filter"; curl -s "${A}c_user&handle=bob" | python3 -c "import json,sys;d=json.load(sys.stdin);[print(i['post']['text']) for i in d.get('items',[])]"
echo "== a member's name and bio"; curl -s "${A}c_user&handle=eve" | python3 -c "import json,sys;d=json.load(sys.stdin);u=d.get('user') or d.get('profile') or {};print(u.get('name'),'|',u.get('bio'))"
echo "== profile of bob (alice): followsMe"; g "c_user&handle=bob" | python3 -c "import json,sys;d=json.load(sys.stdin);u=d.get('user') or d.get('profile') or {};print('followsMe',u.get('followsMe'),'iFollow',u.get('iFollow'))"
# a video in pieces: 11 MB, the server's own upload limit is 2 MB here (php -S defaults)
ffmpeg -loglevel error -f lavfi -i testsrc=size=1280x720:rate=30 -t 20 -b:v 4500k -pix_fmt yuv420p -y $O/v0.mp4
cat $O/v0.mp4 <(head -c 9500000 /dev/urandom) > $O/v.mp4
SZ=$(stat -c %s $O/v.mp4); CH=$(g c_me | python3 -c "import json,sys;print(json.load(sys.stdin)['cfg']['chunk'])"); N=$(( (SZ + CH - 1) / CH ))
echo "== upload: size=$SZ chunk=$CH pieces=$N"
split -b $CH -d -a 3 $O/v.mp4 $O/p.
ID=0123456789abcdef0123
up() { curl -s -b "$CK" -H "X-BZC-CSRF: $CS" -F "id=$1" -F "i=$2" -F "n=$N" -F "size=$SZ" -F "w=1280" -F "h=720" -F "file=@$3;type=application/octet-stream" "${A}c_upload_chunk"; echo; }
for i in $(seq 0 $((N-1))); do f=$(printf "$O/p.%03d" $i); R=$(up $ID $i $f); echo "piece $i: $R" | cut -c1-200; if [ $i = 1 ]; then echo "piece 1 again: $(up $ID 1 $f)" | cut -c1-200; fi; done
P=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin).get('path',''))")
F=$(find $W/wp-content/uploads -path "*$P" | head -1); echo "stored: $F $(stat -c %s "$F" 2>/dev/null) bytes; same as sent: $(cmp -s "$F" $O/v.mp4 && echo yes || echo NO)"
echo "== a piece of a video never started: $(up 0123456789abcdef9999 2 $O/p.002)"
echo "== too large: $(curl -s -b "$CK" -H "X-BZC-CSRF: $CS" -F id=0123456789abcdef7777 -F i=0 -F n=200 -F size=$((600*1048576)) -F "file=@$O/p.000" "${A}c_upload_chunk")"
echo "== not signed in: $(curl -s -F id=0123456789abcdef7777 -F i=0 -F n=$N -F size=$SZ -F "file=@$O/p.000" "${A}c_upload_chunk")"
echo "== not a video:"; head -c $SZ /dev/urandom > $O/r.bin; split -b $CH -d -a 3 $O/r.bin $O/q.; for i in $(seq 0 $((N-1))); do R=$(up 0123456789abcdef5555 $i $(printf "$O/q.%03d" $i)); done; echo "$R"
echo "== post with the video"; g c_post >/dev/null; curl -s -b "$CK" -H "X-BZC-CSRF: $CS" --data-urlencode "text=فيديو تجربة" --data-urlencode "media=[{\"type\":\"video\",\"path\":\"$P\",\"w\":1280,\"h\":720}]" "${A}c_post" | cut -c1-300; echo
echo "== held posts"
pst() { curl -s -b "$CK" -H "X-BZC-CSRF: $CS" --data-urlencode "text=$1" --data-urlencode "media=[]" "${A}c_post"; echo; }
echo "insult: $(pst 'انت حمار يا ابن الكلب' | cut -c1-200)"
echo "clean: $(pst 'مثلهم كمثل الحمار يحمل أسفارا' | cut -c1-120)"
echo "alice's posts (visitor): $(curl -s "${A}c_user&handle=alice" | python3 -c "import json,sys;d=json.load(sys.stdin);print([i['post']['text'] for i in d.get('items',[])])")"
echo "dashboard list: $(wpc eval-file $PWD/tests/admin.php list | python3 -c "import json,sys;d=json.load(sys.stdin);print('held',d['held'],[(p['id'],p['text'],p['held']) for p in d['posts']])")"
HID=$(wpc eval-file $PWD/tests/admin.php list | python3 -c "import json,sys;print(json.load(sys.stdin)['posts'][0]['id'])")
echo "allow $HID: $(wpc eval-file $PWD/tests/admin.php allow $HID)"
echo "alice's posts after allowing (visitor): $(curl -s "${A}c_user&handle=alice" | python3 -c "import json,sys;d=json.load(sys.stdin);print([i['post']['text'] for i in d.get('items',[])])")"
R2=$(pst 'كسمك' | python3 -c "import json,sys;print(json.load(sys.stdin).get('held'))"); echo "second insult held: $R2"
HID2=$(wpc eval-file $PWD/tests/admin.php list | python3 -c "import json,sys;print(json.load(sys.stdin)['posts'][0]['id'])")
echo "refuse $HID2: $(wpc eval-file $PWD/tests/admin.php refuse $HID2)"
echo "after refusing: $(wpc eval-file $PWD/tests/admin.php list | cut -c1-120)"
echo "name with an insult: $(curl -s -b "$CK" -H "X-BZC-CSRF: $CS" --data-urlencode "name=يا شرموط" "${A}c_profile_save" | cut -c1-120)"
echo "clean name: $(curl -s -b "$CK" -H "X-BZC-CSRF: $CS" --data-urlencode "name=أليس الطيبة" "${A}c_profile_save" | cut -c1-80)"
echo "== the site's composer in a browser"; python3 tests/web.py
echo "held left for the dashboard: $(wpc eval-file $PWD/tests/admin.php list | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['held'],[p['text'] for p in d['posts']])")"
echo "== php errors"; grep -i "fatal\|warning\|notice\|error" $O/server.log | head -20; cat $O/seed.err | head
