<?php
if (!defined('ABSPATH')) { exit; }

define('BZ_VERSION', '2.21.73');

/* bawazirquran.com/.well-known/assetlinks.json — tells Android that the site and the app belong together,
   so the site's links open straight in the app (Android 12+). The first key is Google Play's app signing key,
   the second the key of the APK downloaded from the site. */
add_action('init', function () {
    $p = trim((string)wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/');
    if ($p !== '.well-known/assetlinks.json') return;
    if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
    status_header(200);
    header('Content-Type: application/json');
    header('Access-Control-Allow-Origin: *');
    header('Cache-Control: public, max-age=3600');
    echo wp_json_encode([[
        'relation' => ['delegate_permission/common.handle_all_urls'],
        'target' => ['namespace' => 'android_app', 'package_name' => 'com.bawazirquran.app', 'sha256_cert_fingerprints' => [
            '6E:5C:06:3A:37:B8:B9:2D:4C:4D:08:59:40:07:77:02:D5:2A:93:6A:63:5F:D5:86:80:14:89:88:8B:D1:13:26',
            'F4:89:6B:2F:8F:F0:30:70:35:1F:79:B8:0D:3F:07:5A:2F:5B:AD:86:DA:81:5C:B1:3D:35:07:22:76:41:45:46',
        ]],
    ]], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    exit;
}, 0);
define('BZ_DASHBOARD_SLUG', 'dashboard');
define('BZ_APP_ROUTES', 'recitations|reciter|collection|live|mushaf|adhkar|fiqh|library|maker|timeline|track|about|read|listen|watch|clip|community|mosques');

require_once __DIR__ . '/inc/imams.php';
require_once __DIR__ . '/inc/storage.php';
require_once __DIR__ . '/inc/auth.php';
require_once __DIR__ . '/inc/api.php';
require_once __DIR__ . '/inc/features.php';
require_once __DIR__ . '/inc/surah-split.php';
require_once __DIR__ . '/inc/badwords.php';
require_once __DIR__ . '/inc/community.php';
require_once __DIR__ . '/inc/reset.php';
require_once __DIR__ . '/inc/adhan.php';
require_once __DIR__ . '/inc/testers.php';
require_once __DIR__ . '/inc/faststart.php';
require_once __DIR__ . '/inc/mosques.php';

function bz_dashboard_url(): string {
    return get_option('permalink_structure') ? home_url('/' . BZ_DASHBOARD_SLUG . '/') : add_query_arg('bz_dashboard', '1', home_url('/'));
}

add_action('after_setup_theme', function () {
    add_theme_support('title-tag');
});
add_filter('show_admin_bar', '__return_false');

/* ---------------------------------------------------------------- routes */

function bz_rewrites() {
    add_rewrite_rule('^' . BZ_DASHBOARD_SLUG . '/?$', 'index.php?bz_dashboard=1', 'top');
    add_rewrite_rule('^(' . BZ_APP_ROUTES . ')(/.*)?/?$', 'index.php?bz_app=1', 'top');
    add_rewrite_rule('^(privacy|delete-account)/?$', 'index.php?bz_page=$matches[1]', 'top');
    add_rewrite_rule('^app\.apk$', 'index.php?bz_page=apk', 'top');
    add_rewrite_rule('^sw\.js$', 'index.php?bz_asset=sw', 'top');
    add_rewrite_rule('^OneSignalSDKWorker\.js$', 'index.php?bz_asset=onesignal', 'top');
    add_rewrite_rule('^manifest\.webmanifest$', 'index.php?bz_asset=manifest', 'top');
    add_rewrite_rule('^offline\.html$', 'index.php?bz_asset=offline', 'top');
}
add_action('init', 'bz_rewrites');
add_filter('query_vars', function ($v) { $v[] = 'bz_page'; $v[] = 'bz_dashboard'; $v[] = 'bz_app'; $v[] = 'bz_asset'; $v[] = 'bz_cron'; return $v; });

/* Replacing the theme from a ZIP does not fire after_switch_theme, so migrations run on version change. */
add_action('init', function () {
    if (get_option('bz2_theme_version') !== BZ_VERSION) {
        // Mark first, so a slow or interrupted migration can never re-run on every page view.
        if (get_transient('bz2_migrating')) return;
        set_transient('bz2_migrating', 1, 5 * MINUTE_IN_SECONDS);
        update_option('bz2_theme_version', BZ_VERSION, true);
        @set_time_limit(120);
        bz_paths();
        bz_migrate();
        if (function_exists('bz_tracks_fix_parts_names')) { try { bz_tracks_fix_parts_names(); } catch (\Throwable $e) { } }
        if (!get_option('bz2_notified_init')) { bz_mark_all_notified(); update_option('bz2_notified_init', 1, false); }
        flush_rewrite_rules(true); // hard flush: also writes the WordPress block into .htaccess when missing
        bz_write_htaccess();
        bz_purge_page_cache();
        if (get_option('bz2_timing_algo') !== '2') { update_option('bz2_timing_algo', '2', false); bz_timing_reset_auto(); }
        if (get_option('bz2_timing_pad') !== '1') { update_option('bz2_timing_pad', '1', false); bz_timing_pad_starts(); }
        if (get_option('bz2_ai_v') !== '2') { update_option('bz2_ai_v', '2', false); bz_timing_requeue_ai(); }
        // 2.15.1: the site's new name and description (once — later edits from the dashboard are kept)
        if (get_option('bz2_brand_v1') !== '1') {
            update_option('bz2_brand_v1', '1', false);
            bz_locked('content', function () {
                $d = bz_content();
                $d['site']['title'] = 'قرآن وتلاوات | خالد بن سالم باوزير';
                $d['site']['heroTitle'] = '';
                $d['site']['heroText'] = 'تلاوات خاشعة من الحرمين ومن أنحاء البلاد ومن مسجد البراء بن مالك لفضيلة الشيخ خالد بن سالم باوزير، ودروس في الفقه الشافعي، والمصحف والأذكار في مكان واحد.';
                $d['site']['seo']['description'] = 'تلاوات خاشعة من الحرمين ومن أنحاء البلاد ومن مسجد البراء بن مالك لفضيلة الشيخ خالد بن سالم باوزير، ودروس في الفقه الشافعي، والمصحف والأذكار في مكان واحد.';
                $d['site']['pwa']['name'] = 'قرآن وتلاوات | خالد بن سالم باوزير';
                bz_save_content($d);
            });
        }
        delete_transient('bz2_migrating');
    }
}, 99);
add_action('after_switch_theme', function () { delete_option('bz2_theme_version'); });

/**
 * Make /dashboard work even with "plain" permalinks (no WordPress rewrite block in .htaccess):
 * a tiny rule of our own, between markers, that sends /dashboard to index.php?bz_dashboard=1.
 */
function bz_write_htaccess(): void {
    $file = ABSPATH . '.htaccess';
    if ((is_file($file) && !is_writable($file)) || (!is_file($file) && !is_writable(ABSPATH))) return;
    if (!function_exists('insert_with_markers')) require_once ABSPATH . 'wp-admin/includes/misc.php';
    $base = trailingslashit((string)wp_parse_url(home_url('/'), PHP_URL_PATH));
    insert_with_markers($file, 'Bawazir Dashboard', [
        '<IfModule mod_rewrite.c>',
        'RewriteEngine On',
        'RewriteBase ' . $base,
        'RewriteRule ^' . BZ_DASHBOARD_SLUG . '/?$ index.php?bz_dashboard=1 [L,QSA]',
        'RewriteRule ^(privacy|delete-account)/?$ index.php?bz_page=$1 [L,QSA]',
        'RewriteRule ^app\.apk$ index.php?bz_page=apk [L,QSA]',
        // files left from the old static site must not win over WordPress (they broke «Add to Home Screen» on iPhone)
        'RewriteRule ^index\.html?$ ' . $base . ' [R=301,L]',
        'RewriteRule ^manifest\.(webmanifest|json)$ index.php?bz_asset=manifest [L,QSA]',
        'RewriteRule ^sw\.js$ index.php?bz_asset=sw [L,QSA]',
        'RewriteRule ^OneSignalSDKWorker\.js$ index.php?bz_asset=onesignal [L,QSA]',
        'RewriteRule ^offline\.html$ index.php?bz_asset=offline [L,QSA]',
        'RewriteCond %{REQUEST_FILENAME} !-f',
        'RewriteCond %{REQUEST_FILENAME} !-d',
        'RewriteRule ^(' . BZ_APP_ROUTES . ')(/.*)?$ index.php?bz_app=1 [L,QSA]',
        '</IfModule>',
    ]);
}
add_action('switch_theme', function () {
    if (!function_exists('insert_with_markers')) require_once ABSPATH . 'wp-admin/includes/misc.php';
    $file = ABSPATH . '.htaccess';
    if (is_file($file) && is_writable($file)) insert_with_markers($file, 'Bawazir Dashboard', []);
});

add_action('template_redirect', function () {
    $asset = get_query_var('bz_asset');
    if (!$asset && isset($_GET['bz_asset'])) $asset = sanitize_key($_GET['bz_asset']);
    if ($asset) { bz_serve_asset($asset); exit; }

    // the every-minute adhan job (Hostinger → Cron Jobs)
    if (isset($_GET['bz_tick'])) {
        if (!hash_equals(bz_adhan_key(), (string)wp_unslash($_GET['bz_tick']))) { status_header(403); exit('Forbidden'); }
        // never a cached copy (LiteSpeed / other page caches): the job must really run every minute
        if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
        do_action('litespeed_control_set_nocache', 'adhan tick');
        nocache_headers(); header('X-LiteSpeed-Cache-Control: no-cache'); header('Content-Type: text/plain; charset=utf-8');
        exit(bz_adhan_tick());
    }
    $cron = get_query_var('bz_cron') ?: (isset($_GET['bz_cron']) ? (string)wp_unslash($_GET['bz_cron']) : '');
    if ($cron !== '') {
        $c = bz_admin_cfg();
        if ($c['backup_cron_key'] === '' || !hash_equals($c['backup_cron_key'], (string)$cron)) { status_header(403); exit('Forbidden'); }
        nocache_headers();
        $name = bz_backup_create('cron');
        if ($name) { bz_backup_cleanup(); bz_admin_cfg_update(function ($c) { $c['last_auto_backup'] = gmdate(DATE_ATOM); return $c; }); }
        header('Content-Type: text/plain; charset=utf-8');
        exit($name ? 'OK ' . $name : 'Backup failed');
    }

    // Privacy policy & account deletion (for Google Play): reachable by their link only, not listed on the site.
    $legal = (string)(get_query_var('bz_page') ?: ($_GET['bz_page'] ?? ''));
    if ($legal === '') { $lp = trim((string)wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/'); $hp = trim((string)wp_parse_url(home_url('/'), PHP_URL_PATH), '/'); if ($hp !== '' && str_starts_with($lp, $hp)) $lp = trim(substr($lp, strlen($hp)), '/'); if (in_array($lp, ['privacy', 'delete-account'], true)) $legal = $lp; if ($lp === 'app.apk') $legal = 'apk'; }
    // bawazirquran.com/app.apk → always the newest Android app file (the one uploaded in the dashboard, else the theme's)
    if ($legal === 'apk') {
        $u = (string)(bz_content()['site']['app']['download']['apkUrl'] ?? '') ?: get_theme_file_uri('assets/app/badr-al-tilawat.apk');
        nocache_headers(); wp_redirect($u, 302); exit;
    }
    if (in_array($legal, ['privacy', 'delete-account'], true)) {
        if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
        status_header(200); nocache_headers();
        header('X-Robots-Tag: noindex, follow');
        $bz_legal = $legal;
        include get_theme_file_path('legal.php');
        exit;
    }
    $dash = get_query_var('bz_dashboard') || (isset($_GET['bz_dashboard']) && $_GET['bz_dashboard'] === '1');
    if (!$dash) {
        $path = trim((string)wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/');
        $homePath = trim((string)wp_parse_url(home_url('/'), PHP_URL_PATH), '/');
        if ($homePath !== '' && str_starts_with($path, $homePath)) $path = trim(substr($path, strlen($homePath)), '/');
        $dash = ($path === BZ_DASHBOARD_SLUG);
    }
    if ($dash) {
        if (!defined('DONOTCACHEPAGE')) define('DONOTCACHEPAGE', true);
        status_header(200);
        nocache_headers();
        header('X-LiteSpeed-Cache-Control: no-cache');
        header('X-Robots-Tag: noindex, nofollow');
        header('X-Frame-Options: SAMEORIGIN');
        header('Referrer-Policy: same-origin');
        header("Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
        include get_theme_file_path('dashboard.php');
        exit;
    }
}, 0);

function bz_serve_asset(string $asset): void {
    $site = bz_content()['site'];
    if ($asset === 'manifest') {
        header('Content-Type: application/manifest+json; charset=utf-8');
        header('Cache-Control: no-cache');
        $icon = get_theme_file_uri('assets/img/icon-');
        echo wp_json_encode([
            'name' => 'بدر التلاوات', 'short_name' => 'بدر التلاوات', 'id' => '/',
            'description' => $site['seo']['description'] ?: $site['subtitle'],
            'lang' => 'ar', 'dir' => 'rtl', 'start_url' => home_url('/'), 'scope' => home_url('/'), 'display' => 'standalone',
            'background_color' => '#0c1715', 'theme_color' => $site['pwa']['themeColor'] ?: '#0f1d1b',
            'icons' => [['src' => $icon . '192.png?v=2', 'sizes' => '192x192', 'type' => 'image/png'], ['src' => $icon . '512.png?v=2', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any maskable'], ['src' => get_theme_file_uri('assets/app/icon.png'), 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any']],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return;
    }
    $map = ['sw' => ['sw.js', 'application/javascript'], 'onesignal' => ['sw.js', 'application/javascript'], 'offline' => ['offline.html', 'text/html']];
    if (!isset($map[$asset])) { status_header(404); return; }
    [$file, $type] = $map[$asset];
    header('Content-Type: ' . $type . '; charset=utf-8');
    header('Cache-Control: no-cache, must-revalidate');
    header('Service-Worker-Allowed: /');
    $body = (string)file_get_contents(get_theme_file_path($file));
    echo str_replace(['__BZ_VERSION__', '__BZ_ROUTES__'], [BZ_VERSION, BZ_APP_ROUTES], $body);
}

/** The site's own logo and banner: dashboard uploads first, then the files already on the old site. */
function bz_brand(): array {
    $s = bz_content()['site'];
    $logo = $s['logo'] ?: get_theme_file_uri('assets/app/icon.png');
    $banner = $s['heroImage'] ?: (is_file(ABSPATH . 'bawazir background.jpeg') ? home_url('/bawazir%20background.jpeg') : '');
    $emblem = $s['introImage'] ?: get_theme_file_uri('assets/img/emblem.jpg');
    return ['logo' => $logo, 'banner' => $banner, 'emblem' => $emblem];
}

/* ---------------------------------------------------------------- front assets */

add_action('wp_enqueue_scripts', function () {
    if (!is_front_page() && !is_home() && !bz_is_app_request()) return;
    wp_enqueue_style('bz-fonts', 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Amiri+Quran&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Scheherazade+New:wght@400;700&family=Aref+Ruqaa:wght@700&family=Reem+Kufi:wght@600&family=Tajawal:wght@700&family=Lateef&display=swap', [], null);
    wp_enqueue_style('bz-site', get_theme_file_uri('assets/css/site.css'), [], BZ_VERSION);
    wp_enqueue_script('bz-adhkar', get_theme_file_uri('assets/js/adhkar-data.js'), [], BZ_VERSION, true);
    wp_enqueue_script('bz-site', get_theme_file_uri('assets/js/site.js'), ['bz-adhkar'], BZ_VERSION, true);
    wp_enqueue_script('bz-maker', get_theme_file_uri('assets/js/maker.js'), ['bz-site'], BZ_VERSION, true);
    wp_enqueue_script('bz-community', get_theme_file_uri('assets/js/community.js'), ['bz-site'], BZ_VERSION, true);
    $site = bz_content()['site'];
    wp_localize_script('bz-site', 'BZ', [
        'ajax' => admin_url('admin-ajax.php'),
        'home' => trailingslashit(home_url('/')),
        'surahReciters' => array_values(array_map(fn($r) => ['id' => $r['id'], 'name' => $r['name']], bz_surah_reciters())),
        'theme' => trailingslashit(get_template_directory_uri()),
        'icon' => get_theme_file_uri('assets/img/icon-192.png'),
        'sw' => home_url('/OneSignalSDKWorker.js'),
        'dashboard' => bz_dashboard_url(),
        'version' => BZ_VERSION,
        'logo' => bz_brand()['logo'],
        'banner' => bz_brand()['banner'],
    ]);
    wp_add_inline_script('bz-site', 'window.BZ_DATA=' . wp_json_encode(bz_public_data(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) . ';window.BZ_DATA_TS=' . (time() * 1000) . ';', 'before');
});

/* Remove WordPress front-end extras the custom interface does not use. */
add_action('wp_enqueue_scripts', function () {
    wp_dequeue_style('wp-block-library');
    wp_dequeue_style('wp-block-library-theme');
    wp_dequeue_style('global-styles');
    wp_dequeue_style('classic-theme-styles');
}, 100);
remove_action('wp_head', 'print_emoji_detection_script', 7);
remove_action('wp_print_styles', 'print_emoji_styles');

add_filter('pre_get_document_title', function ($t) {
    if (is_front_page() || is_home() || bz_is_app_request()) return bz_route_meta(bz_content()['site'])['title'];
    return $t;
});

/** Clean URLs (/maker, /reciter/bawazir …) all render the single-page site. */
function bz_is_app_request(): bool {
    if (get_query_var('bz_app') || (isset($_GET['bz_app']) && $_GET['bz_app'] === '1')) return true;
    $path = trim((string)wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/');
    $homePath = trim((string)wp_parse_url(home_url('/'), PHP_URL_PATH), '/');
    if ($homePath !== '' && str_starts_with($path, $homePath)) $path = trim(substr($path, strlen($homePath)), '/');
    return (bool)preg_match('~^(' . BZ_APP_ROUTES . ')(/|$)~', rawurldecode($path));
}
add_filter('template_include', function ($template) {
    if (bz_is_app_request()) { global $wp_query; if ($wp_query) { $wp_query->is_404 = false; } status_header(200); return get_theme_file_path('front-page.php'); }
    return $template;
}, 99);
add_filter('frontpage_template', function ($template) {
    $custom = get_theme_file_path('front-page.php');
    return is_file($custom) ? $custom : $template;
});

/* ---------------------------------------------------------------- wp-admin shortcut */

add_action('admin_menu', function () {
    add_menu_page('لوحة تحكم التلاوات', 'تلاوات', 'manage_options', 'bawazir-library', function () {
        $url = bz_dashboard_url();
        $setup = !bz_users(bz_admin_cfg());
        echo '<div class="wrap" style="max-width:640px"><h1>لوحة تحكم موقع التلاوات</h1>';
        echo '<p style="font-size:15px">لوحة التحكم أصبحت على رابط مستقل بكلمة مرور خاصة بها:</p>';
        echo '<p><a class="button button-primary button-hero" href="' . esc_url($url) . '" target="_blank">فتح لوحة التحكم</a></p>';
        echo '<p><code style="font-size:14px">' . esc_html($url) . '</code></p>';
        if ($setup) echo '<p style="color:#b32d2e">لم يتم إنشاء كلمة مرور للوحة بعد. افتح الرابط وأنت مسجّل دخولك هنا لإنشائها.</p>';
        else echo '<p>نسيت كلمة المرور؟ افتح الرابط وأنت مسجّل دخولك هنا كمدير، واختر «نسيت كلمة المرور».</p>';
        echo '</div>';
    }, 'dashicons-playlist-audio', 3);
});

/* ---------------------------------------------------------------- scheduled backups */

add_action('bz_hourly', 'bz_maybe_auto_backup');
add_action('init', function () {
    if (!wp_next_scheduled('bz_hourly')) wp_schedule_event(time() + 300, 'hourly', 'bz_hourly');
});
add_action('switch_theme', function () { wp_clear_scheduled_hook('bz_hourly'); });

/* Keep clean URLs exactly as written (no forced trailing-slash redirect on /maker, /reciter/…). */
add_filter('redirect_canonical', function ($redirect) { return bz_is_app_request() ? false : $redirect; });

/* Basic security headers on every public page (the dashboard sets its own, stricter ones). Pages opened with ?embed=1
   are meant to be shown inside other pages, so only they may be framed by other sites. */
add_action('send_headers', function () {
    if (headers_sent()) return;
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), payment=(), usb=()');
    if (empty($_GET['embed'])) header('X-Frame-Options: SAMEORIGIN');
});
