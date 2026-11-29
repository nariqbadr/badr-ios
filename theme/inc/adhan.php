<?php
/**
 * Adhan push notifications: reach the phone at prayer time even when the site is closed
 * (iPhone: the site added to the home screen, iOS 16.4+; Android and computers: any browser that allows notifications).
 *
 *  - The visitor turns it on in «مواقيت الصلاة»: the page tags their OneSignal subscription with a place key
 *    («az» = a 0.25° grid square + calculation method) and one tag per prayer (a_Fajr … a_Isha = 1/0),
 *    and registers the place here (adhan_reg) so the server knows which places to watch.
 *  - A real cron job (Hostinger → Cron Jobs, every minute) opens  /?bz_tick=<key>  → bz_adhan_tick():
 *    for each place, today's times (api.aladhan.com, the same source the page shows, cached for the day);
 *    when a prayer time arrives, one notification goes to the subscriptions with that place and that prayer turned on.
 */
if (!defined('ABSPATH')) exit;

const BZ_ADHAN_PRAYERS = ['Fajr' => 'الفجر', 'Dhuhr' => 'الظهر', 'Asr' => 'العصر', 'Maghrib' => 'المغرب', 'Isha' => 'العشاء'];
/** Said with the iqama notification (متفق عليه). */
const BZ_IQAMA_HADITH = 'قال رسول الله صلى الله عليه وسلم: «إذا أُقيمَت الصلاةُ فلا تأتوها تَسْعَوْن، وأْتوها تمشون، وعليكم السَّكينة، فما أدركتم فصلُّوا، وما فاتكم فأتِمُّوا»';
const BZ_ADHAN_METHODS = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

/** The cron key, created on first use. */
function bz_adhan_key(): string {
    $c = bz_admin_cfg();
    if (!empty($c['adhan_cron_key'])) return (string)$c['adhan_cron_key'];
    $c = bz_admin_cfg_update(function ($c) { if (empty($c['adhan_cron_key'])) $c['adhan_cron_key'] = bin2hex(random_bytes(16)); return $c; });
    return (string)$c['adhan_cron_key'];
}
function bz_adhan_cron_url(): string { return add_query_arg('bz_tick', bz_adhan_key(), home_url('/')); }

/** Same place within ~5 km and the same method → the same times (seconds apart). The place keeps the coordinates
   of the first phone registered there, so for that phone the server's times are exactly the page's. */
function bz_adhan_place_key(float $lat, float $lon, int $m): string {
    return sprintf('r%s_%s_%d', str_replace(['-', '.'], ['m', 'd'], sprintf('%.2f', round($lat * 20) / 20)), str_replace(['-', '.'], ['m', 'd'], sprintf('%.2f', round($lon * 20) / 20)), $m);
}
function bz_adhan_places(): array { $p = get_option('bz_adhan_places', []); return is_array($p) ? $p : []; }
/** Each phone that turned the adhan on, by its OneSignal subscription id: [sid => [k => place key, p => 'Fajr,Dhuhr,…', seen]].
   The adhan goes to these ids directly (like «إرسال إشعار تجريبي», which reaches the phone for sure),
   instead of depending only on tags the page sets on the subscription. */
function bz_adhan_subs(): array { $p = get_option('bz_adhan_subs', []); return is_array($p) ? $p : []; }
const BZ_SID_RE = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/';
/** Claims a send exactly once, even when two cron runs overlap: INSERT IGNORE on the options table's unique name is atomic
   (a transient read-then-write is not, and two runs a second apart could both send the same adhan). */
