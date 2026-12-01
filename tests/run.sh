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
echo "== the live site's version: $(curl -s https://bawazirquran.com/wp-content/themes/bawazir-library-premium-v2/style.css | grep -m1 Version)"
echo "== every page of the live site"; timeout 1500 python3 tests/site.py https://bawazirquran.com/ live
echo "== every page of the latest theme (test WordPress) and its dashboard"; timeout 1500 python3 tests/site.py http://127.0.0.1:8080/wp/ local
echo "== php errors"; grep -i "fatal\|warning\|notice\|error" $O/server.log | grep -v "\[200\]\|\[30[0-9]\]" | head -40; cat $O/seed.err | head
