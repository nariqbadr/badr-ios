<?php
/**
 * Imams of the Two Holy Mosques: the weekly schedule the staff enter from the dashboard,
 * plus the Madinah live stream. Both live in site.live (the «البث المباشر» permission edits them).
 *
 * site.live.imams = {
 *   people: [{id, name, full, title, mosque: mk|md, photo}],
 *   mk|md:  {from: Y-m-d, to: Y-m-d, slots: {fajr|dhuhr|asr|maghrib|isha|jumuah: {imam, backup}}},
 *   overrides: [{date, mosque, prayer, imam, backup}]
 * }
 */
if (!defined('ABSPATH')) exit;

const BZ_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah'];
const BZ_SUNNAH_CHANNEL = 'UCROKYPep-UuODNwyipe6JMw'; // قناة السنة النبوية — 24/7 from the Prophet's Mosque

/** English names of the known imams (the apps show them in every language but Arabic, Urdu and Persian). */
function bz_imams_en(): array {
    return [
        'shamsan' => ['Dr. Al-Waleed Al-Shamsan', 'Al-Waleed bin Khalid Al-Shamsan'],
        'khayyat' => ['Dr. Usama Khayyat', 'Usama bin Abdullah Khayyat'],
        'baleela' => ['Dr. Bandar Baleela', 'Bandar bin Abdulaziz Baleela'],
        'maher' => ['Prof. Maher Al-Muaiqly', 'Maher bin Hamad Al-Muaiqly'],
        'sudais' => ['Dr. Abdulrahman Al-Sudais', 'Abdulrahman bin Abdulaziz Al-Sudais'],
        'turki' => ['Badr Al-Turki', 'Badr bin Muhammad Al-Turki'],
        'dosari' => ['Prof. Yasser Al-Dosari', 'Yasser bin Rashid Al-Dosari'],
        'juhany' => ['Prof. Abdullah Al-Juhany', 'Abdullah bin Awad Al-Juhany'],
        'ghazzawi' => ['Prof. Faisal Ghazzawi', 'Faisal bin Jameel Ghazzawi'],
        'muhanna' => ['Dr. Khalid Al-Muhanna', 'Khalid bin Sulaiman Al-Muhanna'],
        'buayjan' => ['Dr. Abdullah Al-Buayjan', 'Abdullah bin Abdulrahman Al-Buayjan'],
        'hudhaifi' => ['Dr. Ahmad Al-Hudhaifi', 'Ahmad bin Ali Al-Hudhaifi'],
        'qasim' => ['Dr. Abdulmohsen Al-Qasim', 'Abdulmohsen bin Muhammad Al-Qasim'],
        'qarafi' => ['Dr. Abdullah Al-Qarafi', 'Abdullah bin Abdulmohsen Al-Qarafi'],
        'budair' => ['Dr. Salah Al-Budair', 'Salah bin Muhammad Al-Budair'],
        'alihudhaifi' => ['Dr. Ali Al-Hudhaifi', 'Ali bin Abdulrahman Al-Hudhaifi'],
        'alsheikh' => ['Dr. Hussain Al Al-Sheikh', 'Hussain bin Abdulaziz Al Al-Sheikh'],
        'maghamsi' => ['Salih Al-Maghamsi', 'Salih bin Awad Al-Maghamsi'],
        'barhaji' => ['Prof. Muhammad Barhaji', 'Muhammad bin Ahmad Barhaji'],
        'thubaiti' => ['Dr. Abdulbari Al-Thubaiti', 'Abdulbari bin Awadh Al-Thubaiti'],
    ];
}