function bz_once(string $k, int $ttl): bool {
    global $wpdb;
    $n = $wpdb->query($wpdb->prepare("INSERT IGNORE INTO {$wpdb->options} (option_name, option_value, autoload) VALUES (%s, %s, 'no')", 'bz_once_' . md5($k), (string)(time() + $ttl)));
    return $n === 1;
}
/** Removes expired claims (called from the tick, at most once an hour). */
function bz_once_gc(): void {
    global $wpdb;
    if (get_transient('bz_once_gc')) return; set_transient('bz_once_gc', 1, HOUR_IN_SECONDS);
    $wpdb->query($wpdb->prepare("DELETE FROM {$wpdb->options} WHERE option_name LIKE %s AND CAST(option_value AS UNSIGNED) < %d", $wpdb->esc_like('bz_once_') . '%', time()));
}
/** A stable UUID for a send, so OneSignal itself drops a repeated request (idempotency_key). */
function bz_push_uuid(string $k): string { $h = md5('bzpush|' . $k); return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-4' . substr($h, 13, 3) . '-a' . substr($h, 17, 3) . '-' . substr($h, 20, 12); }

/** The last sends, for the dashboard (newest first). */
function bz_adhan_log(array $e): void {
    $l = get_option('bz_adhan_log', []); if (!is_array($l)) $l = [];
    array_unshift($l, $e + ['t' => time()]); update_option('bz_adhan_log', array_slice($l, 0, 30), false);
}

/** POST lat, lon, method, label (+ sid, prayers) → { key }: the tag the page puts on its subscription.
   POST sid + off=1: this phone turned the adhan off. */
function bz_api_adhan_reg(): void {
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') bz_err('method', 405);
    $ip = bz_client_ip(); $rk = 'bzad_' . md5($ip);
    $n = (int)get_transient($rk); if ($n >= 120) bz_err('too_many', 429); set_transient($rk, $n + 1, HOUR_IN_SECONDS);
    $sid = strtolower(trim((string)bz_in('sid', ''))); if (!preg_match(BZ_SID_RE, $sid)) $sid = '';
    if ((string)bz_in('off', '') === '1') {
        if ($sid !== '') { $subs = bz_adhan_subs(); if (isset($subs[$sid])) { unset($subs[$sid]); update_option('bz_adhan_subs', $subs, false); } }
        bz_out(['ok' => true]);
    }
    $lat = (float)bz_in('lat', 999); $lon = (float)bz_in('lon', 999); $m = (int)bz_in('method', 3);
    if ($lat < -66 || $lat > 66 || $lon < -180 || $lon > 180) bz_err('bad_place', 422);   // polar days have no normal prayer times
    if (!in_array($m, BZ_ADHAN_METHODS, true)) $m = 3;
    $key = bz_adhan_place_key($lat, $lon, $m);
    $label = bz_str(bz_in('label', ''), 60);
    $places = bz_adhan_places();
    $old = $places[$key] ?? null;
    if (!$old || time() - (int)($old['seen'] ?? 0) > DAY_IN_SECONDS || ($label !== '' && ($old['label'] ?? '') === '')) {
        if (!$old && count($places) >= 8000) bz_err('too_many_places', 503);
        $places[$key] = ['lat' => $old['lat'] ?? round($lat, 4), 'lon' => $old['lon'] ?? round($lon, 4), 'm' => $m, 'label' => $label ?: ($old['label'] ?? ''), 'tz' => $old['tz'] ?? '', 'seen' => time()];
        update_option('bz_adhan_places', $places, false);
    }
    if ($sid !== '') {
        $pr = implode(',', array_values(array_intersect(array_keys(BZ_ADHAN_PRAYERS), explode(',', (string)bz_in('prayers', '')))));
        // iqama: «Fajr:20,Dhuhr:15,…» (minutes after the adhan); wird: reminder time «HH:MM» (place's local time), its text and page
        $iq = [];
        foreach (explode(',', (string)bz_in('iq', '')) as $x) { [$k2, $m2] = array_pad(explode(':', $x, 2), 2, ''); if (isset(BZ_ADHAN_PRAYERS[$k2]) && ctype_digit($m2) && (int)$m2 >= 1 && (int)$m2 <= 90) $iq[] = $k2 . ':' . (int)$m2; }
        $iq = implode(',', $iq);
        $wt = (string)bz_in('w', ''); if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $wt)) $wt = '';
        $wx = $wt !== '' ? str_replace('|', '-', bz_str(bz_in('wt', ''), 90)) : ''; $wp = $wt !== '' ? max(1, min(604, (int)bz_in('wp', 1))) : 0;
        $wd = (string)bz_in('wd', ''); if (!preg_match('/^\d{4}-\d\d-\d\d$/', $wd)) $wd = '';
        $wz = (string)bz_in('wz', ''); if ($wz !== '' && !in_array($wz, timezone_identifiers_list(), true)) $wz = '';
        $subs = bz_adhan_subs(); $o = $subs[$sid] ?? null;
        // the same phone can end up with more than one subscription id (the site re-added to the home screen, notifications
        // allowed again…): keep only the newest one per phone, or the phone gets every adhan two, three or four times
        $dev = preg_replace('/[^a-z0-9]/', '', strtolower((string)bz_in('dev', ''))); $dev = strlen($dev) >= 16 ? substr($dev, 0, 40) : '';
        $ep = preg_replace('/[^a-f0-9]/', '', strtolower((string)bz_in('ep', ''))); $ep = strlen($ep) === 32 ? $ep : '';
        $prev = strtolower(trim((string)bz_in('prev', ''))); if (!preg_match(BZ_SID_RE, $prev) || $prev === $sid) $prev = '';
        // every id this phone had before (the page remembers them): none of them may get a notification any more
        $olds = array_slice(array_filter(array_map(fn($x) => strtolower(trim($x)), explode(',', (string)bz_in('old', ''))), fn($x) => $x !== $sid && preg_match(BZ_SID_RE, $x)), 0, 20);
        $gone = false;
        foreach ($subs as $s2 => $o2) {
            if ($s2 === $sid) continue;
            if ($s2 === $prev || in_array((string)$s2, $olds, true) || ($dev !== '' && ($o2['dev'] ?? '') === $dev) || ($ep !== '' && ($o2['ep'] ?? '') === $ep)) { unset($subs[$s2]); $gone = true; }
        }
        $new = ['k' => $key, 'p' => $pr, 'iq' => $iq, 'w' => $wt, 'wt' => $wx, 'wp' => $wp, 'wd' => $wd, 'wz' => $wz, 'dev' => $dev, 'ep' => $ep];
        if ($gone || !$o || array_diff_assoc($new, array_intersect_key($o, $new)) || count(array_intersect_key($o, $new)) < count($new) || time() - (int)($o['seen'] ?? 0) > DAY_IN_SECONDS) {
            if (!$o && count($subs) >= 50000) bz_err('too_many_subs', 503);
            $subs[$sid] = $new + ['seen' => time()];
            update_option('bz_adhan_subs', $subs, false);
        }
    }
    bz_out(['ok' => true, 'key' => $key, 'cron' => (int)get_option('bz_adhan_last_tick', 0) > time() - 15 * MINUTE_IN_SECONDS]);
}

