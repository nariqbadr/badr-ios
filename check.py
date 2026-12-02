# Is the YouTube connection alive? Refresh the token and name the channel (nothing secret is printed)
import os, json, urllib.request, urllib.parse
d = urllib.parse.urlencode({'client_id': os.environ['YT_CLIENT_ID'], 'client_secret': os.environ['YT_CLIENT_SECRET'], 'refresh_token': os.environ['YT_REFRESH_TOKEN'], 'grant_type': 'refresh_token'}).encode()
try:
    tok = json.load(urllib.request.urlopen(urllib.request.Request('https://oauth2.googleapis.com/token', data=d), timeout=60))
    print('token: ok, scope =', tok.get('scope'))
except urllib.error.HTTPError as e:
    print('token: FAILED', e.code, e.read().decode()[:300]); raise SystemExit(0)
r = urllib.request.Request('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,status&mine=true', headers={'Authorization': 'Bearer ' + tok['access_token']})
try:
    j = json.load(urllib.request.urlopen(r, timeout=60))
    for c in j.get('items', []): print('channel:', c['snippet']['title'], '| id', c['id'], '| videos', c['statistics'].get('videoCount'), '| subs', c['statistics'].get('subscriberCount'), '| long uploads:', c.get('status', {}).get('longUploadsStatus'))
    if not j.get('items'): print('channel: NONE on this account')
except urllib.error.HTTPError as e:
    print('channels: FAILED', e.code, e.read().decode()[:400])
