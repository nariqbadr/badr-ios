<?php
/**
 * Extra features: share cards (Open Graph) per page, automatic push for new recitations,
 * tafsir / translation API, weekly email report, custom fonts.
 */
if (!defined('ABSPATH')) { exit; }

/* ================================================================ share cards */

/** Title / description / image for the current URL, so links shared on WhatsApp/X show the right card. */
function bz_route_meta(array $site): array {
    $brand = bz_brand();
    $abs = function ($u) { $u = (string)$u; if ($u === '') return ''; if (preg_match('~^https?://~i', $u)) return $u; return home_url('/' . ltrim(implode('/', array_map('rawurlencode', explode('/', ltrim($u, '/')))), '/')); };
    $meta = [
        'title' => $site['title'] . ($site['tagline'] ? ' | ' . $site['tagline'] : ($site['subtitle'] ? ' — ' . $site['subtitle'] : '')),
        'desc' => $site['seo']['description'] ?: $site['heroText'],
        'image' => $abs($site['seo']['ogImage'] ?: $brand['banner'] ?: $brand['logo']),
        'url' => home_url(add_query_arg([], (string)($_SERVER['REQUEST_URI'] ?? '/'))),
        'type' => 'website',
    ];
    $path = trim((string)wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH), '/');
    $homePath = trim((string)wp_parse_url(home_url('/'), PHP_URL_PATH), '/');
    if ($homePath !== '' && str_starts_with($path, $homePath)) $path = trim(substr($path, strlen($homePath)), '/');
    $parts = array_map('rawurldecode', explode('/', $path));
    $d = bz_public_data();
    $reciter = function ($id) use ($d) { foreach ($d['reciters'] as $r) if ($r['id'] === $id) return $r; return null; };
    if (($parts[0] === 'track' || $parts[0] === 'watch') && !empty($parts[1])) {
        foreach ($d['recitations'] as $t) {
            if ($t['id'] !== $parts[1]) continue;
            $r = $reciter($t['reciterId']);
            // the reciter's name once (titles often say «… بصوت الشيخ …» already)
            $named = $r && mb_strpos($t['title'], $r['name']) !== false;
            $meta['title'] = $t['title'] . ($r && !$named ? ' — ' . $r['name'] : '');
            $meta['desc'] = $t['description'] ?: ((!empty($t['video']) ? 'شاهد ' : 'استمع إلى ') . $t['title'] . ($r && !$named ? ' بصوت ' . $r['name'] : '') . ' على ' . $site['title']);
            $img = $t['image'] ?: ($t['video']['poster'] ?? '') ?: ($r['image'] ?? '');
            if ($img) $meta['image'] = $abs($img);
            if (!empty($t['video'])) { $meta['type'] = 'video.other'; $meta['video'] = $abs($t['video']['q'][count($t['video']['q']) - 1]['url']); }
            else { $meta['type'] = 'music.song'; $meta['audio'] = $abs($t['audio']); }
            break;
        }
    } elseif ($parts[0] === 'reciter' && !empty($parts[1]) && ($r = $reciter($parts[1]))) {
        $n = count(array_filter($d['recitations'], fn($t) => $t['reciterId'] === $r['id']));
        $meta['title'] = $r['name'] . ' — ' . $site['title'];
        $meta['desc'] = $r['bio'] ?: ($n . ' تلاوة بصوت ' . $r['name']);
        if ($r['image']) $meta['image'] = $abs($r['image']);
    } else {
        $labels = ['recitations' => 'التلاوات', 'live' => 'البث المباشر من المسجد الحرام', 'mushaf' => 'المصحف الشريف', 'adhkar' => 'الأذكار', 'fiqh' => 'دروس الفقه الشافعي',
            'maker' => 'صمّم آية للمشاركة', 'timeline' => 'الخط الزمني', 'about' => $site['about']['title'] ?? 'عن الشيخ', 'library' => 'مكتبتي'];
        if (isset($labels[$parts[0]])) $meta['title'] = $labels[$parts[0]] . ' — ' . $site['title'];
        if ($parts[0] === 'about' && !empty($site['about']['intro'])) $meta['desc'] = $site['about']['intro'];
        if ($parts[0] === 'about' && !empty($site['about']['image'])) $meta['image'] = $abs($site['about']['image']);
    }
    $meta['desc'] = mb_substr(wp_strip_all_tags((string)$meta['desc']), 0, 220);
    return $meta;
}

/* ================================================================ push */