/** Today's times for a place, in its own time zone: [ 'tz' => …, 'at' => [Fajr => unix, …] ] (cached per local day). */
function bz_adhan_times(string $key, array $p): ?array {
    $tz = $p['tz'] ?: 'UTC';
    try { $zone = new DateTimeZone($tz); } catch (Exception $e) { $zone = new DateTimeZone('UTC'); $tz = 'UTC'; }
    $day = (new DateTime('now', $zone))->format('d-m-Y');
    $ck = 'bzat_' . md5($key . '|' . $day);
    $c = get_transient($ck);
    if (is_array($c)) return $c;
    $u = 'https://api.aladhan.com/v1/timings/' . $day . '?latitude=' . rawurlencode((string)$p['lat']) . '&longitude=' . rawurlencode((string)$p['lon']) . '&method=' . (int)$p['m'];
    $res = wp_remote_get($u, ['timeout' => 8]);
    $j = is_wp_error($res) ? null : json_decode(wp_remote_retrieve_body($res), true);
    if (empty($j['data']['timings'])) return null;
    $rtz = (string)($j['data']['meta']['timezone'] ?? $tz);
    if ($rtz !== $tz) {   // the first look-up learns the place's time zone: ask again for the right local day
        $places = bz_adhan_places(); if (isset($places[$key])) { $places[$key]['tz'] = $rtz; update_option('bz_adhan_places', $places, false); }
        $p['tz'] = $rtz; return bz_adhan_times($key, $p);
    }
    $at = [];
    foreach (BZ_ADHAN_PRAYERS as $k => $_) {
        $hm = substr((string)($j['data']['timings'][$k] ?? ''), 0, 5);
        if (!preg_match('/^\d\d:\d\d$/', $hm)) continue;
        $d = DateTime::createFromFormat('d-m-Y H:i', $day . ' ' . $hm, $zone);
        if ($d) $at[$k] = $d->getTimestamp();
    }
    $out = ['tz' => $tz, 'at' => $at];
    set_transient($ck, $out, 30 * HOUR_IN_SECONDS);
    return $out;
}

