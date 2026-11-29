<?php
/**
 * Dashboard accounts (owner + staff) with their own usernames/passwords, separate from WordPress.
 * Signed HttpOnly cookie, CSRF token, per-IP login throttling, per-section permissions.
 * First-time setup and owner password reset require a WordPress administrator login,
 * so nobody else can claim the dashboard before the owner does.
 */
if (!defined('ABSPATH')) { exit; }

const BZ_COOKIE = 'bz_dash';

/** Permission keys → Arabic labels (also used by the dashboard UI). */
function bz_perm_labels(): array {
    return [
        'recitations' => 'التلاوات', 'publish' => 'نشر التلاوات مباشرة (بدون مراجعة)', 'reciters' => 'القرّاء',
        'fiqh' => 'دروس الفقه', 'notices' => 'التنبيهات والإعلانات والخط الزمني', 'media' => 'رفع الملفات ومكتبة الوسائط',
        'live' => 'البث المباشر', 'push' => 'إرسال الإشعارات', 'analytics' => 'الإحصائيات والزوار',
        'settings' => 'إعدادات الموقع والمظهر', 'backups' => 'النسخ الاحتياطي', 'staff' => 'إدارة الطاقم', 'community' => 'المجتمع والأعضاء', 'restrict' => 'تقييد أعضاء المجتمع مؤقتًا',
    ];
}

function bz_role_presets(): array {
    $all = array_keys(bz_perm_labels());
    return [
        'owner' => ['label' => 'المالك', 'perms' => $all],
        'admin' => ['label' => 'مدير', 'perms' => $all],
        'editor' => ['label' => 'محرر محتوى', 'perms' => ['recitations', 'publish', 'reciters', 'fiqh', 'notices', 'media', 'live']],
        'uploader' => ['label' => 'رافع تلاوات', 'perms' => ['recitations', 'media']],
        'analyst' => ['label' => 'متابع إحصائيات', 'perms' => ['analytics']],
        'moderator' => ['label' => 'مشرف المجتمع', 'perms' => ['restrict']],
        'custom' => ['label' => 'صلاحيات مخصصة', 'perms' => []],
    ] + bz_custom_roles();
}
/** Roles the owner created (name + permissions), keyed by id. */
function bz_custom_roles(): array {
    static $cache = null;
    if ($cache !== null) return $cache;
    $valid = array_keys(bz_perm_labels()); $out = [];
    foreach ((array)(bz_admin_cfg()['custom_roles'] ?? []) as $r) {
        if (!is_array($r) || empty($r['id']) || empty($r['label'])) continue;
        $out[(string)$r['id']] = ['label' => (string)$r['label'], 'perms' => array_values(array_intersect($valid, (array)($r['perms'] ?? []))), 'custom' => true];
    }
    return $cache = $out;
}

/** The visitor's real IP. «CF-Connecting-IP» is believed only when the request really comes from Cloudflare —
 *  otherwise anyone could send a fake one with each try and dodge the login lockout or fake their IP in the logs. */
