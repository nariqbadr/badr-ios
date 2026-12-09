const { chromium } = require('playwright');
(async () => {
  const M = process.argv[2];
  const b = await chromium.launch({ args: ['--headless=new'] }); const ctx = await b.newContext(); const p = await ctx.newPage();
  const r1 = await p.goto(M).catch(e => null); console.log('navigate', r1 && r1.status());
  // a page that looks like the site's own (bawazirquran.com), served by the test
  await p.route('https://bawazirquran.com/x', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>x</body></html>' }));
  await p.goto('https://bawazirquran.com/x');
  console.log('fetch from site', await p.evaluate(async (u) => { try { const r = await fetch(u); return r.status; } catch (e) { return 'err ' + e.message; } }, M));
  await p.goto('http://127.0.0.1:8000/p-mk.html');
  console.log('fetch from local', await p.evaluate(async (u) => { try { const r = await fetch(u); return r.status; } catch (e) { return 'err ' + e.message; } }, M));
  console.log('xhr from local', await p.evaluate((u) => new Promise(res => { const x = new XMLHttpRequest(); x.open('GET', u); x.onload = () => res(x.status); x.onerror = () => res('err'); x.send(); }), M));
  await b.close();
})();