/** The adhan for this place and prayer: to the phones registered with their subscription id, and (for phones that
   registered before that, tagged only) to the tagged subscriptions without the «r» tag the newer pages add. */
/** The prayer's name; on a Friday (in the place's own time zone) the noon prayer is «الجمعة». */
function bz_adhan_name(string $prayer, int $at, string $tz): string {
    if ($prayer === 'Dhuhr') { try { if ((new DateTime('@' . $at))->setTimezone(new DateTimeZone($tz ?: 'UTC'))->format('N') === '5') return 'الجمعة'; } catch (Exception $e) {} }
    return BZ_ADHAN_PRAYERS[$prayer];
}
function bz_adhan_push(string $key, string $prayer, array $p, array $sids = [], int $at = 0, string $tz = ''): array {
    $name = bz_adhan_name($prayer, $at ?: time(), $tz ?: (string)($p['tz'] ?? ''));
    $title = 'حان الآن موعد صلاة ' . $name;
    $body = (!empty($p['label']) ? $p['label'] . ' — ' : '') . ($prayer === 'Fajr' ? 'الصلاة خير من النوم' : 'الله أكبر، الله أكبر');
    $ok = false; $n = 0; $err = [];
    // by subscription id only: the old extra send by tags could reach the same phone a second time
    foreach (array_chunk(array_values(array_unique($sids)), 2000) as $i => $part) {
        $r = bz_adhan_send(['include_subscription_ids' => $part, 'idempotency_key' => bz_push_uuid("adhan|$key|$prayer|$at|$i")], $title, $body, $prayer, '', $at);
        $ok = $ok || $r['ok']; $n += ($r['recipients'] ?? null) !== null ? (int)$r['recipients'] : ($r['ok'] ? count($part) : 0); if (!$r['ok']) $err[] = $r['error'] ?? $r['errors'];
    }
    $out = ['ok' => $ok, 'recipients' => $n, 'ids' => count($sids)];
    bz_adhan_log(['place' => (string)($p['label'] ?? '') ?: $key, 'prayer' => $prayer, 'name' => $name, 'what' => 'adhan', 'ids' => count($sids), 'recipients' => $n, 'ok' => $ok, 'due' => $at,
        'err' => $err ? mb_substr(is_string($err[0]) ? $err[0] : wp_json_encode($err[0]), 0, 160) : '']);
    return $out;
}
/** Send an adhan-style notification to $target (filters / include_subscription_ids). */
function bz_adhan_send(array $target, string $title, string $body, string $prayer, string $url = '', int $at = 0, string $topic = 'adhan'): array {
    $c = bz_admin_cfg();
    if ($c['onesignal_app_id'] === '' || $c['onesignal_api_key'] === '') return ['ok' => false, 'error' => 'push_not_configured'];
    // sent a little before the time: OneSignal delivers it at the exact second
    if ($at > time() + 2) $target['send_after'] = gmdate('Y-m-d H:i:s', $at) . ' GMT+0000';
    $payload = $target + ['app_id' => $c['onesignal_app_id'], 'target_channel' => 'push',
        'headings' => ['en' => $title, 'ar' => $title], 'contents' => ['en' => $body, 'ar' => $body],
        'web_url' => $url !== '' ? $url : add_query_arg('adhan', $prayer, home_url('/')),
        'chrome_web_icon' => get_theme_file_uri('assets/img/icon-192.png'),
        'ttl' => 20 * MINUTE_IN_SECONDS,          // a phone that was off for a while does not ring an old adhan
        'web_push_topic' => $topic, 'priority' => 10];   // its own topic per kind: a waiting wird reminder never replaces an adhan (or the other way round)
    $res = wp_remote_post('https://api.onesignal.com/notifications', ['timeout' => 12,
        'headers' => ['Content-Type' => 'application/json; charset=utf-8', 'Authorization' => 'Key ' . $c['onesignal_api_key']],
        'body' => wp_json_encode($payload)]);
    if (is_wp_error($res)) return ['ok' => false, 'error' => $res->get_error_message()];
    $j = json_decode(wp_remote_retrieve_body($res), true);
    return ['ok' => (int)wp_remote_retrieve_response_code($res) < 300, 'recipients' => $j['recipients'] ?? null, 'errors' => $j['errors'] ?? null];
}

