<?php
/**
 * JSON API, served through admin-ajax.php (never cached by LiteSpeed/hosting caches).
 *   admin-ajax.php?action=bz&do=<action>
 */
if (!defined('ABSPATH')) { exit; }

add_action('wp_ajax_bz', 'bz_api_router');
add_action('wp_ajax_nopriv_bz', 'bz_api_router');
// Old theme versions (and pages cached in visitors' browsers) post here.
add_action('wp_ajax_bawazir_track', 'bz_api_legacy_track');
add_action('wp_ajax_nopriv_bawazir_track', 'bz_api_legacy_track');

function bz_out($data, int $status = 200): void {
    if (!headers_sent()) {
        status_header($status);
        nocache_headers();
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        header('X-LiteSpeed-Cache-Control: no-cache');
    }
    echo wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function bz_err(string $code, int $status = 400, array $extra = []): void {
    bz_out(['ok' => false, 'error' => $code] + $extra, $status);
}

function bz_in(string $key, $default = '') {
    if (isset($_POST[$key])) return wp_unslash($_POST[$key]);
    if (isset($_GET[$key])) return wp_unslash($_GET[$key]);
    return $default;
}

function bz_str($v, int $max = 200): string {
    return mb_substr(trim(sanitize_text_field((string)$v)), 0, $max);
}

function bz_require_auth(bool $csrf = true, string $perm = ''): array {
    $cfg = bz_admin_cfg();
    $u = bz_current_user($cfg);
    if (!$u) bz_err('unauthorized', 401);
    if ($csrf) {
        $sent = (string)($_SERVER['HTTP_X_BZ_CSRF'] ?? bz_in('csrf', ''));
        if (!hash_equals(bz_csrf_token($cfg), $sent)) bz_err('csrf', 403);
    }
    // 'a|b' = either permission is enough
    if ($perm !== '' && !array_filter(explode('|', $perm), fn($p) => bz_user_can($p, $u))) bz_err('forbidden', 403, ['perm' => $perm]);
    return $u;
}

/** Does the signed-in dashboard account have this permission? */
function bz_can(string $perm): bool {
    $u = bz_current_user(bz_admin_cfg());
    return $u && bz_user_can($perm, $u);
}

function bz_json_body(): array {
    $raw = file_get_contents('php://input');
    $j = json_decode($raw ?: '', true);
    return is_array($j) ? $j : [];
}

/** Permission required by each signed-in action ('' = any signed-in account). */
function bz_action_perms(): array {
    return [
        'admin_data' => '', 'save' => '', 'audit' => '', 'health' => '', 'me' => '', 'change_password' => '', 'my_email' => '', 'logout_all' => '',
        'stats' => 'analytics', 'app_stats' => 'analytics', 'active' => 'analytics', 'visits' => 'analytics', 'testers' => 'analytics', 'tester_mark' => 'analytics', 'named_visitors' => 'analytics', 'clear_stats' => 'analytics',
        'upload' => 'media', 'upload_chunk' => 'media', 'media_list' => 'media', 'media_delete' => 'media',
        'push_settings' => 'push', 'save_push_settings' => 'push', 'send_push' => 'push', 'adhan_status' => 'push', 'adhan_test_all' => 'push',
        'backup_status' => 'backups', 'backup_settings' => 'backups', 'backup_now' => 'backups', 'backup_restore' => 'backups',
        'backup_delete' => 'backups', 'backup_download' => 'backups', 'restore_upload' => 'backups',
        'report_settings' => 'analytics', 'report_send' => 'analytics',
        'track_timing_save' => 'recitations', 'quran_all' => 'recitations', 'track_fast_save' => 'recitations', 'track_scan' => 'recitations', 'track_bytes' => 'recitations', 'timing_status' => 'settings', 'timing_get' => 'settings', 'timing_save' => 'settings', 'surah_bytes' => 'settings',
        'cm_members' => 'community|restrict', 'cm_member_seen' => 'community', 'cm_member_save' => 'community|restrict', 'cm_staff_link' => 'staff', 'cm_posts' => 'community', 'cm_post_action' => 'community',
        'mail_settings' => 'settings', 'mail_test' => 'settings', 'quran_src' => 'settings',
        'staff_view_as' => 'staff', 'roles_save' => 'staff', 'roles_delete' => 'staff', 'staff_view_back' => '',
        'security' => 'staff', 'login_unlock' => 'staff', 'staff_list' => 'staff', 'staff_save' => 'staff', 'staff_delete' => 'staff',
    ];
}

function bz_api_router(): void {
    $do = preg_replace('/[^a-z_]/', '', (string)bz_in('do', 'data'));
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $fn = 'bz_api_' . $do;
    $public = ['c_me', 'c_register', 'c_login', 'c_logout', 'c_delete_account', 'c_profile_save', 'c_upload', 'c_upload_chunk', 'c_post', 'c_delete', 'c_like', 'c_repost', 'c_follow', 'c_pin', 'c_feed_pin', 'c_report', 'c_rel', 'c_rels', 'c_limit', 'c_feed', 'c_user', 'c_thread', 'c_people', 'c_search', 'c_suggest', 'c_suggest_hide', 'c_notifs', 'data', 'track', 'quran_surah', 'quran_edition', 'ayah_audio', 'ayah_times', 'track_times', 'track_clip', 'track_audio', 'push_public', 'adhan_reg', 'adhan_test', 'tester_join', 'tester_status', 'auth_status', 'login', 'setup', 'reset_password', 'logout', 'forgot_send', 'forgot_reset', 'mosques_near', 'mosques_famous', 'mosques_search', 'mosque_route'];
    $perms = bz_action_perms();
    if (!function_exists($fn) || (!in_array($do, $public, true) && !array_key_exists($do, $perms))) bz_err('unknown_action', 404);
    if (!in_array($do, $public, true)) {
        bz_require_auth($method !== 'GET' || $do === 'backup_download', $perms[$do]);
        // «الدخول بحسابه» is view-only: nothing is saved (or logged) under the other person's name
        if ($method !== 'GET' && !in_array($do, ['staff_view_back', 'logout'], true) && function_exists('bz_impersonator') && bz_impersonator()) bz_err('view_only', 403);
        // the automatic backup (it can take minutes with media) runs after the reply is sent, so the dashboard never waits for it
        register_shutdown_function(function () {
            $c = bz_admin_cfg(); $last = $c['last_auto_backup'] ? strtotime($c['last_auto_backup']) : 0;
            if (time() - $last < $c['backup_interval_hours'] * HOUR_IN_SECONDS) return;
            while (ob_get_level() > 0) @ob_end_flush();
            @flush();
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request(); elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
            @ignore_user_abort(true); @set_time_limit(600);
            bz_maybe_auto_backup();
        });
    } elseif (in_array($do, ['login', 'setup', 'reset_password', 'logout', 'forgot_send', 'forgot_reset', 'track', 'c_register', 'c_login', 'c_logout', 'c_delete_account', 'c_profile_save', 'c_upload', 'c_upload_chunk', 'c_post', 'c_delete', 'c_like', 'c_repost', 'c_follow', 'c_pin', 'c_feed_pin', 'c_report', 'c_rel', 'c_limit'], true) && $method !== 'POST') {
        bz_err('method_not_allowed', 405);
    }
    $fn();
}

/** Clear full-page caches (LiteSpeed Cache and common plugins) so changes show to visitors at once. */
function bz_purge_page_cache(): void {
    do_action('litespeed_purge_all');
    if (function_exists('wp_cache_clear_cache')) wp_cache_clear_cache();
    if (function_exists('rocket_clean_domain')) rocket_clean_domain();
    if (function_exists('w3tc_flush_all')) w3tc_flush_all();
    do_action('bz_purge_cache');
}

/* ================================================================ public */

function bz_api_data(): void {
    if (!get_transient('bz_autopush_check')) { set_transient('bz_autopush_check', 1, 10 * MINUTE_IN_SECONDS); bz_auto_push_new(); }
    $rev = bz_public_rev(); // content + theme version + what can be read along
    if ((string)bz_in('rev', '') === $rev) bz_out(['ok' => true, 'same' => true, 'rev' => $rev]);
    bz_out(bz_public_data());
}

function bz_api_push_public(): void {
    $c = bz_admin_cfg();
    bz_out(['ok' => true, 'enabled' => $c['onesignal_app_id'] !== '', 'appId' => $c['onesignal_app_id']]);
}

function bz_api_quran_surah(): void {
    $n = (int)bz_in('surah', 0);
    if ($n < 1 || $n > 114) bz_err('bad_surah', 422);
    $file = bz_paths()['quran'] . '/surah-' . $n . '.json';
    $cached = bz_read_json($file);
    if ($cached && filemtime($file) > time() - 60 * DAY_IN_SECONDS) bz_out(['ok' => true, 'data' => $cached]);
    $res = wp_remote_get('https://api.alquran.cloud/v1/surah/' . $n . '/quran-uthmani', ['timeout' => 10]);
    $j = is_wp_error($res) ? null : json_decode(wp_remote_retrieve_body($res), true);
    if (!is_array($j) || ($j['code'] ?? 0) !== 200 || empty($j['data']['ayahs'])) {
        if ($cached) bz_out(['ok' => true, 'stale' => true, 'data' => $cached]);
        bz_err('quran_api_unavailable', 503);
    }
    $x = $j['data'];
    $out = ['number' => (int)$x['number'], 'name' => (string)$x['name'], 'numberOfAyahs' => (int)$x['numberOfAyahs'],
        'ayahs' => array_map(fn($a) => ['ayah' => (int)$a['numberInSurah'], 'text' => (string)$a['text']], $x['ayahs'])];
    bz_write_json($file, $out, false);
    bz_out(['ok' => true, 'data' => $out]);
}

/** Folders on everyayah.com that the ayah maker may use (whitelist). */
function bz_ayah_folders(): array {
    return ['Yasser_Ad-Dussary_128kbps', 'MaherAlMuaiqly128kbps', 'Maher_AlMuaiqly_64kbps', 'Ali_Jaber_64kbps', 'Nasser_Alqatami_128kbps',
        'Alafasy_128kbps', 'Alafasy_64kbps', 'Muhammad_Ayyoub_128kbps', 'Muhammad_Ayyoub_64kbps', 'Husary_128kbps', 'Husary_64kbps',
        'Minshawy_Murattal_128kbps', 'Saood_ash-Shuraym_128kbps', 'Abdurrahmaan_As-Sudais_192kbps', 'Abdul_Basit_Murattal_192kbps', 'Ghamadi_40kbps'];
}

/** Same-origin copy of one ayah recording, so the browser can mix it into a downloadable video. Cached on disk. */
function bz_api_ayah_audio(): void {
    $folder = (string)bz_in('r', '');
    $key = preg_replace('/\D/', '', (string)bz_in('k', ''));
    if (strncmp($folder, 'sr:', 3) === 0 && strlen($key) === 6) {
        $s = (int)substr($key, 0, 3); $a = (int)substr($key, 3);
        if ($s < 1 || $s > 114 || $a < 1 || $a > BZ_AYAH_COUNT[$s - 1]) bz_err('bad_request', 422);
        bz_serve_surah_reciter_ayah(substr($folder, 3), $s, $a, min(BZ_AYAH_COUNT[$s - 1], (int)bz_in('to', 0)));
    }
    if (!in_array($folder, bz_ayah_folders(), true) || strlen($key) !== 6) bz_err('bad_request', 422);
    $s = (int)substr($key, 0, 3); $a = (int)substr($key, 3);
    if ($s < 1 || $s > 114 || $a < 1 || $a > 286) bz_err('bad_request', 422);
    $dir = bz_paths()['data'] . '/ayah-cache/' . $folder;
    $file = $dir . '/' . $key . '.mp3';
    if (!is_file($file) || filesize($file) < 512) {
        if (!is_dir($dir)) wp_mkdir_p($dir);
        $res = wp_remote_get('https://everyayah.com/data/' . $folder . '/' . $key . '.mp3', ['timeout' => 25]);
        $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res);
        $body = is_wp_error($res) ? '' : (string)wp_remote_retrieve_body($res);
        if ($code !== 200 || strlen($body) < 512) bz_err('audio_unavailable', 502);
        @file_put_contents($file, $body, LOCK_EX);
    }
    nocache_headers();
    header_remove('Cache-Control'); header_remove('Expires'); header_remove('Pragma');
    header('Content-Type: audio/mpeg');
    header('Cache-Control: public, max-age=31536000, immutable');
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}