function bz_client_ip(): string {
    static $ip = null;
    if ($ip !== null) return $ip;
    $remote = trim((string)($_SERVER['REMOTE_ADDR'] ?? ''));
    if (!filter_var($remote, FILTER_VALIDATE_IP)) $remote = '';
    $cf = trim((string)wp_unslash($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
    return $ip = ($cf !== '' && $remote !== '' && filter_var($cf, FILTER_VALIDATE_IP) && bz_ip_in_ranges($remote, bz_cloudflare_ranges())) ? $cf : $remote;
}
function bz_cloudflare_ranges(): array {
    // https://www.cloudflare.com/ips/
    return ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
        '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'];
}
function bz_ip_in_ranges(string $ip, array $ranges): bool {
    $bin = @inet_pton($ip); if ($bin === false) return false;
    foreach ($ranges as $r) {
        [$net, $bits] = explode('/', $r); $nb = @inet_pton($net);
        if ($nb === false || strlen($nb) !== strlen($bin)) continue;
        $bits = (int)$bits; $bytes = intdiv($bits, 8); $rem = $bits % 8;
        if (substr($bin, 0, $bytes) !== substr($nb, 0, $bytes)) continue;
        if ($rem === 0 || ((ord($bin[$bytes]) ^ ord($nb[$bytes])) & (0xFF << (8 - $rem)) & 0xFF) === 0) return true;
    }
    return false;
}

function bz_wp_admin(): bool {
    return function_exists('is_user_logged_in') && is_user_logged_in() && current_user_can('manage_options');
}

function bz_users(array $cfg): array {
    return array_values(array_filter(is_array($cfg['users'] ?? null) ? $cfg['users'] : [], 'is_array'));
}

function bz_user_perms(array $u): array {
    if (($u['role'] ?? '') === 'owner') return array_keys(bz_perm_labels());
    $cr = bz_custom_roles();
    if (isset($cr[$u['role'] ?? ''])) return $cr[$u['role']]['perms'];   // a role you created: always its current permissions
    $valid = array_keys(bz_perm_labels());
    $p = array_values(array_intersect($valid, is_array($u['perms'] ?? null) ? $u['perms'] : []));
    if (($u['role'] ?? '') === 'admin' && !in_array('restrict', $p, true)) $p[] = 'restrict';   // «مدير» can always limit members
    return $p;
}

function bz_find_user(array $cfg, string $by, string $val): ?array {
    foreach (bz_users($cfg) as $u) {
        if ($by === 'username' ? mb_strtolower((string)$u['username']) === mb_strtolower($val) : (string)$u['id'] === $val) return $u;
    }
    return null;
}

function bz_public_user(array $u): array {
    return ['id' => $u['id'], 'username' => $u['username'], 'name' => $u['name'] ?? $u['username'], 'role' => $u['role'],
        'perms' => bz_user_perms($u), 'active' => ($u['active'] ?? true) !== false,
        'createdAt' => $u['createdAt'] ?? '', 'lastLoginAt' => $u['lastLoginAt'] ?? '', 'lastIp' => $u['lastIp'] ?? '', 'memberId' => (int)($u['memberId'] ?? 0),
        'email' => (string)($u['email'] ?? '')];
}

/* ------------------------------------------------------------------ tokens */

function bz_token_sig(array $cfg, string $payload): string {
    return hash_hmac('sha256', $payload, $cfg['token_secret']);
}

function bz_current_token(): string {
    return isset($_COOKIE[BZ_COOKIE]) ? preg_replace('/[^0-9a-zA-Z_.]/', '', (string)wp_unslash($_COOKIE[BZ_COOKIE])) : '';
}

/** Returns the signed-in dashboard user, or null. Result is cached per request. */
function bz_current_user(?array $cfg = null): ?array {
    static $cache = false;
    if ($cfg === null && $cache !== false) return $cache;
    $cfg = $cfg ?? bz_admin_cfg();
    $res = null;
    $parts = explode('.', bz_current_token());
    if (count($parts) === 4 && $cfg['token_secret'] !== '') {
        [$exp, $uid, $ver, $sig] = $parts;
        if ((int)$exp > time() && hash_equals(bz_token_sig($cfg, "$exp.$uid.$ver"), $sig)) {
            $u = bz_find_user($cfg, 'id', $uid);
            if ($u && ($u['active'] ?? true) !== false && (int)$ver === ((int)($u['tokenVersion'] ?? 1) + $cfg['token_version'])) $res = $u;
        }
    }
    $cache = $res;
    return $res;
}

function bz_user_can(string $perm, ?array $u = null): bool {
    $u = $u ?? bz_current_user();
    return $u ? in_array($perm, bz_user_perms($u), true) : false;
}

function bz_csrf_token(?array $cfg = null): string {
    $cfg = $cfg ?? bz_admin_cfg();
    $tok = bz_current_token();
    return $tok ? substr(hash_hmac('sha256', 'csrf|' . $tok, $cfg['token_secret']), 0, 40) : '';
}

function bz_set_auth_cookie(array $cfg, array $u, bool $remember): string {
    $exp = time() + ($remember ? 30 * DAY_IN_SECONDS : 12 * HOUR_IN_SECONDS);
    $ver = (int)($u['tokenVersion'] ?? 1) + $cfg['token_version'];
    $payload = $exp . '.' . $u['id'] . '.' . $ver;
    $tok = $payload . '.' . bz_token_sig($cfg, $payload);
    setcookie(BZ_COOKIE, $tok, ['expires' => $remember ? $exp : 0, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Strict']);
    $_COOKIE[BZ_COOKIE] = $tok;
    return substr(hash_hmac('sha256', 'csrf|' . $tok, $cfg['token_secret']), 0, 40);
}

function bz_clear_auth_cookie(): void {
    setcookie(BZ_COOKIE, '', ['expires' => time() - 3600, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Strict']);
    unset($_COOKIE[BZ_COOKIE]);
}

/* ------------------------------------------------------------------ login */

/** «سجل الدخول»: sign-ins to the app and the site's community are listed too (via: app / site). */
function bz_login_note(string $user, bool $ok): void {
    $ua = mb_substr(sanitize_text_field(wp_unslash($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 160);
    $via = (stripos($ua, 'BadrTilawat/') !== false || bz_in('src', '') === 'app') ? 'app' : 'site';
    $ip = bz_client_ip();
    bz_admin_cfg_update(function ($c) use ($user, $ok, $ua, $via, $ip) {
        array_unshift($c['login_log'], ['at' => gmdate(DATE_ATOM), 'ok' => $ok, 'ip' => $ip, 'ua' => $ua, 'user' => mb_substr(sanitize_text_field($user), 0, 40), 'via' => $via]);
        $c['login_log'] = array_slice($c['login_log'], 0, 150);
        return $c;
    });
}

/**
 * The password as typed, or — when that fails — the same password with what phone keyboards slip in removed: a space
 * before/after it (a picked suggestion), Arabic-Indic digits (٠١٢ on an Arabic keyboard) for the 012 it was made with.
 */
function bz_pw_ok(string $pw, string $hash): bool {
    if ($hash === '') return false;
    if (password_verify($pw, $hash)) return true;
    $digits = fn($x) => strtr($x, ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']);
    foreach (array_unique([trim($pw), $digits($pw), $digits(trim($pw))]) as $v) if ($v !== $pw && $v !== '' && password_verify($v, $hash)) return true;
    return false;
}

function bz_login_wait(array $cfg, string $ip): int {
    $until = (int)($cfg['login_fail'][$ip]['until'] ?? 0);
    return $until > time() ? $until - time() : 0;
}

function bz_login_attempt(string $username, string $password, bool $remember): array {
    $ip = bz_client_ip();
    $cfg = bz_admin_cfg();
    if (!bz_users($cfg)) return ['ok' => false, 'error' => 'setup_required', 'status' => 409];
    $wait = bz_login_wait($cfg, $ip);
    if ($wait > 0) return ['ok' => false, 'error' => 'locked', 'wait' => $wait, 'status' => 429];
    $u = bz_find_user($cfg, 'username', trim($username));
    // the e-mail saved on the account works as well as the username
    if (!$u && str_contains($username, '@')) { $em = mb_strtolower(trim($username)); foreach (bz_users($cfg) as $x) if ($em !== '' && mb_strtolower((string)($x['email'] ?? '')) === $em) { $u = $x; break; } }
    $ok = $u && ($u['active'] ?? true) !== false && bz_pw_ok($password, (string)$u['hash']);
    $ua = mb_substr(sanitize_text_field(wp_unslash($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 160);
    $cfg = bz_admin_cfg_update(function ($c) use ($ok, $ip, $ua, $u, $username, $password) {
        foreach ($c['login_fail'] as $k => $v) if ((int)($v['last'] ?? 0) < time() - DAY_IN_SECONDS) unset($c['login_fail'][$k]);
        if ($ok) {
            unset($c['login_fail'][$ip]);
            foreach ($c['users'] as &$x) if ($x['id'] === $u['id']) {
                $x['lastLoginAt'] = gmdate(DATE_ATOM); $x['lastIp'] = $ip;
                if (password_needs_rehash($x['hash'], PASSWORD_DEFAULT) && password_verify($password, $x['hash'])) $x['hash'] = password_hash($password, PASSWORD_DEFAULT);
            }
            unset($x);
        } else {
            $n = (int)($c['login_fail'][$ip]['count'] ?? 0) + 1;
            $c['login_fail'][$ip] = ['count' => $n >= 5 ? 0 : $n, 'last' => time(), 'until' => $n >= 5 ? time() + 15 * MINUTE_IN_SECONDS : 0];
        }
        array_unshift($c['login_log'], ['at' => gmdate(DATE_ATOM), 'ok' => $ok, 'ip' => $ip, 'ua' => $ua, 'user' => mb_substr(sanitize_text_field($username), 0, 40), 'via' => 'dash']);
        $c['login_log'] = array_slice($c['login_log'], 0, 150);
        return $c;
    });
    if (!$ok) {
        usleep(400000);
        $wait = bz_login_wait($cfg, $ip);
        return ['ok' => false, 'error' => $wait ? 'locked' : 'invalid_login', 'wait' => $wait, 'status' => $wait ? 429 : 401];
    }
    $u = bz_find_user($cfg, 'id', $u['id']);
    return ['ok' => true, 'csrf' => bz_set_auth_cookie($cfg, $u, $remember), 'user' => bz_public_user($u)];
}

function bz_password_ok(string $p): bool {
    return mb_strlen($p) >= 8;
}

function bz_username_ok(string $u): bool {
    return (bool)preg_match('/^[\p{L}\p{N}._@-]{3,40}$/u', $u);
}

/**
 * Create or update a user. $data: username, name, role, perms, active, password (optional).
 * Returns [user|null, error|null].
 */
function bz_save_user(array $data, ?string $id = null): array {
    $err = null;
    $saved = null;
    bz_admin_cfg_update(function ($c) use ($data, $id, &$err, &$saved) {
        $users = bz_users($c);
        $username = trim((string)($data['username'] ?? ''));
        if ($username !== '' && !bz_username_ok($username)) { $err = 'bad_username'; return $c; }
        foreach ($users as $u) if ($username !== '' && $u['id'] !== $id && mb_strtolower($u['username']) === mb_strtolower($username)) { $err = 'username_taken'; return $c; }
        // usernames are unique across the site: a community member's @username can't be taken by a staff account
        if ($username !== '' && function_exists('bzc_t')) {
            global $wpdb;
            $mine = null; foreach ($users as $u) if ($u['id'] === $id) $mine = $u;
            $mid = (int)$wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('members') . ' WHERE handle = %s', mb_strtolower($username)));
            if ($mid && (int)($mine['memberId'] ?? 0) !== $mid) { $err = 'username_taken'; return $c; }
        }
        $pw = (string)($data['password'] ?? '');
        if ($pw !== '' && !bz_password_ok($pw)) { $err = 'password_too_short'; return $c; }
        if (isset($data['email']) && (string)$data['email'] !== '' && !is_email((string)$data['email'])) { $err = 'bad_email'; return $c; }
        $roles = bz_role_presets();
        $role = array_key_exists((string)($data['role'] ?? ''), $roles) ? (string)$data['role'] : 'custom';
        $perms = array_values(array_intersect(array_keys(bz_perm_labels()), is_array($data['perms'] ?? null) ? $data['perms'] : $roles[$role]['perms']));
        if ($id === null) {
            if ($username === '' || $pw === '') { $err = 'missing_fields'; return $c; }
            $u = ['id' => 'u' . bin2hex(random_bytes(5)), 'username' => $username, 'name' => mb_substr(sanitize_text_field((string)($data['name'] ?? $username)), 0, 60) ?: $username,
                'role' => $role, 'perms' => $perms, 'hash' => password_hash($pw, PASSWORD_DEFAULT), 'active' => ($data['active'] ?? true) !== false,
                'createdAt' => gmdate(DATE_ATOM), 'tokenVersion' => 1, 'email' => sanitize_email((string)($data['email'] ?? ''))];
            $users[] = $u;
            $saved = $u;
        } else {
            foreach ($users as &$u) {
                if ($u['id'] !== $id) continue;
                if ($username !== '') $u['username'] = $username;
                if (isset($data['name'])) $u['name'] = mb_substr(sanitize_text_field((string)$data['name']), 0, 60) ?: $u['username'];
                if (isset($data['email'])) $u['email'] = sanitize_email((string)$data['email']);   // where «نسيت كلمة المرور» sends the code
                if ($u['role'] !== 'owner' && isset($data['role'])) { $u['role'] = $role === 'owner' ? 'admin' : $role; $u['perms'] = $perms; }
                if ($u['role'] !== 'owner' && isset($data['active'])) $u['active'] = (bool)$data['active'];
                if ($pw !== '') { $u['hash'] = password_hash($pw, PASSWORD_DEFAULT); $u['tokenVersion'] = (int)($u['tokenVersion'] ?? 1) + 1;
                    if (!empty($u['memberId']) && function_exists('bzc_t')) { global $wpdb; $wpdb->update(bzc_t('members'), ['pass' => $u['hash']], ['id' => (int)$u['memberId']]); } }
                if (isset($data['active']) && !$data['active']) $u['tokenVersion'] = (int)($u['tokenVersion'] ?? 1) + 1;
                $saved = $u;
            }
            unset($u);
            if (!$saved) { $err = 'user_not_found'; return $c; }
        }
        $c['users'] = $users;
        return $c;
    });
    return [$saved, $err];
}


/* ------------------------------------------------------------------ "view as" (the owner opens a staff member's dashboard) */

const BZ_IMP_COOKIE = 'bz_dash_imp';
/** The user a raw token belongs to (same checks as the session cookie), or null. */
function bz_token_user(string $tok, array $cfg): ?array {
    $p = explode('.', preg_replace('/[^0-9a-zA-Z_.]/', '', $tok));
    if (count($p) !== 4 || $cfg['token_secret'] === '') return null;
    [$exp, $uid, $ver, $sig] = $p;
    if ((int)$exp < time() || !hash_equals(bz_token_sig($cfg, "$exp.$uid.$ver"), $sig)) return null;
    $u = bz_find_user($cfg, 'id', $uid);
    return ($u && ($u['active'] ?? true) !== false && (int)$ver === ((int)($u['tokenVersion'] ?? 1) + $cfg['token_version'])) ? $u : null;
}
/** While viewing as someone: the owner who started it, or null. */
function bz_impersonator(?array $cfg = null): ?array {
    $raw = isset($_COOKIE[BZ_IMP_COOKIE]) ? (string)wp_unslash($_COOKIE[BZ_IMP_COOKIE]) : '';
    if ($raw === '') return null;
    $cfg = $cfg ?? bz_admin_cfg();
    $o = bz_token_user($raw, $cfg);
    return $o && ($o['role'] ?? '') === 'owner' ? $o : null;
}
function bz_imp_cookie(string $v, int $exp): void {
    setcookie(BZ_IMP_COOKIE, $v, ['expires' => $exp, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Strict']);
    if ($v === '') unset($_COOKIE[BZ_IMP_COOKIE]); else $_COOKIE[BZ_IMP_COOKIE] = $v;
}
function bz_api_staff_view_as(): void {
    $me = bz_current_user(); $cfg = bz_admin_cfg();
    if (($me['role'] ?? '') !== 'owner' || bz_impersonator($cfg)) bz_err('forbidden', 403);
    $t = bz_find_user($cfg, 'id', (string)bz_in('id', ''));
    if (!$t || ($t['role'] ?? '') === 'owner' || $t['id'] === $me['id']) bz_err('forbidden', 403);
    if (($t['active'] ?? true) === false) bz_err('user_inactive', 409);
    bz_imp_cookie(bz_current_token(), time() + 12 * HOUR_IN_SECONDS);
    $csrf = bz_set_auth_cookie($cfg, $t, false);
    // deliberately not recorded anywhere: nobody else can see that the owner looked
    bz_out(['ok' => true, 'csrf' => $csrf]);
}
function bz_api_staff_view_back(): void {
    $cfg = bz_admin_cfg();
    $raw = isset($_COOKIE[BZ_IMP_COOKIE]) ? (string)wp_unslash($_COOKIE[BZ_IMP_COOKIE]) : '';
    $o = $raw !== '' ? bz_token_user($raw, $cfg) : null;
    bz_imp_cookie('', time() - 3600);
    if (!$o || ($o['role'] ?? '') !== 'owner') { bz_clear_auth_cookie(); bz_err('unauthorized', 401); }
    setcookie(BZ_COOKIE, $raw, ['expires' => 0, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Strict']);
    $_COOKIE[BZ_COOKIE] = $raw;
    bz_out(['ok' => true, 'csrf' => substr(hash_hmac('sha256', 'csrf|' . $raw, $cfg['token_secret']), 0, 40)]);
}


/* ------------------------------------------------------------------ roles you create */
function bz_api_roles_save(): void {
    $me = bz_current_user();
    if (($me['role'] ?? '') !== 'owner' && ($me['role'] ?? '') !== 'admin') bz_err('forbidden', 403);
    $label = bz_str(bz_in('label', ''), 40);
    if ($label === '') bz_err('role_name_required', 422);
    $perms = array_values(array_intersect(array_keys(bz_perm_labels()), (array)json_decode((string)bz_in('perms', '[]'), true)));
    $id = preg_replace('/[^a-z0-9_]/', '', (string)bz_in('id', ''));
    $saved = null;
    bz_admin_cfg_update(function ($c) use ($label, $perms, &$id, &$saved) {
        $list = array_values(array_filter((array)($c['custom_roles'] ?? []), 'is_array'));
        $found = false;
        foreach ($list as &$r) if ($id !== '' && $r['id'] === $id) { $r['label'] = $label; $r['perms'] = $perms; $found = true; $saved = $r; }
        unset($r);
        if (!$found) { $id = 'r_' . bin2hex(random_bytes(4)); $saved = ['id' => $id, 'label' => $label, 'perms' => $perms]; $list[] = $saved; }
        $c['custom_roles'] = $list;
        return $c;
    });
    bz_audit('staff', 'دور: ' . $label);
    bz_out(['ok' => true, 'role' => $saved]);
}
function bz_api_roles_delete(): void {
    $me = bz_current_user();
    if (($me['role'] ?? '') !== 'owner' && ($me['role'] ?? '') !== 'admin') bz_err('forbidden', 403);
    $id = preg_replace('/[^a-z0-9_]/', '', (string)bz_in('id', ''));
    $cr = bz_custom_roles(); if (!isset($cr[$id])) bz_err('not_found', 404);
    $keep = $cr[$id]['perms'];
    bz_admin_cfg_update(function ($c) use ($id, $keep) {
        $c['custom_roles'] = array_values(array_filter((array)($c['custom_roles'] ?? []), fn($r) => is_array($r) && ($r['id'] ?? '') !== $id));
        foreach ($c['users'] as &$u) if (($u['role'] ?? '') === $id) { $u['role'] = 'custom'; $u['perms'] = $keep; }   // members keep what they had
        unset($u);
        return $c;
    });
    bz_audit('staff', 'حذف دور: ' . $cr[$id]['label']);
    bz_out(['ok' => true]);
}