/** The every-minute job. Returns a short report (shown to the cron log). */
function bz_adhan_tick(): string {
    update_option('bz_adhan_last_tick', time(), false);
    if (get_transient('bz_adhan_lock')) return 'busy';
    $lock = wp_generate_password(12, false); set_transient('bz_adhan_lock', $lock, 170);
    $now = time(); $sent = 0; $fetched = 0; $places = bz_adhan_places(); $changed = false; $byPlace = null;
    foreach ($places as $key => $p) {
        if ($now - (int)($p['seen'] ?? 0) > 60 * DAY_IN_SECONDS) { unset($places[$key]); $changed = true; continue; }   // nobody from there for two months
        $had = get_transient('bzat_' . md5($key . '|' . (new DateTime('now', new DateTimeZone($p['tz'] ?: 'UTC')))->format('d-m-Y')));
        if (!is_array($had) && ++$fetched > 12) continue;   // spread the first look-ups of many new places over a few minutes
        $t = bz_adhan_times($key, $p); if (!$t) continue;
        // iqama: phones at this place that asked for it, grouped by minutes after the adhan
        $iqAt = [];   // today's prayers, and yesterday's for an iqama that falls after midnight
        foreach ($t['at'] as $prayer => $at) { $iqAt[] = [$prayer, $at]; $iqAt[] = [$prayer, $at - DAY_IN_SECONDS]; }
        foreach ($iqAt as [$prayer, $at]) {
            if ($now < $at - 120 || $now - $at > 95 * MINUTE_IN_SECONDS) continue;   // the longest iqama gap is 90 min
            if ($prayer === 'Dhuhr' && bz_adhan_name($prayer, $at, $t['tz']) === 'الجمعة') continue;   // jumuah: the khutbah sets the time
            if ($byPlace === null) $byPlace = bz_adhan_index($now);
            $groups = [];
            foreach ($byPlace[$key] ?? [] as $sid => $o) {
                foreach (explode(',', (string)($o['iq'] ?? '')) as $x) { [$k2, $m2] = array_pad(explode(':', $x, 2), 2, '0'); if ($k2 === $prayer) $groups[(int)$m2][] = (string)$sid; }
            }
            foreach ($groups as $mins => $ids) {
                $due = $at + $mins * MINUTE_IN_SECONDS;
                if ($due - $now > 100 || $now - $due > 4 * MINUTE_IN_SECONDS) continue;
                if (!bz_once('iq|' . $key . '|' . $prayer . '|' . $mins . '|' . $at, 6 * HOUR_IN_SECONDS)) continue;
                $title = 'حان وقت إقامة صلاة ' . bz_adhan_name($prayer, $at, $t['tz']);
                $n = 0; $ok = false; $err = '';
                foreach (array_chunk(array_values(array_unique($ids)), 2000) as $i => $part) { $r = bz_adhan_send(['include_subscription_ids' => $part, 'idempotency_key' => bz_push_uuid("iq|$key|$prayer|$mins|$at|$i")], $title, BZ_IQAMA_HADITH, $prayer, add_query_arg('iqama', $prayer, home_url('/')), $due); $ok = $ok || $r['ok']; $n += ($r['recipients'] ?? null) !== null ? (int)$r['recipients'] : ($r['ok'] ? count($part) : 0); if (!$r['ok']) $err = (string)($r['error'] ?? ''); }
                bz_adhan_log(['place' => (string)($p['label'] ?? '') ?: $key, 'prayer' => $prayer, 'name' => bz_adhan_name($prayer, $at, $t['tz']), 'what' => 'iqama', 'due' => $due, 'ids' => count($ids), 'recipients' => $n, 'ok' => $ok, 'err' => mb_substr($err, 0, 160)]);
                if ($ok) $sent++;
            }
        }
        foreach ($t['at'] as $prayer => $at) {
            if ($at - $now > 100 || $now - $at > 4 * MINUTE_IN_SECONDS) continue;   // queued up to 100 s early for the exact second (or a few minutes late, if a run was missed)
            if (!bz_once('adhan|' . $key . '|' . $prayer . '|' . $at, 6 * HOUR_IN_SECONDS)) continue;
            if ($byPlace === null) $byPlace = bz_adhan_index($now);
            $sids = [];
            foreach ($byPlace[$key] ?? [] as $sid => $o) if (in_array($prayer, explode(',', (string)($o['p'] ?? '')), true)) $sids[] = (string)$sid;
            $r = bz_adhan_push($key, $prayer, $p, $sids, $at, $t['tz']);
            if ($r['ok']) $sent++;
        }
    }
    if ($changed) {   // drop the places nobody opened for two months — on the current list (other requests may have changed it meanwhile)
        $fresh = bz_adhan_places(); foreach (array_keys($fresh) as $k) if (!isset($places[$k]) && $now - (int)($fresh[$k]['seen'] ?? 0) > 60 * DAY_IN_SECONDS) unset($fresh[$k]);
        update_option('bz_adhan_places', $fresh, false);
    }
    $sent += bz_wird_tick($now, $places);
    bz_once_gc();
    if (get_transient('bz_adhan_lock') === $lock) delete_transient('bz_adhan_lock');
    return 'OK places=' . count($places) . ' sent=' . $sent;
}

