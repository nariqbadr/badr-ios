#!/usr/bin/env python3
"""Which loud prayers of the two Harams start soon (Fajr, Maghrib, Isha in Makkah and Madinah), and not taken yet.
Runs every 15 minutes; a prayer whose adhan is between 10 minutes ago and 30 minutes from now is claimed in the state
(branch haram-rec-state, state.json) so the next run does not take it again. Prints the list for the matrix."""
import json, os, sys, datetime as dt
sys.path.insert(0, os.path.dirname(__file__))
from rec import prayer_time, AST
import state

MIN = {'fajr': 50, 'maghrib': 40, 'isha': 50, 'jumuah': 60}   # Jumu'ah: the khutbah (20–30 min) then the prayer   # 3 Dec Fajr: the second ruku' 30 min after the adhan
def main():
    now = dt.datetime.now(AST); todo = []
    if os.environ.get('IN_MOSQUE') and os.environ['IN_MOSQUE'] != 'auto':   # a manual run for one prayer (workflow_dispatch); «auto»: the clock (clock.py) — as the schedule
        m, p = os.environ['IN_MOSQUE'], os.environ['IN_PRAYER']; a = prayer_time(m, p)
        todo.append({'mosque': m, 'prayer': p, 'date': a.date().isoformat(), 'minutes': MIN[p], 'now': os.environ.get('IN_NOW') == 'true'})
    else:
        st = state.load()
        for m in ('mk', 'md'):
            for p in ('fajr', 'maghrib', 'isha') + (('jumuah',) if now.weekday() == 4 else ()):
                try: a = prayer_time(m, p)
                except Exception as e: print('time failed', m, p, e, file=sys.stderr); continue
                left = (a - now).total_seconds() / 60
                key = f'{m}-{a.date().isoformat()}-{p}'
                if -10 <= left <= 30 and key not in st['claimed']:
                    todo.append({'mosque': m, 'prayer': p, 'date': a.date().isoformat(), 'minutes': MIN[p], 'now': left < 3})
        if todo:
            def claim(s):
                for t in todo: s['claimed'][f"{t['mosque']}-{t['date']}-{t['prayer']}"] = now.isoformat()
            state.update(claim, f"claim {', '.join(t['prayer'] + '@' + t['mosque'] for t in todo)}")
    out = json.dumps(todo, ensure_ascii=False); print(out)
    if os.environ.get('GITHUB_OUTPUT'):
        open(os.environ['GITHUB_OUTPUT'], 'a').write(f'list={out}\n')

if __name__ == '__main__': main()
