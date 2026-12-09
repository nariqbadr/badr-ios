const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: false }); const p = await b.newPage(); p.on('response', r => { if (r.status() >= 400) console.log('HTTP', r.status(), r.url().slice(0, 120)); });
  for (const f of ["g.html","g2.html"]) { await p.goto("http://127.0.0.1:8000/" + f); await p.waitForTimeout(15000);
  console.log('globecast', JSON.stringify(await p.evaluate(() => { const v = document.getElementById('v'); return { t: v.currentTime, w: v.videoWidth, h: v.videoHeight }; })));
  await p.screenshot({ path: "shot-" + f + ".png" }); } await b.close();
})();
