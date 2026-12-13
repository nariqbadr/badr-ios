#!/usr/bin/env python3
"""TestFlight: a build, once Apple has processed it, goes to every external testers' group, with the previous build's
«What to Test», and to Beta App Review when Apple asks for it (13 Dec: «اول ما تظهر ابعتها للخارجي»).
Uses the App Store Connect key from the secrets (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 via scripts/pem.py); prints no secret.
  python3 scripts/tf_external.py <build number> [version]"""
import os, sys, time, json, subprocess, jwt, requests
BUILD = sys.argv[1]; VER = sys.argv[2] if len(sys.argv) > 2 else ''
KEY = subprocess.run(['python3', 'scripts/pem.py'], capture_output=True, text=True, check=True).stdout
KID = os.environ['ASC_KEY_ID'].strip(); ISS = os.environ['ASC_ISSUER_ID'].strip()
API = 'https://api.appstoreconnect.apple.com/v1'
def tok(): return jwt.encode({'iss': ISS, 'iat': int(time.time()), 'exp': int(time.time()) + 1100, 'aud': 'appstoreconnect-v1'}, KEY, algorithm='ES256', headers={'kid': KID})
def call(m, path, **kw):
    r = requests.request(m, path if path.startswith('http') else API + path, headers={'Authorization': 'Bearer ' + tok(), 'Content-Type': 'application/json'}, timeout=60, **kw)
    if r.status_code >= 400: print(m, path.split('?')[0], r.status_code, (r.text or '')[:400])
    return r
app = call('GET', '/apps?filter[bundleId]=com.bawazirquran.app').json()['data'][0]['id']
print('app', app)
# the build, when processed (up to an hour)
b = None
for n in range(80):
    q = f'/builds?filter[app]={app}&filter[version]={BUILD}' + (f'&filter[preReleaseVersion.version]={VER}' if VER else '') + '&limit=5'
    d = call('GET', q).json().get('data', [])
    if d:
        b = d[0]; st = b['attributes'].get('processingState'); print('build', BUILD, st, flush=True)
        if st == 'VALID': break
        if st in ('FAILED', 'INVALID'): sys.exit('the build failed processing')
    else: print('build', BUILD, 'not there yet', flush=True)
    time.sleep(45)
else: sys.exit('the build did not come in time')
bid = b['id']
# «What to Test»: the last build's, when this one has none
have = call('GET', f'/builds/{bid}/betaBuildLocalizations').json().get('data', [])
if not any(x['attributes'].get('whatsNew') for x in have):
    prev = call('GET', f'/builds?filter[app]={app}&sort=-uploadedDate&limit=8').json().get('data', [])
    for p in prev:
        if p['id'] == bid: continue
        loc = call('GET', f"/builds/{p['id']}/betaBuildLocalizations").json().get('data', [])
        loc = [x for x in loc if x['attributes'].get('whatsNew')]
        if not loc: continue
        mine = {x['attributes']['locale']: x['id'] for x in have}
        for x in loc:
            a = x['attributes']
            if a['locale'] in mine: call('PATCH', f"/betaBuildLocalizations/{mine[a['locale']]}", json={'data': {'type': 'betaBuildLocalizations', 'id': mine[a['locale']], 'attributes': {'whatsNew': a['whatsNew']}}})
            else: call('POST', '/betaBuildLocalizations', json={'data': {'type': 'betaBuildLocalizations', 'attributes': {'locale': a['locale'], 'whatsNew': a['whatsNew']}, 'relationships': {'build': {'data': {'type': 'builds', 'id': bid}}}}})
        print('what to test: from build', p['attributes'].get('version'), [x['attributes']['locale'] for x in loc]); break
# 13 Dec (the owner): when another build of this version waits for Beta App Review, wait for its approval first (up to
# 5½ hours) — then this one goes to the testers at once, the version being reviewed; a second submission would only queue
pv = b.get('relationships', {}).get('preReleaseVersion', {}).get('data', {}) or {}
pvid = pv.get('id') or call('GET', f'/builds/{bid}/preReleaseVersion').json().get('data', {}).get('id')
def ext_state(x): return call('GET', f'/builds/{x}/buildBetaDetail').json().get('data', {}).get('attributes', {}).get('externalBuildState', '')
others = [x['id'] for x in call('GET', f'/preReleaseVersions/{pvid}/builds?limit=20').json().get('data', []) if x['id'] != bid] if pvid else []
t0 = time.time()
while others:
    sts = {x: ext_state(x) for x in others}
    print('the version\'s other builds:', sorted(set(sts.values())), flush=True)
    if any(v in ('BETA_APPROVED', 'IN_BETA_TESTING') for v in sts.values()): print('the version is approved — on'); break
    if any(v == 'BETA_REJECTED' for v in sts.values()): sys.exit('the other build was rejected by Beta App Review — nothing sent')
    if not any(v in ('WAITING_FOR_BETA_REVIEW', 'IN_BETA_REVIEW') for v in sts.values()): print('no other build in review — on'); break
    if time.time() - t0 > 5.5 * 3600: sys.exit('still in review after 5½ hours — run this again later')
    time.sleep(120)
# every external group
groups = call('GET', f'/apps/{app}/betaGroups?limit=50').json().get('data', [])
ext = [g for g in groups if not g['attributes'].get('isInternalGroup')]
for g in ext:
    r = call('POST', f"/betaGroups/{g['id']}/relationships/builds", json={'data': [{'type': 'builds', 'id': bid}]})
    print('group', g['attributes'].get('name'), r.status_code)
# Beta App Review, when Apple asks for it (a version already reviewed usually does not)
r = call('POST', '/betaAppReviewSubmissions', json={'data': {'type': 'betaAppReviewSubmissions', 'relationships': {'build': {'data': {'type': 'builds', 'id': bid}}}}})
print('review submission', r.status_code)
st = call('GET', f'/builds/{bid}/buildBetaDetail').json().get('data', {}).get('attributes', {})
print('external state', st.get('externalBuildState'), '· internal', st.get('internalBuildState'))
