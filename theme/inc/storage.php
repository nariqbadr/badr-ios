<?php
/**
 * Storage layer: content (site-data.json), stats (stats.json) and private config (admin.json).
 * Content and stats live in separate files so visitor tracking can never overwrite dashboard edits.
 */
if (!defined('ABSPATH')) { exit; }

function bz_paths() {
    static $p = null;
    if ($p !== null) return $p;
    $up = wp_upload_dir(null, false);
    // v2 keeps its own copy of the data, so the old theme's data stays untouched (switching back is always safe).
    $base = rtrim($up['basedir'], "/\\") . '/bawazir-library-v2';
    $p = [
        'base'      => $base,
        'data'      => $base . '/data',
        'media'     => $base . '/media',
        'mediaUrl'  => rtrim(set_url_scheme($up['baseurl']), '/') . '/bawazir-library-v2/media',
        'backups'   => $base . '/data/backups',
        'quran'     => $base . '/data/quran-cache',
        'content'   => $base . '/data/site-data.json',
        'stats'     => $base . '/data/stats.json',
        'admin'     => $base . '/data/admin.json',
        'lock'      => $base . '/data/.lock',
    ];
    foreach (['base', 'data', 'media', 'backups', 'quran'] as $k) {
        if (!is_dir($p[$k])) wp_mkdir_p($p[$k]);
    }
    $deny = "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n";
    if (!is_file($p['data'] . '/.htaccess')) @file_put_contents($p['data'] . '/.htaccess', $deny);
    if (!is_file($p['data'] . '/index.php')) @file_put_contents($p['data'] . '/index.php', "<?php // Silence.\n");
    $noexec = "Options -Indexes\n<FilesMatch \"\\.(php|phtml|php3|php4|php5|php7|phar|pl|py|cgi|sh)$\">\n  <IfModule mod_authz_core.c>\n    Require all denied\n  </IfModule>\n  <IfModule !mod_authz_core.c>\n    Deny from all\n  </IfModule>\n</FilesMatch>\n";
    if (!is_file($p['media'] . '/.htaccess')) @file_put_contents($p['media'] . '/.htaccess', $noexec);
    if (!is_file($p['content'])) {
        // First run: copy the current site's data (from the old theme) — never move or modify it.
        $old = rtrim($up['basedir'], "/\\") . '/bawazir-library/data';
        $seed = is_file($old . '/site-data.json') ? $old . '/site-data.json' : get_theme_file_path('data/site-data.json');
        if (is_file($seed)) @copy($seed, $p['content']);
        if (is_file($old . '/admin.json') && !is_file($p['admin'])) {
            $a = json_decode((string)@file_get_contents($old . '/admin.json'), true);
            if (is_array($a)) {
                // Keep push keys and backup settings; dashboard accounts are created fresh.
                $keep = array_intersect_key($a, array_flip(['onesignal_app_id', 'onesignal_api_key', 'backup_interval_hours', 'backup_retention_days', 'backup_cron_key']));
                @file_put_contents($p['admin'], wp_json_encode($keep, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
            }
        }
    }
    return $p;
}

/** Run $fn while holding an exclusive lock, so read-modify-write cycles never interleave. */
/** Like bz_locked, but gives up after $ms milliseconds (returns null) instead of waiting — for best-effort writes. */
function bz_locked_try(string $name, callable $fn, int $ms = 2000) {
    $file = bz_paths()['data'] . '/.' . preg_replace('/[^a-z0-9_-]/i', '', $name) . '.lock';
    $h = @fopen($file, 'c');
    if (!$h) return $fn();
    $end = microtime(true) + $ms / 1000;
    while (!flock($h, LOCK_EX | LOCK_NB)) { if (microtime(true) > $end) { fclose($h); return null; } usleep(40000); }
    try { return $fn(); } finally { flock($h, LOCK_UN); fclose($h); }
}
function bz_locked(string $name, callable $fn) {
    $file = bz_paths()['data'] . '/.' . preg_replace('/[^a-z0-9_-]/i', '', $name) . '.lock';
    $h = @fopen($file, 'c');
    if (!$h) return $fn();
    try {
        flock($h, LOCK_EX);
        return $fn();
    } finally {
        flock($h, LOCK_UN);
        fclose($h);
    }
}

function bz_read_json(string $file, array $fallback = []): array {
    if (!is_file($file)) return $fallback;
    $raw = @file_get_contents($file);
    $d = json_decode($raw ?: '', true);
    return is_array($d) ? $d : $fallback;
}

function bz_write_json(string $file, array $data, bool $pretty = true): bool {
    $flags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | ($pretty ? JSON_PRETTY_PRINT : 0);
    $json = wp_json_encode($data, $flags);
    if ($json === false || $json === null) return false;
    $tmp = $file . '.' . wp_generate_password(6, false, false) . '.tmp';
    if (@file_put_contents($tmp, $json, LOCK_EX) === false) return false;
    if (!@rename($tmp, $file)) { @unlink($tmp); return false; }
    return true;
}

/* ------------------------------------------------------------------ content */

function bz_default_site(): array {
    return [
        'title' => 'بدر التلاوات',
        'subtitle' => 'تلاوات ودروس مختارة',
        'tagline' => 'Badr Al Tilawat',
        'heroTitle' => 'قرآن وتلاوات | خالد بن سالم باوزير',
        'heroText' => 'تلاوات خاشعة من الحرمين ومن أنحاء البلاد ومن مسجد البراء بن مالك لفضيلة الشيخ خالد بن سالم باوزير، ودروس في الفقه الشافعي، والمصحف والأذكار في مكان واحد.',
        'logo' => '',
        'announcement' => '',
        'showAnnouncement' => false,
        'announcementLink' => '',
        'defaultTheme' => 'dark',
        'accent' => '#c9a45c',
        'featuredReciterId' => '',
        'allowDownloads' => true,
        'newBadgeDays' => 14,
        'newFeatureDays' => 7,
        'showAdminLink' => false,
        'mushafUrl' => '/standard1-quran.pdf',
        'mushafOffset' => 3,
        'heroImage' => '',
        'introImage' => '',
        'adhanUrl' => '/Makaah Azan.mp3',
        // the Makkah adhan with «الصلاة خير من النوم», heard at fajr only (made from the dashboard: «أذان الصلوات من أذان الفجر»)
        'adhanFajrUrl' => '',
        'live' => ['enabled' => true, 'title' => 'البث المباشر من المسجد الحرام', 'url' => 'https://www.youtube.com/live/eC4LfEVxvKg', 'quality' => '1080', 'showOnHome' => true, 'homeStyle' => 'stage', 'autoplayHome' => true, 'showPrayer' => true, 'madinah' => bz_default_madinah(), 'imams' => bz_default_imams()],
        'maker' => ['watermark' => '', 'defaultTemplate' => '', 'defaultReciter' => '', 'defaultSurah' => 67, 'defaultFrom' => 1, 'defaultTo' => 2, 'fonts' => [], 'videos' => []],
        'push' => ['autoNew' => true, 'title' => 'تلاوة جديدة'],
        'surahReciters' => [],
        'quranFulls' => [],
        'reciterNames' => [],
        'about' => ['title' => 'عن الشيخ', 'name' => 'الشيخ خالد بن سالم باوزير', 'image' => '', 'intro' => '', 'bio' => '', 'milestones' => [], 'gallery' => []],
        'sections' => ['ayah' => true, 'dua' => true, 'live' => true, 'recitations' => true, 'fiqh' => true, 'adhkar' => true, 'mushaf' => true, 'prayer' => true, 'reciters' => true, 'maker' => true, 'timeline' => true, 'about' => true, 'community' => true, 'mosques' => true],
        'maintenance' => ['enabled' => false, 'title' => 'نجري بعض التحديثات', 'message' => 'نعمل على تحسين الموقع لتجربة أجمل، وسنعود قريبًا بإذن الله.', 'until' => ''],
        'seo' => ['description' => '', 'keywords' => '', 'ogImage' => ''],
        'pwa' => ['enabled' => true, 'name' => '', 'shortName' => 'تلاوات باوزير', 'themeColor' => '#0f1d1b'],
        'player' => ['defaultVolume' => 100, 'defaultSpeed' => 1],
        'dailyAyah' => ['defaultReciter' => 'yasser'],
        'prayer' => ['defaultCity' => '', 'defaultCountry' => ''],
        'analytics' => ['ipMode' => 'masked', 'activeTimeout' => 300, 'retentionDays' => 90, 'trackPage' => true, 'trackListening' => true],
        'footer' => [
            'about' => 'نسأل الله أن يجعل هذا العمل نافعًا ومباركًا.',
            'credit' => 'عبدالرحمن محمد بدر',
            'email' => 'ab_badr6@hotmail.com',
            'instagram' => 'https://www.instagram.com/ab.badr6/',
            'youtube' => '', 'telegram' => '', 'whatsapp' => '', 'x' => '',
        ],
        // Android app («بدر التلاوات»): everything here is read by the app on launch.
        'app' => [
            'sections' => ['recitations' => true, 'mushaf' => true, 'adhkar' => true, 'fiqh' => true, 'live' => true, 'maker' => true, 'timeline' => true, 'about' => true, 'community' => true, 'prayer' => true, 'ayah' => true, 'dua' => true, 'reciters' => true, 'mosques' => true],
            'tabs' => ['home', 'recitations', 'quran', 'adhkar', 'community'],
            'defaultTheme' => '', 'intro' => true, 'newTracksNotify' => true, 'allowDownloads' => true,
            'announcement' => ['enabled' => false, 'style' => 'popup', 'title' => '', 'text' => '', 'image' => '', 'link' => '', 'linkLabel' => 'التفاصيل', 'id' => ''],
            'update' => ['latestVersion' => '', 'latestCode' => 0, 'minCode' => 0, 'force' => true, 'message' => 'نسخة جديدة من التطبيق متاحة، فيها تحسينات ومميزات جديدة.', 'url' => ''],
            'maintenance' => ['enabled' => false, 'title' => 'نجري بعض التحديثات', 'message' => 'نعمل على تحسين التطبيق، وسنعود قريبًا بإذن الله.'],
            'shareText' => '',
            // «الجديد في بدر التلاوات»: the screen shown once after an update (rev up = shown again to everyone)
            'whatsNew' => ['enabled' => true, 'until' => '', 'rev' => 0, 'newUsers' => false, 'col1' => '', 'col2' => '', 'rec1' => '', 'rec2' => '',
                'cards' => ['friday' => true, 'salawat' => true, 'mushaf' => true, 'silent' => true, 'power' => true, 'night' => true, 'colors' => true]],
            // «قيّم التطبيق»: the app's card that opens Google Play's rating window (Android, installed from Play)
            'review' => ['enabled' => true, 'title' => '', 'text' => '', 'action' => '', 'days' => 3, 'every' => 7],
            // «حمّل التطبيق» on the website, shown to Android visitors
            'download' => ['enabled' => true, 'title' => 'تطبيق بدر التلاوات متاح على أندرويد', 'text' => 'استمع للتلاوات بدون إنترنت، مع المصحف والأذكار ومواقيت الصلاة والأذان.', 'apkUrl' => '', 'version' => '2.10.7',
                'delay' => 3, 'closeDays' => 14, 'tapDays' => 60, 'duration' => 0, 'pages' => 'all', 'maxTimes' => 0],
            'ios' => ['enabled' => true, 'title' => 'ثبّت «بدر التلاوات» على الآيفون', 'text' => 'يفتح بملء الشاشة مثل أي تطبيق، مع إشعارات التلاوات الجديدة.',
                'delay' => 3, 'closeDays' => 21, 'duration' => 0, 'pages' => 'all', 'maxTimes' => 0],
        ],
        // «سنن يوم الجمعة» (in the apps' adhkar) and «فضائل يوم الجمعة», and when their reminders come
        'friday' => (function () { $j = json_decode((string) @file_get_contents(__DIR__ . '/friday-default.json'), true); return is_array($j) ? $j : ['sunnahs' => [], 'fadail' => [], 'remind' => ['sunnahHours' => 2, 'kahfHour' => 9]]; })(),
        'features' => [
            'notifications' => true, 'prayerNotifications' => true, 'playlists' => true, 'listenLater' => true,
            'offline' => true, 'sleepTimer' => true, 'autoPlayNext' => true, 'shareLinks' => true,
            'recentlyPlayed' => true, 'rememberPosition' => true, 'weeklyPopular' => true, 'qibla' => true, 'realPush' => true, 'themeSwitcher' => true, 'intro' => true, 'greeting' => true,
        ],
    ];
}

/** Recursively fill missing keys from defaults without overwriting saved values. */
function bz_merge_defaults(array $saved, array $defaults): array {
    foreach ($defaults as $k => $v) {
        if (!array_key_exists($k, $saved)) { $saved[$k] = $v; continue; }
        if (is_array($v) && $v && array_keys($v) !== range(0, count($v) - 1) && is_array($saved[$k])) {
            $saved[$k] = bz_merge_defaults($saved[$k], $v);
        }
    }
    return $saved;
}

function bz_normalize_content(array $d): array {
    $d['version'] = 6;
    $d['site'] = bz_merge_defaults(is_array($d['site'] ?? null) ? $d['site'] : [], bz_default_site());
    $legacy = ['teal' => 'navy', 'night' => 'black', 'gold' => 'dark'];
    if (isset($legacy[$d['site']['defaultTheme']])) $d['site']['defaultTheme'] = $legacy[$d['site']['defaultTheme']];
    if (!in_array($d['site']['defaultTheme'], ['dark', 'light', 'parchment', 'navy', 'black', 'stars', 'dawn', 'marble', 'maroon', 'silver', 'sky', 'nightblue', 'turquoise', 'copper'], true)) $d['site']['defaultTheme'] = 'dark';
    // One-time: the site takes the app's name and logo («بدر التلاوات» / Badr Al Tilawat). Later dashboard edits are kept.
    if (empty($d['site']['brand2'])) { if (trim((string)$d['site']['heroTitle']) === '') $d['site']['heroTitle'] = ($d['site']['title'] && $d['site']['title'] !== 'بدر التلاوات') ? $d['site']['title'] : 'قرآن وتلاوات | خالد بن سالم باوزير'; $d['site']['title'] = 'بدر التلاوات'; $d['site']['tagline'] = 'Badr Al Tilawat'; $d['site']['logo'] = ''; $d['site']['brand2'] = true; }
    // «جديد» badge on recitations: how many days it stays (0 = hidden)
    $d['site']['newBadgeDays'] = (int)min(365, max(0, (int)$d['site']['newBadgeDays']));
    // «جديد» on new settings in the app: the most days it stays (it goes sooner once the setting is used; 0 = hidden)
    $d['site']['newFeatureDays'] = (int)min(365, max(0, (int)($d['site']['newFeatureDays'] ?? 7)));
    // Android app: valid bottom tabs (2–5, «القائمة» is always added by the app), theme and numbers.
    $app = &$d['site']['app'];
    $okTabs = ['home', 'recitations', 'quran', 'adhkar', 'community', 'library', 'fiqh', 'live', 'maker', 'timeline', 'about', 'prayer'];
    $app['tabs'] = array_values(array_unique(array_filter(array_map('strval', is_array($app['tabs']) ? $app['tabs'] : []), fn($t) => in_array($t, $okTabs, true))));
    $app['tabs'] = array_slice($app['tabs'], 0, 5);
    if (count($app['tabs']) < 2) $app['tabs'] = ['home', 'recitations', 'quran', 'adhkar', 'community'];
    if (!in_array($app['defaultTheme'], ['', 'dark', 'light', 'parchment', 'navy', 'black', 'stars', 'dawn', 'marble', 'maroon', 'silver', 'sky', 'nightblue', 'turquoise', 'copper'], true)) $app['defaultTheme'] = '';
    $app['update']['latestCode'] = max(0, (int)$app['update']['latestCode']);
    $app['update']['minCode'] = max(0, (int)$app['update']['minCode']);
    $app['announcement']['style'] = in_array($app['announcement']['style'], ['popup', 'banner'], true) ? $app['announcement']['style'] : 'popup';
    // a new id whenever the text changes, so the app shows an edited popup again
    $app['announcement']['id'] = substr(md5($app['announcement']['title'] . '|' . $app['announcement']['text'] . '|' . $app['announcement']['link'] . '|' . $app['announcement']['image']), 0, 10);
    // «حمّل التطبيق» (Android) and «ثبّت على الآيفون» cards: timing from the dashboard
    foreach (['download', 'ios'] as $c) {
        foreach (['delay' => [0, 120], 'closeDays' => [0, 365], 'tapDays' => [0, 365], 'duration' => [0, 600], 'maxTimes' => [0, 100]] as $k => [$lo, $hi]) {
            if (isset($app[$c][$k])) $app[$c][$k] = min($hi, max($lo, (float)$app[$c][$k]));
        }
        $app[$c]['pages'] = in_array($app[$c]['pages'] ?? 'all', ['all', 'home'], true) ? $app[$c]['pages'] : 'all';
    }
    unset($app);
    // The old default stream ID stopped; move sites still on it to the current one.
    if (str_contains((string)($d['site']['live']['url'] ?? ''), 'PLkCnLrKN8Q')) $d['site']['live']['url'] = 'https://www.youtube.com/live/eC4LfEVxvKg';
    foreach (['reciters', 'recitations', 'fiqh', 'notices', 'events'] as $k) {
        $d[$k] = array_values(array_filter(is_array($d[$k] ?? null) ? $d[$k] : [], 'is_array'));
    }
    $i = 0;
    foreach ($d['reciters'] as &$r) {
        $i++;
        $r['id'] = (string)($r['id'] ?? ('reciter-' . $i));
        $r['name'] = (string)($r['name'] ?? '');
        $r['image'] = (string)($r['image'] ?? '');
        $r['bio'] = (string)($r['bio'] ?? '');
        $r['nameEn'] = mb_substr(trim((string)($r['nameEn'] ?? '')), 0, 120);
        $r['active'] = ($r['active'] ?? true) !== false;
        $r['order'] = (int)($r['order'] ?? $i);
        $r['deletedAt'] = (string)($r['deletedAt'] ?? '');
    }
    unset($r);
    $i = 0;
    foreach ($d['recitations'] as &$t) {
        $i++;
        $t['id'] = (string)($t['id'] ?? ('track-' . $i));
        foreach (['reciterId', 'title', 'surah', 'audio', 'image', 'description', 'duration', 'publishAt', 'expireAt', 'deletedAt', 'createdAt', 'location', 'recordedAt'] as $k) $t[$k] = (string)($t[$k] ?? '');
        $t['status'] = in_array($t['status'] ?? 'published', ['published', 'draft'], true) ? ($t['status'] ?? 'published') : 'published';
        $t['active'] = ($t['active'] ?? true) !== false;
        $t['downloadable'] = ($t['downloadable'] ?? true) !== false;
        $t['featured'] = !empty($t['featured']);
        $t['order'] = (int)($t['order'] ?? $i);
        $t['surahNumber'] = (int)($t['surahNumber'] ?? 0);
        $t['durationSec'] = (int)($t['durationSec'] ?? 0);
        $t['tags'] = array_values(array_filter(array_map('strval', is_array($t['tags'] ?? null) ? $t['tags'] : [])));
        // a video recitation: its copies by height (largest first), the cover frame, and the sizes shown before saving
        $v = is_array($t['video'] ?? null) ? $t['video'] : null; $q = [];
        if ($v) foreach ((array)($v['q'] ?? []) as $x) if (is_array($x) && trim((string)($x['url'] ?? '')) !== '') $q[(int)($x['h'] ?? 0)] = ['h' => (int)($x['h'] ?? 0), 'url' => trim((string)$x['url']), 'size' => (int)($x['size'] ?? 0)];
        krsort($q);
        if ($q) $t['video'] = ['q' => array_values($q), 'poster' => (string)($v['poster'] ?? ''), 'w' => (int)($v['w'] ?? 0), 'h' => (int)($v['h'] ?? 0), 'audioSize' => (int)($v['audioSize'] ?? 0)];
        else unset($t['video']);
    }
    unset($t);
    foreach (['fiqh', 'notices', 'events'] as $k) {
        $i = 0;
        foreach ($d[$k] as &$x) {
            $i++;
            $x['id'] = (string)($x['id'] ?? ($k . '-' . $i));
            $x['active'] = ($x['active'] ?? true) !== false;
            $x['order'] = (int)($x['order'] ?? $i);
            foreach (['title', 'publishAt', 'expireAt', 'deletedAt'] as $f) $x[$f] = (string)($x[$f] ?? '');
            $x['status'] = ($x['status'] ?? 'published') === 'draft' ? 'draft' : 'published';
        }
        unset($x);
    }
    // Exactly one featured reciter.
    $fid = (string)$d['site']['featuredReciterId'];
    $alive = array_values(array_filter($d['reciters'], fn($r) => $r['deletedAt'] === '' && $r['active']));
    $ids = array_map(fn($r) => $r['id'], $alive);
    if (!in_array($fid, $ids, true)) {
        $fid = '';
        foreach ($alive as $r) if (!empty($r['featured'])) { $fid = $r['id']; break; }
        if ($fid === '' && $alive) $fid = $alive[0]['id'];
    }
    $d['site']['featuredReciterId'] = $fid;
    foreach ($d['reciters'] as &$r) $r['featured'] = ($r['id'] === $fid);
    unset($r);
    unset($d['stats'], $d['auditLog']);
    $d['updatedAt'] = (string)($d['updatedAt'] ?? '');
    return $d;
}

function bz_content(): array {
    $raw = bz_read_json(bz_paths()['content']);
    return bz_normalize_content($raw);
}

function bz_content_rev(): string {
    $f = bz_paths()['content'];
    clearstatcache(true, $f);
    return is_file($f) ? substr((string)md5_file($f), 0, 12) : '0';
}

function bz_save_content(array $d): bool {
    $d = bz_normalize_content($d);
    $d['updatedAt'] = gmdate(DATE_ATOM);
    clearstatcache();
    return bz_write_json(bz_paths()['content'], $d);
}

function bz_audit_list(): array {
    return array_values(array_filter(bz_read_json(bz_paths()['data'] . '/audit.json'), 'is_array'));
}

/** Append one dashboard activity entry (kept outside the content file). */
function bz_audit(string $action, string $detail = ''): void {
    bz_locked('audit', function () use ($action, $detail) {
        $list = bz_audit_list();
        $u = function_exists('bz_current_user') ? bz_current_user() : null;
        array_unshift($list, ['at' => gmdate(DATE_ATOM), 'action' => $action, 'detail' => mb_substr($detail, 0, 200), 'user' => $u ? ($u['name'] ?? $u['username']) : '']);
        bz_write_json(bz_paths()['data'] . '/audit.json', array_slice($list, 0, 400), false);
    });
}

function bz_item_live(array $x): bool {
    if (!empty($x['deletedAt']) || ($x['active'] ?? true) === false || ($x['status'] ?? 'published') === 'draft') return false;
    $now = time();
    if (!empty($x['publishAt']) && strtotime((string)$x['publishAt']) > $now) return false;
    if (!empty($x['expireAt']) && strtotime((string)$x['expireAt']) <= $now) return false;
    return true;
}

function bz_public_rev(): string {
    // a channel stream's current video is part of what the apps cache, so a new broadcast refreshes them
    $live = bz_content()['site']['live'];
    $yt = bz_live_video_id((string)($live['url'] ?? '')) . bz_live_video_id((string)($live['madinah']['url'] ?? ''));
    // which imams week is today's changes on its own when a week published ahead of time starts
    $wk = is_array($live['imams'] ?? null) ? wp_json_encode(array_map(fn($w) => [$w['from'] ?? '', isset($w['next'])], array_intersect_key(bz_imams_active($live['imams']), ['mk' => 1, 'md' => 1]))) : '';
    return bz_content_rev() . '-' . BZ_VERSION . '-' . dechex(crc32(wp_json_encode(bz_read_index()) . $yt . $wk));
}

function bz_public_data(): array {
    $d = bz_content();
    $rec = array_values(array_filter($d['reciters'], fn($r) => $r['deletedAt'] === '' && $r['active']));
    usort($rec, fn($a, $b) => $a['order'] <=> $b['order']);
    $ids = array_fill_keys(array_map(fn($r) => $r['id'], $rec), true);
    $tracks = array_values(array_filter($d['recitations'], fn($t) => bz_item_live($t) && isset($ids[$t['reciterId']])));
    $fiqh = array_values(array_filter($d['fiqh'], 'bz_item_live'));
    usort($fiqh, fn($a, $b) => $a['order'] <=> $b['order']);
    $notices = array_values(array_filter($d['notices'], 'bz_item_live'));
    $events = array_values(array_filter($d['events'], 'bz_item_live'));
    $stats = bz_stats();
    $allowed = array_fill_keys(array_map(fn($t) => $t['id'], $tracks), true);
    $weekly = [];
    for ($i = 0; $i < 7; $i++) {
        $day = wp_date('Y-m-d', strtotime('-' . $i . ' days'));
        foreach (($stats['recitationPlaysDaily'][$day] ?? []) as $id => $n) {
            if (isset($allowed[(string)$id])) $weekly[(string)$id] = ($weekly[(string)$id] ?? 0) + (int)$n;
        }
    }
    arsort($weekly);
    $weeklyPopular = [];
    foreach (array_slice($weekly, 0, 6, true) as $id => $c) $weeklyPopular[] = ['id' => (string)$id, 'count' => (int)$c];
    $plays = [];
    foreach ($stats['recitationPlays'] as $id => $n) if (isset($allowed[(string)$id])) $plays[(string)$id] = (int)$n;
    $site = $d['site'];
    unset($site['analytics']);
    $site['live'] = bz_public_live($site['live']);
    return [
        'version' => 6, 'rev' => bz_public_rev(), 'site' => $site,
        'surahReciters' => array_values(array_map(fn($r) => ['id' => $r['id'], 'name' => $r['name']], bz_surah_reciters())),
        'readable' => bz_read_index(),
        'quranFull' => bz_quran_full(),
        'quranFulls' => bz_quran_fulls(),
        // the adhan voices the visitor (and the app) can choose from; a «fajr» copy keeps «الصلاة خير من النوم»
        'adhans' => [
            ['id' => 'makkah', 'name' => 'أذان الحرم المكي', 'muezzin' => 'الشيخ هاشم السقاف', 'url' => (string)($d['site']['adhanUrl'] ?: '/Makaah Azan.mp3'), 'fajr' => (string)($d['site']['adhanFajrUrl'] ?? '')],
            ['id' => 'madinah', 'name' => 'أذان الحرم النبوي', 'muezzin' => 'الشيخ محمد قصاص', 'url' => get_theme_file_uri('assets/adhan/madinah-qassas.mp3'), 'fajr' => get_theme_file_uri('assets/adhan/madinah-qassas-fajr.mp3')],
            // more voices uploaded from the dashboard (الإعدادات ← المشغل والمصحف ← أصوات الأذان)
            ...array_values(array_filter(array_map(fn($v) => is_array($v) && trim((string)($v['url'] ?? '')) !== '' && trim((string)($v['name'] ?? '')) !== '' ? [
                'id' => 'c-' . preg_replace('/[^a-z0-9]/', '', strtolower((string)($v['id'] ?? ''))), 'name' => mb_substr(trim((string)$v['name']), 0, 60),
                'muezzin' => mb_substr(trim((string)($v['muezzin'] ?? '')), 0, 60), 'url' => (string)$v['url'], 'fajr' => (string)($v['fajr'] ?? ''),
            ] : null, (array)($d['site']['adhanVoices'] ?? [])))),
        ],
        // the iqama voices uploaded from the dashboard («حي على الصلاة…»): each visitor picks one, or the phone's usual sound
        'iqamas' => array_values(array_filter(array_map(fn($v) => is_array($v) && trim((string)($v['url'] ?? '')) !== '' && trim((string)($v['name'] ?? '')) !== '' ? [
            'id' => 'q-' . preg_replace('/[^a-z0-9]/', '', strtolower((string)($v['id'] ?? ''))), 'name' => mb_substr(trim((string)$v['name']), 0, 60),
            'muezzin' => mb_substr(trim((string)($v['muezzin'] ?? '')), 0, 60), 'url' => (string)$v['url'],
        ] : null, (array)($d['site']['iqamaVoices'] ?? [])))),
        'reciters' => array_map(fn($r) => array_intersect_key($r, array_flip(['id', 'name', 'nameEn', 'image', 'bio', 'featured', 'order', 'slug'])), $rec),
        'recitations' => array_map(function ($t) {
            unset($t['deletedAt'], $t['active'], $t['status'], $t['pendingReview'], $t['createdBy'], $t['updatedBy'], $t['_autoTitle']);
            return $t;
        }, $tracks),
        'fiqh' => $fiqh, 'notices' => $notices, 'events' => $events,
        'weeklyPopular' => $weeklyPopular, 'plays' => $plays,
    ];
}

/* ------------------------------------------------------------------ stats */

function bz_stats_defaults($s): array {
    $s = is_array($s) ? $s : [];
    foreach (['dailyViews', 'recitationPlays', 'recitationPlaysDaily', 'dailyVisitors', 'devices', 'hours', 'countries', 'timezones', 'searchQueries', 'activeSessions', 'referrers', 'pages', 'browsers', 'weekHours', 'trackProgress', 'ayahPlays', 'surahPlays'] as $k) {
        if (!isset($s[$k]) || !is_array($s[$k])) $s[$k] = [];
    }
    $s['app'] = is_array($s['app'] ?? null) ? $s['app'] : [];
    foreach (['users', 'daily', 'dailyUsers', 'plays', 'pages', 'models', 'android'] as $k) if (!isset($s['app'][$k]) || !is_array($s['app'][$k])) $s['app'][$k] = [];
    $s['totalViews'] = (int)($s['totalViews'] ?? 0);
    $s['totalPlays'] = (int)($s['totalPlays'] ?? array_sum(array_map('intval', $s['recitationPlays'])));
    return $s;
}

function bz_stats(): array {
    return bz_stats_defaults(bz_read_json(bz_paths()['stats']));
}

/* ------------------------------------------------------------------ private config */

function bz_admin_cfg(): array {
    $c = bz_read_json(bz_paths()['admin']);
    $c['backup_interval_hours'] = max(1, (int)($c['backup_interval_hours'] ?? 24));
    $c['backup_retention_days'] = max(1, (int)($c['backup_retention_days'] ?? 30));
    $c['backup_include_media'] = !empty($c['backup_include_media']);
    foreach (['backup_cron_key', 'last_auto_backup', 'onesignal_app_id', 'onesignal_api_key', 'password_hash', 'token_secret'] as $k) $c[$k] = (string)($c[$k] ?? '');
    $c['token_version'] = (int)($c['token_version'] ?? 1);
    $c['login_fail'] = is_array($c['login_fail'] ?? null) ? $c['login_fail'] : [];
    $c['login_log'] = is_array($c['login_log'] ?? null) ? $c['login_log'] : [];
    $c['users'] = array_values(array_filter(is_array($c['users'] ?? null) ? $c['users'] : [], 'is_array'));
    return $c;
}

function bz_admin_cfg_update(callable $fn): array {
    return bz_locked('admin', function () use ($fn) {
        $c = bz_admin_cfg();
        $c = $fn($c) ?? $c;
        bz_write_json(bz_paths()['admin'], $c);
        return $c;
    });
}

/** One-time migrations when the theme version changes. */
function bz_migrate(): void {
    $p = bz_paths();
    bz_locked('content', function () use ($p) {
        $raw = bz_read_json($p['content']);
        if (!$raw) return;
        if (isset($raw['stats']) && is_array($raw['stats'])) {
            bz_locked('stats', function () use ($p, $raw) {
                $cur = bz_read_json($p['stats']);
                if (!$cur) bz_write_json($p['stats'], bz_stats_defaults($raw['stats']), false);
            });
        }
        if (!empty($raw['auditLog']) && is_array($raw['auditLog'])) {
            bz_locked('audit', function () use ($p, $raw) {
                $f = $p['data'] . '/audit.json';
                if (!is_file($f)) bz_write_json($f, array_slice(array_values($raw['auditLog']), 0, 400), false);
            });
        }
        $keep = (string)($raw['updatedAt'] ?? '');
        $d = bz_normalize_content($raw);
        $d['updatedAt'] = $keep;
        bz_write_json($p['content'], $d);
    });
    bz_admin_cfg_update(function ($c) {
        if ($c['token_secret'] === '') $c['token_secret'] = bin2hex(random_bytes(32));
        if ($c['backup_cron_key'] === '') $c['backup_cron_key'] = bin2hex(random_bytes(18));
        // v1 stand-alone password → owner account "admin".
        if (!$c['users'] && $c['password_hash'] !== '') {
            $c['users'][] = ['id' => 'u' . bin2hex(random_bytes(5)), 'username' => 'admin', 'name' => 'المالك', 'role' => 'owner', 'perms' => [],
                'hash' => $c['password_hash'], 'active' => true, 'createdAt' => gmdate(DATE_ATOM), 'tokenVersion' => 1];
        }
        return $c;
    });
}