/** Send one OneSignal notification to all subscribers. */
function bz_send_push(string $title, string $body, string $url = '', string $image = ''): array {
    $c = bz_admin_cfg();
    if ($c['onesignal_app_id'] === '' || $c['onesignal_api_key'] === '') return ['ok' => false, 'error' => 'push_not_configured'];
    $payload = ['app_id' => $c['onesignal_app_id'], 'target_channel' => 'push', 'included_segments' => ['Subscribed Users'],
        'headings' => ['en' => $title, 'ar' => $title], 'contents' => ['en' => $body, 'ar' => $body],
        'chrome_web_icon' => get_theme_file_uri('assets/img/icon-192.png')];
    if ($url) $payload['web_url'] = preg_match('~^https?://~', $url) ? $url : home_url('/' . ltrim($url, '/'));
    if ($image) {
        // a large picture under the text (a video recitation's cover): Chrome/Edge/Android, and iOS 16.4+ web apps
        $img = preg_match('~^https?://~', $image) ? $image : home_url('/' . ltrim(implode('/', array_map('rawurlencode', explode('/', $image))), '/'));
        $payload['chrome_web_image'] = $img; $payload['big_picture'] = $img; $payload['ios_attachments'] = ['cover' => $img];
    }
    $res = wp_remote_post('https://api.onesignal.com/notifications', ['timeout' => 15,
        'headers' => ['Content-Type' => 'application/json; charset=utf-8', 'Authorization' => 'Key ' . $c['onesignal_api_key']],
        'body' => wp_json_encode($payload)]);
    if (is_wp_error($res)) return ['ok' => false, 'error' => 'push_transport', 'detail' => $res->get_error_message()];
    $code = (int)wp_remote_retrieve_response_code($res);
    $j = json_decode(wp_remote_retrieve_body($res), true);
    if ($code < 200 || $code >= 300) return ['ok' => false, 'error' => 'push_api_error', 'status' => $code, 'detail' => $j];
    return ['ok' => true, 'id' => $j['id'] ?? null, 'recipients' => $j['recipients'] ?? null];
}

/**
 * Notify subscribers about recitations that just became visible (published now, or a scheduled time arrived).
 * Each recitation is announced once (notifiedAt). Old items are marked silently, never announced late.
 */
function bz_auto_push_new(): void {
    $site = bz_content()['site'];
    $cfg = bz_admin_cfg();
    $configured = $cfg['onesignal_app_id'] !== '' && $cfg['onesignal_api_key'] !== '';
    $toSend = bz_locked('content', function () {
        $d = bz_content();
        $alive = [];
        foreach ($d['reciters'] as $r) if ($r['deletedAt'] === '' && $r['active']) $alive[$r['id']] = $r['name'];
        $fresh = []; $changed = false; $now = time();
        foreach ($d['recitations'] as &$t) {
            if (!empty($t['notifiedAt']) || !bz_item_live($t) || !isset($alive[$t['reciterId']]) || !empty($t['pendingReview'])) continue;
            $when = max(strtotime($t['publishAt'] ?: '') ?: 0, strtotime($t['createdAt'] ?: '') ?: 0);
            if ($now - $when < 3 * DAY_IN_SECONDS) $fresh[] = ['id' => $t['id'], 'title' => $t['title'], 'reciter' => $alive[$t['reciterId']], 'video' => !empty($t['video']), 'image' => !empty($t['video']) ? ($t['image'] ?: ($t['video']['poster'] ?? '')) : ''];
            $t['notifiedAt'] = gmdate(DATE_ATOM);
            $changed = true;
        }
        unset($t);
        if ($changed) {
            $keep = $d['updatedAt'];
            $d = bz_normalize_content($d); $d['updatedAt'] = $keep;
            bz_write_json(bz_paths()['content'], $d);
        }
        return $fresh;
    });
    if (!$toSend || !$configured || empty($site['push']['autoNew'])) return;
    $title = $site['push']['title'] ?: 'تلاوة جديدة';
    if (count($toSend) === 1) { $x = $toSend[0]; $res = bz_send_push(!empty($x['video']) ? 'تلاوة مرئية جديدة' : $title, $x['title'] . ' — ' . $x['reciter'], '/' . (!empty($x['video']) ? 'watch' : 'track') . '/' . rawurlencode($x['id']), (string)($x['image'] ?? '')); }
    else $res = bz_send_push($title, 'نُشرت ' . count($toSend) . ' تلاوات جديدة، منها: ' . $toSend[0]['title'], '/recitations');
    bz_audit('push_auto', ($res['ok'] ? 'إشعار تلقائي: ' : 'تعذّر الإشعار التلقائي: ') . implode('، ', array_column($toSend, 'title')));
}

/** Mark everything already published as announced (used once on upgrade, so subscribers are not flooded). */
function bz_mark_all_notified(): void {
    bz_locked('content', function () {
        $d = bz_content(); $now = gmdate(DATE_ATOM); $changed = false;
        foreach ($d['recitations'] as &$t) if (empty($t['notifiedAt']) && bz_item_live($t)) { $t['notifiedAt'] = $now; $changed = true; }
        unset($t);
        if ($changed) { $keep = $d['updatedAt']; $d = bz_normalize_content($d); $d['updatedAt'] = $keep; bz_write_json(bz_paths()['content'], $d); }
    });
}