/** Named visitors log (data/visitors.json), newest activity first, capped at 5000 people. */
function bz_named_visitor(string $vh, string $name, string $ip, string $device, string $browser, string $os, string $country, string $city, bool $named, array $pf = [], string $page = '', bool $count = true): void {
    bz_locked('visitors', function () use ($vh, $name, $ip, $device, $browser, $os, $country, $city, $named, $pf, $page, $count) {
        $file = bz_paths()['data'] . '/visitors.json';
        $d = bz_read_json($file) ?: ['list' => []];
        $now = gmdate(DATE_ATOM);
        $v = $d['list'][$vh] ?? ['name' => $name, 'names' => [], 'firstAt' => $now, 'visits' => 0, 'ips' => []];
        if ($v['name'] !== $name) { $v['names'][] = $v['name']; $v['names'] = array_values(array_unique(array_slice($v['names'], -5))); }
        $v['name'] = $name; $v['lastAt'] = $now;
        if (($count && !$named) || (int)$v['visits'] === 0) $v['visits'] = (int)$v['visits'] + 1;
        if ($named && empty($v['namedAt'])) $v['namedAt'] = $now;
        if ($ip !== '') { $v['ip'] = $ip; $v['ips'] = array_values(array_unique(array_slice(array_merge([$ip], $v['ips'] ?? []), 0, 5))); }
        $v += ['device' => '', 'browser' => '', 'os' => '', 'country' => '', 'city' => ''];
        $v['device'] = $device; $v['browser'] = $browser; $v['os'] = $os;
        if ($country) $v['country'] = $country; if ($city) $v['city'] = $city;
        if ($pf) { $v['platform'] = $pf['platform']; $v['appVer'] = $pf['appVer']; $v['model'] = $pf['model']; $v['osVer'] = $pf['osVer']; }
        if ($page !== '') $v['page'] = $page;
        // visit history: a new line per session (30 min apart) or when the IP / device changes — newest first, last 30
        $h = is_array($v['hist'] ?? null) ? $v['hist'] : [];
        $top = $h[0] ?? null; $nowTs = time();
        $same = $top && ($top['ip'] ?? '') === $ip && ($top['platform'] ?? '') === ($pf['platform'] ?? '') && ($top['model'] ?? '') === ($pf['model'] ?? '');
        if ($same && $nowTs - strtotime($top['last'] ?? $top['at']) < 1800) { $h[0]['last'] = $now; $h[0]['n'] = (int)($top['n'] ?? 1) + 1; }
        else array_unshift($h, ['at' => $now, 'last' => $now, 'n' => 1, 'ip' => $ip, 'platform' => $pf['platform'] ?? '', 'appVer' => $pf['appVer'] ?? '', 'model' => $pf['model'] ?? '', 'osVer' => $pf['osVer'] ?? '', 'os' => $os, 'browser' => $browser, 'city' => $city, 'country' => $country]);
        $v['hist'] = array_slice($h, 0, 30);
        $d['list'][$vh] = $v;
        if (count($d['list']) > 5000) { uasort($d['list'], fn($a, $b) => strcmp($b['lastAt'], $a['lastAt'])); $d['list'] = array_slice($d['list'], 0, 5000, true); }
        bz_write_json($file, $d, false);
    });
}
function bz_api_named_visitors(): void {
    $file = bz_paths()['data'] . '/visitors.json';
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST') {
        $id = (string)bz_in('id', '');
        bz_locked('visitors', function () use ($file, $id) {
            $d = bz_read_json($file) ?: ['list' => []];
            if ($id === '*') $d['list'] = []; else unset($d['list'][$id]);
            bz_write_json($file, $d, false);
        });
        bz_audit('visitors', $id === '*' ? 'مسح سجل الزوار بالاسم' : 'حذف زائر من سجل الأسماء');
    }
    $d = bz_read_json($file) ?: ['list' => []];
    $out = [];
    foreach ($d['list'] as $id => $v) $out[] = ['id' => $id] + $v;
    usort($out, fn($a, $b) => strcmp($b['lastAt'] ?? '', $a['lastAt'] ?? ''));
    bz_out(['ok' => true, 'items' => $out, 'ipMode' => bz_content()['site']['analytics']['ipMode'] ?? 'masked']);
}

function bz_parse_ua(string $ua): array {
    $b = 'أخرى';
    if (stripos($ua, 'BadrTilawat/') !== false) return ['تطبيق بدر التلاوات', stripos($ua, '(iOS') !== false ? 'iOS' : 'Android'];
    if (stripos($ua, 'Edg/') !== false) $b = 'Edge';
    elseif (stripos($ua, 'OPR/') !== false) $b = 'Opera';
    elseif (stripos($ua, 'SamsungBrowser') !== false) $b = 'Samsung';
    elseif (stripos($ua, 'Chrome/') !== false || stripos($ua, 'CriOS') !== false) $b = 'Chrome';
    elseif (stripos($ua, 'Firefox/') !== false || stripos($ua, 'FxiOS') !== false) $b = 'Firefox';
    elseif (stripos($ua, 'Safari/') !== false) $b = 'Safari';
    $o = 'أخرى';
    if (stripos($ua, 'Windows') !== false) $o = 'Windows';
    elseif (stripos($ua, 'Android') !== false) $o = 'Android';
    elseif (preg_match('/iPhone|iPad|iPod/i', $ua)) $o = 'iOS';
    elseif (stripos($ua, 'Mac OS') !== false) $o = 'macOS';
    elseif (stripos($ua, 'Linux') !== false) $o = 'Linux';
    return [$b, $o];
}

/** Where a request came from: the website, the Android app or the iPhone app (+ app version, phone, OS version). */
function bz_platform(string $ua, array $f = []): array {
    $isApp = stripos($ua, 'BadrTilawat/') !== false || ($f['src'] ?? '') === 'app';
    $ios = stripos($ua, '(iOS') !== false || str_starts_with((string)($f['appVer'] ?? ''), 'ios-');
    if (!$isApp) { [$b, $o] = bz_parse_ua($ua); return ['platform' => 'web', 'appVer' => '', 'model' => '', 'osVer' => '', 'os' => $o, 'browser' => $b]; }
    preg_match('#BadrTilawat/([0-9.]+)\s*\((?:Android|iOS)\s*([0-9.]*);?\s*([^)]*)\)#i', $ua, $m);
    $ver = preg_replace('/[^0-9.]/', '', (string)($f['appVer'] ?? '')) ?: ($m[1] ?? '');
    $model = bz_str($f['model'] ?? '', 40) ?: bz_str($m[3] ?? '', 40);
    $osv = preg_replace('/[^0-9.]/', '', (string)($f['android'] ?? '')) ?: ($m[2] ?? '');
    return ['platform' => $ios ? 'ios' : 'android', 'appVer' => substr($ver, 0, 12), 'model' => $model ?: ($ios ? 'iPhone' : ''), 'osVer' => substr($osv, 0, 8), 'os' => $ios ? 'iOS' : 'Android', 'browser' => ''];
}

function bz_mask_ip(string $ip): string {
    if (!$ip) return '';
    if (strpos($ip, ':') !== false) return implode(':', array_slice(explode(':', $ip), 0, 3)) . '::';
    $p = explode('.', $ip);
    if (count($p) === 4) $p[3] = 'x';
    return implode('.', $p);
}

function bz_api_legacy_track(): void {
    $_POST['type'] = $_POST['type'] ?? '';
    bz_api_track();
}

