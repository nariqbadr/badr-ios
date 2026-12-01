# «حسابات مقترحة» as on X, in a real browser as alice: the cards across «لك» (phone) and the side list (desktop), «×» on one,
# following one opens the accounts like it under it; the same on a member's page
import json, os, sys, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip('/') + '/'; CK, TOK = sys.argv[2], sys.argv[3]
OUT = 'out/sug'; os.makedirs(OUT, exist_ok=True)
UA = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
UAD = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
def say(*a): print(*a, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch()
    for dev, opts in (('phone', dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=UA)),
                      ('desktop', dict(viewport={'width': 1366, 'height': 900}, user_agent=UAD))):
        for who in ('alice', 'visitor'):
            ctx = b.new_context(**opts, locale='ar')
            if who == 'alice': ctx.add_cookies([{'name': CK, 'value': TOK, 'domain': '127.0.0.1', 'path': '/'}])
            pg = ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)[:300])); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
            pg.goto(BASE + 'community/', wait_until='domcontentloaded'); time.sleep(5)
            sel = '.cm-sugcard' if dev == 'phone' else '.cm-aside .cm-person'
            names = pg.eval_on_selector_all(sel, 'es => es.map(e => e.dataset.sugrow)')
            say(f'== {dev} {who}: suggested {names}')
            pg.screenshot(path=f'{OUT}/{dev}-{who}-1.png')
            if names:
                pg.click(f'{sel}[data-sugrow="{names[0]}"] [data-sughide]'); time.sleep(1.5)
                left = pg.eval_on_selector_all(sel, 'es => es.map(e => e.dataset.sugrow)')
                say(f'   after × on {names[0]}: {left}')
                if who == 'visitor': say('   kept on the device:', pg.evaluate("localStorage.getItem('bz_nosug')"))
                pg.reload(wait_until='domcontentloaded'); time.sleep(5)
                again = pg.eval_on_selector_all(sel, 'es => es.map(e => e.dataset.sugrow)')
                say(f'   after reloading: {again}  (hidden one back? {names[0] in again})')
                if who == 'alice' and again:
                    pg.click(f'{sel}[data-sugrow="{again[0]}"] [data-follow]'); time.sleep(3)
                    rel = pg.eval_on_selector_all('.cm-related [data-sugrow]', 'es => es.map(e => e.dataset.sugrow)')
                    say(f'   followed {again[0]} → like them: {rel}')
                    pg.screenshot(path=f'{OUT}/{dev}-{who}-2-related.png', full_page=False)
                    if rel:
                        pg.click(f'.cm-related [data-sugrow="{rel[0]}"] [data-sughide]'); time.sleep(1)
                        say('   × inside it leaves:', pg.eval_on_selector_all('.cm-related [data-sugrow]', 'es => es.map(e => e.dataset.sugrow)'))
                        pg.click('.cm-related [data-relclose]'); time.sleep(0.5)
                        say('   the box closed:', pg.query_selector('.cm-related') is None)
            if who == 'alice':
                # a member's page: «متابعة» there opens the accounts like them under the header
                pg.goto(BASE + 'community/u/carl', wait_until='domcontentloaded'); time.sleep(5)
                fb = pg.query_selector('.cm-prof [data-follow][data-on="0"]')
                if fb: fb.click(); time.sleep(3)
                rel = pg.eval_on_selector_all('.cm-prof + .cm-related [data-sugrow]', 'es => es.map(e => e.dataset.sugrow)')
                say(f'   carl\'s page, followed → under the header: {rel}')
                pg.screenshot(path=f'{OUT}/{dev}-profile-related.png')
            say('   page errors:', errs[:5])
            ctx.close()
    b.close()
