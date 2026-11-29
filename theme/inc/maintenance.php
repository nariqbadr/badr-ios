<?php
/** Maintenance page (HTTP 503) — shown to visitors while dashboard staff still see the full site. */
if (!defined('ABSPATH')) { exit; }
$m = $bz_site['maintenance'];
$title = $m['title'] ?: 'نجري بعض التحديثات';
$msg = $m['message'] ?: 'نعمل على تحسين الموقع، وسنعود قريبًا بإذن الله.';
$until = !empty($m['until']) ? strtotime((string)$m['until']) : 0;
$f = $bz_site['footer'];
$emblem = bz_brand()['emblem'];
$fallback = get_theme_file_uri('assets/img/emblem.jpg');
status_header(503);
header('Retry-After: ' . max(300, $until ? $until - time() : 3600));
nocache_headers();
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0c1715">
<title><?php echo esc_html($title . ' — ' . $bz_site['title']); ?></title>
<link rel="icon" href="<?php echo esc_url(get_theme_file_uri('assets/img/logo.png')); ?>">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600&display=swap">
<style>
:root{--gold:<?php echo esc_html(preg_match('/^#[0-9a-f]{6}$/i', $bz_site['accent']) ? $bz_site['accent'] : '#c9a45c'); ?>;--text:#ece4d2;--muted:#a3ada6}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at center,#13241f 0%,#070d0c 72%);color:var(--text);font:400 16px/1.8 "IBM Plex Sans Arabic",system-ui,sans-serif;text-align:center;overflow-x:hidden}
body::before{content:"";position:fixed;inset:0;opacity:.18;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='110' height='110' viewBox='0 0 96 96'%3E%3Cg fill='none' stroke='%23c9a45c'%3E%3Cpath d='M48 8 58 38 88 48 58 58 48 88 38 58 8 48 38 38Z'/%3E%3Cpath d='M20 20h56v56H20z' transform='rotate(45 48 48)'/%3E%3Cpath d='M20 20h56v56H20z'/%3E%3C/g%3E%3C/svg%3E");-webkit-mask-image:radial-gradient(circle,#000,transparent 65%);mask-image:radial-gradient(circle,#000,transparent 65%)}
main{position:relative;padding:40px 22px;max-width:620px;display:grid;justify-items:center;gap:10px}
.mark{position:relative;width:min(230px,58vw);aspect-ratio:1;margin-bottom:14px}
.mark svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.mark rect{fill:none;stroke:var(--gold);stroke-width:1.4;stroke-dasharray:600;stroke-dashoffset:600;animation:draw 1.6s cubic-bezier(.6,.05,.3,1) forwards}
.mark .d2{animation-delay:.3s}.mark .d3{animation-delay:.6s;opacity:.5;stroke-width:.8}.mark .d4{animation-delay:.8s;opacity:.5;stroke-width:.8}
.mark svg{animation:spin 60s linear infinite}
.mark img{position:absolute;left:19%;top:19%;width:62%;height:62%;object-fit:cover;clip-path:polygon(50% 0,85.5% 14.5%,100% 50%,85.5% 85.5%,50% 100%,14.5% 85.5%,0 50%,14.5% 14.5%);opacity:0;animation:fade 1s 1s ease forwards}
@keyframes draw{to{stroke-dashoffset:0}}@keyframes fade{to{opacity:1}}@keyframes spin{to{transform:rotate(360deg)}}
.site{color:var(--gold);font-weight:600;font-size:15px}
h1{font-family:Amiri,serif;font-size:clamp(34px,6vw,52px);line-height:1.3;margin:0}
p.msg{color:var(--muted);font-size:17px;max-width:46ch;margin:0;white-space:pre-line}
.count{display:flex;gap:10px;margin-top:14px;direction:ltr}
.count div{min-width:70px;padding:10px 8px;border-radius:14px;border:1px solid rgba(201,164,92,.25);background:rgba(255,255,255,.03)}
.count b{display:block;font-size:26px;font-weight:600;color:#fff;font-variant-numeric:tabular-nums}
.count span{font-size:12px;color:var(--muted)}
.dhikr{margin-top:22px;font-family:Amiri,serif;font-size:21px;color:var(--gold);opacity:.9}
.links{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:18px}
.links a{color:var(--muted);text-decoration:none;font-size:14px;padding:7px 14px;border-radius:999px;border:1px solid rgba(236,228,210,.12)}
.links a:hover{color:var(--gold);border-color:var(--gold)}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.mark rect{stroke-dashoffset:0}.mark img{opacity:1}}
</style>
</head>
<body>
<main>
  <div class="mark" aria-hidden="true">
    <svg viewBox="0 0 200 200"><rect class="d1" x="44" y="44" width="112" height="112"/><rect class="d2" x="44" y="44" width="112" height="112" transform="rotate(45 100 100)"/><rect class="d3" x="32" y="32" width="136" height="136" transform="rotate(45 100 100)"/><rect class="d4" x="32" y="32" width="136" height="136"/></svg>
    <img src="<?php echo esc_url($emblem); ?>" alt="" onerror="this.onerror=null;this.src='<?php echo esc_url($fallback); ?>'">
  </div>
  <div class="site"><?php echo esc_html($bz_site['title']); ?></div>
  <h1><?php echo esc_html($title); ?></h1>
  <p class="msg"><?php echo esc_html($msg); ?></p>
  <?php if ($until && $until > time()): ?>
  <div class="count" id="count" data-until="<?php echo (int)$until * 1000; ?>"><div><b id="cd">0</b><span>يوم</span></div><div><b id="ch">0</b><span>ساعة</span></div><div><b id="cm">0</b><span>دقيقة</span></div><div><b id="cs">0</b><span>ثانية</span></div></div>
  <script>(function(){var u=+document.getElementById('count').dataset.until;function t(){var s=Math.max(0,Math.floor((u-Date.now())/1000));if(s===0){location.reload();return;}document.getElementById('cd').textContent=Math.floor(s/86400);document.getElementById('ch').textContent=Math.floor(s%86400/3600);document.getElementById('cm').textContent=Math.floor(s%3600/60);document.getElementById('cs').textContent=s%60;}t();setInterval(t,1000);})();</script>
  <?php endif; ?>
  <div class="dhikr">سبحان الله وبحمده، سبحان الله العظيم</div>
  <div class="links">
    <?php if ($f['email']): ?><a href="mailto:<?php echo esc_attr($f['email']); ?>">البريد</a><?php endif; ?>
    <?php if ($f['instagram']): ?><a href="<?php echo esc_url($f['instagram']); ?>" target="_blank" rel="noopener">Instagram</a><?php endif; ?>
    <?php if ($f['youtube']): ?><a href="<?php echo esc_url($f['youtube']); ?>" target="_blank" rel="noopener">YouTube</a><?php endif; ?>
    <?php if ($f['telegram']): ?><a href="<?php echo esc_url($f['telegram']); ?>" target="_blank" rel="noopener">Telegram</a><?php endif; ?>
  </div>
</main>
</body>
</html>