function bz_api_track(): void {
    $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    if ($ua === '' || preg_match('/bot|crawl|spider|slurp|preview|headless|lighthouse|monitor/i', $ua)) bz_out(['ok' => true, 'skipped' => true]);
    $type = preg_replace('/[^a-z]/', '', (string)bz_in('type', ''));
    if (!in_array($type, ['view', 'play', 'search', 'heartbeat', 'leave', 'page', 'name', 'progress', 'ayah'], true)) bz_err('bad_type');
    $site = bz_content()['site'];
    $an = $site['analytics'];
    $ipMode = in_array($an['ipMode'] ?? 'masked', ['full', 'masked', 'off'], true) ? $an['ipMode'] : 'masked';
    $timeout = max(60, min(1800, (int)($an['activeTimeout'] ?? 300)));
    $retention = max(7, min(400, (int)($an['retentionDays'] ?? 90)));
    $visitor = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('visitor', ''));
    $vh = $visitor ? substr(hash('sha256', $visitor . wp_salt('nonce')), 0, 20) : '';
    $device = in_array(bz_in('device'), ['mobile', 'tablet', 'desktop'], true) ? bz_in('device') : 'desktop';
    $country = bz_str(bz_in('country'), 60);
    if ($country === '' && !empty($_SERVER['HTTP_CF_IPCOUNTRY'])) $country = strtoupper(bz_str($_SERVER['HTTP_CF_IPCOUNTRY'], 3));
    $tz = bz_str(bz_in('timezone'), 60);
    $page = bz_str(bz_in('pageLabel'), 80);
    $now = time();
    $day = wp_date('Y-m-d', $now);
    $hour = (string)(int)wp_date('G', $now);
    $ip = bz_client_ip();
    $ipv = $ipMode === 'off' ? '' : ($ipMode === 'masked' ? bz_mask_ip($ip) : $ip);
    [$browser, $os] = bz_parse_ua($ua);
    // Visitors who typed their name for the greeting ("مرحبًا يا …") are listed in the dashboard.
    $vname = trim(preg_replace('/\s+/u', ' ', wp_strip_all_tags((string)bz_in('visitorName', ''))));
    if ($vname !== '' && $vh && in_array($type, ['view', 'name', 'page'], true)) {
        $pf = bz_platform($ua, ['src' => (string)bz_in('src', ''), 'appVer' => (string)bz_in('appVer', ''), 'model' => (string)bz_in('model', ''), 'android' => (string)bz_in('android', '')]);
        bz_named_visitor($vh, mb_substr($vname, 0, 30), $ipv, $device, $pf['browser'] ?: $browser, $pf['os'] ?: $os, $country, bz_str(bz_in('city'), 60), $type === 'name', $pf, $page, $type === 'view');
    }
    if ($type === 'name') bz_out(['ok' => true]);
    // Events from the Android app carry src=app (+ version, phone model, Android version).
    $isApp = bz_in('src', '') === 'app' || stripos($ua, 'BadrTilawat/') !== false;
    $appInfo = $isApp ? ['ver' => substr(preg_replace('/[^0-9.]/', '', (string)bz_in('appVer', '')), 0, 12), 'code' => (int)bz_in('appCode', 0),
        'model' => bz_str(bz_in('model'), 40), 'android' => substr(preg_replace('/[^0-9.]/', '', (string)bz_in('android', '')), 0, 6),
        // the iPhone app sends «ios-<version>» and its iOS version
        'plat' => (str_starts_with((string)bz_in('appVer', ''), 'ios-') || stripos($ua, '(iOS') !== false) ? 'ios' : 'android',
        'ios' => substr(preg_replace('/[^0-9.]/', '', (string)bz_in('ios', '')), 0, 6)] : null;
    $ref = (string)bz_in('referrer', '');
    $refHost = $ref ? (string)wp_parse_url($ref, PHP_URL_HOST) : '';
    $selfHost = (string)wp_parse_url(home_url(), PHP_URL_HOST);
    if ($refHost === $selfHost) $refHost = '';

    // Counters (stats.json) — heartbeats don't touch it; and a busy lock is skipped instead of making visitors (and the
    // dashboard, which shares the PHP workers) wait.
    if (!in_array($type, ['heartbeat', 'leave'], true)) bz_locked_try('stats', function () use ($type, $vh, $device, $country, $tz, $page, $now, $day, $hour, $ipv, $browser, $os, $refHost, $timeout, $retention, $an, $isApp, $appInfo) {
        $p = bz_paths();
        $s = bz_stats();
        if ($type === 'view') {
            $s['totalViews']++;
            $s['dailyViews'][$day] = (int)($s['dailyViews'][$day] ?? 0) + 1;
            $s['devices'][$device] = (int)($s['devices'][$device] ?? 0) + 1;
            $s['hours'][$hour] = (int)($s['hours'][$hour] ?? 0) + 1;
            $s['browsers'][$os . ' / ' . $browser] = (int)($s['browsers'][$os . ' / ' . $browser] ?? 0) + 1;
            if ($tz) $s['timezones'][$tz] = (int)($s['timezones'][$tz] ?? 0) + 1;
            if ($country) $s['countries'][$country] = (int)($s['countries'][$country] ?? 0) + 1;
            if ($refHost) $s['referrers'][$refHost] = (int)($s['referrers'][$refHost] ?? 0) + 1;
            if ($vh) $s['dailyVisitors'][$day][$vh] = 1;
            $dow = (string)(int)wp_date('w', $now);
            $s['weekHours'][$dow][$hour] = (int)($s['weekHours'][$dow][$hour] ?? 0) + 1;
        } elseif ($type === 'page') {
            if ($page) $s['pages'][$page] = (int)($s['pages'][$page] ?? 0) + 1;
        } elseif ($type === 'play') {
            $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
            if ($id) {
                $s['totalPlays']++;
                $s['recitationPlays'][$id] = (int)($s['recitationPlays'][$id] ?? 0) + 1;
                $s['recitationPlaysDaily'][$day][$id] = (int)($s['recitationPlaysDaily'][$day][$id] ?? 0) + 1;
            }
        } elseif ($type === 'progress') {
            // How far listeners get in a recitation: 25 / 50 / 75 / 100 %.
            $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', '')); $pc = (int)bz_in('pct', 0);
            if ($id && in_array($pc, [25, 50, 75, 100], true)) { $s['trackProgress'][$id][(string)$pc] = (int)($s['trackProgress'][$id][(string)$pc] ?? 0) + 1; if (count($s['trackProgress']) > 3000) $s['trackProgress'] = array_slice($s['trackProgress'], -2000, null, true); }
        } elseif ($type === 'ayah') {
            $sn = (int)bz_in('s', 0); $an2 = (int)bz_in('a', 0);
            if ($sn >= 1 && $sn <= 114 && $an2 >= 1 && $an2 <= 286) {
                $s['ayahPlays'][$sn . ':' . $an2] = (int)($s['ayahPlays'][$sn . ':' . $an2] ?? 0) + 1;
                $s['surahPlays'][(string)$sn] = (int)($s['surahPlays'][(string)$sn] ?? 0) + 1;
                if (count($s['ayahPlays']) > 4000) { arsort($s['ayahPlays']); $s['ayahPlays'] = array_slice($s['ayahPlays'], 0, 3000, true); }
            }
        } elseif ($type === 'search') {
            $q = mb_strtolower(bz_str(bz_in('q'), 60));
            if (mb_strlen($q) >= 2) $s['searchQueries'][$q] = (int)($s['searchQueries'][$q] ?? 0) + 1;
            if (count($s['searchQueries']) > 500) { arsort($s['searchQueries']); $s['searchQueries'] = array_slice($s['searchQueries'], 0, 300, true); }
        }
        if ($isApp) bz_app_track($s, $type, $vh, $day, $country, $appInfo, $page);
        $cut = wp_date('Y-m-d', strtotime('-' . $retention . ' days', $now));
        foreach (['dailyVisitors', 'recitationPlaysDaily', 'dailyViews'] as $k) foreach (array_keys($s[$k]) as $d) if ($d < $cut) unset($s[$k][$d]);
        foreach (['daily', 'dailyUsers'] as $k) foreach (array_keys($s['app'][$k]) as $d) if ($d < $cut) unset($s['app'][$k][$d]);
        unset($s['activeSessions']);
        bz_write_json($p['stats'], $s, false);
    }, 2500);
    // «نشطون الآن»: a small file of its own, so the heartbeat every minute stays cheap.
    $done = true;
    if ($vh) $done = bz_locked_try('active', function () use ($type, $vh, $device, $country, $tz, $page, $now, $ipv, $browser, $os, $refHost, $timeout, $an, $isApp, $appInfo) {
        $a = bz_active_read();
        // each event carries the moment it was sent (ts, ms): an older one arriving after «leave» does not bring them back
        $ts = (int)bz_in('ts', 0);
        if ($type === 'leave') { if (isset($a[$vh]) && is_array($a[$vh])) { $a[$vh]['left'] = $now; $a[$vh]['leftTs'] = $ts; } }
        elseif ($ts && is_array($a[$vh] ?? null) && $ts < (int)($a[$vh]['leftTs'] ?? 0)) return true;
        else {
            $old = is_array($a[$vh] ?? null) ? $a[$vh] : [];
            $trackPage = ($an['trackPage'] ?? true) !== false;
            $trackListen = ($an['trackListening'] ?? true) !== false;
            $state = preg_replace('/[^a-z]/', '', (string)bz_in('audioState', 'idle')) ?: 'idle';
            $sess = [
                'first' => (int)($old['first'] ?? $now), 'last' => $now, 'ip' => $ipv, 'device' => $device,
                'browser' => $browser, 'os' => $os, 'country' => $country ?: (string)($old['country'] ?? ''),
                'city' => bz_str(bz_in('city'), 60) ?: (string)($old['city'] ?? ''), 'timezone' => $tz,
                'referrer' => $refHost ?: (string)($old['referrer'] ?? ''),
                'pages' => (int)($old['pages'] ?? 0) + ($type === 'page' ? 1 : 0),
                'pageLabel' => $trackPage ? ($page ?: (string)($old['pageLabel'] ?? '')) : '',
                'audioState' => $trackListen ? $state : 'hidden',
                'listening' => ($trackListen && in_array($state, ['playing', 'paused'], true)) ? bz_str(bz_in('listeningTitle'), 120) : '',
                'listeningReciter' => ($trackListen && in_array($state, ['playing', 'paused'], true)) ? bz_str(bz_in('listeningReciter'), 80) : '',
                'app' => $isApp ? ($appInfo['ver'] ?: '1') : '',
            ];
            $a[$vh] = $sess;
        }
        foreach ($a as $k => $v) if ($now - (int)($v['last'] ?? 0) > $timeout) unset($a[$k]);
        bz_write_json(bz_paths()['data'] . '/active.json', $a, false);
        // «الزوار»: one row per visitor per day (arrival time, last seen, time spent, what they listened to),
        // one small file per day (visits-YYYY-MM-DD.json) so a whole month can be looked back on without one big file.
        if ($type !== 'leave' && isset($a[$vh])) {
            $vf = bz_visits_file(wp_date('Y-m-d', $now));
            if (!is_file($vf)) bz_visits_prune($now);   // the first visitor of a new day clears the files past the kept days
            $vs = bz_read_json($vf);
            $key = $vh;
            $o = is_array($vs[$key] ?? null) ? $vs[$key] : [];
            $gap = $o ? $now - (int)($o['last'] ?? 0) : PHP_INT_MAX;
            $cur = $a[$vh];
            $heard = is_array($o['heard'] ?? null) ? $o['heard'] : [];
            // the heartbeat comes every ~25 s: the day's row is rewritten at most once a minute (the time is still counted in full)
            if ($type === 'heartbeat' && $o && $gap < 55 && ($cur['listening'] === '' || in_array($cur['listening'], $heard, true))) return true;
            if ($cur['listening'] !== '' && !in_array($cur['listening'], $heard, true)) { $heard[] = $cur['listening']; $heard = array_slice($heard, -6); }
            $vs[$key] = [
                'first' => $o ? (int)$o['first'] : $now, 'last' => $now,
                'secs' => (int)($o['secs'] ?? 0) + ($gap <= $timeout ? $gap : 0),
                'visits' => (int)($o['visits'] ?? 0) + ($gap > $timeout ? 1 : 0),
                'pages' => (int)($o['pages'] ?? 0) + (in_array($type, ['page', 'view'], true) ? 1 : 0),
                'ip' => $cur['ip'], 'device' => $cur['device'], 'browser' => $cur['browser'], 'os' => $cur['os'],
                'country' => $cur['country'], 'city' => $cur['city'], 'timezone' => $cur['timezone'], 'referrer' => $cur['referrer'],
                'pageLabel' => $cur['pageLabel'], 'heard' => $heard, 'app' => $cur['app'],
            ];
            if (count($vs) > 6000) { uasort($vs, fn($x, $y) => $y['last'] <=> $x['last']); $vs = array_slice($vs, 0, 5000, true); }
            bz_write_json($vf, $vs, false);
        }
        return true;
    }, 2000) !== null;
    // busy (another visitor was being written): the page sends it again a moment later
    bz_out(['ok' => true, 'busy' => !$done]);
}