/** The registered phones, by place: [place key => [sid => record]] (phones unseen for two months are dropped).
   One subscription per phone: when two records carry the same phone mark (dev) or the same push address (ep),
   only the one registered last gets the notification — an older id of the same phone would ring it a second time. */
function bz_adhan_index(int $now): array {
    $byPlace = []; $subs = bz_adhan_subs(); $drop = false; $taken = [];
    uasort($subs, fn($a, $b) => (int)($b['seen'] ?? 0) <=> (int)($a['seen'] ?? 0));
    foreach ($subs as $sid => $o) {
        if ($now - (int)($o['seen'] ?? 0) > 60 * DAY_IN_SECONDS) { unset($subs[$sid]); $drop = true; continue; }
        $marks = array_filter(['d:' . ($o['dev'] ?? ''), 'e:' . ($o['ep'] ?? '')], fn($m) => strlen($m) > 2);
        if (array_intersect($marks, array_keys($taken))) continue;   // an older id of a phone already on the list
        foreach ($marks as $m) $taken[$m] = 1;
        $byPlace[(string)($o['k'] ?? '')][$sid] = $o;
    }
    if ($drop) {   // on the current list, so a phone registered meanwhile is kept
        $fresh = bz_adhan_subs(); foreach (array_keys($fresh) as $sid) if ($now - (int)($fresh[$sid]['seen'] ?? 0) > 60 * DAY_IN_SECONDS) unset($fresh[$sid]);
        update_option('bz_adhan_subs', $fresh, false);
    }
    return $byPlace;
}
/** The daily wird reminders: each phone at its chosen time in its place's time zone (once a day). */
function bz_wird_tick(int $now, array $places): int {
    $groups = []; $one = [];   // one subscription per phone, like the adhan
    foreach (bz_adhan_index($now) as $l) foreach ($l as $sid => $_) $one[(string)$sid] = 1;
    foreach (bz_adhan_subs() as $sid => $o) {
        if (empty($o['w']) || !isset($places[$o['k'] ?? '']) || !isset($one[(string)$sid])) continue;
        try { $d = (new DateTime('@' . $now))->setTimezone(new DateTimeZone(($o['wz'] ?? '') ?: ($places[$o['k']]['tz'] ?: 'UTC'))); } catch (Exception $e) { continue; }
        if (($o['wd'] ?? '') === $d->format('Y-m-d')) continue;   // today's portion is already done
        [$h, $m] = array_map('intval', explode(':', (string)$o['w']));
        $due = (clone $d)->setTime($h, $m, 0)->getTimestamp();
        if ($due - $now > 100 || $now - $due > 4 * MINUTE_IN_SECONDS) continue;
        // once a day per time: moving the time later the same day still reminds
        if (!bz_once('wird|' . $sid . '|' . $d->format('Y-m-d') . '|' . $o['w'], 20 * HOUR_IN_SECONDS)) continue;
        $groups[(string)($o['wt'] ?? '') . '|' . (int)($o['wp'] ?? 1) . '|' . $due][] = (string)$sid;
    }
    $sent = 0;
    foreach ($groups as $g => $ids) {
        [$text, $page, $due] = explode('|', $g, 3);
        foreach (array_chunk(array_values(array_unique($ids)), 2000) as $i => $part) {
            $r = bz_adhan_send(['include_subscription_ids' => $part, 'idempotency_key' => bz_push_uuid("wird|$g|$i")], 'وردك من القرآن', $text !== '' ? 'وردك اليوم: ' . $text : 'حان وقت وردك اليومي من القرآن الكريم', '', add_query_arg('wird', (int)$page, home_url('/')), (int)$due, 'wird');
            bz_adhan_log(['place' => '', 'prayer' => '', 'what' => 'wird', 'due' => (int)$due, 'ids' => count($part), 'recipients' => ($r['recipients'] ?? null) !== null ? (int)$r['recipients'] : ($r['ok'] ? count($part) : 0), 'ok' => $r['ok'], 'err' => $r['ok'] ? '' : mb_substr((string)($r['error'] ?? ''), 0, 160)]);
            if ($r['ok']) $sent++;
        }
    }
    return $sent;
}