/* ================================================================ tafsir & translation */

function bz_quran_editions(): array {
    return ['ar.muyassar' => 'التفسير الميسّر', 'ar.jalalayn' => 'تفسير الجلالين', 'en.sahih' => 'Saheeh International', 'ur.jalandhry' => 'فتح محمد جالندھری', 'hi.hindi' => 'सुहेल फ़ारूक़ ख़ान', 'bn.bengali' => 'মুহিউদ্দীন খান', 'id.indonesian' => 'Kementerian Agama RI', 'tr.diyanet' => 'Diyanet İşleri', 'fr.hamidullah' => 'Muhammad Hamidullah', 'ms.basmeih' => 'Abdullah Muhammad Basmeih', 'fa.khorramdel' => 'مصطفی خرمدل', 'ru.kuliev' => 'Эльмир Кулиев', 'quran-uthmani' => 'النص العثماني', 'quran-simple' => 'النص الإملائي'];
}

/** Fetch & cache an alquran.cloud resource (surah or page) for an edition. */
function bz_quran_fetch(string $kind, int $n, string $edition): ?array {
    $file = bz_paths()['quran'] . '/' . $kind . '-' . $n . '-' . $edition . '.json';
    $cached = bz_read_json($file);
    if ($cached) return $cached;
    $res = wp_remote_get('https://api.alquran.cloud/v1/' . $kind . '/' . $n . '/' . $edition, ['timeout' => 12]);
    $j = is_wp_error($res) ? null : json_decode(wp_remote_retrieve_body($res), true);
    if (!is_array($j) || ($j['code'] ?? 0) !== 200 || empty($j['data']['ayahs'])) return null;
    $out = ['ayahs' => array_map(fn($a) => ['surah' => (int)($a['surah']['number'] ?? $n), 'surahName' => (string)($a['surah']['name'] ?? ''), 'ayah' => (int)$a['numberInSurah'], 'text' => (string)$a['text']], $j['data']['ayahs'])];
    bz_write_json($file, $out, false);
    return $out;
}

function bz_api_quran_edition(): void {
    $kind = bz_in('kind', 'surah') === 'page' ? 'page' : 'surah';
    $n = (int)bz_in('n', 0);
    $edition = (string)bz_in('edition', 'ar.muyassar');
    if (!array_key_exists($edition, bz_quran_editions())) bz_err('bad_edition', 422);
    if ($n < 1 || $n > ($kind === 'page' ? 604 : 114)) bz_err('bad_request', 422);
    $d = bz_quran_fetch($kind, $n, $edition);
    if (!$d) bz_err('quran_api_unavailable', 503);
    bz_out(['ok' => true, 'data' => $d]);
}

/* ================================================================ weekly email report */

function bz_report_cfg(): array {
    $c = bz_admin_cfg();
    return [
        'enabled' => !empty($c['report_enabled']),
        'emails' => (string)($c['report_emails'] ?? get_option('admin_email')),
        'day' => (int)($c['report_day'] ?? 5),
        'hour' => (int)($c['report_hour'] ?? 9),
        'last' => (string)($c['report_last'] ?? ''),
    ];
}