/* ================================================================ Android app */

/** Count one app event into $s['app'] (the global totals are counted as usual, so «site» = total − app). */
function bz_app_track(array &$s, string $type, string $vh, string $day, string $country, array $info, string $page): void {
    $a = &$s['app'];
    $d = &$a['daily'][$day];
    if (!is_array($d)) $d = ['opens' => 0, 'plays' => 0, 'new' => 0, 'ayahs' => 0];
    if ($vh) {
        if (!isset($a['users'][$vh])) {
            $a['users'][$vh] = [$day, $day, $info['ver'], $country, $info['plat'] ?? 'android'];
            $d['new']++;
            if (($info['plat'] ?? '') === 'ios') $d['newIos'] = (int)($d['newIos'] ?? 0) + 1;
            if ($info['model'] !== '') $a['models'][$info['model']] = (int)($a['models'][$info['model']] ?? 0) + 1;
            if ($info['android'] !== '') $a['android'][$info['android']] = (int)($a['android'][$info['android']] ?? 0) + 1;
            if (($info['ios'] ?? '') !== '') $a['ios'][$info['ios']] = (int)($a['ios'][$info['ios']] ?? 0) + 1;
        } else {
            $a['users'][$vh][4] = $info['plat'] ?? ($a['users'][$vh][4] ?? 'android');
            $a['users'][$vh][1] = $day;
            if ($info['ver'] !== '') $a['users'][$vh][2] = $info['ver'];
            if ($country !== '') $a['users'][$vh][3] = $country;
        }
        $a['dailyUsers'][$day][$vh] = 1;
    }
    if ($type === 'view') { $d['opens']++; $a['totalOpens'] = (int)($a['totalOpens'] ?? 0) + 1; }
    elseif ($type === 'play') {
        $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
        if ($id) { $d['plays']++; $a['plays'][$id] = (int)($a['plays'][$id] ?? 0) + 1; $a['totalPlays'] = (int)($a['totalPlays'] ?? 0) + 1; }
    } elseif ($type === 'ayah') $d['ayahs']++;
    elseif ($type === 'page' && $page !== '') $a['pages'][$page] = (int)($a['pages'][$page] ?? 0) + 1;
    unset($d, $a);
}

function bz_api_app_stats(): void {
    $s = bz_stats();
    $a = $s['app'];
    $an = bz_content()['site']['analytics'];
    $days = max(7, min(90, (int)bz_in('days', 30)));
    $series = [];
    for ($i = $days - 1; $i >= 0; $i--) {
        $d = wp_date('Y-m-d', strtotime('-' . $i . ' days'));
        $x = $a['daily'][$d] ?? [];
        $allPlays = array_sum(array_map('intval', $s['recitationPlaysDaily'][$d] ?? []));
        $series[] = ['d' => $d, 'users' => count($a['dailyUsers'][$d] ?? []), 'opens' => (int)($x['opens'] ?? 0), 'plays' => (int)($x['plays'] ?? 0),
            'new' => (int)($x['new'] ?? 0), 'sitePlays' => max(0, $allPlays - (int)($x['plays'] ?? 0)),
            'siteVisitors' => max(0, count($s['dailyVisitors'][$d] ?? []) - count($a['dailyUsers'][$d] ?? []))];
    }
    $uniq = function (int $n) use ($a) { $set = []; for ($i = 0; $i < $n; $i++) foreach (($a['dailyUsers'][wp_date('Y-m-d', strtotime('-' . $i . ' days'))] ?? []) as $k => $_) $set[$k] = 1; return count($set); };
    $vers = []; $countries = [];
    $plats = ['android' => 0, 'ios' => 0];
    foreach ($a['users'] as $u) {
        $pl = ($u[4] ?? 'android') === 'ios' ? 'ios' : 'android'; $plats[$pl]++;
        // the version with its system: «أندرويد 2.10.62» / «آيفون 2.10.71»
        $v = (string)($u[2] ?? '') ?: '؟'; $v = ($pl === 'ios' ? 'آيفون ' : 'أندرويد ') . $v; $vers[$v] = ($vers[$v] ?? 0) + 1;
        if (!empty($u[3])) $countries[$u[3]] = ($countries[$u[3]] ?? 0) + 1;
    }
    $active = array_values(array_filter(bz_active_sessions($s, max(60, (int)($an['activeTimeout'] ?? 300))), fn($v) => !empty($v['app'])));
    // users who opened the app in the last 30 days but not in the last 7 = drifting away
    bz_out(['ok' => true, 'series' => $series, 'installs' => count($a['users']), 'totalOpens' => (int)($a['totalOpens'] ?? 0), 'totalPlays' => (int)($a['totalPlays'] ?? 0),
        'siteTotalPlays' => max(0, (int)$s['totalPlays'] - (int)($a['totalPlays'] ?? 0)),
        'today' => $uniq(1), 'week' => $uniq(7), 'month' => $uniq(30), 'active' => $active,
        'versions' => bz_top($vers, 10), 'models' => bz_top($a['models'], 12), 'android' => bz_top($a['android'], 10), 'ios' => bz_top($a['ios'] ?? [], 10), 'countries' => bz_top($countries, 12),
        'platforms' => [['key' => 'أندرويد', 'count' => $plats['android']], ['key' => 'آيفون', 'count' => $plats['ios']]],
        'pages' => bz_top($a['pages'], 15), 'topTracks' => bz_top($a['plays'], 15)]);
}

/* ================================================================ auth & staff */

function bz_api_auth_status(): void {
    $cfg = bz_admin_cfg();
    $u = bz_current_user($cfg);
    bz_out([
        'ok' => true,
        'setupRequired' => !bz_users($cfg),
        'authenticated' => (bool)$u,
        'user' => $u ? bz_public_user($u) : null,
        'csrf' => $u ? bz_csrf_token($cfg) : '',
        'wpAdmin' => bz_wp_admin(),
        'wpLoginUrl' => wp_login_url(bz_dashboard_url()),
        'permLabels' => bz_perm_labels(),
        'roles' => array_map(fn($r) => $r['label'], bz_role_presets()),
        'rolePerms' => array_map(fn($r) => $r['perms'], bz_role_presets()),
        'customRoles' => array_keys(bz_custom_roles()),
    ]);
}

function bz_api_setup(): void {
    if (bz_users(bz_admin_cfg())) bz_err('already_setup', 409);
    if (!bz_wp_admin()) bz_err('wp_admin_required', 403);
    if (!check_ajax_referer('bz_setup', 'nonce', false)) bz_err('csrf', 403);
    [$u, $err] = bz_save_user(['username' => (string)bz_in('username', ''), 'name' => (string)bz_in('name', ''), 'password' => (string)bz_in('password', ''), 'role' => 'owner']);
    if ($err) bz_err($err, 422);
    $csrf = bz_set_auth_cookie(bz_admin_cfg(), $u, true);
    bz_audit('setup', 'إنشاء حساب المالك');
    bz_out(['ok' => true, 'csrf' => $csrf]);
}

/** Owner password reset — only from a browser signed in to WordPress as administrator. */
function bz_api_reset_password(): void {
    if (!bz_wp_admin()) bz_err('wp_admin_required', 403);
    if (!check_ajax_referer('bz_setup', 'nonce', false)) bz_err('csrf', 403);
    $cfg = bz_admin_cfg();
    $owner = null;
    foreach (bz_users($cfg) as $x) if ($x['role'] === 'owner') { $owner = $x; break; }
    if (!$owner) bz_err('user_not_found', 404);
    [$u, $err] = bz_save_user(['username' => (string)bz_in('username', ''), 'password' => (string)bz_in('password', '')], $owner['id']);
    if ($err) bz_err($err, 422);
    $csrf = bz_set_auth_cookie(bz_admin_cfg(), $u, true);
    bz_audit('password_reset', 'إعادة تعيين كلمة مرور المالك عبر ووردبريس');
    bz_out(['ok' => true, 'csrf' => $csrf]);
}

function bz_api_login(): void {
    $r = bz_login_attempt((string)bz_in('username', ''), (string)bz_in('password', ''), bz_in('remember', '') === '1');
    $status = (int)($r['status'] ?? 200);
    unset($r['status']);
    bz_out($r, $status);
}

function bz_api_logout(): void {
    bz_clear_auth_cookie();
    if (function_exists('bz_imp_cookie')) bz_imp_cookie('', time() - 3600);
    bz_out(['ok' => true]);
}

function bz_api_me(): void {
    $u = bz_current_user();
    $name = bz_str(bz_in('name', ''), 60);
    if ($name !== '') { [$u] = bz_save_user(['name' => $name], $u['id']); }
    bz_out(['ok' => true, 'user' => bz_public_user($u)]);
}

/** Any dashboard account: set its own e-mail (for «نسيت كلمة المرور»). */
function bz_api_my_email(): void {
    $u = bz_current_user();
    [$u, $err] = bz_save_user(['email' => trim((string)bz_in('email', ''))], $u['id']);
    if ($err) bz_err($err, 422);
    bz_audit('staff_update', 'تعديل البريد');
    bz_out(['ok' => true, 'email' => $u['email'] ?? '']);
}
function bz_api_change_password(): void {
    $u = bz_current_user();
    if (!password_verify((string)bz_in('old', ''), (string)$u['hash'])) bz_err('wrong_password', 403);
    [$u, $err] = bz_save_user(['password' => (string)bz_in('new', '')], $u['id']);
    if ($err) bz_err($err, 422);
    $csrf = bz_set_auth_cookie(bz_admin_cfg(), $u, true);
    bz_audit('password_change', 'تغيير كلمة المرور');
    bz_out(['ok' => true, 'csrf' => $csrf]);
}

