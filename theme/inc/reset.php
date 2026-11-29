<?php
/**
 * «نسيت كلمة المرور»: a 6-digit code sent by e-mail (the mail settings in the dashboard: Gmail + app password).
 * Works for community members (website, Android, iPhone) and for dashboard accounts.
 *  - forgot_send   who=member|staff, login=@username or e-mail → always the same answer (nobody can probe who has an account)
 *  - forgot_reset  who, login, code, password → new password, every other device signed out
 */
if (!defined('ABSPATH')) exit;

const BZ_RESET_TTL = 15 * MINUTE_IN_SECONDS;
const BZ_RESET_TRIES = 5;

/** [kind, id, e-mail, display name, username] of the account, or null. */
function bz_reset_find(string $who, string $login): ?array {
    $login = trim($login); if ($login === '') return null;
    $isMail = strpos($login, '@') > 0;
    $key = mb_strtolower(ltrim($login, '@'));
    if ($who === 'staff') {
        $cfg = bz_admin_cfg();
        foreach (bz_users($cfg) as $u) {
            if (($u['active'] ?? true) === false) continue;
            $mail = (string)($u['email'] ?? '');
            if ($mail === '' && !empty($u['memberId']) && function_exists('bzc_member')) { $m = bzc_member((int)$u['memberId']); $mail = (string)($m['email'] ?? ''); }
            if ($isMail ? ($mail !== '' && mb_strtolower($mail) === $key) : mb_strtolower((string)$u['username']) === $key) return ['staff', (string)$u['id'], $mail, (string)($u['name'] ?? $u['username']), (string)$u['username']];
        }
        return null;
    }
    global $wpdb; $t = bzc_t('members');
    $m = $isMail ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE LOWER(email) = %s AND status = 'active' LIMIT 1", $key), ARRAY_A)
                 : $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE handle = %s AND status = 'active' LIMIT 1", $key), ARRAY_A);
    if (!$m) return bz_reset_find('staff', $login);   // a dashboard account without a community profile yet
    $mail = (string)$m['email'];
    if ($mail === '' && (string)$m['staff_id'] !== '') { $u = bz_find_user(bz_admin_cfg(), 'id', (string)$m['staff_id']); $mail = (string)($u['email'] ?? ''); }
    return ['member', (string)$m['id'], $mail, (string)($m['name'] ?: $m['handle']), (string)$m['handle']];
}
function bz_reset_key(string $kind, string $id): string { return 'bzrs_' . md5($kind . '|' . $id); }
function bz_reset_hash(string $code, string $key): string { return hash_hmac('sha256', $code . '|' . $key, wp_salt('auth')); }
/** Count an action in a window; false when over the limit. */
function bz_reset_hit(string $k, int $max, int $win): bool {
    $n = (int)get_transient($k);
    if ($n >= $max) return false;
    set_transient($k, $n + 1, $win);
    return true;
}
function bz_reset_mail_ready(): bool { $c = bz_admin_cfg(); return !empty($c['smtp_user']) && !empty($c['smtp_pass']); }

