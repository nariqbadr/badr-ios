#!/usr/bin/env python3
"""The clock of the Haram recordings: GitHub's own schedule did not start the planner once (no scheduled run in this
repository at all), so this job waits for each loud prayer itself. It sleeps until 12 minutes before the next adhan of
Fajr, Maghrib or Isha in Makkah or Madinah, starts the planner (haram-rec, mosque=auto: it claims the prayers whose adhan
is within its window, so nothing is recorded twice), and goes on to the next one. A job may run under 6 hours: before
that it starts the next clock and ends (the clock runs one at a time; a newer one replaces an older one)."""
import json, os, sys, time, urllib.request, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
from rec import prayer_time, AST

REPO = os.environ['GITHUB_REPOSITORY']; TOKEN = os.environ['GH_TOKEN']
LIFE = 5 * 3600 + 35 * 60          # leave before the 6-hour limit of a job
LEAD = 12 * 60                     # start the planner this long before the adhan
t0 = time.time()

def log(*a): print(dt.datetime.now(AST).strftime('%H:%M:%S'), *a, flush=True)
def dispatch(wf, inputs):
    req = urllib.request.Request(f'https://api.github.com/repos/{REPO}/actions/workflows/{wf}/dispatches', method='POST',
        data=json.dumps({'ref': 'main', 'inputs': inputs}).encode(),
        headers={'Authorization': f'Bearer {TOKEN}', 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
    for i in range(5):
        try: urllib.request.urlopen(req, timeout=30); log('started', wf, inputs); return True
        except Exception as e: log('dispatch failed', wf, e); time.sleep(10 * (i + 1))
    return False

def upcoming():
    now = dt.datetime.now(AST); out = []
    for d in (0, 1):
        day = (now + dt.timedelta(days=d)).date()
        for m in ('mk', 'md'):
            # Friday: the Jumu'ah too (at Dhuhr's time; only the prayer is cut and published, not the khutbah)
            for p in ('fajr', 'maghrib', 'isha') + (('jumuah',) if day.weekday() == 4 else ()):
                for i in range(3):
                    try: out.append((prayer_time(m, p, day), m, p)); break
                    except Exception as e: log('time failed', m, p, day, e); time.sleep(5)
    return sorted(x for x in out if x[0] > now - dt.timedelta(minutes=8))

def nap(sec):
    """16 Dec: the wait between prayers, with the publishing watched every 15 minutes (rec/guard.py): a prayer cut right that
    did not reach the site is published again by itself"""
    import guard
    end = time.time() + max(0, sec)
    while True:
        left = end - time.time()
        if left <= 0: return
        time.sleep(min(left, 15 * 60))
        if end - time.time() > 300: guard.look()   # never close to a prayer's start

done = set()
while True:
    left_life = LIFE - (time.time() - t0)
    nxt = [x for x in upcoming() if f'{x[1]}-{x[0].date()}-{x[2]}' not in done]
    if not nxt: log('no prayer found; trying again in 10 min'); nap(600); continue
    adhan, m, p = nxt[0]
    wake = (adhan - dt.timedelta(seconds=LEAD) - dt.datetime.now(AST)).total_seconds()
    log('next', p, m, adhan.isoformat(), f'in {wake/60:.0f} min (planner {LEAD//60} min before)')
    if wake > left_life - 120:
        nap(max(0, left_life - 120)); log('handing over to the next clock')
        dispatch('haram-clock.yml', {}); break
    if wake > 0: nap(wake)
    dispatch('haram-rec.yml', {'mosque': 'auto', 'prayer': p, 'now': 'false'})
    # the planner takes every prayer within its window: the ones it will have claimed are not started again
    for a2, m2, p2 in nxt:
        if (a2 - adhan).total_seconds() <= 25 * 60: done.add(f'{m2}-{a2.date()}-{p2}')
