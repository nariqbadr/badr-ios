<?php
/**
 * «انضم لاختبار التطبيق»: visitors leave the e-mail of their Google Play account; the owner adds it to the closed test
 * in Play Console and marks it «تمت الإضافة» in the dashboard, and the visitor's page then shows the testing link.
 */
if (!defined('ABSPATH')) { exit; }

const BZ_PLAY_TEST = 'https://play.google.com/apps/testing/com.bawazirquran.app';

function bz_testers_file(): string { return bz_paths()['data'] . '/testers.json'; }
function bz_testers(): array { $t = bz_read_json(bz_testers_file()); return is_array($t) ? array_values(array_filter($t, 'is_array')) : []; }

/** Public: a visitor asks to join. Returns a token the page keeps, to ask later whether they were added. */
function bz_api_tester_join(): void {
    $email = strtolower(trim(sanitize_email((string)bz_in('email', ''))));
    if (!$email || !is_email($email)) bz_err('bad_email', 422);
    $rk = 'bztj_' . md5(bz_client_ip());
    $n = (int)get_transient($rk); if ($n >= 10) bz_err('too_many', 429); set_transient($rk, $n + 1, HOUR_IN_SECONDS);
    $isNew = false;
    $row = bz_locked('testers', function () use ($email, &$isNew) {
        $all = bz_testers();
        foreach ($all as $r) if ($r['email'] === $email) return $r;      // asked before: same request, same token
        $r = ['id' => bin2hex(random_bytes(12)), 'email' => $email, 'at' => time(), 'status' => 'pending', 'addedAt' => 0,
            'name' => mb_substr(trim(wp_strip_all_tags((string)bz_in('name', ''))), 0, 40)];
        $all[] = $r; if (count($all) > 3000) $all = array_slice($all, -3000);
        bz_write_json(bz_testers_file(), $all, false);
        $isNew = true;
        return $r;
    });
    if ($isNew) bz_tester_notify($row);
    bz_out(['ok' => true, 'token' => $row['id'], 'status' => $row['status'], 'email' => $row['email'], 'link' => BZ_PLAY_TEST]);
}

/** Public: has this request been added yet? */
function bz_api_tester_status(): void {
    $id = preg_replace('/[^a-f0-9]/', '', (string)bz_in('token', ''));
    foreach (bz_testers() as $r) if ($id !== '' && hash_equals($r['id'], $id)) bz_out(['ok' => true, 'status' => $r['status'], 'email' => $r['email'], 'link' => BZ_PLAY_TEST]);
    bz_out(['ok' => true, 'status' => 'none', 'link' => BZ_PLAY_TEST]);
}

/** A new request: a short e-mail to the site's own mail account (when mail is set up). */
function bz_tester_notify(array $r): void {
    $c = bz_admin_cfg();
    if (empty($c['smtp_user']) || empty($c['smtp_pass'])) return;
    $html = '<div dir="rtl" style="font-family:sans-serif;line-height:1.8">طلب جديد للانضمام لاختبار تطبيق أندرويد:<br><b dir="ltr">' . esc_html($r['email']) . '</b>'
        . ($r['name'] !== '' ? '<br>الاسم: ' . esc_html($r['name']) : '')
        . '<br><br>أضفه في Play Console ← الاختبار المغلق ← المختبرون، ثم اضغط «تمت الإضافة» في لوحة التحكم ← إحصائيات التطبيق.</div>';
    // to the site's mail account and the owner's own inbox
    $to = array_values(array_unique(array_filter(array_map('strtolower', [(string)$c['smtp_user'], 'ab_badr6@hotmail.com']), 'is_email')));
    @wp_mail($to, 'طلب انضمام لاختبار التطبيق: ' . $r['email'], $html, ['Content-Type: text/html; charset=UTF-8']);
}

/** Dashboard: the requests, newest first. */
function bz_api_testers(): void {
    $all = bz_testers();
    usort($all, fn($a, $b) => $b['at'] <=> $a['at']);
    bz_out(['ok' => true, 'testers' => array_map(fn($r) => ['id' => $r['id'], 'email' => $r['email'], 'name' => $r['name'] ?? '', 'at' => $r['at'], 'status' => $r['status'], 'addedAt' => (int)($r['addedAt'] ?? 0)], $all), 'link' => BZ_PLAY_TEST]);
}

/** Dashboard: ids → «added» / «pending» / delete. */
function bz_api_tester_mark(): void {
    $ids = array_filter(array_map(fn($x) => preg_replace('/[^a-f0-9]/', '', (string)$x), (array)json_decode((string)bz_in('ids', '[]'), true)));
    $do = (string)bz_in('status', 'added');
    if (!$ids || !in_array($do, ['added', 'pending', 'delete'], true)) bz_err('bad_request', 422);
    $n = bz_locked('testers', function () use ($ids, $do) {
        $all = bz_testers(); $n = 0;
        foreach ($all as $i => &$r) {
            if (!in_array($r['id'], $ids, true)) continue;
            $n++;
            if ($do === 'delete') unset($all[$i]);
            else { $r['status'] = $do; $r['addedAt'] = $do === 'added' ? time() : 0; }
        }
        unset($r);
        bz_write_json(bz_testers_file(), array_values($all), false);
        return $n;
    });
    bz_audit('testers', ($do === 'added' ? 'إضافة ' : ($do === 'delete' ? 'حذف ' : 'إرجاع ')) . $n . ' من طلبات اختبار التطبيق');
    bz_out(['ok' => true, 'n' => $n]);
}
