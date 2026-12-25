// «badr-media»: the Haramain prayers' videos kept on Cloudflare R2 (bucket badr-videos), served to the site and the apps.
// Range requests (seeking, Safari and the iPhone's player ask for the video in pieces), HEAD, CORS, and a year's cache
// (a file never changes: a new cut is a new name).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, If-None-Match, If-Modified-Since',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
};
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', m4a: 'audio/mp4', mp3: 'audio/mpeg', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// 25 Dec: the site's calls from the recorder, passed on from Cloudflare's network (Makkah Isha: the GitHub runners could not
// reach the site for 13 minutes — «Network is unreachable» — so «بدر التركي يتقدم» never went out). Only the site's
// admin-ajax, only its two actions; the caller's key goes through untouched and is never kept or logged here.
const SITE = 'https://bawazirquran.com';
async function relay(req, url) {
  const action = url.searchParams.get('action');
  if (url.pathname !== '/_relay/wp-admin/admin-ajax.php' || (action !== 'bz' && action !== 'bz_rec')) return new Response('Not found', { status: 404 });
  if (req.method !== 'GET' && req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const h = new Headers({ 'User-Agent': 'badr-relay' });
  for (const k of ['content-type', 'x-bz-key']) { const v = req.headers.get(k); if (v) h.set(k, v); }
  try {
    const r = await fetch(SITE + url.pathname.slice(7) + url.search, { method: req.method, headers: h, body: req.method === 'POST' ? await req.arrayBuffer() : undefined, redirect: 'manual', cf: { cacheTtl: 0 } });
    const out = new Headers({ 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store', 'x-bz-relay': '1' });
    return new Response(r.body, { status: r.status, headers: out });
  } catch (e) {
    return new Response(JSON.stringify({ relay_error: String(e).slice(0, 200) }), { status: 502, headers: { 'content-type': 'application/json', 'x-bz-relay': '1' } });
  }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/_relay/')) return relay(req, u);   // not «/site/»: the dashboard's uploads are kept there
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: CORS });
    const key = decodeURIComponent(new URL(req.url).pathname.slice(1));
    if (!key) return new Response('badr media', { headers: { ...CORS, 'content-type': 'text/plain; charset=utf-8' } });

    let obj;
    try {
      obj = req.method === 'HEAD' ? await env.MEDIA.head(key) : await env.MEDIA.get(key, { range: req.headers, onlyIf: req.headers });
    } catch (e) {
      // a range outside the file
      const h = await env.MEDIA.head(key);
      return new Response('Range not satisfiable', { status: 416, headers: { ...CORS, 'Content-Range': `bytes */${h ? h.size : 0}` } });
    }
    if (!obj) {
      // a video uploaded from the dashboard is given its R2 address at once and moved here a few minutes later:
      // until then the hosting's copy plays (never cached, so the R2 copy is used as soon as it is here)
      if (key.startsWith('site/') && env.SITE_MEDIA) {
        return new Response(null, { status: 302, headers: { ...CORS, location: env.SITE_MEDIA + '/' + encodeURIComponent(key.slice(5)), 'cache-control': 'no-store' } });
      }
      return new Response('Not found', { status: 404, headers: CORS });
    }

    const h = new Headers(CORS);
    obj.writeHttpMetadata(h);
    const ext = key.split('.').pop().toLowerCase();
    if (!h.get('content-type') || h.get('content-type') === 'application/octet-stream') h.set('content-type', TYPES[ext] || 'application/octet-stream');
    h.set('etag', obj.httpEtag);
    h.set('accept-ranges', 'bytes');
    h.set('cache-control', 'public, max-age=31536000, immutable');

    if (req.method === 'HEAD') { h.set('content-length', String(obj.size)); return new Response(null, { headers: h }); }
    // If-None-Match / If-Modified-Since matched: R2 returns the object without its body
    if (!('body' in obj) || !obj.body) return new Response(null, { status: 304, headers: h });

    if (req.headers.get('range') && obj.range) {
      const r = obj.range;
      let offset, length;
      if ('suffix' in r && r.suffix !== undefined) { length = Math.min(r.suffix, obj.size); offset = obj.size - length; }
      else { offset = r.offset || 0; length = r.length !== undefined ? r.length : obj.size - offset; }
      h.set('content-range', `bytes ${offset}-${offset + length - 1}/${obj.size}`);
      h.set('content-length', String(length));
      return new Response(obj.body, { status: 206, headers: h });
    }
    h.set('content-length', String(obj.size));
    return new Response(obj.body, { headers: h });
  },
};