/** «إرسال إشعار تجريبي» from the prayer sheet: one test notification to this phone only (its OneSignal subscription id). */
function bz_api_adhan_test(): void {
    if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET')) !== 'POST') bz_err('method', 405);
    $sid = strtolower(trim((string)bz_in('sid', '')));
    if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/', $sid)) bz_err('bad_subscription', 422);
    // «تجربة إشعار الإقامة»: the iqama notification itself, at once (it opens the iqama screen, with the chosen iqama voice)
    if (bz_in('kind', '') === 'iqama') {
        $r = bz_adhan_send(['include_subscription_ids' => [$sid]], 'تجربة: حان وقت إقامة الصلاة', BZ_IQAMA_HADITH, 'Dhuhr', add_query_arg('iqama', 'Dhuhr', home_url('/')));
        if (!$r['ok']) bz_err($r['error'] ?? 'push_failed', 502);
        bz_out(['ok' => true]);
    }
    // no limit: it only ever reaches the phone that asked. Sent 10 seconds later, so there is time to close the site and lock the phone
    $r = bz_adhan_send(['include_subscription_ids' => [$sid], 'send_after' => gmdate('Y-m-d H:i:s', time() + 10) . ' GMT+0000'], 'تجربة إشعار الأذان', 'هكذا يصلك إشعار الأذان في وقت كل صلاة. اضغط لتسمع الأذان.', 'Dhuhr');
    if (!$r['ok']) bz_err($r['error'] ?? 'push_failed', 502);
    bz_out(['ok' => true]);
}
/** The dashboard's test: one notification to everyone who turned adhan notifications on. */
function bz_api_adhan_test_all(): void {
    $r = bz_adhan_send(['filters' => [['field' => 'tag', 'key' => 'az', 'relation' => 'exists']]], 'تجربة إشعار الأذان', 'هذه رسالة تجريبية — سيصلك الأذان في وقت كل صلاة.', 'Dhuhr');
    if (!$r['ok']) bz_err($r['error'] ?? 'push_failed', $r['error'] === 'push_not_configured' ? 422 : 502, $r);
    bz_audit('push_sent', 'تجربة إشعار الأذان');
    bz_out(['ok' => true, 'recipients' => $r['recipients'] ?? null]);
}

/** For the dashboard: each registered place with how many phones are registered there (most first). */
function bz_adhan_cities(): array {
    $n = []; foreach (bz_adhan_subs() as $o) { $k = (string)($o['k'] ?? ''); $n[$k] = ($n[$k] ?? 0) + 1; }
    $out = [];
    foreach (bz_adhan_places() as $k => $p) $out[] = ['name' => (string)($p['label'] ?? '') ?: $k, 'phones' => $n[$k] ?? 0];
    usort($out, fn($a, $b) => $b['phones'] <=> $a['phones']);
    return array_slice($out, 0, 50);
}
/** For the dashboard: the cron line, whether it runs, how many places. */
function bz_api_adhan_status(): void {
    $last = (int)get_option('bz_adhan_last_tick', 0);
    bz_out(['ok' => true, 'cronUrl' => bz_adhan_cron_url(), 'lastTick' => $last ? gmdate(DATE_ATOM, $last) : '', 'running' => $last > time() - 10 * MINUTE_IN_SECONDS,
        'places' => count(bz_adhan_places()), 'phones' => count(bz_adhan_subs()), 'cities' => bz_adhan_cities(),
        'log' => array_map(fn($e) => $e + ['at' => gmdate(DATE_ATOM, (int)($e['t'] ?? 0))], array_slice((array)get_option('bz_adhan_log', []), 0, 12))]);
}