function bz_default_imams(): array {
    $p = fn($id, $mosque, $name, $full, $title = 'فضيلة الشيخ الدكتور', $photo = true) => ['id' => $id, 'mosque' => $mosque, 'name' => $name, 'full' => $full, 'title' => $title, 'photo' => $photo ? '@imams/' . $id . '.jpg' : '', 'nameEn' => bz_imams_en()[$id][0] ?? '', 'fullEn' => bz_imams_en()[$id][1] ?? ''];
    $slot = fn($i, $b) => ['imam' => $i, 'backup' => $b];
    return [
        'people' => [
            $p('shamsan', 'mk', 'د. الوليد الشمسان', 'الوليد بن خالد الشمسان'),
            $p('khayyat', 'mk', 'د. أسامة خياط', 'أسامة بن عبدالله خياط'),
            $p('baleela', 'mk', 'د. بندر بليلة', 'بندر بن عبدالعزيز بليلة'),
            $p('maher', 'mk', 'أ.د. ماهر المعيقلي', 'ماهر بن حمد المعيقلي', 'فضيلة الشيخ الأستاذ الدكتور'),
            $p('sudais', 'mk', 'د. عبدالرحمن السديس', 'عبدالرحمن بن عبدالعزيز السديس', 'فضيلة الشيخ الدكتور', false),
            $p('turki', 'mk', 'بدر التركي', 'بدر بن محمد التركي', 'فضيلة الشيخ'),
            $p('dosari', 'mk', 'أ.د. ياسر الدوسري', 'ياسر بن راشد الدوسري', 'فضيلة الشيخ الأستاذ الدكتور'),
            $p('juhany', 'mk', 'أ.د. عبدالله الجهني', 'عبدالله بن عواد الجهني', 'فضيلة الشيخ الأستاذ الدكتور'),
            $p('ghazzawi', 'mk', 'أ.د. فيصل غزاوي', 'فيصل بن جميل غزاوي', 'فضيلة الشيخ الأستاذ الدكتور'),
            $p('muhanna', 'md', 'د. خالد المهنا', 'خالد بن سليمان المهنا'),
            $p('buayjan', 'md', 'د. عبدالله البعيجان', 'عبدالله بن عبدالرحمن البعيجان'),
            $p('hudhaifi', 'md', 'د. أحمد الحذيفي', 'أحمد بن علي الحذيفي'),
            $p('qasim', 'md', 'د. عبدالمحسن القاسم', 'عبدالمحسن بن محمد القاسم'),
            $p('qarafi', 'md', 'د. عبدالله القرافي', 'عبدالله بن عبدالمحسن القرافي'),
            $p('budair', 'md', 'د. صلاح البدير', 'صلاح بن محمد البدير'),
            $p('alihudhaifi', 'md', 'د. علي الحذيفي', 'علي بن عبدالرحمن الحذيفي'),
            $p('alsheikh', 'md', 'د. حسين آل الشيخ', 'حسين بن عبدالعزيز آل الشيخ'),
            $p('maghamsi', 'md', 'صالح المغامسي', 'صالح بن عواد المغامسي', 'فضيلة الشيخ'),
            $p('barhaji', 'md', 'أ.د. محمد برهجي', 'محمد بن أحمد برهجي', 'فضيلة الشيخ الأستاذ الدكتور'),
            $p('thubaiti', 'md', 'د. عبدالباري الثبيتي', 'عبدالباري بن عواض الثبيتي', 'فضيلة الشيخ الدكتور', false),
        ],
        // the week of 5–11 Jumada al-Akhirah 1448 (15–21 November 2026), from the official schedules
        'mk' => ['from' => '2026-11-15', 'to' => '2026-11-21', 'slots' => [
            'fajr' => $slot('shamsan', 'maher'), 'dhuhr' => $slot('khayyat', 'shamsan'), 'asr' => $slot('baleela', 'shamsan'),
            'maghrib' => $slot('maher', 'baleela'), 'isha' => $slot('baleela', 'maher'), 'jumuah' => $slot('', ''),
        ]],
        'md' => ['from' => '2026-11-15', 'to' => '2026-11-21', 'slots' => [
            'fajr' => $slot('muhanna', 'buayjan'), 'dhuhr' => $slot('buayjan', 'hudhaifi'), 'asr' => $slot('hudhaifi', 'muhanna'),
            'maghrib' => $slot('qasim', 'qarafi'), 'isha' => $slot('qarafi', 'qasim'), 'jumuah' => $slot('', ''),
        ]],
        'overrides' => [],
        'timing' => bz_default_timing(),
    ];
}

/** Minutes, per mosque: adhan → iqama, and how long the prayer lasts; plus the adhan itself, Friday's khutbah, and how long before the adhan the stream shows its countdown. */
function bz_default_timing(): array {
    $one = ['iqama' => ['fajr' => 25, 'dhuhr' => 20, 'asr' => 20, 'maghrib' => 10, 'isha' => 20], 'pray' => ['fajr' => 12, 'dhuhr' => 10, 'asr' => 10, 'maghrib' => 9, 'isha' => 10]];
    return ['mk' => $one, 'md' => $one, 'adhan' => 4, 'khutbah' => 30, 'before' => 30];
}

