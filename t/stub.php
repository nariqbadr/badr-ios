<?php
const MINUTE_IN_SECONDS=60; const HOUR_IN_SECONDS=3600;
function get_transient($k){return false;} function set_transient($k,$v,$t){}
function is_wp_error($r){return $r===null;}
function wp_remote_get($u,$a){$h=[];foreach($a['headers'] as $k=>$v)$h[]="$k: $v";$c=curl_init($u);curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>1,CURLOPT_HTTPHEADER=>$h,CURLOPT_TIMEOUT=>8]);$b=curl_exec($c);return $b===false?null:['body'=>$b];}
function wp_remote_retrieve_body($r){return $r['body'];}
function wp_json_encode($v){return json_encode($v);}

function bz_official_hls(string $m): string {
    $m = $m === 'md' ? 'md' : 'mk';
    $fallback = $m === 'md' ? 'https://cdn-globecast.akamaized.net/live/eds/saudi_sunnah/hls_roku/index.m3u8' : 'https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_roku/index.m3u8';
    $key = 'bz_offhls_' . $m;
    $hit = get_transient($key);
    if (is_string($hit) && $hit !== '') return $hit;
    $u = '';
    $r = wp_remote_get('https://aloula.faulio.com/api/v1.1/channels/' . ($m === 'md' ? 6 : 7) . '/player', ['timeout' => 8, 'headers' => [
        'Accept' => 'application/json', 'Referer' => 'https://aloula.sba.sa/', 'Origin' => 'https://aloula.sba.sa',
        'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36']]);
    if (!is_wp_error($r)) { $j = json_decode((string)wp_remote_retrieve_body($r), true); $u = (string)($j['streams']['hls'] ?? ''); }
    // its signed address lasts a day: kept 3 hours; the Globecast copy (480p) when «الأولى» does not answer, asked again in 5 minutes
    if (!preg_match('~^https://~', $u)) { set_transient($key, $fallback, 5 * MINUTE_IN_SECONDS); return $fallback; }
    set_transient($key, $u, 3 * HOUR_IN_SECONDS);
    return $u;
}

function bz_api_live_player(): void {
    $m = (string)($_GET['m'] ?? 'mk') === 'md' ? 'md' : 'mk';
    $mute = (string)($_GET['mute'] ?? '1') !== '0';
    $controls = (string)($_GET['controls'] ?? '1') !== '0';
    $src = bz_official_hls($m);
    if (function_exists('header_remove')) header_remove('X-Frame-Options');
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $js = wp_json_encode($src);
    // (9 Dec) browsers other than Safari read the stream through hls.js, and «الأولى» refuses those requests (403): they get
    // the Globecast copy (480p, open to every site); Safari plays «الأولى» itself
    $fb = wp_json_encode($m === 'md' ? 'https://cdn-globecast.akamaized.net/live/eds/saudi_sunnah/hls_roku/index.m3u8' : 'https://cdn-globecast.akamaized.net/live/eds/saudi_quran/hls_roku/index.m3u8');
    echo '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">'
        . '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;background:#000;display:block}</style></head><body>'
        . '<video id="v" playsinline webkit-playsinline autoplay' . ($mute ? ' muted' : '') . ($controls ? ' controls' : '') . '></video>'
        . '<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js"></script>'
        . '<script>(function(){var v=document.getElementById("v"),src=' . $js . ',h=null;'
        . 'var fb=' . $fb . ',tries=0;'
        . 'function hls(u){if(h)h.destroy();h=new Hls({liveSyncDurationCount:3});h.loadSource(u);h.attachMedia(v);'
        . 'h.on(Hls.Events.ERROR,function(e,d){if(!d.fatal)return;tries++;if(u!==fb){hls(fb);v.play().catch(function(){})}else if(tries<6){setTimeout(function(){hls(fb);v.play().catch(function(){})},5000)}});}'
        . 'function go(){var safari=/^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);'
        . 'if(safari&&v.canPlayType("application/vnd.apple.mpegurl")){v.src=src;}else if(window.Hls&&Hls.isSupported()){hls(src);}else{v.src=src;}'
        . 'var p=v.play();if(p&&p.catch)p.catch(function(){v.muted=true;v.play().catch(function(){})});}'
        . 'window.addEventListener("message",function(e){try{var d=typeof e.data==="string"?JSON.parse(e.data):e.data;if(!d||d.event!=="command")return;var f=d.func,a=d.args||[];'
        . 'if(f==="playVideo")v.play().catch(function(){});else if(f==="pauseVideo")v.pause();else if(f==="mute")v.muted=true;else if(f==="unMute"){v.muted=false;v.play().catch(function(){})}else if(f==="setVolume"&&a.length)v.volume=Math.max(0,Math.min(1,a[0]/100));}catch(x){}});'
        . 'v.addEventListener("error",function(){if(!h&&v.src!==fb){v.src=fb;v.play().catch(function(){})}});go();})();</script></body></html>';
    return;
}

