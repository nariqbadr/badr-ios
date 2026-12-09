const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.on('console', m => console.log('console', m.text()));
  for (const m of ['mk', 'md']) {
    await p.goto('http://127.0.0.1:8000/p-' + m + '.html');
    await p.waitForTimeout(15000);
    const st = await p.evaluate(() => { const v = document.getElementById('v'); return { t: v.currentTime, paused: v.paused, w: v.videoWidth, h: v.videoHeight, ready: v.readyState, err: v.error && v.error.code }; });
    console.log(m, JSON.stringify(st));
    // the commands the site sends (as to YouTube)
    await p.evaluate(() => window.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*'));
    await p.waitForTimeout(800);
    console.log(m, 'after pause', await p.evaluate(() => document.getElementById('v').paused));
    await p.evaluate(() => window.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*'));
    await p.waitForTimeout(1500);
    console.log(m, 'after play', await p.evaluate(() => document.getElementById('v').paused));
    await p.screenshot({ path: 'shot-' + m + '.png' });
  }
  await b.close();
})();