function bz_default_madinah(): array {
    return ['enabled' => true, 'title' => 'البث المباشر من المسجد النبوي', 'url' => 'https://www.youtube.com/channel/' . BZ_SUNNAH_CHANNEL . '/live'];
}

/** Clean what the dashboard sent: known keys only, ids that exist, valid dates. */
function bz_clean_imams($v, $old = null): array {
    $v = is_array($v) ? $v : [];
    $old = is_array($old) ? $old : [];
    $people = [];
    foreach ((array)($v['people'] ?? []) as $x) {
        if (!is_array($x)) continue;
        $id = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($x['id'] ?? '')));
        $name = bz_str($x['name'] ?? '', 80);
        if ($id === '' || $name === '' || isset($people[$id])) continue;
        $people[$id] = ['id' => $id, 'mosque' => ($x['mosque'] ?? '') === 'md' ? 'md' : 'mk', 'name' => $name, 'full' => bz_str($x['full'] ?? $name, 120),
            'title' => bz_str($x['title'] ?? 'فضيلة الشيخ', 60), 'photo' => bz_str($x['photo'] ?? '', 500),
            'nameEn' => bz_str($x['nameEn'] ?? '', 80), 'fullEn' => bz_str($x['fullEn'] ?? '', 120)];
    }
    $ok = fn($id) => is_string($id) && isset($people[$id]) ? $id : '';
    $date = fn($d) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$d) ? (string)$d : '';
    $out = ['people' => array_values($people), 'overrides' => []];
    foreach (['mk', 'md'] as $m) {
        $w = is_array($v[$m] ?? null) ? $v[$m] : [];
        $slots = [];
        foreach (BZ_PRAYERS as $pr) { $s = is_array($w['slots'][$pr] ?? null) ? $w['slots'][$pr] : []; $slots[$pr] = ['imam' => $ok($s['imam'] ?? ''), 'backup' => $ok($s['backup'] ?? '')]; }
        $out[$m] = ['from' => $date($w['from'] ?? ''), 'to' => $date($w['to'] ?? ''), 'slots' => $slots];
        // a week published ahead of time keeps the week it replaces as «prev», so today still has its imams until the new week starts
        $o = is_array($old[$m] ?? null) ? $old[$m] : [];
        $prev = null;
        if ($date($o['from'] ?? '') && $date($o['to'] ?? '') && $out[$m]['from'] && $o['from'] !== $out[$m]['from'] && $o['to'] < $out[$m]['from']) $prev = $o;
        elseif (($o['from'] ?? '') === $out[$m]['from'] && is_array($o['prev'] ?? null)) $prev = $o['prev'];
        if ($prev && $date($prev['from'] ?? '') && $date($prev['to'] ?? '') && $prev['to'] < $out[$m]['from']) {
            $ps = [];
            foreach (BZ_PRAYERS as $pr) { $s = is_array($prev['slots'][$pr] ?? null) ? $prev['slots'][$pr] : []; $ps[$pr] = ['imam' => $ok($s['imam'] ?? ''), 'backup' => $ok($s['backup'] ?? '')]; }
            $out[$m]['prev'] = ['from' => $prev['from'], 'to' => $prev['to'], 'slots' => $ps];
        }
    }
    foreach ((array)($v['overrides'] ?? []) as $o) {
        if (!is_array($o) || !$date($o['date'] ?? '') || !in_array($o['prayer'] ?? '', BZ_PRAYERS, true)) continue;
        $out['overrides'][] = ['date' => $o['date'], 'mosque' => ($o['mosque'] ?? '') === 'md' ? 'md' : 'mk', 'prayer' => $o['prayer'], 'imam' => $ok($o['imam'] ?? ''), 'backup' => $ok($o['backup'] ?? '')];
    }
    $out['overrides'] = array_slice($out['overrides'], -60);
    $def = bz_default_timing(); $tm = is_array($v['timing'] ?? null) ? $v['timing'] : [];
    $num = fn($x, $d, $lo, $hi) => is_numeric($x) ? max($lo, min($hi, (int)$x)) : $d;
    $out['timing'] = ['adhan' => $num($tm['adhan'] ?? null, 4, 1, 15), 'khutbah' => $num($tm['khutbah'] ?? null, 30, 5, 90), 'before' => $num($tm['before'] ?? null, 30, 0, 720)];
    foreach (['mk', 'md'] as $m) foreach (['iqama', 'pray'] as $f) foreach (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as $pr)
        $out['timing'][$m][$f][$pr] = $num($tm[$m][$f][$pr] ?? null, $def[$m][$f][$pr], 1, $f === 'iqama' ? 90 : 60);
    return $out;
}

