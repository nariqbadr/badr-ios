const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('http://127.0.0.1:8000/g.html'); await p.waitForTimeout(15000);
  console.log('globecast', JSON.stringify(await p.evaluate(() => { const v = document.getElementById('v'); return { t: v.currentTime, w: v.videoWidth, h: v.videoHeight }; })));
  await p.screenshot({ path: 'shot-g.png' }); await b.close();
})();