function bz_api_forgot_send(): void {
    $who = bz_in('who', 'member') === 'staff' ? 'staff' : 'member';
    if (!bz_reset_mail_ready()) bz_err('mail_not_ready', 503);
    $ip = bz_client_ip();
    if (!bz_reset_hit('bzrs_ip_' . md5($ip), 12, HOUR_IN_SECONDS)) bz_err('too_many', 429);
    $a = bz_reset_find($who, (string)bz_in('login', ''));
    // the same answer whether or not the account exists or has an e-mail
    if (!$a || !is_email($a[2])) { usleep(random_int(200000, 600000)); bz_out(['ok' => true]); }
    [$kind, $id, $mail, $name, $user] = $a;
    $key = bz_reset_key($kind, $id);
    $old = get_transient($key);
    if (is_array($old) && time() - (int)($old['at'] ?? 0) < 60) bz_out(['ok' => true]);   // one code a minute
    if (!bz_reset_hit($key . '_n', 5, HOUR_IN_SECONDS)) bz_out(['ok' => true]);             // five codes an hour
    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    set_transient($key, ['h' => bz_reset_hash($code, $key), 'exp' => time() + BZ_RESET_TTL, 'tries' => 0, 'at' => time()], BZ_RESET_TTL);
    $site = (string)(bz_content()['site']['title'] ?? get_bloginfo('name'));
    $where = $kind === 'staff' ? 'لوحة التحكم' : 'حسابك في المجتمع';
    $html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5dcc6;border-radius:16px;background:#fffdf7;color:#2b2416">'
        . '<h2 style="margin:0 0 12px;color:#8a6a2c">' . esc_html($site) . '</h2>'
        . '<p style="margin:0 0 8px">السلام عليكم ' . esc_html($name) . '،</p>'
        . '<p style="margin:0 0 16px">طلبتَ إعادة تعيين كلمة المرور لـ' . esc_html($where) . ' (<span dir="ltr">@' . esc_html($user) . '</span>). رمز التحقق:</p>'
        . '<p style="font-size:34px;letter-spacing:10px;font-weight:bold;text-align:center;margin:0 0 16px;direction:ltr;color:#2b2416">' . $code . '</p>'
        . '<p style="margin:0 0 6px;color:#6b5f48">الرمز صالح ١٥ دقيقة. لا تشاركه مع أحد — لن نطلبه منك أبدًا.</p>'
        . '<p style="margin:0;color:#6b5f48">إن لم تطلب ذلك فتجاهل هذه الرسالة؛ كلمة مرورك لم تتغير.</p></div>';
    $sent = wp_mail($mail, 'رمز إعادة تعيين كلمة المرور: ' . $code . ' — ' . $site, $html, ['Content-Type: text/html; charset=UTF-8']);
    if (!$sent) { delete_transient($key); bz_audit('password_reset', 'تعذّر إرسال رمز إعادة التعيين إلى @' . $user); bz_err('mail_failed', 502); }
    bz_audit('password_reset', 'أُرسل رمز إعادة تعيين كلمة المرور إلى @' . $user . ($kind === 'staff' ? ' (لوحة التحكم)' : ''));
    bz_out(['ok' => true]);
}

function bz_api_forgot_reset(): void {
    $who = bz_in('who', 'member') === 'staff' ? 'staff' : 'member';
    $code = preg_replace('/\D/', '', strtr((string)bz_in('code', ''), ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9']));
    $pw = (string)bz_in('password', '');
    if (mb_strlen($pw) < 8) bz_err('password_too_short', 422);
    if (!bz_reset_hit('bzrs_try_' . md5(bz_client_ip()), 30, HOUR_IN_SECONDS)) bz_err('too_many', 429);
    $a = bz_reset_find($who, (string)bz_in('login', ''));
    if (!$a || strlen($code) !== 6) bz_err('bad_code', 422);
    [$kind, $id, , , $user] = $a;
    $key = bz_reset_key($kind, $id);
    $st = get_transient($key);
    if (!is_array($st) || (int)$st['exp'] < time()) bz_err('code_expired', 422);
    if (!hash_equals((string)$st['h'], bz_reset_hash($code, $key))) {
        $st['tries'] = (int)$st['tries'] + 1;
        if ($st['tries'] >= BZ_RESET_TRIES) { delete_transient($key); bz_err('code_expired', 422); }
        set_transient($key, $st, max(1, (int)$st['exp'] - time()));
        bz_err('bad_code', 422, ['left' => BZ_RESET_TRIES - $st['tries']]);
    }
    delete_transient($key);
    if ($kind === 'staff') {
        [$u, $err] = bz_save_user(['password' => $pw], $id);   // also signs out every device and updates a linked community account
        if ($err) bz_err($err, 422);
    } else {
        global $wpdb; $m = bzc_member((int)$id);
        $hash = bzc_password_hash($pw);
        $wpdb->update(bzc_t('members'), ['pass' => $hash, 'token_ver' => (int)$m['token_ver'] + 1], ['id' => (int)$id]);
        bzc_sync_staff_hash($m, $hash);
    }
    bz_audit('password_reset', 'إعادة تعيين كلمة المرور برمز البريد: @' . $user . ($kind === 'staff' ? ' (لوحة التحكم)' : ''));
    bz_out(['ok' => true, 'login' => $user]);
}