/** A theme photo («@imams/x.jpg») becomes a full address for the site and the apps. */
function bz_imam_photo(string $p): string {
    if ($p === '') return '';
    if (str_starts_with($p, '@imams/')) return get_template_directory_uri() . '/assets/img/' . substr($p, 1);
    return $p;
}

/** The YouTube video of a stream address: a video link gives its id; a channel link is looked up (cached). */
function bz_live_video_id(string $url): string {
    if (preg_match('~(?:youtu\.be/|youtube\.com/(?:watch\?v=|embed/|live/|shorts/))([\w-]{6,})~', $url, $m) && $m[1] !== 'live_stream') return $m[1];
    if (preg_match('~[?&]v=([\w-]{6,})~', $url, $m)) return $m[1];
    if (!preg_match('~youtube\.com/(channel/UC[\w-]{20,}|@[\w.-]+)~', $url, $m)) return '';
    $key = 'bz_ytlive_' . md5($m[1]);
    $hit = get_transient($key);
    if (is_string($hit)) return $hit;
    $id = '';
    $r = wp_remote_get('https://www.youtube.com/' . $m[1] . '/live', ['timeout' => 6, 'headers' => ['Accept-Language' => 'en', 'User-Agent' => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36']]);
    if (!is_wp_error($r)) {
        $html = (string)wp_remote_retrieve_body($r);
        if (preg_match('~<link rel="canonical" href="https://www\.youtube\.com/watch\?v=([\w-]{11})"~', $html, $c)) $id = $c[1];
        elseif (preg_match('~"liveStreamabilityRenderer":\{"videoId":"([\w-]{11})"~', $html, $c)) $id = $c[1];
    }
    set_transient($key, $id, $id ? 30 * MINUTE_IN_SECONDS : 5 * MINUTE_IN_SECONDS);
    return $id;
}

/** The channel id of a channel address, so a player can fall back to YouTube's own «live_stream?channel=». */
function bz_live_channel(string $url): string {
    return preg_match('~youtube\.com/channel/(UC[\w-]{20,})~', $url, $m) ? $m[1] : '';
}

/** What the site and the apps read: photos as full addresses, each stream's current video. */
/** Today in Makkah. */
function bz_ksa_today(): string { return gmdate('Y-m-d', time() + 3 * HOUR_IN_SECONDS); }

/**
 * The week the site and the apps should read: before a week published ahead of time starts, the week it replaced
 * is still today's («mk»/«md»), and the new one is given as «next». Every reader keeps working without an update.
 */
function bz_imams_active(array $im): array {
    $today = bz_ksa_today();
    foreach (['mk', 'md'] as $m) {
        $w = $im[$m] ?? null;
        if (!is_array($w)) continue;
        $prev = $w['prev'] ?? null; unset($w['prev']);
        if (is_array($prev) && ($w['from'] ?? '') > $today && $today >= $prev['from'] && $today <= $prev['to']) { $im[$m] = $prev; $im[$m]['next'] = $w; }
        elseif (($w['from'] ?? '') > $today) { $im[$m] = $w; $im[$m]['next'] = $w; }
        else $im[$m] = $w;
    }
    return $im;
}

function bz_public_live(array $live): array {
    if (is_array($live['imams'] ?? null)) $live['imams'] = bz_imams_active($live['imams']);
    $live['videoId'] = bz_live_video_id((string)($live['url'] ?? ''));
    $live['channel'] = bz_live_channel((string)($live['url'] ?? ''));
    if (is_array($live['madinah'] ?? null)) {
        $live['madinah']['videoId'] = bz_live_video_id((string)($live['madinah']['url'] ?? ''));
        $live['madinah']['channel'] = bz_live_channel((string)($live['madinah']['url'] ?? ''));
    }
    if (is_array($live['imams']['people'] ?? null)) {
        $en = bz_imams_en();
        foreach ($live['imams']['people'] as &$p) {
            $p['photo'] = bz_imam_photo((string)($p['photo'] ?? ''));
            $known = $en[$p['id'] ?? ''] ?? null;
            if (trim((string)($p['nameEn'] ?? '')) === '') $p['nameEn'] = $known[0] ?? '';
            if (trim((string)($p['fullEn'] ?? '')) === '') $p['fullEn'] = $known[1] ?? $p['nameEn'];
        }
        unset($p);
    }
    return $live;
}
