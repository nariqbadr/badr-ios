<?php
if (!defined('ABSPATH')) { exit; }
$bz_site = bz_content()['site'];
$bz_admin = (bool)bz_current_user();
$bz_brand = bz_brand();
$bz_logo = $bz_brand['logo'];
$bz_theme = $bz_site['defaultTheme'];
if ((!empty($bz_site['maintenance']['enabled']) && !$bz_admin) || ($bz_admin && isset($_GET['bz_preview_maintenance']))) {
    if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
    header('X-LiteSpeed-Cache-Control: no-cache');
    require get_theme_file_path('inc/maintenance.php');
    exit;
}
function bz_i($n, $cls = '') { return '<svg class="ic ' . esc_attr($cls) . '" aria-hidden="true"><use href="#i-' . esc_attr($n) . '"/></svg>'; }
?><!doctype html>
<html lang="ar" dir="rtl" data-theme="<?php echo esc_attr($bz_theme); ?>">
<head>
<style>.intro{display:none}</style>
<style>html.i18n-wait body{visibility:hidden}</style>
<script>window.BZ_I18N={base:<?php echo wp_json_encode(get_theme_file_uri('assets/i18n/')); ?>,v:<?php echo wp_json_encode(BZ_VERSION); ?>};</script>
<script src="<?php echo esc_url(get_theme_file_uri('assets/js/i18n.js') . '?v=' . BZ_VERSION); ?>"></script>
<meta charset="<?php bloginfo('charset'); ?>">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="<?php echo esc_attr($bz_site['pwa']['themeColor'] ?: '#0f1d1b'); ?>">
<?php $bz_meta = bz_route_meta($bz_site); ?>
<meta name="description" content="<?php echo esc_attr($bz_meta['desc']); ?>">
<?php if ($bz_site['seo']['keywords']): ?><meta name="keywords" content="<?php echo esc_attr($bz_site['seo']['keywords']); ?>"><?php endif; ?>
<link rel="canonical" href="<?php echo esc_url($bz_meta['url']); ?>">
<meta property="og:site_name" content="<?php echo esc_attr($bz_site['title']); ?>">
<meta property="og:locale" content="ar_AR">
<meta property="og:type" content="<?php echo esc_attr($bz_meta['type']); ?>">
<meta property="og:title" content="<?php echo esc_attr($bz_meta['title']); ?>">
<meta property="og:description" content="<?php echo esc_attr($bz_meta['desc']); ?>">
<meta property="og:url" content="<?php echo esc_url($bz_meta['url']); ?>">
<?php if ($bz_meta['image']): ?><meta property="og:image" content="<?php echo esc_url($bz_meta['image']); ?>"><meta name="twitter:image" content="<?php echo esc_url($bz_meta['image']); ?>"><?php endif; ?>
<?php if (!empty($bz_meta['audio'])): ?><meta property="og:audio" content="<?php echo esc_url($bz_meta['audio']); ?>"><?php endif; ?>
<?php if (!empty($bz_meta['video'])): ?><meta property="og:video" content="<?php echo esc_url($bz_meta['video']); ?>"><meta property="og:video:type" content="video/mp4"><?php endif; ?>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="<?php echo esc_attr($bz_meta['title']); ?>">
<meta name="twitter:description" content="<?php echo esc_attr($bz_meta['desc']); ?>">
<?php if ($bz_site['pwa']['enabled']): ?><link rel="manifest" href="<?php echo esc_url(add_query_arg(['bz_asset' => 'manifest', 'v' => BZ_VERSION], home_url('/'))); ?>"><?php endif; ?>
<link rel="icon" href="<?php echo esc_url(get_theme_file_uri('assets/img/favicon.ico') . '?v=2'); ?>" sizes="48x48">
<link rel="icon" type="image/png" sizes="192x192" href="<?php echo esc_url(get_theme_file_uri('assets/img/icon-192.png') . '?v=2'); ?>">
<link rel="apple-touch-icon" href="<?php echo esc_url(get_theme_file_uri('assets/app/icon.png')); ?>">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="بدر التلاوات">
<?php require get_theme_file_path('inc/splash.php'); ?>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<?php // the hosts the whole-Quran audio comes from: the connection is ready before the first surah is played
$bz_hosts = [];
foreach ((function_exists('bz_quran_fulls') ? bz_quran_fulls() : []) as $bz_q) { $bz_u = $bz_q['pat'] ?? (is_object($bz_q['files'] ?? null) ? (array_values((array)$bz_q['files'])[0] ?? '') : ''); $bz_h = wp_parse_url((string)$bz_u, PHP_URL_HOST); if ($bz_h && $bz_h !== wp_parse_url(home_url(), PHP_URL_HOST)) $bz_hosts[$bz_h] = 1; }
foreach (array_slice(array_keys($bz_hosts), 0, 4) as $bz_h) echo '<link rel="preconnect" href="https://' . esc_attr($bz_h) . '">';
?>
<script>(function(){var d=document.documentElement;try{var q=/[?&]app=1\b/.test(location.search);if(/[?&]embed=1\b/.test(location.search)){d.classList.add('embed');try{sessionStorage.setItem('bzIntro','1');}catch(e){}var em=location.search.match(/[?&]theme=([a-z]+)/);if(em)try{localStorage.setItem('bzTheme',JSON.stringify(em[1]));}catch(e){}}if(q)sessionStorage.setItem('bzApp','1');if(q||sessionStorage.getItem('bzApp')||navigator.standalone===true||matchMedia('(display-mode: standalone)').matches){d.classList.add('app-mode');document.querySelector('meta[name=viewport]').setAttribute('content','width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');}}catch(e){}try{var t=JSON.parse(localStorage.getItem('bzTheme')||'null');if(<?php echo $bz_site['features']['themeSwitcher'] ? 'true' : 'false'; ?>&&/^(dark|light|parchment|navy|black|stars|dawn|marble|maroon|silver|sky|nightblue)$/.test(t))d.dataset.theme=t;}catch(e){}
try{if(<?php echo ($bz_site['features']['intro'] && !$bz_site['maintenance']['enabled']) ? 'true' : 'false'; ?>&&!sessionStorage.getItem('bzIntro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!location.hash.replace(/^#\/?/,'')&&location.pathname.replace(/\/+$/,'')===<?php echo wp_json_encode(rtrim((string)wp_parse_url(home_url('/'), PHP_URL_PATH), '/')); ?>)d.classList.add('show-intro');}catch(e){}})();</script>
<style>:root{--accent-custom:<?php echo esc_html(preg_match('/^#[0-9a-f]{6}$/i', $bz_site['accent']) ? $bz_site['accent'] : '#c9a45c'); ?>}</style>
<?php wp_head(); ?>
</head>
<body <?php body_class('bz'); ?>>
<?php wp_body_open(); ?>
<?php require get_theme_file_path('inc/icons.php'); ?>
<div class="intro" id="intro" aria-hidden="true">
  <div class="intro-stage">
    <div class="intro-mark">
      <svg class="intro-star" viewBox="0 0 200 200">
        <rect class="d1" x="44" y="44" width="112" height="112"/>
        <rect class="d2" x="44" y="44" width="112" height="112" transform="rotate(45 100 100)"/>
        <rect class="d3" x="32" y="32" width="136" height="136" transform="rotate(45 100 100)"/>
        <rect class="d4" x="32" y="32" width="136" height="136"/>
      </svg>
      <svg class="intro-logo" viewBox="0 0 1024 1024" aria-hidden="true">
        <defs>
          <linearGradient id="lgGold" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1024" y2="1024"><stop offset="0" stop-color="#F6E2AD"/><stop offset=".5" stop-color="#D9B56D"/><stop offset="1" stop-color="#9A7434"/></linearGradient>
          <linearGradient id="lgGold2" gradientUnits="userSpaceOnUse" x1="0" y1="260" x2="0" y2="580"><stop offset="0" stop-color="#F3DCA2"/><stop offset="1" stop-color="#B48A42"/></linearGradient>
          <linearGradient id="lgCres" gradientUnits="userSpaceOnUse" x1="170" y1="0" x2="840" y2="0"><stop offset="0" stop-color="#E9CF91"/><stop offset=".5" stop-color="#B78F48" stop-opacity=".9"/><stop offset="1" stop-color="#B78F48" stop-opacity="0"/></linearGradient>
          <linearGradient id="lgWave" gradientUnits="userSpaceOnUse" x1="240" y1="0" x2="324" y2="0"><stop offset="0" stop-color="#D9B56D" stop-opacity=".15"/><stop offset="1" stop-color="#E9CF91"/></linearGradient>
          <radialGradient id="lgBg" cx="512" cy="512" r="720" gradientUnits="userSpaceOnUse"><stop class="s1" offset="0" stop-color="#173029"/><stop class="s2" offset=".5" stop-color="#0E1D19"/><stop class="s3" offset="1" stop-color="#070F0D"/></radialGradient>
          <linearGradient id="lgSheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF3D0" stop-opacity="0"/><stop offset=".5" stop-color="#FFF3D0" stop-opacity=".18"/><stop offset="1" stop-color="#FFF3D0" stop-opacity="0"/></linearGradient>
          <clipPath id="lgCircle"><circle cx="512" cy="512" r="512"/></clipPath>
          <mask id="lgCresMask"><rect width="1024" height="1024" fill="#fff"/><circle cx="540" cy="486" r="330" fill="#000"/></mask>
          <clipPath id="lgOuter"><circle cx="505" cy="500" r="335"/></clipPath>
          <mask id="lgMoonMask"><rect width="1024" height="1024" fill="#fff"/><circle cx="822" cy="192" r="26" fill="#000"/></mask>
        </defs>
        <g clip-path="url(#lgCircle)">
          <circle class="lg-bg" cx="512" cy="512" r="512" fill="url(#lgBg)"/>
          <circle class="lg-dot" cx="170" cy="180" r="2.4" fill="#E9DCC0" style="--d:1.90s"/>
          <circle class="lg-dot" cx="860" cy="150" r="3.4" fill="#E9DCC0" style="--d:1.95s"/>
          <circle class="lg-dot" cx="790" cy="290" r="4.4" fill="#E9DCC0" style="--d:2.00s"/>
          <circle class="lg-dot" cx="120" cy="420" r="2.4" fill="#E9DCC0" style="--d:2.05s"/>
          <circle class="lg-dot" cx="900" cy="560" r="3.4" fill="#E9DCC0" style="--d:2.10s"/>
          <circle class="lg-dot" cx="230" cy="860" r="4.4" fill="#E9DCC0" style="--d:2.15s"/>
          <circle class="lg-dot" cx="820" cy="840" r="2.4" fill="#E9DCC0" style="--d:2.20s"/>
          <circle class="lg-dot" cx="640" cy="120" r="3.4" fill="#E9DCC0" style="--d:2.25s"/>
          <circle class="lg-dot" cx="340" cy="120" r="4.4" fill="#E9DCC0" style="--d:2.30s"/>
          <circle class="lg-dot" cx="930" cy="380" r="2.4" fill="#E9DCC0" style="--d:2.35s"/>
          <circle class="lg-moon" cx="808" cy="204" r="28" fill="#EFE3C6" mask="url(#lgMoonMask)"/>
          <circle cx="505" cy="500" r="335" transform="rotate(-90 505 500)" mask="url(#lgCresMask)" class="lg-t" pathLength="1" style="--d:0.35s;--du:1.15s;stroke-width:5"/>
          <circle cx="540" cy="486" r="330" transform="rotate(-90 540 486)" clip-path="url(#lgOuter)" class="lg-t" pathLength="1" style="--d:0.45s;--du:1.15s;stroke-width:5"/>
          <circle class="lg-f" cx="505" cy="500" r="335" fill="url(#lgCres)" mask="url(#lgCresMask)" style="--d:1.45s"/>
          <path d="M357 268 a6 6 0 1 0 0.1 0z" class="lg-t" pathLength="1" style="--d:0.60s;--du:0.80s;stroke-width:3"/>
          <path d="M357 268 a6 6 0 1 0 0.1 0z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M352 286 h10 v14 h-10z" class="lg-t" pathLength="1" style="--d:0.66s;--du:0.80s;stroke-width:3"/>
          <path d="M352 286 h10 v14 h-10z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M343 330 L357 296 L371 330 Z" class="lg-t" pathLength="1" style="--d:0.72s;--du:0.80s;stroke-width:3"/>
          <path d="M343 330 L357 296 L371 330 Z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <rect x="341" y="330" width="32" height="56" rx="3" class="lg-t" pathLength="1" style="--d:0.78s;--du:0.80s;stroke-width:3"/>
          <rect x="341" y="330" width="32" height="56" rx="3" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <rect x="333" y="386" width="48" height="10" rx="4" class="lg-t" pathLength="1" style="--d:0.84s;--du:0.80s;stroke-width:3"/>
          <rect x="333" y="386" width="48" height="10" rx="4" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M339 396 h36 l-3 170 h-30 z" class="lg-t" pathLength="1" style="--d:0.90s;--du:0.80s;stroke-width:3"/>
          <path d="M339 396 h36 l-3 170 h-30 z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M392 566 C392 500, 430 470, 458 462 C486 470, 524 500, 524 566 Z" class="lg-t" pathLength="1" style="--d:0.75s;--du:0.80s;stroke-width:3"/>
          <path d="M392 566 C392 500, 430 470, 458 462 C486 470, 524 500, 524 566 Z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <rect x="452" y="430" width="12" height="34" rx="5" class="lg-t" pathLength="1" style="--d:0.81s;--du:0.80s;stroke-width:3"/>
          <rect x="452" y="430" width="12" height="34" rx="5" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M458 404 a12 12 0 1 0 8 21 a9 9 0 1 1 -8 -21z" class="lg-t" pathLength="1" style="--d:0.87s;--du:0.80s;stroke-width:3"/>
          <path d="M458 404 a12 12 0 1 0 8 21 a9 9 0 1 1 -8 -21z" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <rect x="384" y="564" width="148" height="12" rx="4" class="lg-t" pathLength="1" style="--d:0.93s;--du:0.80s;stroke-width:3"/>
          <rect x="384" y="564" width="148" height="12" rx="4" class="lg-f" fill="url(#lgGold2)" style="--d:1.45s;--du:0.80s"/>
          <path d="M470 232 C575 192, 708 222, 712 318 C716 396, 642 444, 548 456 L552 432 C622 418, 662 380, 660 324 C657 262, 580 238, 480 258 Z" class="lg-t" pathLength="1" style="--d:0.55s;--du:1.05s;stroke-width:4"/>
          <path d="M470 232 C575 192, 708 222, 712 318 C716 396, 642 444, 548 456 L552 432 C622 418, 662 380, 660 324 C657 262, 580 238, 480 258 Z" class="lg-f" fill="url(#lgGold)" style="--d:1.50s;--du:0.80s"/>
          <path d="M520 452 C650 440, 768 498, 764 606 C760 710, 640 772, 470 764 C420 762, 384 752, 352 738 C398 746, 432 748, 468 746 C606 748, 702 690, 704 606 C706 530, 630 486, 528 480 Z" class="lg-t" pathLength="1" style="--d:0.85s;--du:1.05s;stroke-width:4"/>
          <path d="M520 452 C650 440, 768 498, 764 606 C760 710, 640 772, 470 764 C420 762, 384 752, 352 738 C398 746, 432 748, 468 746 C606 748, 702 690, 704 606 C706 530, 630 486, 528 480 Z" class="lg-f" fill="url(#lgGold)" style="--d:1.62s;--du:0.80s"/>
          <path d="M262 776 C400 744, 520 690, 620 600 C580 690, 470 760, 300 792 C286 795, 270 790, 262 776 Z" class="lg-t" pathLength="1" style="--d:1.15s;--du:1.05s;stroke-width:4"/>
          <path d="M262 776 C400 744, 520 690, 620 600 C580 690, 470 760, 300 792 C286 795, 270 790, 262 776 Z" class="lg-f" fill="url(#lgGold)" style="--d:1.74s;--du:0.80s"/>
          <rect class="lg-wave" x="240" y="505" width="8" height="30" rx="4" fill="url(#lgWave)" style="--d:1.75s"/>
          <rect class="lg-wave" x="259" y="489" width="8" height="62" rx="4" fill="url(#lgWave)" style="--d:1.83s"/>
          <rect class="lg-wave" x="278" y="468" width="8" height="104" rx="4" fill="url(#lgWave)" style="--d:1.91s"/>
          <rect class="lg-wave" x="297" y="485" width="8" height="70" rx="4" fill="url(#lgWave)" style="--d:1.99s"/>
          <rect class="lg-wave" x="316" y="454" width="8" height="132" rx="4" fill="url(#lgWave)" style="--d:2.07s"/>
          <rect class="lg-sheen" x="-1024" y="0" width="1024" height="1024" fill="url(#lgSheen)"/>
        </g>
      </svg>
    </div>
    <p class="intro-title"><?php echo esc_html($bz_site['title']); ?></p>
    <p class="intro-en" dir="ltr"><?php echo esc_html($bz_site['tagline']); ?></p>
    <p class="intro-sub"><?php echo esc_html($bz_site['subtitle']); ?></p>
  </div>
  <button class="intro-skip" id="introSkip" type="button">تخطَّ</button>
</div>
<script>window.BZ_ADMIN=<?php echo $bz_admin ? 'true' : 'false'; ?>;</script>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>

<div class="maintenance" id="maintenance" hidden>
  <div class="maintenance-box"><svg class="arch-line" viewBox="0 0 100 130" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg><h1>الموقع في صيانة قصيرة</h1><p id="maintenanceText"></p></div>
</div>

<?php $bz_dl = $bz_site['app']['download'] ?? []; $bz_apk = ($bz_dl['apkUrl'] ?? '') ?: get_theme_file_uri('assets/app/badr-al-tilawat.apk'); ?>
<script>window.BZ_APK = <?php echo wp_json_encode($bz_apk); ?>; window.BZ_APK_ICON = <?php echo wp_json_encode(get_theme_file_uri('assets/app/icon.png')); ?>;</script>
<div class="announce" id="announce" hidden><div class="wrap"><span id="announceText"></span><a id="announceLink" hidden>التفاصيل</a><button class="icon-btn sm" id="announceClose" aria-label="إغلاق الإعلان"><?php echo bz_i('close'); ?></button></div></div>

<header class="topbar" id="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="<?php echo esc_url(home_url('/')); ?>" aria-label="الرئيسية">
      <img class="brand-logo" src="<?php echo esc_url($bz_logo); ?>" data-app="<?php echo esc_url(get_theme_file_uri('assets/app/icon.png')); ?>" alt="" width="40" height="40" onerror="this.onerror=null;this.src='<?php echo esc_url(get_theme_file_uri('assets/img/logo.png')); ?>'">
      <span class="brand-text"><strong id="brandTitle"><?php echo esc_html($bz_site['title']); ?></strong><small id="brandTag" dir="ltr"><?php echo esc_html($bz_site['tagline'] ?: $bz_site['subtitle']); ?></small></span>
    </a>
    <b class="app-title" id="appTitle">الرئيسية</b>
    <nav class="mainnav" id="mainnav" aria-label="القائمة الرئيسية">
      <a href="<?php echo esc_url(home_url('/')); ?>" data-route="home">الرئيسية</a>
      <a href="<?php echo esc_url(home_url('/recitations')); ?>" data-route="recitations" data-sec="recitations">التلاوات</a>
      <a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-route="mushaf" data-sec="mushaf">المصحف</a>
      <a href="<?php echo esc_url(home_url('/adhkar')); ?>" data-route="adhkar" data-sec="adhkar">الأذكار</a>
      <a href="<?php echo esc_url(home_url('/fiqh')); ?>" data-route="fiqh" data-sec="fiqh">الفقه</a>
      <a href="<?php echo esc_url(home_url('/live')); ?>" data-route="live" data-sec="live">البث المباشر</a>
      <a href="<?php echo esc_url(home_url('/maker')); ?>" data-route="maker" data-sec="maker">صمّم آية</a>
      <a href="<?php echo esc_url(home_url('/timeline')); ?>" data-route="timeline" data-sec="timeline">الخط الزمني</a>
      <a href="<?php echo esc_url(home_url('/community')); ?>" data-route="community" data-sec="community">المجتمع</a>
      <a href="<?php echo esc_url(home_url('/about')); ?>" data-route="about" data-sec="about">عن الشيخ</a>
    </nav>
    <div class="top-actions">
      <a class="icon-btn" href="<?php echo esc_url(home_url('/library')); ?>" data-route="library" aria-label="مكتبتي" title="مكتبتي"><?php echo bz_i('library'); ?></a>
      <button class="icon-btn" id="searchBtn" aria-label="بحث" title="بحث (/)"><?php echo bz_i('search'); ?></button>
      <button class="icon-btn" id="bellBtn" aria-label="التنبيهات" title="التنبيهات"><?php echo bz_i('bell'); ?><i class="dot" id="bellDot" hidden></i></button>
      <button class="icon-btn" id="langBtn" aria-label="اللغة" title="اللغة"><?php echo bz_i('globe'); ?><b class="lang-code" id="langCode"></b></button>
      <div class="theme-pop" id="themePop"><button class="icon-btn" id="themeBtn" aria-label="اختيار الوضع" aria-haspopup="true" aria-expanded="false" title="الوضع"><?php echo bz_i('palette'); ?></button>
        <div class="theme-menu" id="themeMenu" role="menu" hidden>
          <button role="menuitemradio" data-theme-set="dark"><i style="background:#0c1715;border-color:#c9a45c"></i>ليلي زمردي</button>
          <button role="menuitemradio" data-theme-set="stars"><i style="background:radial-gradient(1px 1px at 30% 35%,#fff,transparent),radial-gradient(1px 1px at 65% 60%,#fff,transparent),#0b0e2b;border-color:#c4b3ff"></i>ليل ونجوم</button>
          <button role="menuitemradio" data-theme-set="dawn"><i style="background:linear-gradient(180deg,#2b1d48,#b8705e);border-color:#f2b48a"></i>فجر</button>
          <button role="menuitemradio" data-theme-set="maroon"><i style="background:#1d0a10;border-color:#d8b46a"></i>عنابي</button>
          <button role="menuitemradio" data-theme-set="silver"><i style="background:#16191d;border-color:#c9d2dc"></i>فضي</button>
          <button role="menuitemradio" data-theme-set="nightblue"><i style="background:#0e2032;border-color:#8fcaf2"></i>ليل أزرق</button>
          <button role="menuitemradio" data-theme-set="turquoise"><i style="background:#0b2e33;border-color:#f3dfa8"></i>فيروز مكّي</button>
          <button role="menuitemradio" data-theme-set="copper"><i style="background:#2b1a0e;border-color:#e8b77a"></i>نحاس الصحراء</button>
          <button role="menuitemradio" data-theme-set="navy"><i style="background:#0b1820;border-color:#5ec2bb"></i>كحلي</button>
          <button role="menuitemradio" data-theme-set="black"><i style="background:#0a0a0a;border-color:#d4b26a"></i>أسود فاخر</button>
          <button role="menuitemradio" data-theme-set="parchment"><i style="background:#efe5d2;border-color:#8a6a2e"></i>رقّ ذهبي</button>
          <button role="menuitemradio" data-theme-set="marble"><i style="background:linear-gradient(115deg,#f4f2ee 45%,#ddd6ca 47%,#f4f2ee 50%);border-color:#a8843c"></i>رخام الحرم</button>
          <button role="menuitemradio" data-theme-set="sky"><i style="background:linear-gradient(180deg,#c4e1f7,#f1f8fd);border-color:#2f7dbb"></i>سماء</button>
          <button role="menuitemradio" data-theme-set="light"><i style="background:#f6f2ea;border-color:#1c2b27"></i>نهاري</button>
        </div></div>
      <button class="icon-btn menu-btn" id="menuBtn" aria-label="القائمة" aria-expanded="false"><?php echo bz_i('menu'); ?></button>
    </div>
  </div>
</header>

<main id="main" tabindex="-1">

  <!-- ============ HOME ============ -->
  <section class="view" data-view="home">
    <section class="live-stage" id="liveStage" hidden aria-label="البث المباشر من المسجد الحرام">
      <div class="wrap">
        <div class="stage-frame">
          <div class="stage-video" id="stageVideo">
            <div class="stage-poster" id="stagePoster"><button class="stage-play" id="stagePlay" aria-label="تشغيل البث"><?php echo bz_i('play'); ?></button></div>
          </div>
          <div class="stage-shade" aria-hidden="true"></div>
          <div class="mosque-chips stage-chips" id="stageMosque" role="group" aria-label="اختر المسجد" hidden></div>
          <div class="stage-bar">
            <div class="stage-copy"><span class="live-pill"><i></i>مباشر الآن</span><h2 id="stageTitle">البث المباشر من المسجد الحرام</h2><small id="stageCity">مكة المكرمة</small><span class="stage-imam" id="stageImam" hidden></span></div>
            <div class="stage-prayer" id="stagePrayer" hidden><span id="stagePrayerName"></span><b id="stagePrayerLeft" dir="ltr"></b></div>
            <div class="stage-actions">
              <button class="stage-btn" id="stageSound" aria-pressed="false"><?php echo bz_i('mute', 'voff') . bz_i('volume', 'von'); ?><span>تشغيل الصوت</span></button>
              <button class="stage-btn icon" id="stageFull" aria-label="ملء الشاشة"><?php echo bz_i('expand'); ?></button>
              <a class="stage-btn icon" href="<?php echo esc_url(home_url('/live')); ?>" aria-label="صفحة البث"><?php echo bz_i('external'); ?></a>
            </div>
          </div>
        </div>
      </div>
    </section>
    <div class="hero">
      <div class="wrap hero-in">
        <div class="hero-copy">
          <p class="hero-kicker" id="heroKicker"><?php echo esc_html($bz_site['subtitle']); ?></p>
          <p class="greet" id="greet" hidden></p>
          <h1 class="hero-title" id="heroTitle"><?php echo esc_html(preg_replace('/\s*\|\s*/u', "\n", $bz_site['heroTitle'] ?: $bz_site['title'])); ?></h1>
          <p class="hero-text" id="heroText"><?php echo esc_html($bz_site['heroText']); ?></p>
          <div class="hero-cta">
            <button class="btn gold lg" id="heroPlay"><?php echo bz_i('play'); ?><span>استمع لأحدث تلاوة</span></button>
            <a class="btn ghost lg" href="<?php echo esc_url(home_url('/recitations')); ?>">تصفّح التلاوات</a>
          </div>
          <div class="hero-latest" id="heroLatest" hidden></div>
        </div>
        <figure class="hero-banner" id="heroBanner" hidden><img id="heroBannerImg" alt="<?php echo esc_attr($bz_site['title']); ?>"><span class="hb-frame" aria-hidden="true"></span></figure>
        <figure class="hero-arch" id="heroArch">
          <div class="arch-mask"><img id="heroImg" alt=""></div>
          <svg class="arch-line" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg>
          <svg class="arch-line inner" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg>
          <figcaption><b id="heroReciter"></b><span id="heroCount"></span></figcaption>
        </figure>
      </div>
    </div>

    <!-- app home: greeting with the next prayer, then shortcuts (shown in the app; the website keeps its hero) -->
    <section class="wrap home-quick" id="homeQuick">
      <div class="hq-top"><div><b id="hqGreet">أهلًا بك</b><small id="hqDate"></small><button type="button" class="hq-mosque" id="hqMosque" data-sec="mosques" hidden></button></div></div>
    </section>
    <section class="wrap home-quick home-tiles" id="homeTiles">
      <nav class="hq-tiles" aria-label="اختصارات"><a data-t="recitations" href="<?php echo esc_url(home_url('/recitations')); ?>" data-sec="recitations"><i><?php echo bz_i('mic'); ?></i><span>التلاوات</span></a><a data-t="mosques" href="<?php echo esc_url(home_url('/mosques')); ?>" data-sec="mosques"><i><?php echo bz_i('mosque'); ?></i><span>بيوت الله</span></a><a data-t="mushaf" href="<?php echo esc_url(home_url('/mushaf')); ?>" data-sec="mushaf"><i><?php echo bz_i('book'); ?></i><span>المصحف</span></a><a data-t="adhkar" href="<?php echo esc_url(home_url('/adhkar')); ?>" data-sec="adhkar"><i><?php echo bz_i('beads'); ?></i><span>الأذكار</span></a><button data-t="prayer" data-quick="prayer" data-sec="prayer"><i><?php echo bz_i('clock'); ?></i><span>الصلاة</span></button><button data-t="qibla" data-quick="qibla" data-feature="qibla"><i><?php echo bz_i('compass'); ?></i><span>القبلة</span></button><a data-t="maker" href="<?php echo esc_url(home_url('/maker')); ?>" data-sec="maker"><i><?php echo bz_i('image'); ?></i><span>صمّم آية</span></a><a data-t="library" href="<?php echo esc_url(home_url('/library')); ?>"><i><?php echo bz_i('library'); ?></i><span>مكتبتي</span></a><a data-t="listen" class="hq-x" href="<?php echo esc_url(home_url('/listen')); ?>" data-sec="mushaf"><i><?php echo bz_i('play'); ?></i><span>القرآن كاملًا</span></a><a data-t="community" class="hq-x" href="<?php echo esc_url(home_url('/community')); ?>" data-sec="community"><i><?php echo bz_i('chat'); ?></i><span>المجتمع</span></a><a data-t="live" class="hq-x" href="<?php echo esc_url(home_url('/live')); ?>" data-sec="live"><i><?php echo bz_i('live'); ?></i><span>البث المباشر</span></a><a data-t="fiqh" class="hq-x" href="<?php echo esc_url(home_url('/fiqh')); ?>" data-sec="fiqh"><i><?php echo bz_i('scroll'); ?></i><span>دروس الفقه</span></a><a data-t="timeline" class="hq-x" href="<?php echo esc_url(home_url('/timeline')); ?>" data-sec="timeline"><i><?php echo bz_i('clock'); ?></i><span>الخط الزمني</span></a><a class="hq-x" data-t="about" href="<?php echo esc_url(home_url('/about')); ?>" data-sec="about"><i><?php echo bz_i('user'); ?></i><span>عن الشيخ</span></a></nav>
      <button class="hq-edit" id="hqEdit" type="button"><?php echo bz_i('sliders'); ?><span>تخصيص الاختصارات</span></button>
    </section>
    <section class="prayer-band" id="prayerBand" data-sec="prayer">
      <div class="wrap prayer-in">
        <div class="prayer-place">
          <button class="link-btn" id="prayerPlaceBtn"><?php echo bz_i('pin'); ?><span id="prayerCity">مواقيت الصلاة</span></button>
          <small id="hijriDate"></small>
        </div>
        <ol class="prayer-times" id="prayerTimes" aria-label="مواقيت الصلاة اليوم"></ol>
        <div class="prayer-next"><span id="nextPrayerLabel">الصلاة القادمة</span><b id="prayerCountdown" dir="ltr">--:--:--</b></div>
        <button class="prayer-adhan" id="prayerAdhanBtn" type="button"><?php echo bz_i('bell'); ?><span>الأذان</span></button>
      </div>
    </section>

    <section class="wrap block vid-band" id="vidBand" data-sec="recitations" hidden>
      <header class="block-head"><h2>تلاوات مرئية</h2><a class="more" id="vidMore" href="<?php echo esc_url(home_url('/recitations')); ?>">عرض الكل <?php echo bz_i('chev-l'); ?></a></header>
      <div class="vid-row" id="vidRow"></div>
    </section>

    <div class="wrap home-grid">
      <section class="block latest-block" data-sec="recitations">
        <header class="block-head"><h2>أحدث التلاوات</h2><a class="more" href="<?php echo esc_url(home_url('/recitations')); ?>">كل التلاوات <?php echo bz_i('chev-l'); ?></a></header>
        <div class="track-list" id="latestList"></div>
      </section>
      <aside class="side-col">
        <section class="block resume-block" id="resumeBlock" hidden>
          <header class="block-head"><h2>تابع الاستماع</h2></header>
          <div id="resumeBox"></div>
        </section>
        <section class="block" id="weeklyBlock" data-sec="recitations">
          <header class="block-head"><h2>الأكثر استماعًا هذا الأسبوع</h2></header>
          <ol class="rank-list" id="weeklyList"></ol>
        </section>
      </aside>
    </div>

    <section class="wrap block reciters-block" data-sec="reciters">
      <header class="block-head"><h2>القرّاء</h2><div class="scroller-ctl"><button class="icon-btn sm" data-scroll="reciterRow" data-dir="1" aria-label="السابق"><?php echo bz_i('chev-r'); ?></button><button class="icon-btn sm" data-scroll="reciterRow" data-dir="-1" aria-label="التالي"><?php echo bz_i('chev-l'); ?></button></div></header>
      <div class="reciter-row" id="reciterRow"></div>
    </section>

    <div class="wrap daily-grid">
      <section class="ayah-card" id="ayahCard" data-sec="ayah">
        <header class="ayah-head"><h2>آية اليوم</h2><span id="ayahMeta"></span></header>
        <p class="ayah-note" id="ayahNote" hidden></p>
        <p class="ayah-text" id="ayahText">﴿ … ﴾</p>
        <div class="ayah-player">
          <button class="play-circle" id="ayahPlay" aria-label="تشغيل الآية"><?php echo bz_i('play', 'pl') . bz_i('pause', 'pa'); ?></button>
          <div class="ayah-progress"><input type="range" id="ayahSeek" min="0" max="1000" value="0" aria-label="تقدم صوت الآية"><div class="times"><span id="ayahCur">0:00</span><span id="ayahStatus">اختر القارئ واضغط تشغيل</span></div></div>
        </div>
        <div class="ayah-controls">
          <div class="ayah-avail" id="ayahAvail" hidden></div>
          <label class="field-inline"><span>القارئ</span><select id="ayahReciter">
            <option value="yasser">الشيخ ياسر الدوسري</option><option value="maher">الشيخ ماهر المعيقلي</option><option value="ali">الشيخ علي جابر</option><option value="qatami">الشيخ ناصر القطامي</option><option value="alafasy">الشيخ مشاري العفاسي</option><option value="ayyoub">الشيخ محمد أيوب</option><option value="husary">الشيخ محمود خليل الحصري</option><option value="minshawi">الشيخ محمد صديق المنشاوي</option>
          </select></label>
          <label class="field-inline"><span>التكرار</span><select id="ayahRepeat"><option value="1">مرة</option><option value="3">3 مرات</option><option value="5">5 مرات</option><option value="10">10 مرات</option><option value="0">مستمر</option></select></label>
          <div class="ayah-actions">
            <button class="chip" id="ayahPick"><?php echo bz_i('book'); ?>اختر آية</button>
            <button class="chip" id="ayahRandom"><?php echo bz_i('refresh'); ?>آية أخرى</button>
            <button class="chip icon-only" id="ayahCopy" aria-label="نسخ الآية" title="نسخ"><?php echo bz_i('copy'); ?></button>
            <button class="chip" id="ayahTafsir"><?php echo bz_i('scroll'); ?>التفسير</button>
            <button class="chip" id="ayahDesign" data-sec="maker"><?php echo bz_i('image'); ?>صمّمها</button>
            <button class="chip" id="ayahPost" data-sec="community"><?php echo bz_i('chat'); ?>انشرها في المجتمع</button>
            <button class="chip icon-only" id="ayahShare" aria-label="مشاركة الآية" title="مشاركة"><?php echo bz_i('share'); ?></button>
          </div>
        </div>
        <audio id="ayahAudio" preload="none"></audio>
      </section>
      <section class="dua-card" data-sec="dua">
        <header class="block-head"><h2>دعاء اليوم</h2></header>
        <p class="dua-text" id="duaText"></p>
        <div class="dua-actions"><button class="chip" id="duaNext"><?php echo bz_i('refresh'); ?>دعاء آخر</button><button class="chip icon-only" id="duaCopy" aria-label="نسخ الدعاء"><?php echo bz_i('copy'); ?></button></div>
        <nav class="tools" aria-label="أدوات">
          <a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-sec="mushaf"><?php echo bz_i('book'); ?>المصحف</a>
          <a href="<?php echo esc_url(home_url('/adhkar')); ?>" data-sec="adhkar"><?php echo bz_i('beads'); ?>الأذكار</a>
          <button id="ambBtn2"><?php echo bz_i('rain'); ?>أصوات هادئة</button>
          <button id="qiblaBtn" data-feature="qibla"><?php echo bz_i('compass'); ?>القبلة</button>
          <a href="<?php echo esc_url(home_url('/maker')); ?>" data-sec="maker"><?php echo bz_i('image'); ?>صمّم آية</a>
          <a href="<?php echo esc_url(home_url('/library')); ?>"><?php echo bz_i('library'); ?>مكتبتي</a>
          <button id="installBtn" hidden><?php echo bz_i('install'); ?>ثبّت التطبيق</button>
        </nav>
      </section>
    </div>

    <section class="wrap block home-explore" id="homeExplore">
      <header class="block-head"><h2>استكشف أيضًا</h2></header>
      <nav class="hq-tiles three"><a href="<?php echo esc_url(home_url('/live')); ?>" data-sec="live"><i><?php echo bz_i('live'); ?></i><span>البث المباشر</span></a><a href="<?php echo esc_url(home_url('/fiqh')); ?>" data-sec="fiqh"><i><?php echo bz_i('scroll'); ?></i><span>دروس الفقه</span></a><a href="<?php echo esc_url(home_url('/timeline')); ?>" data-sec="timeline"><i><?php echo bz_i('clock'); ?></i><span>الخط الزمني</span></a></nav>
    </section>
    <section class="wrap live-band" id="liveBand" data-sec="live" hidden>
      <a class="live-card" href="<?php echo esc_url(home_url('/live')); ?>">
        <span class="live-thumb" id="liveThumb"></span>
        <span class="live-copy"><span class="live-pill"><i></i>مباشر الآن</span><b id="liveBandTitle">البث المباشر من المسجد الحرام</b><small>مكة المكرمة — بث متواصل على مدار الساعة</small></span>
        <span class="btn gold"><?php echo bz_i('play'); ?>شاهد البث</span>
      </a>
    </section>
  </section>

  <!-- ============ RECITATIONS ============ -->
  <section class="view" data-view="recitations" hidden>
    <div class="wrap">
      <header class="page-head">
        <div><h1>التلاوات</h1><p id="recCount"></p></div>
        <button class="btn gold" id="recPlayAll"><?php echo bz_i('play'); ?>تشغيل الكل</button>
      </header>
      <div class="qf-banner" id="qfBanner" role="link" tabindex="0" hidden>
        <span class="qf-bn-wave" id="qfBannerWave" aria-hidden="true"></span>
        <div class="qf-bn-top"><span class="qf-bav" id="qfBannerAv"></span><span class="qf-bn-t"><b>القرآن الكريم كاملًا</b><small id="qfBannerSub">١١٤ سورة متتابعة</small></span><span class="go" id="qfBannerGo"><?php echo bz_i('play'); ?></span></div>
        <div class="qf-bn-recs" id="qfBannerRecs" hidden></div>
      </div>
      <section class="col-block" id="recCols" hidden></section>
      <div class="filters">
        <label class="search-field"><?php echo bz_i('search'); ?><input id="recSearch" type="search" placeholder="ابحث باسم السورة أو القارئ أو العنوان" autocomplete="off"></label>
        <label class="select-field"><span class="sr">ترتيب</span><select id="recSort"><option value="new">الأحدث أولًا</option><option value="popular">الأكثر استماعًا</option><option value="order">ترتيب الموقع</option><option value="az">حسب الاسم</option></select></label>
      </div>
      <div class="rcircles" id="recReciters" role="tablist" aria-label="تصفية حسب القارئ"></div>
      <div class="rk-seg" id="recKind" role="tablist" aria-label="نوع التلاوات" hidden><button role="tab" data-k="all">الكل <em id="recNT"></em></button><button role="tab" data-k="audio"><?php echo bz_i('phones'); ?>سمعي <em id="recNA"></em></button><button role="tab" data-k="video"><?php echo bz_i('film'); ?>مرئي <em id="recNV"></em></button></div>
      <div class="track-list" id="recList"></div>
      <div class="vid-list" id="recVideo" hidden></div>
    </div>
  </section>

  <!-- ============ CLIP (a short share-ready clip from a video recitation) ============ -->
  <section class="view" data-view="clip" hidden><div class="wrap clip" id="clip"></div></section>

  <!-- ============ WATCH (a video recitation) ============ -->
  <section class="view" data-view="watch" hidden>
    <div class="wrap watch">
      <div class="watch-main">
        <div class="vplayer" id="vp" tabindex="0">
          <video id="vpVideo" playsinline webkit-playsinline preload="metadata"></video>
          <div class="vp-spin" aria-hidden="true"></div>
          <div class="vp-ui">
            <div class="vp-mid"><button class="vp-s" id="vpBack" aria-label="رجوع 10 ثوانٍ"><?php echo bz_i('back10'); ?></button><button class="vp-pp" id="vpPlay" aria-label="تشغيل"><?php echo bz_i('play', 'pl'); ?><?php echo bz_i('pause', 'pa'); ?></button><button class="vp-s" id="vpFwd" aria-label="تقديم 10 ثوانٍ"><?php echo bz_i('fwd10'); ?></button></div>
            <div class="vp-bot">
              <input type="range" class="vp-bar range" id="vpBar" min="0" max="1000" value="0" step="1" aria-label="موضع التشغيل">
              <div class="vp-row"><span class="vp-time" id="vpTime">0:00 / 0:00</span><span class="vp-tools"><button class="vp-q" id="vpQ" aria-label="الجودة">720p</button><button class="vp-t" id="vpPip" aria-label="صورة داخل صورة"><?php echo bz_i('pip'); ?></button><button class="vp-t" id="vpFull" aria-label="ملء الشاشة"><?php echo bz_i('expand'); ?></button></span></div>
            </div>
          </div>
        </div>
        <div class="watch-info"><h1 id="wTitle"></h1><p id="wSub"></p></div>
        <a class="w-who" id="wWho" href="#"><img id="wWhoImg" alt=""><span><b id="wWhoName"></b><small id="wWhoCount"></small></span><span class="go">كل تلاواته</span></a>
        <div class="w-acts" id="wActs">
          <button class="gold" data-w="dl"><?php echo bz_i('download'); ?><span>تحميل</span></button>
          <button data-w="q"><?php echo bz_i('sliders'); ?><span>الجودة</span></button>
          <button data-w="audio"><?php echo bz_i('phones'); ?><span>صوت فقط</span></button>
          <button data-w="fav"><?php echo bz_i('heart'); ?><span>المفضلة</span></button>
          <button data-w="share"><?php echo bz_i('share'); ?><span>مشاركة</span></button>
        </div>
        <button class="w-clip" id="wClip"><span class="ic-b"><?php echo bz_i('image'); ?></span><span><b>اصنع مقطعًا للمشاركة</b><small>اختر حتى ٣٠ ثانية — تظهر الآيات تلقائيًا مع التلاوة</small></span><?php echo bz_i('chev-l'); ?></button>
        <p class="w-desc" id="wDesc" hidden></p>
      </div>
      <aside class="watch-next"><header class="block-head"><h2>التالي</h2><label class="w-auto"><input type="checkbox" id="wAuto" checked><span>تشغيل تلقائي</span></label></header><div class="vid-next" id="wNext"></div></aside>
    </div>
  </section>

  <!-- ============ RECITER ============ -->
  <section class="view" data-view="reciter" hidden>
    <div class="wrap">
      <header class="reciter-hero">
        <figure class="mini-arch"><div class="arch-mask"><img id="rcImg" alt=""></div><svg class="arch-line" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg></figure>
        <div class="reciter-info">
          <a class="back-link" href="<?php echo esc_url(home_url('/recitations')); ?>"><?php echo bz_i('chev-r'); ?>كل القرّاء</a>
          <h1 id="rcName"></h1>
          <p id="rcBio"></p>
          <div class="reciter-actions"><button class="btn gold" id="rcPlay"><?php echo bz_i('play'); ?>تشغيل كل تلاواته</button><button class="btn ghost" id="rcShuffle"><?php echo bz_i('shuffle'); ?>عشوائي</button><button class="icon-btn" id="rcShare" aria-label="مشاركة صفحة القارئ"><?php echo bz_i('share'); ?></button></div>
        </div>
      </header>
      <section class="col-block" id="rcCols" hidden></section>
      <div class="track-list" id="rcList"></div>
      <section class="block"><header class="block-head"><h2>قرّاء آخرون</h2></header><div class="reciter-row" id="rcOthers"></div></section>
    </div>
  </section>

  <!-- ============ COLLECTION (recitations grouped by the admin: a year, a Ramadan…) ============ -->
  <section class="view" data-view="collection" hidden><div class="wrap" id="colView"></div></section>

  <!-- ============ LIVE ============ -->
  <section class="view" data-view="live" hidden>
    <div class="wrap">
      <header class="page-head"><div><h1 id="liveTitle">البث المباشر من المسجد الحرام</h1><p>يبدأ البث بدون صوت. اضغط «تشغيل الصوت» للاستماع.</p></div><div class="mosque-chips" id="liveMosque" role="group" aria-label="اختر المسجد" hidden></div></header>
      <p class="live-state" id="liveState" hidden aria-live="polite"></p>
      <div class="video-frame" id="liveBox"><iframe id="liveFrame" title="البث المباشر" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <div class="video-actions">
        <button class="btn gold" id="liveSound"><?php echo bz_i('volume'); ?><span>تشغيل الصوت</span></button>
        <button class="btn ghost" id="liveReload"><?php echo bz_i('refresh'); ?>إعادة تحميل البث</button>
        <button class="btn ghost" id="liveFull"><?php echo bz_i('expand'); ?>ملء الشاشة</button>
        <a class="btn ghost" id="liveYt" target="_blank" rel="noopener"><?php echo bz_i('external'); ?>فتح في YouTube</a>
      </div>
      <section class="imams" id="liveImams" aria-label="جدول الأئمة"></section>
    </div>
  </section>

  <!-- ============ MUSHAF ============ -->
  <section class="view" data-view="mushaf" hidden>
    <div class="wrap mushaf-wrap">
      <header class="page-head"><div><h1>المصحف الشريف</h1><p>يفتح على آخر صفحة قرأتها. اسحب أو استخدم الأسهم لتقليب الصفحات، واضغط على أي آية لتسمعها أو تقرأ تفسيرها.</p></div><nav class="seg mf-tabs" aria-label="طريقة القراءة"><a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-tab="mushaf">المصحف</a><a href="<?php echo esc_url(home_url('/read')); ?>" data-tab="read">اقرأ واحفظ</a><a href="<?php echo esc_url(home_url('/listen')); ?>" data-tab="listen">استمع كاملًا</a></nav></header>
      <div class="wd-strip" id="wdStrip"></div>
      <div class="mq" id="mq">
        <div class="mq-bar">
          <button class="chip" id="mqIndexBtn"><?php echo bz_i('menu'); ?>الفهرس</button>
          <div class="mq-where" id="mqWhere" aria-live="polite"></div>
          <div class="mq-tools">
            <button class="icon-btn" id="mqListen" aria-label="استمع للصفحة" title="استمع للصفحة"><?php echo bz_i('play', 'pl') . bz_i('pause', 'pa'); ?></button>
            <button class="icon-btn" id="mqTafsir" aria-label="تفسير الصفحة" title="تفسير الصفحة"><?php echo bz_i('scroll'); ?></button>
            <button class="icon-btn" id="mqMark" aria-label="علامة على هذه الصفحة" title="علامة"><?php echo bz_i('bookmark'); ?></button>
            <button class="icon-btn" id="mqSmaller" aria-label="تصغير الخط"><?php echo bz_i('zoom-out'); ?></button>
            <button class="icon-btn" id="mqBigger" aria-label="تكبير الخط"><?php echo bz_i('zoom-in'); ?></button>
            <button class="icon-btn" id="mqFull" aria-label="ملء الشاشة"><?php echo bz_i('expand'); ?></button>
          </div>
        </div>
        <div class="mq-stage" dir="rtl" id="mqStage">
          <button class="mq-nav next" id="mqNext" aria-label="الصفحة التالية"><?php echo bz_i('chev-l'); ?></button>
          <div class="mq-book" id="mqBook" aria-live="polite"></div>
          <button class="mq-nav prev" id="mqPrev" aria-label="الصفحة السابقة"><?php echo bz_i('chev-r'); ?></button>
        </div>
        <div class="mq-player" id="mqPlayer" hidden>
          <span class="mq-pl-t" id="mqPlT"></span>
          <label class="select-field"><span class="sr">القارئ</span><select id="mqReciter"></select></label>
          <button class="icon-btn sm" id="mqStop" aria-label="إيقاف"><?php echo bz_i('close'); ?></button>
        </div>
        <div class="mq-marks" id="mqMarks"></div>
      </div>
      <audio id="mqAudio" preload="auto"></audio>
    </div>
  </section>

  <!-- ============ ADHKAR ============ -->
  <section class="view" data-view="adhkar" hidden>
    <div class="wrap narrow">
      <header class="page-head"><div><h1>الأذكار</h1><p id="dhikrSub">يتجدد العدّاد تلقائيًا كل يوم.</p></div></header>
      <div class="seg" id="dhikrTabs" role="tablist"><button data-kind="morning" role="tab">أذكار الصباح</button><button data-kind="evening" role="tab">أذكار المساء</button><button data-kind="sleep" role="tab">أذكار النوم</button></div>
      <div class="dhikr-progress"><div class="segs" id="dhikrSegs"></div><span id="dhikrPos"></span></div>
      <article class="dhikr-card">
        <p class="dhikr-text" id="dhikrText" title="اضغط للعدّ"></p>
        <div class="dhikr-note"><span id="dhikrNote"></span><button class="fadl-btn" id="dhikrFadlBtn" type="button" aria-expanded="false" hidden>فضله<?php echo bz_i('chev-d'); ?></button></div>
        <p class="dhikr-fadl" id="dhikrFadl" hidden></p>
        <button class="counter" id="dhikrCount" aria-label="سبّح — اضغط للعد"><b id="dhikrLeft">1</b><small>اضغط للعدّ</small></button>
        <div class="dhikr-nav">
          <button class="btn ghost" id="dhikrPrev"><?php echo bz_i('chev-r'); ?>السابق</button>
          <button class="icon-btn" id="dhikrCopy" aria-label="نسخ الذكر"><?php echo bz_i('copy'); ?></button>
          <button class="icon-btn" id="dhikrReset" aria-label="إعادة العدّ"><?php echo bz_i('refresh'); ?></button>
          <button class="btn ghost" id="dhikrNext">التالي<?php echo bz_i('chev-l'); ?></button>
        </div>
      </article>
    </div>
  </section>

  <!-- ============ FIQH ============ -->
  <section class="view" data-view="fiqh" hidden>
    <div class="wrap">
      <header class="page-head"><div><h1>دروس الفقه الشافعي</h1><p id="fiqhCount"></p></div></header>
      <div class="lesson-grid" id="fiqhGrid"></div>
    </div>
  </section>

  <!-- ============ ABOUT ============ -->
  <section class="view" data-view="about" hidden>
    <div class="wrap">
      <header class="about-hero">
        <figure class="mini-arch"><div class="arch-mask"><img id="abImg" alt=""></div><svg class="arch-line" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true"><path d="M2 128V50C2 25 22 11 50 2c28 9 48 23 48 48v78"/></svg></figure>
        <div><p class="hero-kicker" id="abTitle">عن الشيخ</p><h1 id="abName"></h1><p class="about-intro" id="abIntro"></p>
          <div class="reciter-actions"><a class="btn gold" id="abListen"><?php echo bz_i('play'); ?>استمع لتلاواته</a><a class="btn ghost" href="<?php echo esc_url(home_url('/timeline')); ?>"><?php echo bz_i('clock'); ?>الخط الزمني</a></div></div>
      </header>
      <div class="about-body">
        <article class="about-bio" id="abBio"></article>
        <aside class="about-side" id="abSide"></aside>
      </div>
      <section class="block" id="abGalleryBlock" hidden><header class="block-head"><h2>صور</h2></header><div class="gallery" id="abGallery"></div></section>
    </div>
  </section>

  <!-- ============ TIMELINE ============ -->
  <section class="view" data-view="timeline" hidden>
    <div class="wrap narrow">
      <header class="page-head"><div><h1>الخط الزمني</h1><p>رحلة التلاوات والمناسبات بالترتيب، من الأحدث إلى الأقدم.</p></div></header>
      <div class="seg" id="tlFilter" role="tablist"><button data-f="all">الكل</button><button data-f="events">المناسبات</button><button data-f="tracks">التلاوات</button></div>
      <ol class="timeline" id="timeline"></ol>
    </div>
  </section>

  <!-- ============ AYAH MAKER ============ -->
  <section class="view" data-view="maker" hidden>
    <div class="wrap">
      <header class="page-head"><div><h1>صمّم آية للمشاركة</h1><p>اختر الآيات والتصميم، ثم نزّلها صورة أو فيديو بالتلاوة لتيك توك وإنستغرام وواتساب.</p></div></header>
      <div class="maker">
        <div class="mk-preview">
          <div class="mk-canvas-box" id="mkBox"><canvas id="mkCanvas" width="1080" height="1920"></canvas><div class="mk-rec" id="mkRec" hidden><i></i><span id="mkRecText">جارٍ التسجيل…</span></div></div>
          <div class="mk-actions">
            <button class="btn ghost" id="mkPlay"><?php echo bz_i('play'); ?><span>معاينة بالصوت</span></button>
            <button class="btn ghost" id="mkPng"><?php echo bz_i('download'); ?>تحميل صورة</button>
            <button class="btn gold" id="mkVideo"><?php echo bz_i('live'); ?><span>إنشاء فيديو</span></button>
          </div>
          <div class="mk-result" id="mkResult" hidden></div>
        </div>
        <div class="mk-panel">
          <section class="mk-group"><h3>الآيات</h3>
            <label class="mk-field"><span>السورة</span><select id="mkSurah"></select></label>
            <div class="mk-row"><label class="mk-field"><span>من آية</span><select id="mkFrom"></select></label><label class="mk-field"><span>إلى آية</span><select id="mkTo"></select></label></div>
            <label class="mk-field"><span>صوت القارئ</span><select id="mkReciter">
              <option value="Yasser_Ad-Dussary_128kbps">الشيخ ياسر الدوسري</option><option value="MaherAlMuaiqly128kbps|Maher_AlMuaiqly_64kbps">الشيخ ماهر المعيقلي</option><option value="Ali_Jaber_64kbps">الشيخ علي جابر</option><option value="Nasser_Alqatami_128kbps">الشيخ ناصر القطامي</option><option value="Saood_ash-Shuraym_128kbps">الشيخ سعود الشريم</option><option value="Abdurrahmaan_As-Sudais_192kbps">الشيخ عبدالرحمن السديس</option><option value="Alafasy_128kbps|Alafasy_64kbps">الشيخ مشاري العفاسي</option><option value="Muhammad_Ayyoub_128kbps|Muhammad_Ayyoub_64kbps">الشيخ محمد أيوب</option><option value="Minshawy_Murattal_128kbps">الشيخ محمد صديق المنشاوي</option><option value="Husary_128kbps|Husary_64kbps">الشيخ محمود خليل الحصري</option><option value="Abdul_Basit_Murattal_192kbps">الشيخ عبدالباسط عبدالصمد</option><option value="">بدون صوت</option>
            </select></label>
          </section>
          <section class="mk-group"><h3>التصميم</h3><div class="mk-templates" id="mkTemplates" role="radiogroup" aria-label="التصميم"></div>
            <div class="mk-videos" id="mkVidWrap" hidden>
              <div class="mk-vcats" id="mkVCats" role="group" aria-label="نوع الخلفية"></div>
              <div class="mk-vlist" id="mkVList"></div>
              <p class="hint" id="mkVHint"></p>
              <label class="mk-field"><span>تبديل الخلفيات</span><select id="mkVidMode"><option value="time" selected>كل مدة أحددها</option><option value="ayah">مع كل آية</option><option value="none">بدون تبديل (أول خلفية فقط)</option></select></label>
              <div class="mk-row"><label class="mk-field"><span>المدة بين كل انتقال (ثانية)</span><input type="number" id="mkEvery" min="2" max="120" step="1" value="8"></label><label class="mk-field"><span>مدة الانتقال (ثانية)</span><input type="number" id="mkTransLen" min="0.3" max="4" step="0.1" value="1.4"></label></div>
              <label class="mk-field"><span>نوع الانتقال</span><select id="mkTrans"><option value="fade">تلاشٍ ناعم</option><option value="black">تلاشٍ عبر الأسود</option><option value="white">تلاشٍ عبر الأبيض</option><option value="zoom">تكبير ودخول</option><option value="blur">ضبابي</option><option value="slide">انزلاق</option><option value="wipe">مسح بخط ضوء</option><option value="circle">دائرة تتسع</option></select></label>
              <label class="mk-upload"><?php echo bz_i('image'); ?><span>أضف فيديو من جهازك (MP4)</span><input type="file" id="mkVid" accept="video/*" multiple></label>
            </div>
            <label class="mk-upload" id="mkBgWrap" hidden><?php echo bz_i('image'); ?><span>اختر صورة خلفية من جهازك</span><input type="file" id="mkBg" accept="image/*"></label>
          </section>
          <section class="mk-group"><h3>المقاس</h3><div class="seg" id="mkSize" role="radiogroup"><button data-size="story">ستوري 9:16</button><button data-size="square">مربع 1:1</button><button data-size="post">منشور 4:5</button><button data-size="wide">عريض 16:9</button></div></section>
          <section class="mk-group"><h3>المؤثرات</h3>
            <label class="mk-field"><span>ظهور النص</span><select id="mkAnim"><option value="fade">تلاشٍ ناعم</option><option value="rise">صعود هادئ</option><option value="words">كلمة كلمة مع التلاوة</option><option value="glow">توهّج ذهبي</option><option value="shine">لمعة ذهبية تمر على النص</option><option value="blur">ظهور من الضباب</option><option value="scale">تكبير ناعم</option><option value="lines">سطرًا بعد سطر</option><option value="wipe">كتابة من اليمين</option><option value="drop">نزول ناعم</option><option value="pop">ظهور بارز</option></select></label>
            <div class="mk-checks">
              <label class="switch-s"><input type="checkbox" id="mkParticles" checked><i></i>غبار ذهبي متطاير</label>
              <label class="switch-s"><input type="checkbox" id="mkZoom" checked><i></i>تقريب بطيء للخلفية</label>
              <label class="switch-s"><input type="checkbox" id="mkRays"><i></i>أشعة نور</label>
              <label class="switch-s"><input type="checkbox" id="mkBokeh"><i></i>هالات ضوء</label>
              <label class="switch-s"><input type="checkbox" id="mkRain"><i></i>مطر</label>
              <label class="switch-s"><input type="checkbox" id="mkVignette"><i></i>إطار سينمائي</label>
              <label class="switch-s"><input type="checkbox" id="mkBar" checked><i></i>شريط التقدم</label>
              <label class="switch-s"><input type="checkbox" id="mkMeta" checked><i></i>اسم السورة ورقم الآية</label>
              <label class="switch-s"><input type="checkbox" id="mkRName" checked><i></i>اسم القارئ</label>
              <label class="switch-s"><input type="checkbox" id="mkMark" checked><i></i>اسم الموقع</label>
            </div>
            <label class="mk-field"><span>نص اسم القارئ <small class="hint">(اتركه فارغًا: «بصوت الشيخ …»)</small></span><input type="text" id="mkRText" maxlength="70" placeholder="مثل: بصوت فضيلة الشيخ …"></label>
            <div class="mk-row"><label class="mk-field"><span>خط اسم القارئ</span><select id="mkRFont"><option value="plex">عادي</option><option value="amiri">أميري</option><option value="ruqaa">رقعة</option><option value="kufi">كوفي</option><option value="tajawal">تجوال عريض</option><option value="lateef">لطيف</option></select></label>
              <label class="mk-field"><span>حجم اسم القارئ</span><input type="range" id="mkRSize" min="70" max="170" value="100"></label></div>
            <label class="mk-field"><span>نص اسم الموقع <small class="hint">(مثل: تطبيق بدر التلاوات — فارغ: النص المعتاد)</small></span><input type="text" id="mkMText" maxlength="60"></label>
            <div class="mk-row"><label class="mk-field"><span>خط اسم الموقع</span><select id="mkMFont"><option value="plex">عادي</option><option value="amiri">أميري</option><option value="ruqaa">رقعة</option><option value="kufi">كوفي</option><option value="tajawal">تجوال عريض</option><option value="lateef">لطيف</option></select></label>
              <label class="mk-field"><span>حجم اسم الموقع</span><input type="range" id="mkMSize" min="70" max="200" value="100"></label></div>
            <div class="mk-row"><label class="mk-field"><span>صوت الطبيعة مع التلاوة</span><select id="mkAmb"><option value="">بدون</option><option value="rain">مطر</option><option value="wind">رياح</option><option value="waves">أمواج البحر</option><option value="stream">جدول ماء</option><option value="night">ليل هادئ</option></select></label><label class="mk-field"><span>مستوى صوت الطبيعة</span><input type="range" id="mkAmbVol" min="5" max="100" value="35"></label></div>
            <h4 class="mk-sub">البداية والنهاية <small class="hint">(بالثواني — صفر = بدون)</small></h4>
            <div class="mk-row"><label class="mk-field"><span>دخول الصورة من الأسود</span><input type="number" id="mkVfi" min="0" max="3" step="0.1" value="0.6" inputmode="decimal"></label><label class="mk-field"><span>خروج الصورة إلى الأسود</span><input type="number" id="mkVfo" min="0" max="3" step="0.1" value="0.8" inputmode="decimal"></label></div>
            <div class="mk-row"><label class="mk-field"><span>دخول الصوت</span><input type="number" id="mkAfi" min="0" max="4" step="0.1" value="1" inputmode="decimal"></label><label class="mk-field"><span>خروج الصوت</span><input type="number" id="mkAfo" min="0" max="4" step="0.1" value="1.5" inputmode="decimal"></label></div>
            <label class="mk-field"><span>حجم الخط</span><input type="range" id="mkFont" min="70" max="140" value="100"></label>
            <label class="mk-field"><span>خط الآية</span><select id="mkFontFamily"><option value="amiri">أميري قرآن</option><option value="scheherazade">شهرزاد</option><option value="naskh">نسخ</option></select></label>
            <label class="mk-field"><span>التفسير تحت الآية</span><select id="mkTafsir"><option value="">بدون تفسير</option><option value="ar.muyassar">التفسير الميسر</option><option value="ar.jalalayn">تفسير الجلالين</option><option value="en.sahih">English translation</option></select></label>
          </section>
        </div>
      </div>
    </div>
  </section>

  <!-- ============ LIBRARY ============ -->
  <section class="view" data-view="read" hidden>
   <div class="wrap read-page">
    <header class="page-head"><div><h1>المصحف الشريف</h1><p>استمع وتابع الآيات وهي تُتلى، واحفظ بالتكرار.</p></div><nav class="seg mf-tabs" aria-label="طريقة القراءة"><a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-tab="mushaf">المصحف</a><a href="<?php echo esc_url(home_url('/read')); ?>" data-tab="read">اقرأ واحفظ</a><a href="<?php echo esc_url(home_url('/listen')); ?>" data-tab="listen">استمع كاملًا</a></nav></header>
    <div class="rd-index" id="rdIndex"></div>
    <div class="rd-wrap" id="rdWrap" hidden>
      <header class="rd-head">
        <div class="rd-titles"><a class="rd-back" href="<?php echo esc_url(home_url('/read')); ?>"><?php echo bz_i('chev-r'); ?>كل التلاوات</a><h2 id="rdTitle">سورة</h2></div>
      </header>
      <div class="rd-chips">
        <button class="rd-chip" id="rdWhoBtn" aria-label="اختر القارئ"><span class="av" id="rdWhoAv"></span><span class="rd-chip-t"><b id="rdWhoName"></b><small id="rdWhoSub"></small></span><?php echo bz_i('chev-d'); ?></button>
        <label class="rd-chip rd-chip-s"><span class="rd-sn" id="rdSnNum"></span><b id="rdSnName"></b><?php echo bz_i('chev-d'); ?><select id="rdSurah" aria-label="السورة"></select></label>
      </div>
      <div class="rd-bar" id="rdBar">
        <button class="rd-tool rd-play" id="rdPlay"><?php echo bz_i('play', 'pl') . bz_i('pause', 'pa'); ?><span>استمع</span></button>
        <label class="rd-tool" id="rdWordsL"><input type="checkbox" id="rdWords" checked><?php echo bz_i('sliders'); ?>تتبّع الكلمة</label>
        <label class="rd-tool" id="rdFollowL"><input type="checkbox" id="rdFollow" checked><?php echo bz_i('scroll'); ?>تمرير تلقائي</label>
        <button class="rd-tool" id="rdHifzBtn" aria-pressed="false"><?php echo bz_i('repeat'); ?>وضع الحفظ</button>
        <span class="rd-size"><button id="rdSmaller" aria-label="تصغير الخط">ا−</button><button id="rdBigger" aria-label="تكبير الخط">ا+</button></span>
      </div>
      <div class="rd-hifz" id="rdHifz" hidden>
        <label>من آية <select id="rdFrom"></select></label>
        <label>إلى آية <select id="rdTo"></select></label>
        <label>تكرار كل آية <select id="rdRepA"><option value="1">مرة</option><option value="2">مرتين</option><option value="3" selected>3 مرات</option><option value="5">5 مرات</option><option value="10">10 مرات</option></select></label>
        <label>تكرار المقطع كله <select id="rdRepR"><option value="1">مرة</option><option value="2">مرتين</option><option value="3">3 مرات</option><option value="0" selected>بلا توقف</option></select></label>
        <label>إخفاء الكلمات <select id="rdHide"><option value="none">إظهار الكل</option><option value="until">إخفاء حتى تُقرأ</option><option value="first">أول كلمة من كل آية فقط</option><option value="all">إخفاء الكل (المس للإظهار)</option><option value="grow">إخفاء يزيد مع كل تكرار</option></select></label>
        <span class="hint" id="rdHifzState"></span>
      </div>
      <article class="rd-text" id="rdText" dir="rtl" lang="ar"></article>
    </div>
   </div>
  </section>

  <!-- ============ THE WHOLE QURAN (whole surahs, end to end) ============ -->
  <section class="view" data-view="listen" hidden>
    <div class="wrap">
      <header class="page-head"><div><h1>المصحف الشريف</h1><p>القرآن الكريم كاملًا، سورةً بعد سورة دون انقطاع.</p></div><nav class="seg mf-tabs" aria-label="طريقة القراءة"><a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-tab="mushaf">المصحف</a><a href="<?php echo esc_url(home_url('/read')); ?>" data-tab="read">اقرأ واحفظ</a><a href="<?php echo esc_url(home_url('/listen')); ?>" data-tab="listen">استمع كاملًا</a></nav></header>
      <div class="qf-lib" id="qfLib" hidden>
        <label class="search-field qf-search"><?php echo bz_i('search'); ?><input id="qfLibQ" type="search" placeholder="ابحث عن سورة واسمعها بصوت أي قارئ" autocomplete="off"></label>
        <div class="qf-lbl" id="qfLibL">اختر القارئ</div>
        <div class="chips-row qf-schips" id="qfLibS" hidden></div>
        <div class="qf-vps" id="qfGrid"></div>
      </div>
      <div id="qfRec">
      <a class="qf-back" id="qfBack" href="<?php echo esc_url(home_url('/listen')); ?>" hidden><?php echo bz_i('chev-r'); ?>كل القرّاء</a>
      <div class="qf-vp qf-hero" id="qfHero"><div class="qf-vp-top"><span id="qfAvBox"></span><div class="qf-vp-t"><b id="qfName"></b><small id="qfSub">المصحف المرتّل · ١١٤ سورة · رواية حفص عن عاصم</small></div></div><div class="qf-wave tall" id="qfWave" aria-hidden="true"></div></div>
      <div class="qf-acts"><button class="btn gold" id="qfAll"><?php echo bz_i('play'); ?>تشغيل من الفاتحة</button><button class="btn ghost" id="qfShuffle"><?php echo bz_i('shuffle'); ?>عشوائي</button><button class="icon-btn qf-repbtn" id="qfRep" aria-label="التكرار" aria-pressed="false"><?php echo bz_i('repeat'); ?></button></div>
      <p class="qf-ytnote" id="qfYtNote" hidden>هذا المصحف يعمل والصفحة مفتوحة فقط، ولا يمكن تحميله أو تشغيله والشاشة مقفلة.</p>
      <div class="qf-yt" id="qfYt" hidden><div class="qf-yt-v"><div id="qfYtP"></div></div><div class="qf-yt-i" id="qfYtI"></div></div>
      <button class="qf-resume" id="qfResume" hidden><?php echo bz_i('clock'); ?><span id="qfResumeT"></span><span class="bar"><i id="qfResumeBar"></i></span></button>
      <div class="qf-dlbar" id="qfDlBar" hidden><span class="qf-dlic"><?php echo bz_i('download'); ?></span><span class="qf-dlt"><b id="qfDlT"></b><small id="qfDlS"></small><span class="bar"><i id="qfDlP"></i></span></span><button class="btn ghost sm" id="qfDlBtn"></button></div>
      <label class="search-field qf-search"><?php echo bz_i('search'); ?><input id="qfSearch" type="search" placeholder="ابحث عن سورة بالاسم أو الرقم" autocomplete="off"></label>
      <div class="qf-tools"><div class="chips-row" id="qfFilter" role="tablist" aria-label="تصفية السور"></div><button class="btn ghost sm" id="qfDl"><?php echo bz_i('download'); ?>التحميل</button><button class="btn ghost sm" id="qfSel"><?php echo bz_i('check'); ?>تحديد</button></div>
      <div class="qf-list" id="qfList"></div>
      <div class="qf-selbar" id="qfSelBar" hidden><b id="qfSelN"></b><button class="btn gold sm" id="qfSelDl"><?php echo bz_i('download'); ?>تحميل</button><button class="btn ghost sm" id="qfSelPlay"><?php echo bz_i('play'); ?>تشغيل</button><button class="icon-btn" id="qfSelX" aria-label="إلغاء التحديد"><?php echo bz_i('close'); ?></button></div>
      </div>
    </div>
  </section>

  <section class="view" data-view="community" hidden>
    <div class="wrap cm-wrap" id="cmRoot"><div class="cm-loading"><span class="spin"></span></div></div>
  </section>

  <section class="view" data-view="mosques" hidden><div class="bh-page" id="mosquesView"></div></section>
  <section class="view" data-view="library" hidden>
    <div class="wrap">
      <header class="page-head"><div><h1>مكتبتي</h1><p>محفوظة على هذا الجهاز فقط.</p></div></header>
      <div class="seg scroll" id="libTabs" role="tablist">
        <button data-lib="favs">المفضلة</button><button data-lib="later">استمع لاحقًا</button><button data-lib="recent">سجل الاستماع</button><button data-lib="playlists">قوائم التشغيل</button><button data-lib="offline">بدون إنترنت</button><button data-lib="queue">قائمة الانتظار</button>
      </div>
      <div id="libBody"></div>
    </div>
  </section>
</main>

<footer class="site-foot">
  <div class="wrap foot-in">
    <div class="foot-brand"><img src="<?php echo esc_url($bz_logo); ?>" alt="" width="56" height="56" loading="lazy" onerror="this.onerror=null;this.src='<?php echo esc_url(get_theme_file_uri('assets/img/logo.png')); ?>'"><div><strong id="footTitle"><?php echo esc_html($bz_site['title']); ?></strong><p id="footAbout"><?php echo esc_html($bz_site['footer']['about']); ?></p></div></div>
    <div class="foot-links" id="footLinks"></div>
  </div>
  <div class="wrap foot-bottom"><span id="footCredit"></span><a id="adminLink" hidden>لوحة التحكم</a></div>
</footer>

<!-- ============ PLAYER ============ -->
<div class="player" id="player" hidden>
  <button class="icon-btn player-close" id="plCollapse" aria-label="تصغير المشغّل"><?php echo bz_i('chev-d'); ?></button>
  <div class="pl-progress-mini"><i id="plMiniBar"></i></div>
  <div class="pl-in">
    <button class="pl-track" id="plExpand" aria-label="فتح المشغّل">
      <img id="plImg" alt="">
      <span class="pl-meta"><b id="plTitle">—</b><small id="plReciter"></small></span>
    </button>
    <div class="pl-center">
      <div class="pl-buttons">
        <button class="icon-btn sm" id="plShuffle" aria-label="تشغيل عشوائي" aria-pressed="false"><?php echo bz_i('shuffle'); ?></button>
        <button class="icon-btn" id="plPrev" aria-label="السابق"><?php echo bz_i('next'); ?></button>
        <button class="icon-btn" id="plBack10d" aria-label="رجوع ١٠ ثوانٍ" title="رجوع ١٠ ثوانٍ"><?php echo bz_i('back10'); ?></button>
        <button class="play-circle" id="plPlay" aria-label="تشغيل"><?php echo bz_i('play', 'pl') . bz_i('pause', 'pa'); ?></button>
        <button class="icon-btn" id="plFwd10d" aria-label="تقديم ١٠ ثوانٍ" title="تقديم ١٠ ثوانٍ"><?php echo bz_i('fwd10'); ?></button>
        <button class="icon-btn" id="plNext" aria-label="التالي"><?php echo bz_i('prev'); ?></button>
        <button class="icon-btn sm" id="plRepeat" aria-label="تكرار" aria-pressed="false"><?php echo bz_i('repeat'); ?></button>
      </div>
      <div class="pl-seek"><span id="plCur" dir="ltr">0:00</span><span class="pl-wave" id="plWave" aria-hidden="true"></span><input type="range" id="plSeek" min="0" max="1000" value="0" aria-label="موضع التشغيل"><span class="pl-marks" id="plMarks" aria-hidden="true"></span><span id="plDur" dir="ltr">0:00</span></div>
      <button class="pl-now" id="plNow" hidden><?php echo bz_i('book'); ?><span id="plNowT"></span><?php echo bz_i('chev-d'); ?></button>
    </div>
    <div class="pl-tools">
      <button class="icon-btn sm" id="plFav" aria-label="إضافة للمفضلة"><?php echo bz_i('heart'); ?></button>
      <button class="txt-btn" id="plSpeed" aria-label="سرعة التشغيل">1×</button>
      <button class="icon-btn sm" id="plAmb" aria-label="أصوات هادئة في الخلفية" title="أصوات هادئة"><?php echo bz_i('rain'); ?></button>
      <button class="icon-btn sm" id="plSleep" aria-label="مؤقت الإيقاف" data-feature="sleepTimer"><?php echo bz_i('timer'); ?></button>
      <div class="vol"><button class="icon-btn sm" id="plMute" aria-label="كتم الصوت"><?php echo bz_i('volume', 'von') . bz_i('mute', 'voff'); ?></button><input type="range" id="plVol" min="0" max="200" step="5" value="100" aria-label="مستوى الصوت"><span id="plVolVal">100%</span></div>
      <button class="icon-btn sm" id="plCh" aria-label="سور هذه التلاوة" title="سور هذه التلاوة" hidden><?php echo bz_i('book'); ?></button>
      <button class="icon-btn sm" id="plQueue" aria-label="قائمة الانتظار"><?php echo bz_i('queue'); ?></button>
      <button class="icon-btn sm" id="plMore" aria-label="المزيد"><?php echo bz_i('dots'); ?></button>
    </div>
    <button class="icon-btn sm mobile-play pl-x" id="plX" aria-label="إيقاف وإغلاق المشغّل"><?php echo bz_i('close'); ?></button>
    <div class="mobile-play pl-mob"><button class="icon-btn" id="plPrevM" aria-label="السابق"><?php echo bz_i('next'); ?></button><button class="icon-btn pl-skip" id="plBack10" aria-label="رجوع ١٠ ثوانٍ"><?php echo bz_i('back10'); ?></button><button class="play-circle sm" id="plPlayMobile" aria-label="تشغيل"><?php echo bz_i('play', 'pl') . bz_i('pause', 'pa'); ?></button><button class="icon-btn pl-skip" id="plFwd10" aria-label="تقديم ١٠ ثوانٍ"><?php echo bz_i('fwd10'); ?></button><button class="icon-btn" id="plNextM" aria-label="التالي"><?php echo bz_i('prev'); ?></button></div>
  </div>
  <audio id="audio" preload="metadata"></audio>
</div>

<nav class="tabbar" id="tabbar" aria-label="التنقل السفلي">
  <a href="<?php echo esc_url(home_url('/')); ?>" data-route="home"><?php echo bz_i('home'); ?><span>الرئيسية</span></a>
  <a href="<?php echo esc_url(home_url('/recitations')); ?>" data-route="recitations" data-sec="recitations"><?php echo bz_i('mic'); ?><span>التلاوات</span></a>
  <a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-route="mushaf" data-sec="mushaf"><?php echo bz_i('book'); ?><span>المصحف</span></a>
  <a href="<?php echo esc_url(home_url('/adhkar')); ?>" data-route="adhkar" data-sec="adhkar"><?php echo bz_i('beads'); ?><span>الأذكار</span></a>
  <a href="<?php echo esc_url(home_url('/library')); ?>" data-route="library"><?php echo bz_i('library'); ?><span>مكتبتي</span></a>
</nav>

<div class="drawer" id="drawer" hidden><div class="drawer-panel" role="dialog" aria-modal="true" aria-label="القائمة">
  <div class="drawer-head"><strong>القائمة</strong><button class="icon-btn" data-close aria-label="إغلاق"><?php echo bz_i('close'); ?></button></div>
  <div class="drawer-brand"><img src="<?php echo esc_url(get_theme_file_uri('assets/app/icon.png')); ?>" alt=""><div><b>بدر التلاوات</b><small><?php echo esc_html($bz_site['title']); ?></small></div></div>
  <nav class="drawer-nav">
    <div class="dq"><a href="<?php echo esc_url(home_url('/')); ?>"><?php echo bz_i('home'); ?><span>الرئيسية</span></a><a href="<?php echo esc_url(home_url('/recitations')); ?>" data-sec="recitations"><?php echo bz_i('mic'); ?><span>التلاوات</span></a><a href="<?php echo esc_url(home_url('/mushaf')); ?>" data-sec="mushaf"><?php echo bz_i('book'); ?><span>المصحف</span></a><button data-action="prayer" data-sec="prayer"><?php echo bz_i('clock'); ?><span>الصلاة</span></button></div>
    <div class="dg"><h3>القرآن والتلاوات</h3><div class="dg-box"><a href="<?php echo esc_url(home_url('/listen')); ?>" data-sec="mushaf"><?php echo bz_i('play'); ?><span>القرآن الكريم كاملًا</span></a><a href="<?php echo esc_url(home_url('/library')); ?>"><?php echo bz_i('library'); ?><span>مكتبتي</span></a><button data-action="wird" data-sec="mushaf"><?php echo bz_i('calendar'); ?><span>الورد اليومي</span></button><button data-action="ambient"><?php echo bz_i('rain'); ?><span>أصوات هادئة للاستماع</span></button></div></div>
    <div class="dg"><h3>الصلاة والأذكار</h3><div class="dg-box"><button data-action="prayer" data-sec="prayer"><?php echo bz_i('clock'); ?><span>مواقيت الصلاة والأذان</span></button><button data-action="qibla" data-feature="qibla"><?php echo bz_i('compass'); ?><span>اتجاه القبلة</span></button><a href="<?php echo esc_url(home_url('/mosques')); ?>" data-sec="mosques"><?php echo bz_i('mosque'); ?><span>بيوت الله</span></a><a href="<?php echo esc_url(home_url('/adhkar')); ?>" data-sec="adhkar"><?php echo bz_i('beads'); ?><span>الأذكار</span></a></div></div>
    <div class="dg"><h3>تعلّم وشارك</h3><div class="dg-box"><a href="<?php echo esc_url(home_url('/maker')); ?>" data-sec="maker"><?php echo bz_i('image'); ?><span>صمّم آية للمشاركة</span></a><a href="<?php echo esc_url(home_url('/live')); ?>" data-sec="live"><?php echo bz_i('live'); ?><span>البث المباشر</span></a><a href="<?php echo esc_url(home_url('/fiqh')); ?>" data-sec="fiqh"><?php echo bz_i('scroll'); ?><span>دروس الفقه</span></a><a href="<?php echo esc_url(home_url('/community')); ?>" data-sec="community"><?php echo bz_i('chat'); ?><span>المجتمع</span></a></div></div>
    <div class="dg"><h3>عن الشيخ</h3><div class="dg-box"><a href="<?php echo esc_url(home_url('/about')); ?>" data-sec="about"><?php echo bz_i('user'); ?><span>عن الشيخ</span></a><a href="<?php echo esc_url(home_url('/timeline')); ?>" data-sec="timeline"><?php echo bz_i('clock'); ?><span>الخط الزمني</span></a></div></div>
    <div class="dg"><h3>الإعدادات</h3><div class="dg-box"><button data-action="lang"><?php echo bz_i('globe'); ?><span>اللغة</span><b class="lang-name" id="drawerLang"></b></button><button data-action="theme" class="app-only"><?php echo bz_i('palette'); ?><span>المظهر</span></button><button data-action="name" data-feature="greeting"><?php echo bz_i('user'); ?><span>اسمك في الموقع</span></button><button data-action="share" class="app-only"><?php echo bz_i('share'); ?><span>شارك التطبيق</span></button><button data-action="app" id="drawerApp" hidden><?php echo bz_i('download'); ?><span>تطبيق أندرويد</span></button></div></div>
  </nav>
</div></div>

<div class="sheet" id="sheet" hidden><div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
  <div class="sheet-head"><h2 id="sheetTitle"></h2><button class="icon-btn" data-close aria-label="إغلاق"><?php echo bz_i('close'); ?></button></div>
  <div class="sheet-body" id="sheetBody"></div>
</div></div>

<div class="search-layer" id="searchLayer" hidden><div class="search-panel" role="dialog" aria-modal="true" aria-label="بحث">
  <div class="search-top"><?php echo bz_i('search'); ?><input id="searchInput" type="search" placeholder="ابحث في التلاوات والقرّاء والدروس" autocomplete="off"><button class="icon-btn" data-close aria-label="إغلاق"><?php echo bz_i('close'); ?></button></div>
  <div class="search-results" id="searchResults"></div>
</div></div>

<div class="toast" id="toast" role="status" aria-live="polite"></div>
<?php wp_footer(); ?>
</body>
</html>