function bz_report_html(): array {
    $s = bz_stats(); $d = bz_content(); $site = $d['site'];
    $sum = function ($from, $to) use ($s) {
        $v = 0; $vis = 0; $p = 0;
        for ($i = $from; $i < $to; $i++) {
            $day = wp_date('Y-m-d', strtotime('-' . $i . ' days'));
            $v += (int)($s['dailyViews'][$day] ?? 0); $vis += count($s['dailyVisitors'][$day] ?? []);
            $p += array_sum(array_map('intval', $s['recitationPlaysDaily'][$day] ?? []));
        }
        return [$v, $vis, $p];
    };
    [$v, $vis, $p] = $sum(0, 7); [$v0, $vis0, $p0] = $sum(7, 14);
    $week = [];
    for ($i = 0; $i < 7; $i++) foreach (($s['recitationPlaysDaily'][wp_date('Y-m-d', strtotime('-' . $i . ' days'))] ?? []) as $id => $n) $week[$id] = ($week[$id] ?? 0) + (int)$n;
    arsort($week);
    $byId = []; foreach ($d['recitations'] as $t) $byId[$t['id']] = $t;
    $new = array_filter($d['recitations'], fn($t) => $t['deletedAt'] === '' && strtotime($t['createdAt'] ?: '') > strtotime('-7 days'));
    $delta = function ($a, $b) { if (!$b) return ''; $pc = round(100 * ($a - $b) / $b); return ' <span style="color:' . ($pc >= 0 ? '#2f8a5f' : '#b9492f') . ';font-size:13px">(' . ($pc >= 0 ? '+' : '') . $pc . '%)</span>'; };
    $cell = fn($label, $val, $prev) => '<td style="padding:14px;background:#f6f1e6;border-radius:12px;text-align:center"><div style="color:#6e5d43;font-size:13px">' . $label . '</div><div style="font-size:26px;font-weight:700;color:#1c2b27">' . number_format($val) . $delta($val, $prev) . '</div></td>';
    $rows = '';
    foreach (array_slice($week, 0, 5, true) as $id => $n) if (isset($byId[$id])) $rows .= '<tr><td style="padding:8px 0;border-bottom:1px solid #eee">' . esc_html($byId[$id]['title']) . '</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:left;font-weight:700">' . (int)$n . '</td></tr>';
    $newList = ''; foreach (array_slice($new, 0, 8) as $t) $newList .= '<li style="margin:4px 0">' . esc_html($t['title']) . '</li>';
    $subject = 'التقرير الأسبوعي — ' . $site['title'];
    $html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#efe9dc;padding:24px"><div style="max-width:600px;margin:auto;background:#fff;border-radius:16px;padding:26px;border:1px solid #e3d8bf">'
        . '<h1 style="margin:0 0 4px;font-size:22px;color:#1c2b27">' . esc_html($site['title']) . '</h1><p style="margin:0 0 18px;color:#8a6a2e">التقرير الأسبوعي — آخر 7 أيام</p>'
        . '<table width="100%" cellspacing="8" style="border-collapse:separate"><tr>' . $cell('الزوار', $vis, $vis0) . $cell('المشاهدات', $v, $v0) . $cell('مرات الاستماع', $p, $p0) . '</tr></table>'
        . '<h2 style="font-size:16px;margin:22px 0 6px;color:#1c2b27">الأكثر استماعًا هذا الأسبوع</h2><table width="100%" style="border-collapse:collapse;font-size:14px">' . ($rows ?: '<tr><td style="color:#888">لا يوجد استماع مسجّل هذا الأسبوع.</td></tr>') . '</table>'
        . '<h2 style="font-size:16px;margin:22px 0 6px;color:#1c2b27">تلاوات أُضيفت هذا الأسبوع (' . count($new) . ')</h2>' . ($newList ? '<ul style="margin:0;padding-right:18px;font-size:14px">' . $newList . '</ul>' : '<p style="color:#888;font-size:14px;margin:0">لم تُضف تلاوات جديدة.</p>')
        . '<p style="margin:26px 0 0"><a href="' . esc_url(bz_dashboard_url()) . '" style="background:#8a6a2e;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:14px">فتح لوحة التحكم</a></p>'
        . '</div></div>';
    return [$subject, $html];
}

function bz_report_send(?string $to = null): bool {
    $cfg = bz_report_cfg();
    $emails = array_filter(array_map('trim', explode(',', $to ?? $cfg['emails'])), 'is_email');
    if (!$emails) return false;
    [$subject, $html] = bz_report_html();
    $ok = wp_mail($emails, $subject, $html, ['Content-Type: text/html; charset=UTF-8']);
    if ($to === null) bz_admin_cfg_update(function ($c) { $c['report_last'] = gmdate(DATE_ATOM); return $c; });
    return (bool)$ok;
}

function bz_maybe_send_report(): void {
    $cfg = bz_report_cfg();
    if (!$cfg['enabled']) return;
    if ($cfg['last'] && time() - strtotime($cfg['last']) < 6 * DAY_IN_SECONDS) return;
    if ((int)wp_date('w') !== $cfg['day'] || (int)wp_date('G') < $cfg['hour']) return;
    bz_report_send();
}

function bz_api_report_settings(): void {
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'POST') {
        $emails = implode(', ', array_filter(array_map('trim', explode(',', (string)bz_in('emails', ''))), 'is_email'));
        $en = bz_in('enabled', '') === '1'; $day = max(0, min(6, (int)bz_in('day', 5))); $hour = max(0, min(23, (int)bz_in('hour', 9)));
        bz_admin_cfg_update(function ($c) use ($emails, $en, $day, $hour) { $c['report_enabled'] = $en; $c['report_emails'] = $emails; $c['report_day'] = $day; $c['report_hour'] = $hour; return $c; });
    }
    bz_out(['ok' => true] + bz_report_cfg());
}

function bz_api_report_send(): void {
    $to = trim((string)bz_in('to', ''));
    if (!bz_report_send($to !== '' ? $to : (string)bz_report_cfg()['emails'])) bz_err('mail_failed', 502);
    bz_out(['ok' => true]);
}

/* ================================================================ hooks */

add_action('bz_hourly', 'bz_auto_push_new', 20);
add_action('bz_hourly', 'bz_maybe_send_report', 30);