/** Sign out every session: all accounts (staff permission) or just your own devices. */
function bz_api_logout_all(): void {
    $u = bz_current_user();
    $all = bz_in('scope', '') === 'all' && bz_user_can('staff', $u);
    bz_admin_cfg_update(function ($c) use ($all, $u) {
        if ($all) $c['token_version']++;
        else foreach ($c['users'] as &$x) if ($x['id'] === $u['id']) $x['tokenVersion'] = (int)($x['tokenVersion'] ?? 1) + 1;
        return $c;
    });
    bz_clear_auth_cookie();
    bz_out(['ok' => true]);
}

function bz_api_security(): void {
    $c = bz_admin_cfg();
    // addresses locked out for 15 minutes after 5 wrong tries: the owner can open them now
    $locked = [];
    foreach ($c['login_fail'] as $ip => $v) { $w = (int)($v['until'] ?? 0) - time(); if ($w > 0) $locked[] = ['ip' => (string)$ip, 'wait' => $w]; }
    bz_out(['ok' => true, 'log' => $c['login_log'], 'locked' => $locked]);
}

function bz_api_login_unlock(): void {
    $ip = (string)bz_in('ip', '');
    bz_admin_cfg_update(function ($c) use ($ip) { if ($ip === '*') $c['login_fail'] = []; else unset($c['login_fail'][$ip]); return $c; });
    // the app's and the community's sign-in keep their own lock (8 tries): opened too
    if ($ip === '*') { global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '\_transient\_bzc\_fail\_%' OR option_name LIKE '\_transient\_timeout\_bzc\_fail\_%'"); }
    else delete_transient('bzc_fail_' . md5($ip));
    bz_audit('security', $ip === '*' ? 'فك قفل الدخول عن كل العناوين' : 'فك قفل الدخول عن ' . $ip);
    bz_out(['ok' => true]);
}

function bz_api_staff_list(): void {
    bz_out(['ok' => true, 'users' => array_map('bz_public_user', bz_users(bz_admin_cfg()))]);
}

function bz_api_staff_save(): void {
    $me = bz_current_user();
    $b = bz_json_body();
    $id = isset($b['id']) && $b['id'] !== '' ? (string)$b['id'] : null;
    $target = $id ? bz_find_user(bz_admin_cfg(), 'id', $id) : null;
    if ($id && !$target) bz_err('user_not_found', 404);
    if ($target && $target['role'] === 'owner' && $me['role'] !== 'owner') bz_err('forbidden', 403);
    if (($b['role'] ?? '') === 'owner') $b['role'] = 'admin';
    if ($target && $target['id'] === $me['id']) { unset($b['role'], $b['perms'], $b['active']); }
    [$u, $err] = bz_save_user($b, $id);
    if ($err) bz_err($err, 422);
    bz_audit($id ? 'staff_update' : 'staff_create', ($id ? 'تعديل حساب ' : 'إضافة عضو ') . $u['username']);
    bz_out(['ok' => true, 'user' => bz_public_user($u)]);
}

function bz_api_staff_delete(): void {
    $me = bz_current_user();
    $id = (string)bz_in('id', '');
    $t = bz_find_user(bz_admin_cfg(), 'id', $id);
    if (!$t) bz_err('user_not_found', 404);
    if ($t['role'] === 'owner' || $t['id'] === $me['id']) bz_err('forbidden', 403);
    bz_admin_cfg_update(function ($c) use ($id) { $c['users'] = array_values(array_filter($c['users'], fn($u) => $u['id'] !== $id)); return $c; });
    if (!empty($t['memberId']) && function_exists('bzc_t')) { global $wpdb; $wpdb->update(bzc_t('members'), ['staff_id' => ''], ['id' => (int)$t['memberId']]); }
    bz_audit('staff_delete', 'حذف حساب ' . $t['username']);
    bz_out(['ok' => true]);
}

/* ================================================================ content */

function bz_section_revs(array $d): array {
    $out = [];
    foreach (['site', 'reciters', 'recitations', 'fiqh', 'notices', 'events'] as $k) $out[$k] = substr(md5(wp_json_encode($d[$k] ?? [])), 0, 12);
    return $out;
}

function bz_api_admin_data(): void {
    $d = bz_content();
    $u = bz_current_user();
    $cfg = bz_admin_cfg();
    $pending = count(array_filter($d['recitations'], fn($t) => !empty($t['pendingReview']) && $t['deletedAt'] === ''));
    bz_out(['ok' => true, 'content' => $d, 'revs' => bz_section_revs($d), 'audit' => array_slice(bz_audit_list(), 0, 80),
        'user' => bz_public_user($u), 'csrf' => bz_csrf_token($cfg), 'pending' => $pending,
        'viewAs' => ($imp = bz_impersonator($cfg)) ? ['by' => $imp['name'] ?? $imp['username']] : null,
        'staff' => array_map(fn($x) => ['id' => $x['id'], 'name' => $x['name'] ?? $x['username']], bz_users($cfg)),
        'env' => [
            'home' => home_url('/'), 'mediaUrl' => bz_paths()['mediaUrl'], 'maxUpload' => (int)wp_max_upload_size(),
            'version' => BZ_VERSION, 'theme' => get_theme_file_uri(''), 'php' => PHP_VERSION, 'zip' => class_exists('ZipArchive'), 'dashboardUrl' => bz_dashboard_url(),
        ]]);
}

/**
 * Save changed sections. Body: {changes:{site?,reciters?,recitations?,fiqh?,notices?}, base:{section:rev}, note, force}
 * Each section is checked against the editor's permissions and against concurrent edits by other staff.
 */
function bz_api_save(): void {
    $u = bz_current_user();
    $body = bz_json_body();
    $changes = is_array($body['changes'] ?? null) ? $body['changes'] : [];
    $base = is_array($body['base'] ?? null) ? $body['base'] : [];
    $force = !empty($body['force']);
    $note = bz_str($body['note'] ?? 'حفظ التعديلات', 160);
    $map = ['recitations' => 'recitations', 'reciters' => 'reciters', 'fiqh' => 'fiqh', 'notices' => 'notices', 'events' => 'notices'];
    foreach ($changes as $k => $v) {
        if ($k === 'site') { if (!bz_user_can('settings', $u) && !bz_user_can('live', $u)) bz_err('forbidden', 403, ['perm' => 'settings']); continue; }
        if (!isset($map[$k])) bz_err('bad_section', 422);
        if (!bz_user_can($map[$k], $u)) bz_err('forbidden', 403, ['perm' => $map[$k]]);
        if (!is_array($v)) bz_err('invalid_json');
    }
    if (!$changes) bz_err('nothing_to_save', 422);
    $who = $u['name'] ?? $u['username'];
    $res = bz_locked('content', function () use ($changes, $base, $force, $u, $who) {
        $cur = bz_content();
        $revs = bz_section_revs($cur);
        $conflicts = [];
        foreach ($changes as $k => $v) if (!$force && isset($base[$k]) && $base[$k] !== $revs[$k]) $conflicts[] = $k;
        if ($conflicts) return ['conflict' => $conflicts];
        $now = gmdate(DATE_ATOM);
        foreach ($changes as $k => $v) {
            if ($k === 'site') {
                $v = is_array($v) ? $v : [];
                $live = (bz_user_can('live', $u) && is_array($v['live'] ?? null)) ? $v['live'] : $cur['site']['live'];
                $oldImams = $cur['site']['live']['imams'] ?? [];
                if (bz_user_can('settings', $u)) $cur['site'] = $v;
                $live['imams'] = bz_clean_imams($live['imams'] ?? $oldImams, $oldImams);
                $cur['site']['mosquesExtra'] = bz_clean_mosques_extra($cur['site']['mosquesExtra'] ?? []);
                foreach (['videoId', 'channel'] as $tmp) { unset($live[$tmp]); if (is_array($live['madinah'] ?? null)) unset($live['madinah'][$tmp]); }
                $cur['site']['live'] = $live;
                continue;
            }
            $old = [];
            foreach ($cur[$k] as $x) $old[$x['id']] = $x;
            $next = [];
            foreach (array_values(array_filter($v, 'is_array')) as $x) {
                $id = (string)($x['id'] ?? '');
                if ($id === '') continue;
                $prev = $old[$id] ?? null;
                unset($x['createdBy'], $x['updatedBy']);
                if ($prev) {
                    $x['createdBy'] = $prev['createdBy'] ?? '';
                    if (!empty($prev['notifiedAt'])) $x['notifiedAt'] = $prev['notifiedAt'];
                    $cmpA = $x; $cmpB = $prev;
                    unset($cmpA['updatedBy'], $cmpA['updatedAt'], $cmpB['updatedBy'], $cmpB['updatedAt'], $cmpA['createdBy'], $cmpB['createdBy']);
                    if (wp_json_encode($cmpA) !== wp_json_encode($cmpB)) { $x['updatedBy'] = $who; $x['updatedAt'] = $now; }
                    else { $x['updatedBy'] = $prev['updatedBy'] ?? ''; $x['updatedAt'] = $prev['updatedAt'] ?? ''; }
                } else {
                    $x['createdBy'] = $who;
                    if (empty($x['createdAt'])) $x['createdAt'] = $now;
                }
                if ($k === 'recitations' && !bz_user_can('publish', $u)) {
                    // Without "publish" permission: new items wait for review, existing items keep their status.
                    if ($prev) { $x['status'] = $prev['status']; $x['pendingReview'] = !empty($prev['pendingReview']); if (($prev['createdBy'] ?? '') !== $who) $x['deletedAt'] = $prev['deletedAt']; }
                    else { $x['status'] = 'draft'; $x['pendingReview'] = true; }
                }
                if ($k === 'recitations' && bz_user_can('publish', $u) && ($x['status'] ?? '') === 'published') $x['pendingReview'] = false;
                $next[$id] = $x;
                unset($old[$id]);
            }
            if ($k === 'recitations' && !bz_user_can('publish', $u)) foreach ($old as $id => $x) $next[$id] = $x; // cannot hard-delete
            $cur[$k] = array_values($next);
        }
        if (!bz_save_content($cur)) return ['error' => true];
        $saved = bz_content();
        return ['revs' => bz_section_revs($saved), 'content' => $saved];
    });
    if (!empty($res['conflict'])) bz_err('conflict', 409, ['sections' => $res['conflict']]);
    if (!empty($res['error'])) bz_err('write_failed', 500);
    bz_audit('save', $note);
    bz_purge_page_cache();
    if (isset($changes['recitations'])) bz_auto_push_new();
    bz_out(['ok' => true, 'revs' => $res['revs'], 'content' => $res['content']]);
}

function bz_api_audit(): void {
    bz_out(['ok' => true, 'items' => bz_audit_list()]);
}

/* ================================================================ analytics */

function bz_top(array $a, int $n = 12): array {
    arsort($a);
    $out = [];
    foreach (array_slice($a, 0, $n, true) as $k => $v) $out[] = ['key' => (string)$k, 'count' => (int)$v];
    return $out;
}

/** «متصل الآن»: the page is open (a heartbeat every ~25 s) or a recitation is playing; whoever closed the page, left the
 *  app or switched away sent «leave» and drops out at once. Same rule for «الزوار الآن» and the «زوار اليوم» count. */
function bz_is_live(array $v, int $now): bool {
    $last = (int)($v['last'] ?? 0);
    if ((int)($v['left'] ?? 0) >= $last && $last > 0 && isset($v['left'])) return false;
    $win = ($v['audioState'] ?? '') === 'playing' ? 150 : 75;
    return $now - $last <= $win;
}
/** Active sessions (active.json; older sites kept them inside stats.json), dropping the ones past the timeout. */
function bz_active_read(): array {
    $a = bz_read_json(bz_paths()['data'] . '/active.json');
    $now = time();
    foreach ($a as $k => $v) if (!is_array($v) || $now - (int)($v['last'] ?? 0) > 1800) unset($a[$k]);
    return $a;
}
function bz_active_sessions(array $s, int $timeout): array {
    $now = time();
    $list = [];
    foreach (bz_active_read() + (is_array($s['activeSessions'] ?? null) ? $s['activeSessions'] : []) as $k => $v) {
        if ($now - (int)($v['last'] ?? 0) > $timeout || !bz_is_live($v, $now)) continue;
        $v['id'] = substr((string)$k, 0, 8);
        $v['ago'] = $now - (int)($v['last'] ?? $now);
        $v['duration'] = max(0, (int)($v['last'] ?? $now) - (int)($v['first'] ?? $now));
        $list[] = $v;
    }
    usort($list, fn($a, $b) => $a['ago'] <=> $b['ago']);
    return $list;
}

function bz_api_stats(): void {
    $s = bz_stats();
    $an = bz_content()['site']['analytics'];
    $days = max(7, min(90, (int)bz_in('days', 30)));
    $series = [];
    for ($i = $days - 1; $i >= 0; $i--) {
        $d = wp_date('Y-m-d', strtotime('-' . $i . ' days'));
        $series[] = ['d' => $d, 'views' => (int)($s['dailyViews'][$d] ?? 0), 'visitors' => count($s['dailyVisitors'][$d] ?? []),
            'plays' => array_sum(array_map('intval', $s['recitationPlaysDaily'][$d] ?? []))];
    }
    $week = [];
    foreach (array_slice($series, -7) as $x) foreach (($s['recitationPlaysDaily'][$x['d']] ?? []) as $id => $n) $week[$id] = ($week[$id] ?? 0) + (int)$n;
    $hours = [];
    for ($h = 0; $h < 24; $h++) $hours[] = (int)($s['hours'][(string)$h] ?? 0);
    bz_out(['ok' => true,
        'totalViews' => $s['totalViews'], 'totalPlays' => $s['totalPlays'], 'series' => $series,
        'active' => bz_active_sessions($s, max(60, (int)($an['activeTimeout'] ?? 300))),
        'devices' => bz_top($s['devices'], 5), 'countries' => bz_top($s['countries'], 15), 'timezones' => bz_top($s['timezones'], 10),
        'browsers' => bz_top($s['browsers'], 10), 'referrers' => bz_top($s['referrers'], 12), 'pages' => bz_top($s['pages'], 12),
        'searches' => bz_top($s['searchQueries'], 25), 'topTracks' => bz_top($s['recitationPlays'], 15), 'weekTracks' => bz_top($week, 10),
        'hours' => $hours, 'plays' => $s['recitationPlays'],
        'weekHours' => $s['weekHours'], 'trackProgress' => $s['trackProgress'], 'topAyahs' => bz_top($s['ayahPlays'], 15), 'topSurahs' => bz_top($s['surahPlays'], 15),
    ]);
}

function bz_api_active(): void {
    $an = bz_content()['site']['analytics'];
    bz_out(['ok' => true, 'active' => bz_active_sessions(bz_stats(), max(60, (int)($an['activeTimeout'] ?? 300)))]);
}

/** Days of visitor rows kept: this month and the whole of last month. */
const BZ_VISITS_KEEP = 62;
function bz_visits_file(string $day): string { return bz_paths()['data'] . '/visits-' . $day . '.json'; }
function bz_visits_prune(int $now): void {
    $cut = wp_date('Y-m-d', $now - BZ_VISITS_KEEP * DAY_IN_SECONDS);
    foreach ((array)glob(bz_paths()['data'] . '/visits-*.json') as $f)
        if (preg_match('/visits-(\d{4}-\d{2}-\d{2})\.json$/', (string)$f, $m) && $m[1] < $cut) @unlink($f);
    // the old single file (the last two days) is no longer written: gone once its days have passed
    $old = bz_paths()['data'] . '/visits.json';
    if (is_file($old) && $now - (int)@filemtime($old) > 2 * DAY_IN_SECONDS) @unlink($old);
}
/** One day's rows, keyed by visitor (the old visits.json kept «visitor|day» keys). */
function bz_visits_day(string $day): array {
    $out = [];
    foreach (bz_read_json(bz_paths()['data'] . '/visits.json') as $k => $v)
        if (is_array($v) && substr((string)$k, -10) === $day) $out[substr((string)$k, 0, (int)strpos((string)$k, '|'))] = $v;
    foreach (bz_read_json(bz_visits_file($day)) as $k => $v) if (is_array($v)) $out[(string)$k] = $v;
    return $out;
}

/** «الزوار»: everyone seen in the chosen days — today (the default), yesterday, the last 7 or 30 days, this month, last month or one
 *  chosen date. Over several days a visitor is one row: first arrival, last seen, and the time, visits, pages and recitations added up. */
function bz_api_visits(): void {
    $now = time();
    $today = wp_date('Y-m-d', $now);
    $r = (string)bz_in('range', bz_in('day', 'today'));
    $back = fn(int $n) => wp_date('Y-m-d', strtotime('-' . $n . ' days', $now));
    if ($r === 'yesterday') $from = $to = $back(1);
    elseif ($r === '7') { $from = $back(6); $to = $today; }
    elseif ($r === '30') { $from = $back(29); $to = $today; }
    elseif ($r === 'month') { $from = wp_date('Y-m-01', $now); $to = $today; }
    elseif ($r === 'lastmonth') { $lm = strtotime(wp_date('Y-m-01', $now) . ' -1 month'); $from = date('Y-m-01', $lm); $to = date('Y-m-t', $lm); }
    elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $r) && $r <= $today && $r >= $back(BZ_VISITS_KEEP)) $from = $to = $r;
    else $from = $to = $today;
    $days = [];
    for ($t = strtotime($from . ' 12:00'), $end = strtotime($to . ' 12:00'); $t <= $end && count($days) < BZ_VISITS_KEEP; $t += DAY_IN_SECONDS) $days[] = date('Y-m-d', $t);
    $an = bz_content()['site']['analytics'];
    $timeout = max(60, min(1800, (int)($an['activeTimeout'] ?? 300)));
    $multi = count($days) > 1;
    $fmt = fn(int $t) => wp_date('g:i', $t) . ((int)wp_date('G', $t) < 12 ? ' ص' : ' م');
    $fmtD = fn(int $t) => wp_date('j/n', $t);
    $act = bz_active_read();
    $by = []; $perDay = [];
    foreach ($days as $d) {
        $rows = bz_visits_day($d);
        $perDay[] = ['d' => $d, 'n' => count($rows)];
        foreach ($rows as $vk => $v) {
            if (!isset($by[$vk])) { $by[$vk] = $v + ['days' => 0]; $by[$vk]['heard'] = is_array($v['heard'] ?? null) ? $v['heard'] : []; $by[$vk]['days'] = 1; continue; }
            $o = &$by[$vk];
            $o['days']++;
            foreach (['secs', 'visits', 'pages'] as $f) $o[$f] = (int)($o[$f] ?? 0) + (int)($v[$f] ?? 0);
            if ((int)$v['first'] < (int)$o['first']) $o['first'] = (int)$v['first'];
            if ((int)$v['last'] > (int)$o['last']) { foreach (['last', 'ip', 'device', 'browser', 'os', 'country', 'city', 'timezone', 'pageLabel', 'app'] as $f) if (isset($v[$f])) $o[$f] = $v[$f]; }
            foreach ((array)($v['heard'] ?? []) as $h) if (!in_array($h, $o['heard'], true)) $o['heard'][] = $h;
            unset($o);
        }
    }
    $list = [];
    foreach ($by as $vk => $v) {
        $v['id'] = substr((string)$vk, 0, 8);
        $v['ago'] = $now - (int)$v['last'];
        $v['online'] = $v['ago'] <= $timeout && is_array($act[$vk] ?? null) && bz_is_live($act[$vk], $now);
        $v['at'] = ($multi ? $fmtD((int)$v['first']) . ' · ' : '') . $fmt((int)$v['first']);
        $v['lastAt'] = ($multi ? $fmtD((int)$v['last']) . ' · ' : '') . $fmt((int)$v['last']);
        $v['hour'] = (int)wp_date('G', (int)$v['first']);
        $v['heard'] = array_slice($v['heard'], -8);
        $list[] = $v;
    }
    usort($list, $multi ? fn($x, $y) => $y['last'] <=> $x['last'] : fn($x, $y) => $y['first'] <=> $x['first']);
    bz_out(['ok' => true, 'from' => $from, 'to' => $to, 'today' => $from === $today && $to === $today, 'live' => $to === $today, 'now' => $today, 'min' => $back(BZ_VISITS_KEEP), 'multi' => $multi, 'perDay' => $perDay, 'visits' => $list]);
}

function bz_api_clear_stats(): void {
    $what = (string)bz_in('what', 'all');
    bz_locked('stats', function () use ($what) {
        $s = bz_stats();
        if ($what === 'searches') $s['searchQueries'] = [];
        elseif ($what === 'sessions') { $s['activeSessions'] = []; bz_write_json(bz_paths()['data'] . '/active.json', [], false); }
        else { $s = bz_stats_defaults(['totalViews' => 0, 'totalPlays' => 0]); bz_write_json(bz_paths()['data'] . '/visits.json', [], false); foreach ((array)glob(bz_paths()['data'] . '/visits-*.json') as $f) @unlink($f); }
        bz_write_json(bz_paths()['stats'], $s, false);
    });
    bz_audit('clear_stats', $what === 'all' ? 'تصفير كل الإحصائيات' : 'تصفير ' . $what);
    bz_out(['ok' => true]);
}

/* ================================================================ media */

function bz_api_upload(): void {
    if (empty($_FILES['file']) || (int)$_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        $code = (int)($_FILES['file']['error'] ?? -1);
        bz_err(in_array($code, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'file_too_large' : 'upload_failed', 400, ['max' => (int)wp_max_upload_size()]);
    }
    $f = $_FILES['file'];
    $kind = in_array(bz_in('kind', 'image'), ['audio', 'font', 'video', 'apk'], true) ? bz_in('kind') : 'image';
    if ($kind === 'apk') {
        // the Android app file for «حمّل التطبيق» (an APK is a zip archive)
        $e = strtolower(pathinfo((string)$f['name'], PATHINFO_EXTENSION));
        if ($e !== 'apk' || (int)$f['size'] > 300 * MB_IN_BYTES) bz_err('type_not_allowed', 415);
        $h = (string)@file_get_contents($f['tmp_name'], false, null, 0, 4);
        if ($h !== "PK\x03\x04") bz_err('type_not_allowed', 415);
        $name = 'badr-al-tilawat-' . wp_date('Ymd-His') . '.apk';
        if (!@move_uploaded_file($f['tmp_name'], bz_paths()['media'] . '/' . $name)) bz_err('move_failed', 500);
        bz_audit('upload', 'رفع ملف التطبيق ' . $name);
        bz_out(['ok' => true, 'url' => bz_paths()['mediaUrl'] . '/' . rawurlencode($name), 'name' => $name, 'size' => (int)$f['size']]);
    }
    if ($kind === 'font') {
        $e = strtolower(pathinfo((string)$f['name'], PATHINFO_EXTENSION));
        if (!in_array($e, ['ttf', 'otf', 'woff', 'woff2'], true) || (int)$f['size'] > 20 * MB_IN_BYTES) bz_err('type_not_allowed', 415);
        $name = wp_date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '-font.' . $e;
        if (!@move_uploaded_file($f['tmp_name'], bz_paths()['media'] . '/' . $name)) bz_err('move_failed', 500);
        bz_audit('upload', 'رفع خط ' . $name);
        bz_out(['ok' => true, 'url' => bz_paths()['mediaUrl'] . '/' . rawurlencode($name), 'name' => $name]);
    }
    $fi = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$fi->file($f['tmp_name']);
    $images = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    // an M4A made by most programs (brand «isom»/«mp42») is read by the server as video/mp4; a bare AAC stream as …-adts
    $audio = ['audio/mpeg' => 'mp3', 'audio/mp3' => 'mp3', 'audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'audio/m4a' => 'm4a', 'video/mp4' => 'm4a', 'audio/aac' => 'aac', 'audio/x-aac' => 'aac', 'audio/x-hx-aac-adts' => 'aac', 'audio/wav' => 'wav', 'audio/x-wav' => 'wav', 'audio/ogg' => 'ogg', 'application/octet-stream' => ''];
    $videos = ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov', 'video/x-m4v' => 'm4v'];
    $map = $kind === 'audio' ? $audio : ($kind === 'video' ? $videos : $images);
    if (!array_key_exists($mime, $map)) bz_err('type_not_allowed', 415, ['mime' => $mime]);
    $ext = $map[$mime];
    if ($ext === '') {
        $e = strtolower(pathinfo((string)$f['name'], PATHINFO_EXTENSION));
        if (!in_array($e, ['mp3', 'm4a'], true)) bz_err('type_not_allowed', 415, ['mime' => $mime]);
        $ext = $e;
    }
    $limit = $kind === 'image' ? 15 * MB_IN_BYTES : 400 * MB_IN_BYTES;
    if ((int)$f['size'] > $limit) bz_err('file_too_large', 413);
    $stem = sanitize_title(pathinfo((string)$f['name'], PATHINFO_FILENAME));
    $stem = $stem !== '' ? mb_substr(urldecode($stem), 0, 40) : $kind;
    $stem = preg_replace('/[^\p{L}\p{N}_-]+/u', '-', $stem);
    $name = wp_date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '-' . trim($stem, '-') . '.' . $ext;
    $dest = bz_paths()['media'] . '/' . $name;
    if (!@move_uploaded_file($f['tmp_name'], $dest)) bz_err('move_failed', 500);
    @chmod($dest, 0644);
    if (function_exists('bz_mp4_faststart') && preg_match('/\.(mp4|m4a|m4v|mov)$/i', $name)) wp_schedule_single_event(time() + 5, 'bz_faststart_one', [$dest]); // the index to the front: it starts playing at once
    bz_audit('upload', 'رفع ملف ' . $name);
    bz_out(['ok' => true, 'url' => bz_paths()['mediaUrl'] . '/' . rawurlencode($name), 'name' => $name, 'size' => (int)$f['size']]);
}

/**
 * Large files (video recitations and their copies) arrive in pieces, so the host's upload size limit never stands in
 * the way: each piece is appended to a hidden part file, and the last one checks the whole file and gives it its name.
 */
function bz_api_upload_chunk(): void {
    $id = preg_replace('/[^a-f0-9]/', '', strtolower((string)bz_in('uid', '')));
    $i = (int)bz_in('i', -1); $n = (int)bz_in('n', 0);
    if (strlen($id) < 16 || $i < 0 || $n < 1 || $i >= $n || $n > 4000) bz_err('bad_request', 422);
    if (empty($_FILES['chunk']) || (int)$_FILES['chunk']['error'] !== UPLOAD_ERR_OK) bz_err('upload_failed', 400, ['max' => (int)wp_max_upload_size()]);
    $kind = in_array(bz_in('kind', 'video'), ['video', 'audio', 'image'], true) ? bz_in('kind') : 'video';
    $dir = bz_paths()['media'];
    $part = $dir . '/.part-' . $id;
    // pieces come in order; a repeated piece (a retry after a dropped reply) is accepted once
    $have = is_file($part) ? (int)@file_get_contents($part . '.i') : 0;
    if ($i < $have) bz_out(['ok' => true, 'next' => $have]);
    if ($i > $have) bz_err('chunk_order', 409, ['next' => $have]);
    if ($i === 0) { foreach (glob($dir . '/.part-*') ?: [] as $old) if (filemtime($old) < time() - DAY_IN_SECONDS) @unlink($old); }
    $in = @fopen($_FILES['chunk']['tmp_name'], 'rb'); $out = @fopen($part, $i === 0 ? 'wb' : 'ab');
    if (!$in || !$out) bz_err('move_failed', 500);
    stream_copy_to_stream($in, $out); fclose($in); fclose($out);
    clearstatcache(true, $part);
    if (filesize($part) > 4 * GB_IN_BYTES) { @unlink($part); @unlink($part . '.i'); bz_err('file_too_large', 413); }
    file_put_contents($part . '.i', (string)($i + 1));
    if ($i + 1 < $n) bz_out(['ok' => true, 'next' => $i + 1]);
    @unlink($part . '.i');
    $mime = (string)(new finfo(FILEINFO_MIME_TYPE))->file($part);
    $maps = [
        'video' => ['video/mp4' => 'mp4', 'video/quicktime' => 'mp4', 'video/x-m4v' => 'mp4', 'application/octet-stream' => 'mp4'],
        'audio' => ['audio/mp4' => 'm4a', 'audio/x-m4a' => 'm4a', 'audio/m4a' => 'm4a', 'video/mp4' => 'm4a', 'audio/mpeg' => 'mp3', 'audio/mp3' => 'mp3', 'audio/aac' => 'aac', 'audio/x-aac' => 'aac', 'audio/x-hx-aac-adts' => 'aac', 'audio/wav' => 'wav', 'audio/x-wav' => 'wav', 'audio/ogg' => 'ogg', 'application/octet-stream' => 'm4a'],
        'image' => ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'],
    ];
    if (!isset($maps[$kind][$mime])) { @unlink($part); bz_err('type_not_allowed', 415, ['mime' => $mime]); }
    if ($mime === 'application/octet-stream') {
        // only an MP4 family file is let through without a recognised type (its «ftyp» box sits at byte 4)
        $h = (string)@file_get_contents($part, false, null, 4, 4);
        if ($h !== 'ftyp') { @unlink($part); bz_err('type_not_allowed', 415, ['mime' => $mime]); }
    }
    $ext = $maps[$kind][$mime];
    $stem = sanitize_title(pathinfo((string)bz_in('name', $kind), PATHINFO_FILENAME));
    $stem = $stem !== '' ? mb_substr(urldecode($stem), 0, 40) : $kind;
    $stem = trim(preg_replace('/[^\p{L}\p{N}_-]+/u', '-', $stem), '-') ?: $kind;
    $name = wp_date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '-' . $stem . '.' . $ext;
    if (!@rename($part, $dir . '/' . $name)) { @unlink($part); bz_err('move_failed', 500); }
    @chmod($dir . '/' . $name, 0644);
    if (function_exists('bz_mp4_faststart') && preg_match('/\.(mp4|m4a|m4v|mov)$/i', $name)) wp_schedule_single_event(time() + 5, 'bz_faststart_one', [$dir . '/' . $name]); // the index to the front (in the background): it starts playing at once
    bz_audit('upload', 'رفع ملف ' . $name);
    bz_out(['ok' => true, 'done' => true, 'url' => bz_paths()['mediaUrl'] . '/' . rawurlencode($name), 'name' => $name, 'size' => (int)filesize($dir . '/' . $name)]);
}

function bz_api_media_list(): void {
    $p = bz_paths();
    $json = wp_json_encode(bz_content(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $items = [];
    foreach (glob($p['media'] . '/*') ?: [] as $f) {
        if (!is_file($f) || str_starts_with(basename($f), '.')) continue;
        $n = basename($f);
        $ext = strtolower(pathinfo($n, PATHINFO_EXTENSION));
        $items[] = ['name' => $n, 'url' => $p['mediaUrl'] . '/' . rawurlencode($n), 'size' => filesize($f), 'at' => gmdate(DATE_ATOM, filemtime($f)),
            'type' => in_array($ext, ['mp3', 'm4a', 'aac', 'wav', 'ogg'], true) ? 'audio' : (in_array($ext, ['mp4', 'webm', 'mov', 'm4v'], true) ? 'video' : (in_array($ext, ['ttf', 'otf', 'woff', 'woff2'], true) ? 'font' : 'image')),
            'used' => str_contains($json, $n) || str_contains($json, rawurlencode($n))];
    }
    usort($items, fn($a, $b) => strcmp($b['at'], $a['at']));
    bz_out(['ok' => true, 'items' => $items, 'total' => array_sum(array_column($items, 'size'))]);
}

function bz_api_media_delete(): void {
    $n = basename((string)bz_in('name', ''));
    if ($n === '' || str_starts_with($n, '.')) bz_err('bad_name', 422);
    $f = bz_paths()['media'] . '/' . $n;
    if (is_file($f)) @unlink($f);
    bz_audit('media_delete', 'حذف ملف ' . $n);
    bz_out(['ok' => true]);
}

/* ================================================================ push */

function bz_api_push_settings(): void {
    $c = bz_admin_cfg();
    bz_out(['ok' => true, 'appId' => $c['onesignal_app_id'], 'keySet' => $c['onesignal_api_key'] !== '']);
}

function bz_api_save_push_settings(): void {
    $app = bz_str(bz_in('appId'), 60);
    if ($app !== '' && !preg_match('/^[a-f0-9-]{30,40}$/i', $app)) bz_err('bad_app_id', 422);
    $key = trim((string)bz_in('apiKey', ''));
    $clear = bz_in('clearKey', '') === '1';
    $c = bz_admin_cfg_update(function ($c) use ($app, $key, $clear) {
        $c['onesignal_app_id'] = $app;
        if ($key !== '') $c['onesignal_api_key'] = $key;
        if ($clear) $c['onesignal_api_key'] = '';
        return $c;
    });
    bz_audit('push_settings', 'تحديث إعدادات الإشعارات');
    bz_out(['ok' => true, 'keySet' => $c['onesignal_api_key'] !== '']);
}

function bz_api_send_push(): void {
    $title = bz_str(bz_in('title'), 90);
    $body = bz_str(bz_in('body'), 220);
    $url = (string)bz_in('url', '');
    if (!$title || !$body) bz_err('push_text_required', 422);
    $image = (string)bz_in('image', '');
    $res = bz_send_push($title, $body, $url, $image);
    if (!$res['ok']) bz_err($res['error'], $res['error'] === 'push_not_configured' ? 422 : 502, $res);
    bz_audit('push_sent', $title);
    bz_out($res);
}

/* ================================================================ backups */

function bz_backup_create(string $reason = 'auto', ?bool $withMedia = null): ?string {
    $p = bz_paths();
    if (!is_file($p['content'])) return null;
    $raw = (string)@file_get_contents($p['content']);
    if (json_decode($raw, true) === null) return null;
    $withMedia = $withMedia ?? bz_admin_cfg()['backup_include_media'];
    $stamp = wp_date('Ymd-His');
    $safe = preg_replace('/[^a-z0-9-]/', '-', strtolower($reason));
    if (class_exists('ZipArchive')) {
        $name = 'site-backup-' . $stamp . '-' . $safe . '.zip';
        $zip = new ZipArchive();
        if ($zip->open($p['backups'] . '/' . $name, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true) {
            $zip->addFromString('data/site-data.json', $raw);
            foreach (['stats.json', 'audit.json'] as $extra) if (is_file($p['data'] . '/' . $extra)) $zip->addFile($p['data'] . '/' . $extra, 'data/' . $extra);
            if ($withMedia) foreach (glob($p['media'] . '/*') ?: [] as $f) if (is_file($f) && basename($f)[0] !== '.') $zip->addFile($f, 'uploads/' . basename($f));
            $zip->close();
            if (is_file($p['backups'] . '/' . $name)) return $name;
        }
    }
    $name = 'site-backup-' . $stamp . '-' . $safe . '.json';
    return @file_put_contents($p['backups'] . '/' . $name, $raw, LOCK_EX) === false ? null : $name;
}

function bz_backup_cleanup(): void {
    $c = bz_admin_cfg();
    $cut = time() - $c['backup_retention_days'] * DAY_IN_SECONDS;
    $files = glob(bz_paths()['backups'] . '/site-backup-*.*') ?: [];
    usort($files, fn($a, $b) => filemtime($b) <=> filemtime($a));
    foreach ($files as $i => $f) if ($i >= 3 && (filemtime($f) < $cut || $i >= 100)) @unlink($f);
}

function bz_maybe_auto_backup(): void {
    $c = bz_admin_cfg();
    $last = $c['last_auto_backup'] ? strtotime($c['last_auto_backup']) : 0;
    if (time() - $last < $c['backup_interval_hours'] * HOUR_IN_SECONDS) return;
    bz_admin_cfg_update(function ($c) { $c['last_auto_backup'] = gmdate(DATE_ATOM); return $c; });
    if (bz_backup_create('auto')) bz_backup_cleanup();
}

function bz_backup_path(): string {
    $n = basename((string)bz_in('name', ''));
    if (!preg_match('/^site-backup-[a-zA-Z0-9_-]+\.(?:json|zip)$/', $n)) bz_err('bad_backup', 422);
    $f = bz_paths()['backups'] . '/' . $n;
    if (!is_file($f)) bz_err('backup_not_found', 404);
    return $f;
}

function bz_api_backup_status(): void {
    $c = bz_admin_cfg();
    $files = glob(bz_paths()['backups'] . '/site-backup-*.*') ?: [];
    usort($files, fn($a, $b) => filemtime($b) <=> filemtime($a));
    bz_out(['ok' => true, 'intervalHours' => $c['backup_interval_hours'], 'retentionDays' => $c['backup_retention_days'],
        'includeMedia' => $c['backup_include_media'], 'lastAuto' => $c['last_auto_backup'],
        'cronUrl' => add_query_arg('bz_cron', $c['backup_cron_key'], home_url('/')),
        'items' => array_map(fn($f) => ['name' => basename($f), 'size' => filesize($f), 'at' => gmdate(DATE_ATOM, filemtime($f))], array_slice($files, 0, 60))]);
}

function bz_api_backup_settings(): void {
    $h = max(1, min(168, (int)bz_in('intervalHours', 24)));
    $r = max(1, min(365, (int)bz_in('retentionDays', 30)));
    $m = bz_in('includeMedia', '') === '1';
    bz_admin_cfg_update(function ($c) use ($h, $r, $m) {
        $c['backup_interval_hours'] = $h; $c['backup_retention_days'] = $r; $c['backup_include_media'] = $m;
        if ($c['backup_cron_key'] === '') $c['backup_cron_key'] = bin2hex(random_bytes(18));
        return $c;
    });
    bz_backup_cleanup();
    bz_out(['ok' => true]);
}

function bz_api_backup_now(): void {
    $name = bz_backup_create('manual', bz_in('includeMedia', '') === '1');
    if (!$name) bz_err('backup_failed', 500);
    bz_backup_cleanup();
    bz_audit('backup', 'نسخة احتياطية يدوية ' . $name);
    bz_out(['ok' => true, 'name' => $name]);
}

function bz_restore_content_array(array $b, string $label): bool {
    if (!isset($b['site'])) return false;
    bz_backup_create('before-restore', false);
    $ok = bz_locked('content', fn() => bz_save_content($b));
    if ($ok) bz_audit('restore', $label);
    return $ok;
}

function bz_api_backup_restore(): void {
    $f = bz_backup_path();
    if (str_ends_with($f, '.json')) {
        $ok = bz_restore_content_array(bz_read_json($f), 'استعادة ' . basename($f));
    } else {
        $ok = false;
        if (class_exists('ZipArchive')) {
            $zip = new ZipArchive();
            if ($zip->open($f) === true) {
                $b = json_decode((string)$zip->getFromName('data/site-data.json'), true);
                if (is_array($b)) {
                    $media = bz_paths()['media'];
                    for ($i = 0; $i < $zip->numFiles; $i++) {
                        $n = (string)$zip->getNameIndex($i);
                        if (!str_starts_with($n, 'uploads/') || str_ends_with($n, '/')) continue;
                        $base = basename($n);
                        if ($base === '' || $base[0] === '.' || preg_match('/\.(php\d?|phtml|phar|htaccess)$/i', $base)) continue;
                        if (!is_file($media . '/' . $base)) @file_put_contents($media . '/' . $base, $zip->getFromIndex($i));
                    }
                    $ok = bz_restore_content_array($b, 'استعادة ' . basename($f));
                }
                $zip->close();
            }
        }
    }
    if (!$ok) bz_err('restore_failed', 500);
    bz_out(['ok' => true, 'rev' => bz_content_rev()]);
}

function bz_api_backup_delete(): void {
    @unlink(bz_backup_path());
    bz_out(['ok' => true]);
}

function bz_api_backup_download(): void {
    $f = bz_backup_path();
    nocache_headers();
    header('Content-Type: ' . (str_ends_with($f, '.zip') ? 'application/zip' : 'application/json'));
    header('Content-Disposition: attachment; filename="' . basename($f) . '"');
    header('Content-Length: ' . filesize($f));
    readfile($f);
    exit;
}

function bz_api_restore_upload(): void {
    $b = bz_json_body();
    if (isset($b['content']) && is_array($b['content'])) $b = $b['content'];
    if (!bz_restore_content_array($b, 'استعادة من ملف مرفوع')) bz_err('invalid_backup', 422);
    bz_out(['ok' => true, 'rev' => bz_content_rev()]);
}

/* ================================================================ health */

function bz_local_path(string $url): ?string {
    $u = trim($url);
    if ($u === '') return null;
    $up = wp_upload_dir(null, false);
    $home = rtrim(home_url('/'), '/');
    foreach ([[rtrim(set_url_scheme($up['baseurl']), '/'), rtrim($up['basedir'], '/')], [rtrim($up['baseurl'], '/'), rtrim($up['basedir'], '/')], [$home, rtrim(ABSPATH, '/')], [set_url_scheme($home, 'http'), rtrim(ABSPATH, '/')]] as [$prefix, $dir]) {
        if ($prefix && str_starts_with($u, $prefix . '/')) return $dir . '/' . rawurldecode(substr($u, strlen($prefix) + 1));
    }
    if (preg_match('~^(https?:)?//~i', $u) || str_starts_with($u, 'data:')) return '';
    return rtrim(ABSPATH, '/') . '/' . ltrim(rawurldecode(str_replace(['../', '..\\'], '', $u)), '/');
}

function bz_api_health(): void {
    $d = bz_content();
    $items = [];
    $check = function ($url, $type, $id, $label) use (&$items) {
        if (!$url) return;
        $path = bz_local_path((string)$url);
        if ($path === '') { $items[] = compact('type', 'id', 'label', 'url') + ['status' => 'remote']; return; }
        $ok = $path && is_file($path);
        if (!$ok && $path && class_exists('Normalizer')) {
            $ok = is_file((string)Normalizer::normalize($path, Normalizer::FORM_C)) || is_file((string)Normalizer::normalize($path, Normalizer::FORM_D));
        }
        $items[] = compact('type', 'id', 'label', 'url') + ['status' => $ok ? 'ok' : 'missing'];
    };
    foreach ($d['reciters'] as $r) if (!$r['deletedAt']) $check($r['image'], 'صورة شيخ', $r['id'], $r['name']);
    foreach ($d['recitations'] as $t) if (!$t['deletedAt']) { $check($t['audio'], 'ملف صوت', $t['id'], $t['title']); $check($t['image'], 'صورة تلاوة', $t['id'], $t['title']); }
    $check($d['site']['adhanUrl'], 'ملف الأذان', 'site', 'الأذان');
    $check($d['site']['logo'], 'الشعار', 'site', 'شعار الموقع');
    bz_out(['ok' => true, 'items' => $items]);
}
