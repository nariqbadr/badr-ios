<?php
/**
 * Ayah-by-ayah audio for reciters that only publish whole-surah MP3 files (e.g. mp3quran.net).
 *
 * How it works:
 *  1. The surah MP3 is downloaded once and scanned frame by frame. Each MP3 frame's side info carries
 *     a "global gain" and the number of bits spent on audio; both drop sharply in pauses, so pauses can be
 *     found without decoding the audio or needing ffmpeg on the host.
 *  2. Pauses are matched to ayah boundaries with dynamic programming: each ayah's expected length is
 *     proportional to its letter count, and longer pauses are preferred as boundaries.
 *     If mp3quran.net publishes official timings for this recording, those are used instead.
 *  3. The result (ayah times + a byte seek table) is stored in data/timings. The surah file is then deleted;
 *     each ayah is fetched later with an HTTP Range request and cached as its own small MP3.
 *  Staff can correct any ayah by hand from the dashboard («توقيت الآيات»).
 */
if (!defined('ABSPATH')) { exit; }

const BZ_AYAH_COUNT = [7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
const BZ_SEEK_EVERY = 8; // frames between seek-table entries (~200 ms)

/** Built-in whole-surah reciters plus any added from the dashboard (site.surahReciters). */
function bz_surah_reciters(): array {
    $list = [
        'badr' => ['id' => 'badr', 'name' => 'الشيخ بدر التركي', 'base' => 'https://cdn.mp3quran.net/download/audio/badr-turki/r1/', 'builtin' => true],
    ];
    $site = bz_content()['site'] ?? [];
    foreach ((array)($site['surahReciters'] ?? []) as $r) {
        $id = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($r['id'] ?? '')));
        $base = trim((string)($r['base'] ?? ''));
        if ($id === '' || !preg_match('~^https://~i', $base)) continue;
        $list[$id] = ['id' => $id, 'name' => (string)($r['name'] ?? $id), 'base' => rtrim($base, '/') . '/', 'builtin' => false]
            + (isset($list[$id]) ? $list[$id] : []);
        if (isset($r['name'])) $list[$id]['name'] = (string)$r['name'];
    }
    // the whole-Quran recordings added in «المصاحف الكاملة» (MP3 numbered 001…114): their ayat are timed like Sheikh Badr's,
    // so «آية اليوم», «صانع التصاميم» and the mushaf that follows the recitation work with them too
    $bases = array_map(fn($x) => $x['base'], $list);
    foreach ((array)($site['quranFulls'] ?? []) as $r) {
        if (!is_array($r) || !empty($r['hidden']) || ($r['src'] ?? 'mp3') !== 'mp3') continue;
        $id = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($r['id'] ?? '')));
        $pat = trim((string)($r['pat'] ?? ''));
        if ($id === '' || $id === 'badr' || isset($list[$id]) || !preg_match('~^https://~i', $pat)) continue;
        if (preg_match('~//(www\.)?mp3quran\.net/~i', $pat) && function_exists('bz_mp3q_resolve') && ($fx = bz_mp3q_resolve(str_replace('{s}', '', $pat)))) { $pat = $fx['server'] . '{s}.mp3'; $r['pad'] = 3; if ($fx['only']) $r['only'] = $fx['only']; }
        if (!preg_match('~^(https://.+/)\{s\}\.mp3$~i', $pat, $m) || (int)($r['pad'] ?? 3) !== 3 || in_array($m[1], $bases, true)) continue;
        $only = array_values(array_filter(array_map('intval', (array)($r['only'] ?? [])), fn($n) => $n >= 1 && $n <= 114));   // a recording of some surahs only
        $list[$id] = ['id' => $id, 'name' => trim(wp_strip_all_tags((string)($r['name'] ?? $id))) ?: $id, 'base' => $m[1], 'builtin' => false, 'qf' => true, 'only' => $only];
        $bases[] = $m[1];
    }
    return $list;
}
/** «القرآن الكريم كاملًا»: the whole-surah recording the site plays end to end (Sheikh Badr by default). */
function bz_quran_full(): array {
    $recs = bz_surah_reciters(); $id = 'badr';
    if (!isset($recs[$id])) return [];
    $ix = bz_read_index();
    return ['id' => $id, 'name' => $recs[$id]['name'], 'base' => $recs[$id]['base'], 'dur' => (object)($ix['dur'][$id] ?? [])];
}
/**
 * Every whole-Quran recording listed on «استمع كاملًا»: Sheikh Badr first, then the ones added in the dashboard
 * (site.quranFulls). A source is MP3 files numbered by surah (a URL pattern with {s}), files uploaded one per surah,
 * or a YouTube playlist in mushaf order (one video per surah, or per juz).
 */
/* ---------------------------------------------------------------- mp3quran.net: from a reciter's page (or name) to his audio folder */
/** Every reciter on mp3quran.net with his recordings (cached for 12 hours). */
function bz_mp3q_reciters(): array {
    static $mem = null; if ($mem !== null) return $mem;   // once per request
    $c = get_transient('bz_mp3q_rec'); if (is_array($c) && $c) return $mem = $c;
    if (get_transient('bz_mp3q_down')) return $mem = [];  // it failed a moment ago: don't make every page wait for it
    $r = wp_remote_get('https://mp3quran.net/api/v3/reciters?language=ar', ['timeout' => 8]);
    if (is_wp_error($r) || (int)wp_remote_retrieve_response_code($r) !== 200) { set_transient('bz_mp3q_down', 1, 10 * MINUTE_IN_SECONDS); return $mem = []; }
    $j = json_decode((string)wp_remote_retrieve_body($r), true); $out = [];
    foreach ((array)($j['reciters'] ?? []) as $x) {
        $m = [];
        foreach ((array)($x['moshaf'] ?? []) as $ms) {
            $srv = (string)($ms['server'] ?? '');
            if (!preg_match('~^https://~i', $srv)) continue;
            $m[] = ['name' => (string)($ms['name'] ?? ''), 'server' => rtrim($srv, '/') . '/', 'total' => (int)($ms['surah_total'] ?? 0), 'type' => (int)($ms['moshaf_type'] ?? 0), 'list' => (string)($ms['surah_list'] ?? '')];
        }
        if ($m) $out[] = ['id' => (int)($x['id'] ?? 0), 'name' => (string)($x['name'] ?? ''), 'm' => $m];
    }
    if ($out) set_transient('bz_mp3q_rec', $out, 12 * HOUR_IN_SECONDS); else set_transient('bz_mp3q_down', 1, 10 * MINUTE_IN_SECONDS);
    return $mem = $out;
}
/** The surahs a recording has (when it is not the whole Quran). */
function bz_mp3q_only(array $ms): array {
    if ((int)$ms['total'] >= 114 || $ms['list'] === '') return [];
    return array_values(array_filter(array_map('intval', explode(',', $ms['list'])), fn($n) => $n >= 1 && $n <= 114));
}
/** A page on www.mp3quran.net (…/ar/yasser) → the reciter's audio folder; Hafs murattal and complete come first. */
function bz_mp3q_resolve(string $url): ?array {
    static $memo = []; if (array_key_exists($url, $memo)) return $memo[$url];
    return $memo[$url] = bz_mp3q_resolve_(str_replace('{s}', '', $url));
}
function bz_mp3q_resolve_(string $url): ?array {
    $h = strtolower((string)wp_parse_url($url, PHP_URL_HOST));
    if (!preg_match('~(^|\.)mp3quran\.net$~', $h) || preg_match('~^server\d*\.~', $h)) return null;
    $segs = array_values(array_filter(explode('/', (string)wp_parse_url($url, PHP_URL_PATH)), fn($x) => $x !== '' && !preg_match('~^[a-z]{2}$~i', $x) && !preg_match('~\.mp3$~i', $x) && $x !== '{s}.mp3'));
    $slug = strtolower(rawurldecode((string)end($segs)));
    if ($slug === '') return null;
    $best = null; $bs = -1;
    foreach (bz_mp3q_reciters() as $rc) foreach ($rc['m'] as $ms) {
        $first = strtolower(explode('/', trim((string)wp_parse_url($ms['server'], PHP_URL_PATH), '/'))[0] ?? '');
        if ($first !== $slug) continue;
        $sc = ($ms['type'] === 11 ? 1000 : 0) + (preg_match('/مرتل/u', $ms['name']) ? 500 : 0) + $ms['total'];
        if ($sc > $bs) { $bs = $sc; $best = ['name' => $rc['name'], 'moshaf' => $ms['name'], 'server' => $ms['server'], 'total' => $ms['total'], 'only' => bz_mp3q_only($ms)]; }
    }
    return $best;
}
/** Dashboard: q = a link on mp3quran.net, or part of a reciter's name. */
function bz_api_quran_src(): void {
    $q = trim((string)bz_in('q', ''));
    if ($q === '') bz_err('missing', 400);
    if (preg_match('~^https?://~i', $q)) { $r = bz_mp3q_resolve($q); if (!$r) bz_err(bz_mp3q_reciters() ? 'not_found' : 'mp3q_down', 404); bz_out(['ok' => true, 'one' => $r]); }
    $norm = fn($t) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], preg_replace('/[\x{064B}-\x{0652}\x{0670}\x{0640}]/u', '', mb_strtolower($t)));
    $nq = $norm($q); $out = [];
    foreach (bz_mp3q_reciters() as $rc) {
        if (mb_strpos($norm($rc['name']), $nq) === false) continue;
        $out[] = ['name' => $rc['name'], 'm' => array_map(fn($ms) => ['name' => $ms['name'], 'server' => $ms['server'], 'total' => $ms['total'], 'only' => bz_mp3q_only($ms)], $rc['m'])];
        if (count($out) >= 12) break;
    }
    if (!$out && !bz_mp3q_reciters()) bz_err('mp3q_down', 503);
    bz_out(['ok' => true, 'list' => $out]);
}

function bz_quran_fulls(): array {
    $out = []; $fav = [];
    $b = bz_quran_full();
    $rows = array_values(array_filter((array)((bz_content()['site'] ?? [])['quranFulls'] ?? []), 'is_array'));
    // Sheikh Badr is listed like any other reciter: the dashboard may move, rename, hide or feature him (a row with src «builtin»).
    $hasB = false; foreach ($rows as $r) if (($r['id'] ?? '') === 'badr') { $hasB = true; break; }
    if (!$hasB) array_unshift($rows, ['id' => 'badr', 'src' => 'builtin']);
    $seen = [];
    foreach ($rows as $r) {
        $id = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($r['id'] ?? '')));
        if ($id === '' || isset($seen[$id]) || !empty($r['hidden'])) continue;
        $name = trim(wp_strip_all_tags((string)($r['name'] ?? '')));
        $img = (string)($r['image'] ?? '');
        if ($id === 'badr') {
            if (!$b) continue;
            $it = ['id' => 'badr', 'name' => mb_substr($name !== '' ? $name : $b['name'], 0, 80), 'image' => $img, 'src' => 'mp3', 'pat' => $b['base'] . '{s}.mp3', 'pad' => 3, 'dur' => $b['dur'], 'builtin' => true];
            if ($name !== '' && $name !== $b['name']) $it['nameSet'] = true;
        } else {
            if ($name === '') continue;
            $it = ['id' => $id, 'name' => mb_substr($name, 0, 80), 'image' => $img, 'src' => (string)($r['src'] ?? 'mp3'), 'dur' => (object)[]];
            if ($it['src'] === 'yt') {
                $list = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($r['yt'] ?? ''));
                if ($list === '') continue;
                $it['yt'] = $list; $it['ytKind'] = ($r['ytKind'] ?? '') === 'juz' ? 'juz' : 'surah'; $it['ytView'] = ($r['ytView'] ?? 'video') === 'audio' ? 'audio' : 'video'; // rows saved before the choice existed keep the full video
            } elseif ($it['src'] === 'files') {
                $files = [];
                foreach ((array)($r['files'] ?? []) as $k => $u) { $k = (int)$k; if ($k >= 1 && $k <= 114 && is_string($u) && $u !== '') $files[(string)$k] = $u; }
                if (!$files) continue;
                $it['files'] = (object)$files;
            } else {
                $pat = trim((string)($r['pat'] ?? ''));
                if (!preg_match('~^https://~i', $pat) || strpos($pat, '{s}') === false) continue;
                $it['src'] = 'mp3'; $it['pat'] = $pat; $it['pad'] = max(1, min(3, (int)($r['pad'] ?? 3)));
                // a reciter's PAGE on mp3quran.net was pasted (not his audio folder): use his folder
                if (preg_match('~//(www\.)?mp3quran\.net/~i', $pat) && ($fx = bz_mp3q_resolve(str_replace('{s}', '', $pat)))) { $it['pat'] = $fx['server'] . '{s}.mp3'; $it['pad'] = 3; if ($fx['only']) $r['only'] = $fx['only']; }
            }
        }
        // some recordings are not the whole Quran: only these surahs
        $only = array_values(array_filter(array_map('intval', (array)($r['only'] ?? [])), fn($n) => $n >= 1 && $n <= 114));
        if ($only && $it['src'] === 'mp3') $it['only'] = $only;
        // a reciter chosen from the site's reciters: his picture when none was set here
        if ($it['image'] === '' && !empty($r['reciterId'])) foreach ((array)(bz_content()['reciters'] ?? []) as $rc) if (($rc['id'] ?? '') === $r['reciterId']) { $it['image'] = (string)($rc['image'] ?? ''); break; }
        if (!empty($r['featured'])) { $it['featured'] = true; $fav[] = $it; } else $out[] = $it;
        $seen[$id] = true;
    }
    return array_merge($fav, $out); // featured reciters first, each group in the dashboard's order
}
function bz_surah_url(array $r, int $s): string { return $r['base'] . str_pad((string)$s, 3, '0', STR_PAD_LEFT) . '.mp3'; }
function bz_timing_dir(string $id): string { $d = bz_paths()['data'] . '/timings/' . $id; if (!is_dir($d)) wp_mkdir_p($d); return $d; }
function bz_timing_file(string $id, int $s): string { return bz_timing_dir($id) . '/' . str_pad((string)$s, 3, '0', STR_PAD_LEFT) . '.json'; }
function bz_timing_get(string $id, int $s): ?array { $t = bz_read_json(bz_timing_file($id, $s)); return ($t && !empty($t['ayahs'])) ? $t : null; }

/* ---------------------------------------------------------------- MP3 frame scan */

/**
 * Scan an MP3 file. Returns frame duration, per-frame loudness proxy and a byte seek table.
 * Loudness proxy = max global_gain over granules/channels that actually carry coded audio.
 */
function bz_mp3_scan(string $file): ?array {
    $fh = @fopen($file, 'rb'); if (!$fh) return null;
    $size = filesize($file);
    $pos = 0;
    $head = fread($fh, 10);
    if (strlen($head) === 10 && substr($head, 0, 3) === 'ID3') {
        $pos = 10 + ((ord($head[6]) & 0x7f) << 21 | (ord($head[7]) & 0x7f) << 14 | (ord($head[8]) & 0x7f) << 7 | (ord($head[9]) & 0x7f));
        if (ord($head[5]) & 0x10) $pos += 10;
    }
    $br1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
    $br2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
    $sr1 = [44100, 48000, 32000];
    $level = []; $bits = []; $seek = []; $frameMs = 0; $n = 0; $miss = 0; $rates = [];
    $buf = ''; $bufPos = 0; // read in 1 MB blocks
    $read = function (int $at, int $len) use ($fh, &$buf, &$bufPos) {
        if ($at < $bufPos || $at + $len > $bufPos + strlen($buf)) { fseek($fh, $at); $buf = (string)fread($fh, 1 << 20); $bufPos = $at; }
        return substr($buf, $at - $bufPos, $len);
    };
    while ($pos + 4 <= $size) {
        $h = $read($pos, 40);
        if (strlen($h) < 4) break;
        $b0 = ord($h[0]); $b1 = ord($h[1]); $b2 = ord($h[2]); $b3 = ord($h[3]);
        if ($b0 !== 0xFF || ($b1 & 0xE0) !== 0xE0 || (($b1 >> 1) & 3) !== 1) { // not a Layer III frame header: resync
            $pos++; if (++$miss > 4 * 1024 * 1024) break; continue;
        }
        $ver = ($b1 >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
        $bri = ($b2 >> 4) & 15; $sri = ($b2 >> 2) & 3;
        if ($ver === 1 || $bri === 0 || $bri === 15 || $sri === 3) { $pos++; continue; }
        $mpeg1 = $ver === 3;
        $sr = $sr1[$sri] / ($mpeg1 ? 1 : ($ver === 2 ? 2 : 4));
        $br = ($mpeg1 ? $br1 : $br2)[$bri];
        $pad = ($b2 >> 1) & 1;
        $len = (int)floor(($mpeg1 ? 144000 : 72000) * $br / $sr) + $pad;
        if ($len < 24) { $pos++; continue; }
        $mono = (($b3 >> 6) & 3) === 3; $nch = $mono ? 1 : 2;
        $crc = ($b1 & 1) === 0 ? 2 : 0;
        // Side info as a bit string.
        $si = substr($h, 4 + $crc, $mpeg1 ? ($mono ? 17 : 32) : ($mono ? 9 : 17));
        $bs = ''; for ($i = 0, $l = strlen($si); $i < $l; $i++) $bs .= str_pad(decbin(ord($si[$i])), 8, '0', STR_PAD_LEFT);
        $p = $mpeg1 ? 9 + ($mono ? 5 : 3) + 4 * $nch : 8 + ($mono ? 1 : 2);
        $gr = $mpeg1 ? 2 : 1; $blk = $mpeg1 ? 59 : 63;
        $lv = 0; $bt = 0;
        for ($g = 0; $g < $gr; $g++) for ($c = 0; $c < $nch; $c++) {
            $p23 = bindec(substr($bs, $p, 12)); $bigv = bindec(substr($bs, $p + 12, 9)); $gg = bindec(substr($bs, $p + 21, 8));
            $bt += $p23;
            if ($bigv > 0 || $p23 > 30) $lv = max($lv, $gg);
            $p += $blk;
        }
        if ($n % BZ_SEEK_EVERY === 0) $seek[] = $pos;
        if (count($rates) < 3) $rates[$bri] = 1;
        $level[] = $lv; $bits[] = $bt;
        if (!$frameMs) $frameMs = ($mpeg1 ? 1152 : 576) / $sr * 1000;
        $pos += $len; $n++; $miss = 0;
    }
    fclose($fh);
    if ($n < 20) return null;
    // more than one bitrate = VBR: a browser or phone can only guess where a time is in it (tens of seconds off in a long one)
    return ['frameMs' => $frameMs, 'level' => $level, 'bits' => $bits, 'seek' => $seek, 'size' => $size, 'frames' => $n, 'vbr' => count($rates) > 1];
}

/** Find pauses: returns [speechStartMs, speechEndMs, [[startMs, endMs], ...]]. */
function bz_find_pauses(array $scan): array {
    $lv = $scan['level']; $n = count($lv); $fm = $scan['frameMs'];
    // Smooth over ~3 frames, then pick an adaptive threshold between the quiet floor and typical speech.
    $sm = [];
    for ($i = 0; $i < $n; $i++) { $a = 0; $c = 0; for ($j = max(0, $i - 1); $j <= min($n - 1, $i + 1); $j++) { $a += $lv[$j]; $c++; } $sm[] = $a / $c; }
    $sorted = $sm; sort($sorted);
    $q = fn($p) => $sorted[(int)min($n - 1, max(0, round($p * ($n - 1))))];
    $lo = $q(.04); $hi = $q(.6);
    $thr = $lo + max(4, ($hi - $lo) * .45);
    $quiet = array_map(fn($v) => $v < $thr, $sm);
    $first = 0; while ($first < $n && $quiet[$first]) $first++;
    $last = $n - 1; while ($last > 0 && $quiet[$last]) $last--;
    $minRun = (int)ceil(170 / $fm);
    $pauses = []; $i = $first;
    while ($i <= $last) {
        if (!$quiet[$i]) { $i++; continue; }
        $j = $i; while ($j <= $last && $quiet[$j]) $j++;
        if ($j - $i >= $minRun) $pauses[] = [$i * $fm, $j * $fm];
        $i = $j;
    }
    return [$first * $fm, ($last + 1) * $fm, $pauses];
}

/** Letter count of each ayah (diacritics removed); basmala stripped from ayah 1 except in al-Fatiha. */
function bz_ayah_weights(int $s): array {
    $count = BZ_AYAH_COUNT[$s - 1];
    $d = bz_quran_fetch('surah', $s, 'quran-uthmani');
    $w = array_fill(0, $count, 1.0);
    if ($d && count($d['ayahs']) === $count) {
        foreach ($d['ayahs'] as $i => $a) {
            $t = (string)$a['text'];
            if ($i === 0 && $s !== 1 && $s !== 9) $t = preg_replace('/^\x{FEFF}?(?:\S+\s+){4}/u', '', $t, 1) ?: $t;
            $t = preg_replace('/[\x{0610}-\x{061A}\x{064B}-\x{065F}\x{0670}\x{06D6}-\x{06ED}\s\x{0640}]/u', '', $t);
            $w[$i] = max(4, mb_strlen($t));
        }
    }
    return $w;
}

/**
 * Assign pauses to ayah boundaries. Returns [[startMs, endMs], ...] per ayah.
 * Cost per ayah = (ln(actual / expected))^2, with a bonus for long pauses at boundaries.
 */
function bz_align(int $s, float $t0, float $t1, array $pauses, array $w): array {
    $N = count($w); $K = count($pauses);
    $basW = ($s === 1 || $s === 9) ? 0 : 19.0; // letters in the basmala
    $sumW = array_sum($w);
    // Cut points: index 0 = speech start (no pause); 1..K = pauses.
    $cutEnd = [$t0]; $cutStart = [$t0]; $cutLen = [0];
    foreach ($pauses as $p) { $cutStart[] = $p[0]; $cutEnd[] = $p[1]; $cutLen[] = $p[1] - $p[0]; }
    $rate = max(20, ($t1 - $t0) / ($sumW + $basW)); // ms per letter, refined below
    $best = null;
    for ($pass = 0; $pass < 2; $pass++) {
        $INF = 1e18; $W = min($K + 1, 90);
        $f = array_fill(0, $K + 1, $INF); $from = [];
        // First ayah may start at speech start or after a pause (basmala / isti'adha before it).
        for ($j = 0; $j <= $K; $j++) {
            $pre = $cutStart[$j] - $t0; // audio before ayah 1
            if ($j === 0) $c = $basW ? 1.5 : 0;
            else {
                $exp = max(1500, ($basW ?: 8) * $rate);
                $c = min(abs(log(max(1, $pre) / $exp)), abs(log(max(1, $pre) / ($exp * 2.2)))) ** 2 * .8 + ($basW ? 0 : .8);
                if ($pre > $exp * 4) $c += 50;
            }
            $f[$j] = $c - ($j ? .35 * min($cutLen[$j], 1500) / 1000 : 0);
        }
        $from[0] = array_fill(0, $K + 1, -1);
        for ($k = 1; $k < $N; $k++) {
            $g = array_fill(0, $K + 1, $INF); $fr = array_fill(0, $K + 1, -1);
            $exp = $w[$k - 1] * $rate;
            for ($j = 1; $j <= $K; $j++) {
                $bestC = $INF; $bi = -1;
                for ($i = max(0, $j - $W); $i < $j; $i++) {
                    if ($f[$i] >= $INF) continue;
                    $dur = $cutStart[$j] - $cutEnd[$i];
                    if ($dur < 500) continue;
                    $c = $f[$i] + log($dur / $exp) ** 2;
                    if ($c < $bestC) { $bestC = $c; $bi = $i; }
                }
                if ($bi >= 0) { $g[$j] = $bestC - .35 * min($cutLen[$j], 1500) / 1000; $fr[$j] = $bi; }
            }
            $f = $g; $from[$k] = $fr;
        }
        $exp = $w[$N - 1] * $rate; $bestC = $INF; $bj = -1;
        foreach ($f as $j => $v) {
            if ($v >= $INF) continue;
            $dur = $t1 - $cutEnd[$j]; if ($dur < 400) continue;
            $c = $v + log($dur / $exp) ** 2;
            if ($c < $bestC) { $bestC = $c; $bj = $j; }
        }
        if ($bj < 0) break;
        $idx = [$bj];
        for ($k = $N - 1; $k >= 1; $k--) { $bj = $from[$k][$bj]; array_unshift($idx, $bj); }
        $best = $idx;
        // Re-estimate the reciting rate from the aligned ayahs, then run once more.
        $spoken = 0; for ($k = 0; $k < $N; $k++) { $spoken += ($k + 1 < $N ? $cutStart[$idx[$k + 1]] : $t1) - $cutEnd[$idx[$k]]; }
        $rate = max(20, $spoken / $sumW);
    }
    if (!$best) { // fallback: proportional split
        $out = []; $acc = $t0; $span = $t1 - $t0;
        foreach ($w as $x) { $d = $span * $x / $sumW; $out[] = [(int)$acc, (int)($acc + $d)]; $acc += $d; }
        return $out;
    }
    $out = [];
    for ($k = 0; $k < $N; $k++) {
        $st = $cutEnd[$best[$k]] - 140;
        $en = $k + 1 < $N ? min($cutStart[$best[$k + 1]] + 320, $cutEnd[$best[$k + 1]] - 140) : $t1 + 700;
        $out[] = [(int)max(0, $st), (int)$en];
    }
    return $out;
}

/* ---------------------------------------------------------------- official timings from mp3quran.net */

function bz_mp3quran_read_id(array $r): int {
    if (isset($r['readId'])) return (int)$r['readId'];
    $cache = bz_paths()['data'] . '/timings/mp3quran-reads.json';
    $reads = bz_read_json($cache);
    if (!$reads || filemtime($cache) < time() - 7 * DAY_IN_SECONDS) {
        $res = wp_remote_get('https://www.mp3quran.net/api/v3/ayat_timing/reads', ['timeout' => 12]);
        $j = is_wp_error($res) ? null : json_decode((string)wp_remote_retrieve_body($res), true);
        if (is_array($j)) { $reads = $j; bz_write_json($cache, $reads, false); }
    }
    if (!is_array($reads)) return 0;
    $slug = trim((string)parse_url($r['base'], PHP_URL_PATH), '/');
    foreach ($reads as $x) {
        $folder = (string)($x['folder_url'] ?? $x['server'] ?? '');
        $fp = trim((string)parse_url($folder, PHP_URL_PATH), '/');
        if ($fp !== '' && ($fp === $slug || str_ends_with($slug, $fp) || str_ends_with($fp, $slug))) return (int)($x['id'] ?? 0);
        if (!empty($r['name']) && isset($x['name']) && mb_strpos((string)$x['name'], $r['name']) !== false) return (int)($x['id'] ?? 0);
    }
    return 0;
}
function bz_mp3quran_timing(array $r, int $s): ?array {
    $id = bz_mp3quran_read_id($r); if (!$id) return null;
    $res = wp_remote_get('https://www.mp3quran.net/api/v3/ayat_timing?surah=' . $s . '&read=' . $id, ['timeout' => 15]);
    $j = is_wp_error($res) ? null : json_decode((string)wp_remote_retrieve_body($res), true);
    if (!is_array($j)) return null;
    $out = [];
    foreach ($j as $x) { $a = (int)($x['ayah'] ?? 0); if ($a >= 1) $out[$a - 1] = [(int)$x['start_time'], (int)$x['end_time']]; }
    if (count($out) !== BZ_AYAH_COUNT[$s - 1]) return null;
    ksort($out);
    return array_values($out);
}

/** Official timings must describe THIS file: increasing, and ending where the recording ends. */
function bz_timing_fits(array $ayahs, float $durMs): bool {
    $prev = -1;
    foreach ($ayahs as $a) { if ($a[0] < $prev || $a[1] <= $a[0]) return false; $prev = $a[0]; }
    $end = end($ayahs)[1];
    return $end <= $durMs + 2500 && $end >= $durMs - max(4000, $durMs * .04);
}

/* ---------------------------------------------------------------- build / slice */

/** Download, scan and align one surah. Stores and returns the timing record. */
function bz_timing_build(string $id, int $s, bool $force = false): array {
    $recs = bz_surah_reciters();
    if (!isset($recs[$id]) || $s < 1 || $s > 114) throw new RuntimeException('bad_request');
    if (!$force && ($t = bz_timing_get($id, $s))) return $t;
    $r = $recs[$id];
    // Never let requests queue up behind a long download (that would tie up every PHP worker and take the site down).
    $lock = fopen(bz_timing_dir($id) . '/.lock-' . $s, 'c');
    if ($lock && !flock($lock, LOCK_EX | LOCK_NB)) { fclose($lock); throw new RuntimeException('busy'); }
    try {
        if (!$force && ($t = bz_timing_get($id, $s))) return $t;
        @set_time_limit(600); ignore_user_abort(true);
        $tmp = bz_timing_dir($id) . '/' . $s . '-' . wp_generate_password(6, false) . '.part';
        $res = wp_remote_get(bz_surah_url($r, $s), ['timeout' => 420, 'stream' => true, 'filename' => $tmp]);
        $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res);
        if ($code !== 200 || !is_file($tmp) || filesize($tmp) < 10000) { @unlink($tmp); throw new RuntimeException('audio_unavailable'); }
        $scan = bz_mp3_scan($tmp);
        @unlink($tmp);
        if (!$scan) throw new RuntimeException('audio_unreadable');
        [$t0, $t1, $pauses] = bz_find_pauses($scan);
        $src = 'auto'; $ayahs = bz_mp3quran_timing($r, $s);
        // Official timings may belong to another edition of the recording (different file/offset):
        // accept them only if their ayah starts actually land in pauses of THIS file.
        $dur0 = $scan['frames'] * $scan['frameMs'];
        if ($ayahs && bz_timing_fits($ayahs, $dur0)) $src = 'mp3quran';
        else { $src = 'fast'; $ayahs = bz_align($s, $t0, $t1, $pauses, bz_ayah_weights($s)); } // provisional; the dashboard refines it
        $dur = (int)round($scan['frames'] * $scan['frameMs']);
        $rec = ['v' => 1, 'surah' => $s, 'src' => $src, 'at' => gmdate(DATE_ATOM), 'duration' => $dur, 'frameMs' => $scan['frameMs'],
            'every' => BZ_SEEK_EVERY, 'size' => $scan['size'], 'url' => bz_surah_url($r, $s), 'seek' => $scan['seek'],
            'ayahs' => array_map(fn($a) => [max(0, min($dur, (int)$a[0])), max(0, min($dur, (int)$a[1]))], $ayahs)];
        bz_write_json(bz_timing_file($id, $s), $rec, false);
        bz_read_index_touch();
        bz_clear_ayah_slices($id, $s);
        return $rec;
    } finally {
        if ($lock) { flock($lock, LOCK_UN); fclose($lock); @unlink(bz_timing_dir($id) . '/.lock-' . $s); }
    }
}
function bz_clear_ayah_slices(string $id, int $s, ?int $only = null): void {
    $dir = bz_paths()['data'] . '/ayah-cache/sr-' . $id;
    foreach ((array)glob($dir . '/' . str_pad((string)$s, 3, '0', STR_PAD_LEFT) . '*.mp3') as $f) {
        if ($only === null || basename($f) === str_pad((string)$s, 3, '0', STR_PAD_LEFT) . str_pad((string)$only, 3, '0', STR_PAD_LEFT) . '.mp3') @unlink($f);
    }
}

/** Byte range [from, to] covering [startMs, endMs] using the seek table. */
function bz_timing_bytes(array $t, int $startMs, int $endMs): array {
    $per = $t['frameMs'] * $t['every'];
    $i0 = max(0, (int)floor($startMs / $per)); $i1 = (int)ceil($endMs / $per);
    $seek = $t['seek'];
    $from = $seek[min($i0, count($seek) - 1)];
    $to = $i1 < count($seek) ? $seek[$i1] - 1 : $t['size'] - 1;
    return [$from, max($from, $to)];
}

/**
 * Path of a cached MP3 holding ayah $a (or the continuous passage $a..$to, cut once from the surah file so
 * several ayahs play exactly as in the original recording, with no gaps). Created on first use.
 */
function bz_ayah_slice(string $id, int $s, int $a, int $to = 0): string {
    $to = max($a, $to ?: $a);
    $dir = bz_paths()['data'] . '/ayah-cache/sr-' . $id;
    $name = str_pad((string)$s, 3, '0', STR_PAD_LEFT) . str_pad((string)$a, 3, '0', STR_PAD_LEFT) . ($to > $a ? '-' . $to : '');
    $file = $dir . '/' . $name . '.mp3';
    if (is_file($file) && filesize($file) > 512) return $file;
    // Visitors only use surahs already prepared from the dashboard — building one can take minutes.
    $t = bz_timing_get($id, $s);
    if (!$t) throw new RuntimeException('not_ready');
    if ($a < 1 || $to > count($t['ayahs'])) throw new RuntimeException('bad_request');
    [$from, $end] = bz_timing_bytes($t, $t['ayahs'][$a - 1][0], $t['ayahs'][$to - 1][1]);
    $res = wp_remote_get($t['url'], ['timeout' => 25, 'headers' => ['Range' => "bytes=$from-$end"]]);
    $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res);
    $body = is_wp_error($res) ? '' : (string)wp_remote_retrieve_body($res);
    if ($code === 200 && strlen($body) > $end) $body = substr($body, $from, $end - $from + 1); // server ignored Range
    elseif ($code !== 206) throw new RuntimeException('audio_unavailable');
    if (strlen($body) < 512) throw new RuntimeException('audio_unavailable');
    if (!is_dir($dir)) wp_mkdir_p($dir);
    file_put_contents($file, $body, LOCK_EX);
    // Keep the passage cache bounded (single ayahs are kept; long passages are pruned oldest-first).
    $multi = glob($dir . '/*-*.mp3') ?: [];
    if (count($multi) > 300) { usort($multi, fn($x, $y) => filemtime($x) <=> filemtime($y)); foreach (array_slice($multi, 0, 100) as $f) @unlink($f); }
    return $file;
}

/** Public: ayah times of a surah, so the player can follow each ayah inside a continuous passage. */
function bz_api_ayah_times(): void {
    $id = substr((string)bz_in('r', ''), 3); $s = (int)bz_in('s', 0);
    if (!isset(bz_surah_reciters()[$id])) bz_err('bad_request', 422);
    $t = bz_timing_get($id, $s);
    if (!$t) bz_err('not_ready', 404);
    header('Cache-Control: public, max-age=600');
    bz_out(['ok' => true, 'per' => $t['frameMs'] * $t['every'], 'ayahs' => $t['ayahs'], 'words' => $t['words'] ?? null, 'url' => $t['url'] ?? '', 'at' => $t['at'] ?? 0]);
}

/** Serve ayah audio for a whole-surah reciter (r = "sr:<id>"). */
function bz_serve_surah_reciter_ayah(string $id, int $s, int $a, int $to): void {
    if (!isset(bz_surah_reciters()[$id])) bz_err('bad_request', 422);
    try { $file = bz_ayah_slice($id, $s, $a, $to); }
    catch (RuntimeException $e) { $m = $e->getMessage(); bz_err($m, $m === 'bad_request' ? 422 : ($m === 'not_ready' ? 404 : 502)); }
    nocache_headers();
    header_remove('Cache-Control'); header_remove('Expires'); header_remove('Pragma');
    header('Content-Type: audio/mpeg');
    header('Cache-Control: public, max-age=86400');
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}

/* ---------------------------------------------------------------- dashboard API */

function bz_api_timing_status(): void {
    $out = [];
    foreach (bz_surah_reciters() as $id => $r) {
        $done = [];
        foreach ((array)glob(bz_timing_dir($id) . '/*.json') as $f) {
            $t = bz_read_json($f); if (!$t || empty($t['surah'])) continue;
            $done[(int)$t['surah']] = ['src' => $t['src'], 'at' => $t['at'] ?? 0, 'duration' => $t['duration'] ?? 0];
        }
        $out[] = ['id' => $id, 'name' => $r['name'], 'base' => $r['base'], 'builtin' => !empty($r['builtin']), 'qf' => !empty($r['qf']), 'only' => array_values($r['only'] ?? []), 'surahs' => (object)$done];
    }
    bz_out(['ok' => true, 'reciters' => $out, 'counts' => BZ_AYAH_COUNT]);
}
function bz_api_timing_get(): void {
    $id = (string)bz_in('id', ''); $s = (int)bz_in('s', 0);
    try { $t = bz_timing_build($id, $s, bz_in('force', '') === '1'); }
    catch (RuntimeException $e) { bz_err($e->getMessage(), $e->getMessage() === 'bad_request' ? 422 : 502); }
    if (bz_in('force', '') === '1') bz_audit('timing', 'إعادة تقطيع سورة ' . $s . ' — ' . (bz_surah_reciters()[$id]['name'] ?? $id));
    if (bz_in('seek', '') !== '1') unset($t['seek']);
    bz_out(['ok' => true, 'timing' => $t]);
}
function bz_api_timing_save(): void {
    $id = (string)bz_in('id', ''); $s = (int)bz_in('s', 0);
    $t = bz_timing_get($id, $s); if (!$t) bz_err('not_found', 404);
    $ayahs = json_decode((string)bz_in('ayahs', ''), true);
    if (!is_array($ayahs) || count($ayahs) !== count($t['ayahs'])) bz_err('bad_request', 422);
    $changed = [];
    foreach ($ayahs as $i => $a) {
        $v = [max(0, min($t['duration'], (int)($a[0] ?? 0))), max(0, min($t['duration'], (int)($a[1] ?? 0)))];
        if ($v[1] <= $v[0]) bz_err('bad_request', 422);
        if ($v !== $t['ayahs'][$i]) $changed[] = $i + 1;
        $t['ayahs'][$i] = $v;
    }
    $src = (string)bz_in('src', '');
    $prevSrc = (string)($t['src'] ?? '');
    $t['src'] = in_array($src, ['auto', 'ai'], true) ? $src : 'manual'; $t['at'] = gmdate(DATE_ATOM);
    bz_read_index_touch();
    // Small hand corrections on an AI-checked surah keep it marked as AI-checked (purple), noting the edit.
    if ($t['src'] === 'manual' && $prevSrc === 'ai') { $t['src'] = 'ai'; $t['edited'] = true; } elseif ($t['src'] !== 'manual') unset($t['edited']);
    if ($src === 'auto' || $src === 'ai') { $w = json_decode((string)bz_in('weak', '[]'), true); $t['weak'] = is_array($w) ? array_values(array_map('intval', $w)) : []; $rp = json_decode((string)bz_in('repeats', '[]'), true); $t['repeats'] = is_array($rp) ? array_values(array_map('intval', $rp)) : []; }
    // Word start times (AI only): per ayah [[letterFraction×1000, ms], …] — used by the word-by-word animation.
    if ($src === 'ai') { $wd = json_decode((string)bz_in('words', ''), true); if (is_array($wd) && count($wd) === count($t['ayahs'])) $t['words'] = array_map(fn($a) => array_values(array_map(fn($p) => [(int)($p[0] ?? 0), (int)($p[1] ?? 0)], (array)$a)), $wd); }
    elseif ($src === 'auto') unset($t['words']);
    else $t['weak'] = array_values(array_diff((array)($t['weak'] ?? []), $changed));
    bz_write_json(bz_timing_file($id, $s), $t, false);
    foreach ($changed as $a) bz_clear_ayah_slices($id, $s, $a);
    if ($changed) foreach ((array)glob(bz_paths()['data'] . '/ayah-cache/sr-' . $id . '/' . str_pad((string)$s, 3, '0', STR_PAD_LEFT) . '*-*.mp3') as $f) @unlink($f);
    if ($src !== 'auto' && $src !== 'ai') bz_audit('timing', 'تعديل توقيت ' . count($changed) . ' آية — سورة ' . $s . ' — ' . (bz_surah_reciters()[$id]['name'] ?? $id));
    bz_out(['ok' => true, 'changed' => $changed]);
}

/** Drop stored timings made by the first (unreliable) version so they are rebuilt with the current algorithm. */
function bz_timing_reset_auto(): void {
    $root = bz_paths()['data'];
    foreach ((array)glob($root . '/timings/*/*.json') as $f) {
        $t = bz_read_json($f); if (!$t) continue; // v2.5.0 cuts were unreliable: rebuild all of them
        @unlink($f);
        $id = basename(dirname($f)); $s = str_pad((string)(int)($t['surah'] ?? 0), 3, '0', STR_PAD_LEFT);
        foreach ((array)glob($root . '/ayah-cache/sr-' . $id . '/' . $s . '*.mp3') as $m) @unlink($m);
    }
}

/** Dashboard: a byte range of a surah file (frame-aligned via the seek table), so the browser can decode it. */
function bz_api_surah_bytes(): void {
    $id = (string)bz_in('id', ''); $s = (int)bz_in('s', 0);
    $t = bz_timing_get($id, $s); if (!$t) bz_err('not_found', 404);
    $from = max(0, (int)bz_in('from', 0)); $to = min($t['size'] - 1, (int)bz_in('to', 0));
    if ($to < $from || $to - $from > 12 * MB_IN_BYTES) bz_err('bad_request', 422);
    @set_time_limit(120);
    $res = wp_remote_get($t['url'], ['timeout' => 90, 'headers' => ['Range' => "bytes=$from-$to"]]);
    $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res);
    $body = is_wp_error($res) ? '' : (string)wp_remote_retrieve_body($res);
    if ($code === 200 && strlen($body) > $to) $body = substr($body, $from, $to - $from + 1);
    elseif ($code !== 206) bz_err('audio_unavailable', 502);
    nocache_headers();
    header('Content-Type: audio/mpeg');
    header('Content-Length: ' . strlen($body));
    echo $body;
    exit;
}

/** One-time: start existing automatic cuts 0.3 s earlier so no ayah clips its first word (hand-edited surahs untouched). */
function bz_timing_pad_starts(): void {
    $root = bz_paths()['data'];
    foreach ((array)glob($root . '/timings/*/*.json') as $f) {
        $t = bz_read_json($f);
        if (!$t || empty($t['ayahs']) || !in_array($t['src'] ?? '', ['auto', 'ai', 'fast'], true) || !empty($t['edited'])) continue;
        foreach ($t['ayahs'] as $i => $a) {
            $floor = $i > 0 ? (int)$t['ayahs'][$i - 1][0] + 400 : 0;
            $t['ayahs'][$i][0] = max($floor, (int)$a[0] - 300);
        }
        bz_write_json($f, $t, false);
        $id = basename(dirname($f)); $sn = str_pad((string)(int)($t['surah'] ?? 0), 3, '0', STR_PAD_LEFT);
        foreach ((array)glob($root . '/ayah-cache/sr-' . $id . '/' . $sn . '*.mp3') as $m) @unlink($m);
    }
}

/** One-time: results of the first AI version (before the frame-rate fix) go back to "auto" so they get re-checked. */
function bz_timing_requeue_ai(): void {
    foreach ((array)glob(bz_paths()['data'] . '/timings/*/*.json') as $f) {
        $t = bz_read_json($f);
        if (!$t || ($t['src'] ?? '') !== 'ai' || !empty($t['edited'])) continue;
        $t['src'] = 'auto'; $t['weak'] = []; $t['repeats'] = [];
        bz_write_json($f, $t, false);
    }
}

/* ---------------------------------------------------------------- read-along index & uploaded recitations */

/** Small index of what can be read along: {"sr": {"badr": [1, 2, …]}, "tracks": {"<id>": [surah, from, to]}}. */
function bz_read_index(bool $rebuild = false): array {
    $file = bz_paths()['data'] . '/timings/index.json';
    $ix = $rebuild ? null : bz_read_json($file);
    if (is_array($ix) && isset($ix['sr'], $ix['tracks']) && ($ix['v'] ?? '') === BZ_VERSION) return $ix;
    $ix = ['sr' => [], 'tracks' => [], 'v' => BZ_VERSION];
    foreach (array_keys(bz_surah_reciters()) as $id) {
        foreach ((array)glob(bz_timing_dir($id) . '/*.json') as $f) {
            $t = bz_read_json($f);
            if ($t && !empty($t['surah']) && in_array($t['src'] ?? '', ['ai', 'auto', 'manual', 'mp3quran'], true)) $ix['sr'][$id][] = (int)$t['surah'];
            if ($t && !empty($t['surah']) && !empty($t['duration'])) $ix['dur'][$id][(int)$t['surah']] = (int)round($t['duration'] / 1000);
        }
        if (!empty($ix['sr'][$id])) sort($ix['sr'][$id]);
    }
    foreach ((array)glob(bz_paths()['data'] . '/timings/tracks/*.json') as $f) {
        if (preg_match('/\.(scan|fast)\.json$/', $f)) continue;
        $t = bz_read_json($f); if (!$t || empty($t['ayahs'])) continue;
        $t = bz_track_clean_extra($t);
        $tid = basename($f, '.json'); $sc = bz_read_json(bz_paths()['data'] . '/timings/tracks/' . $tid . '.scan.json');
        $ix['tracks'][$tid] = [(int)$t['surah'], (int)$t['ayahs'][0][0], (int)end($t['ayahs'])[0]];
        if ($sc && !bz_track_is_mp3($sc) && !bz_track_fast($tid)) $ix['tracks'][$tid][] = 1; // m4a… without a fast MP3 copy yet
        // the other surahs of the same recording (a whole juz…): each one is listed on its own as "<id>__s<surah>",
        // so «آية اليوم», «اقرأ واستمع» and the maker find every surah of it, not only the first
        foreach ((array)($t['extra'] ?? []) as $x) {
            if (empty($x['surah']) || empty($x['ayahs'])) continue;
            $ix['tracks'][$tid . '__s' . (int)$x['surah']] = [(int)$x['surah'], (int)$x['ayahs'][0][0], (int)end($x['ayahs'])[0]];
            if (isset($ix['tracks'][$tid][3])) $ix['tracks'][$tid . '__s' . (int)$x['surah']][] = 1;
        }
        // a whole juz… with a surah missing between two that were heard (the quick scan passed over it): listed, so the
        // dashboard can analyse it again (the new analysis looks for the missing surahs in that time)
        $sp = [];
        foreach (array_merge([['surah' => (int)$t['surah'], 'ayahs' => $t['ayahs']]], (array)($t['extra'] ?? [])) as $x) {
            if (empty($x['ayahs']) || count($x['ayahs']) < 3) continue;
            $sp[] = [(int)$x['surah'], (int)min(array_map(fn($y) => (int)$y[1], $x['ayahs'])), (int)max(array_map(fn($y) => (int)$y[2], $x['ayahs']))];
        }
        usort($sp, fn($a, $b) => $a[1] <=> $b[1]); $have = array_column($sp, 0); $miss = [];
        for ($i = 0; $i + 1 < count($sp); $i++) {
            [$s1, , $e1] = $sp[$i]; [$s2, $b2] = [$sp[$i + 1][0], $sp[$i + 1][1]];
            if ($b2 - $e1 < 45000 || $s2 - $s1 < 2 || $s2 - $s1 > 6) continue;
            for ($s = $s1 + 1; $s < $s2; $s++) if (!in_array($s, $have, true)) $miss[] = $s;
        }
        if ($miss && empty($t['gapsChecked'])) $ix['gaps'][$tid] = $miss;
        // a VBR recording with its exact (constant-bitrate) copy: the site and the app play that one, so starting in the
        // middle (resume, «أكمل التلاوة من هنا», a surah in «سور هذه التلاوة») lands on the right second
        $fj = bz_read_json(bz_paths()['data'] . '/timings/tracks/' . $tid . '.fast.json');
        if ($fj && !empty($fj['play']) && is_file(bz_paths()['data'] . '/timings/tracks/' . $tid . '.fast.mp3')) $ix['play'][$tid] = (int)strtotime((string)($fj['at'] ?? 'now'));
    }
    if (!is_dir(dirname($file))) wp_mkdir_p(dirname($file));
    bz_write_json($file, $ix, false);
    return $ix;
}
/**
 * The other surahs the analysis heard in a recording, checked: a «surah» of one or two ayahs, or one that sits inside
 * the time of another surah, is a phrase that sounds like it (a single ayah of Yusuf inside Surah Ghafir…), not a
 * surah of its own — it is dropped, so «سور هذه التلاوة» and the recording's name list only the real ones.
 */
function bz_track_clean_extra(array $t): array {
    if (empty($t['extra']) || empty($t['ayahs'])) return $t;
    $span = fn($a) => [(int)min(array_map(fn($x) => (int)($x[1] ?? 0), $a)), (int)max(array_map(fn($x) => (int)($x[2] ?? 0), $a))];
    $kept = [$span($t['ayahs'])]; $out = [];
    $ex = array_values(array_filter((array)$t['extra'], fn($x) => !empty($x['surah']) && !empty($x['ayahs']) && is_array($x['ayahs'])));
    usort($ex, fn($a, $b) => $span($a['ayahs'])[0] <=> $span($b['ayahs'])[0]);
    foreach ($ex as $x) {
        if (count(array_unique(array_map(fn($y) => (int)$y[0], $x['ayahs']))) < 3) continue;
        [$st, $en] = $span($x['ayahs']); $inside = false;
        foreach ($kept as [$a, $b]) if ($st >= $a - 1000 && $st < $b - 2000) { $inside = true; break; }
        if ($inside) continue;
        $kept[] = [$st, $en]; $out[] = $x;
    }
    $t['extra'] = $out;
    return $t;
}
/** On a new version: recordings named after several surahs re-checked with the cleaner (a wrong «غافر – إبراهيم» becomes «غافر»). */
function bz_tracks_fix_parts_names(): void {
    bz_locked('content', function () {
        $d = bz_content(); $n = 0;
        foreach ($d['recitations'] as &$t) {
            $tm = bz_read_json(bz_track_timing_file((string)$t['id'])); if (!$tm || empty($tm['extra'])) continue;
            $old = bz_track_parts_name($tm, true); $new = bz_track_parts_name($tm);
            if ($old !== $new && (string)($t['surah'] ?? '') === $old) { $t['surah'] = $new; $n++; }
        }
        unset($t);
        if ($n) bz_save_content($d);
    });
}
function bz_read_index_touch(): void { @unlink(bz_paths()['data'] . '/timings/index.json'); }

/** Timings of a recitation, or of one surah inside it ("<id>__s<surah>"): [real id, timings with that surah as the main one]. */
function bz_track_part(string $id): array {
    $sn = 0; if (preg_match('/^(.+)__s(\d{1,3})$/', $id, $m)) { $id = $m[1]; $sn = (int)$m[2]; }
    $t = $id ? bz_read_json(bz_track_timing_file($id)) : null;
    if ($t) $t = bz_track_clean_extra($t);
    if (!$t || !$sn || (int)($t['surah'] ?? 0) === $sn) return [$id, $t];
    foreach ((array)($t['extra'] ?? []) as $x) if ((int)($x['surah'] ?? 0) === $sn && !empty($x['ayahs']))
        return [$id, ['surah' => $sn, 'ayahs' => $x['ayahs'], 'words' => $x['words'] ?? null, 'extra' => [], 'src' => $t['src'] ?? 'ai', 'at' => $t['at'] ?? '']];
    return [$id, null];
}
function bz_track_timing_file(string $id): string {
    $d = bz_paths()['data'] . '/timings/tracks'; if (!is_dir($d)) wp_mkdir_p($d);
    return $d . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $id) . '.json';
}
/** Public: ayah & word times of an uploaded recitation. */
function bz_api_track_times(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    [$id, $t] = bz_track_part($id);
    if (!$t || empty($t['ayahs'])) bz_err('not_ready', 404);
    $c = bz_read_json(preg_replace('/\.json$/', '.scan.json', bz_track_timing_file($id)));
    if ($c && !bz_track_is_mp3($c) && !bz_track_fast($id)) { $t['whole'] = true; $t['url'] = (string)$c['url']; }
    header('Cache-Control: public, max-age=600');
    bz_out(['ok' => true] + $t);
}
/** Dashboard: save AI timings of an uploaded recitation. ayahs = [[ayahNumber, startMs, endMs], …] */
function bz_api_track_timing_save(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    $track = null; foreach (bz_content()['recitations'] as $r) if ((string)$r['id'] === $id) $track = $r;
    if (!$track) bz_err('not_found', 404);
    if (bz_in('delete', '') === '1') { @unlink(bz_track_timing_file($id)); bz_read_index_touch(); bz_out(['ok' => true]); }
    $surah = (int)bz_in('surah', 0); $ay = json_decode((string)bz_in('ayahs', ''), true); $wd = json_decode((string)bz_in('words', ''), true);
    if ($surah < 1 || $surah > 114 || !is_array($ay) || !$ay) bz_err('bad_request', 422);
    $out = [];
    foreach ($ay as $a) { $n = (int)($a[0] ?? 0); if ($n < 1 || $n > BZ_AYAH_COUNT[$surah - 1]) bz_err('bad_request', 422); $out[] = [$n, max(0, (int)$a[1]), max(0, (int)$a[2])]; }
    $words = is_array($wd) && count($wd) === count($out) ? array_map(fn($x) => array_values(array_map(fn($p) => [(int)($p[0] ?? 0), (int)($p[1] ?? 0)], (array)$x)), $wd) : null;
    // the other surahs of the same recording (a prayer that goes on to the next surah, a whole juz…): [{surah, ayahs, words}]
    $extra = [];
    foreach ((array)json_decode((string)bz_in('extra', '[]'), true) as $x) {
        $xs = (int)($x['surah'] ?? 0); if ($xs < 1 || $xs > 114 || $xs === $surah || empty($x['ayahs']) || !is_array($x['ayahs'])) continue;
        $xa = [];
        foreach ($x['ayahs'] as $a) { $n = (int)($a[0] ?? 0); if ($n >= 1 && $n <= BZ_AYAH_COUNT[$xs - 1]) $xa[] = [$n, max(0, (int)($a[1] ?? 0)), max(0, (int)($a[2] ?? 0))]; }
        if (!$xa) continue;
        $xw = is_array($x['words'] ?? null) && count($x['words']) === count($xa) ? array_map(fn($w) => array_values(array_map(fn($p) => [(int)($p[0] ?? 0), (int)($p[1] ?? 0)], (array)$w)), $x['words']) : null;
        $extra[] = ['surah' => $xs, 'ayahs' => $xa, 'words' => $xw];
        if (count($extra) >= 40) break;
    }
    // al-Fatiha of a prayer recording, one entry per rak'ah: [{ayahs, words}] — apart from «extra», so it never names the
    // recording or lists it among its surahs; the clip maker shows its ayahs like the others
    $fat = [];
    foreach ((array)json_decode((string)bz_in('fatiha', '[]'), true) as $x) {
        if (empty($x['ayahs']) || !is_array($x['ayahs'])) continue;
        $xa = [];
        foreach ($x['ayahs'] as $a) { $n = (int)($a[0] ?? 0); if ($n >= 1 && $n <= 7) $xa[] = [$n, max(0, (int)($a[1] ?? 0)), max(0, (int)($a[2] ?? 0))]; }
        if (count($xa) < 2) continue;
        $xw = is_array($x['words'] ?? null) && count($x['words']) === count($xa) ? array_map(fn($w) => array_values(array_map(fn($p) => [(int)($p[0] ?? 0), (int)($p[1] ?? 0)], (array)$w)), $x['words']) : null;
        $fat[] = ['ayahs' => $xa, 'words' => $xw];
        if (count($fat) >= 6) break;
    }
    if ($surah === 1) $fat = [];
    $extra = bz_track_clean_extra(['ayahs' => $out, 'extra' => $extra])['extra'];
    bz_write_json(bz_track_timing_file($id), ['surah' => $surah, 'ayahs' => $out, 'words' => $words, 'extra' => $extra, 'fatiha' => $fat, 'src' => (string)bz_in('src', 'ai') === 'manual' ? 'manual' : 'ai', 'gapsChecked' => true, 'at' => gmdate(DATE_ATOM)], false);
    if (bz_in('classify', '') === '1') bz_track_classify($id, $surah, (string)bz_in('surahName', ''), json_decode((string)bz_in('tags', '[]'), true), (int)bz_in('durationSec', 0), mb_substr(trim(wp_strip_all_tags((string)bz_in('setTitle', ''))), 0, 160));
    bz_read_index_touch();
    bz_audit('timing', 'تجهيز وضع القراءة لتلاوة: ' . ($track['title'] ?? $id));
    bz_out(['ok' => true, 'revs' => bz_section_revs(bz_content())]);
}

/** Local file path of a recitation's audio (inside this WordPress install), or '' when it is external. */
function bz_track_local_path(string $audio): string {
    $audio = trim($audio); if ($audio === '') return '';
    $home = wp_parse_url(home_url('/'));
    if (preg_match('~^https?://~i', $audio)) {
        $u = wp_parse_url($audio);
        if (strcasecmp($u['host'] ?? '', $home['host'] ?? '') !== 0) return '';
        $rel = rawurldecode(substr($u['path'] ?? '', strlen(rtrim($home['path'] ?? '', '/'))));
    } else $rel = rawurldecode($audio);
    $p = realpath(ABSPATH . ltrim($rel, '/'));
    if (!$p || !is_file($p)) return '';
    // only audio/video files inside the uploads folder — never the site's data (admin.json…), wp-config.php or code
    $up = realpath(wp_upload_dir(null, false)['basedir']); $data = realpath(bz_paths()['data']);
    if (!$up || strpos($p, $up . DIRECTORY_SEPARATOR) !== 0) return '';
    if ($data && strpos($p, $data . DIRECTORY_SEPARATOR) === 0) return '';
    if (!preg_match('/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm|mp4|m4v|mov)$/i', $p)) return '';
    return $p;
}
/** Dashboard: frame/seek table of a recitation's MP3 so the browser can decode it piece by piece. */
function bz_api_track_scan(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    $track = null; foreach (bz_content()['recitations'] as $r) if ((string)$r['id'] === $id) $track = $r;
    if (!$track || empty($track['audio'])) bz_err('not_found', 404);
    $cache = preg_replace('/\.json$/', '.scan.json', bz_track_timing_file($id));
    $c = bz_read_json($cache);
    if ($c && ($c['audio'] ?? '') === $track['audio'] && (array_key_exists('vbr', $c) || empty($c['mp3']))) bz_out(['ok' => true, 'scan' => $c]);
    @set_time_limit(600);
    $url = preg_match('~^https?://~i', $track['audio']) ? $track['audio'] : home_url('/' . ltrim(implode('/', array_map('rawurlencode', explode('/', $track['audio']))), '/'));
    $local = bz_track_local_path($track['audio']); $tmp = '';
    if (!$local) {
        $tmp = bz_paths()['data'] . '/timings/tracks/' . $id . '-' . wp_generate_password(6, false) . '.part';
        $res = wp_remote_get($url, ['timeout' => 420, 'stream' => true, 'filename' => $tmp]);
        if (is_wp_error($res) || (int)wp_remote_retrieve_response_code($res) !== 200) { @unlink($tmp); bz_err('audio_unavailable', 502); }
        $local = $tmp;
    }
    $scan = bz_mp3_scan($local);
    $fsize = (int)@filesize($local);
    if ($tmp) @unlink($tmp);
    // Not a plain MP3 (m4a, mp4, wav…): the dashboard downloads it whole and lets the browser decode it.
    if (!$scan || $scan['frames'] < 50) $scan = ['frameMs' => 0, 'size' => $fsize, 'seek' => [], 'frames' => 0];
    $c = ['audio' => $track['audio'], 'url' => $url, 'mp3' => $scan['frames'] > 0 && bz_track_is_mp3(['audio' => $track['audio'], 'url' => $url, 'seek' => [1], 'frameMs' => 1]), 'frameMs' => $scan['frameMs'], 'every' => BZ_SEEK_EVERY, 'size' => $scan['size'], 'seek' => $scan['seek'],
        'duration' => (int)round($scan['frames'] * $scan['frameMs']), 'surah' => (int)($track['surahNumber'] ?? 0), 'vbr' => !empty($scan['vbr'])];
    bz_write_json($cache, $c, false);
    bz_read_index_touch();
    bz_out(['ok' => true, 'scan' => $c]);
}
/** Public: the exact playback copy of a VBR recitation (constant bitrate), streamed with Range support. */
function bz_api_track_audio(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    $f = $id ? bz_track_fast($id) : null;
    if (!$f || !is_file($f['path'])) bz_err('not_found', 404);
    $path = $f['path']; $size = (int)filesize($path); $from = 0; $to = $size - 1;
    while (ob_get_level() > 0) @ob_end_clean();
    header('Content-Type: audio/mpeg'); header('Accept-Ranges: bytes');
    header('Cache-Control: public, max-age=2592000, immutable'); header('Access-Control-Allow-Origin: *');
    if (preg_match('/bytes=(\d*)-(\d*)/', (string)($_SERVER['HTTP_RANGE'] ?? ''), $m)) {
        if ($m[1] === '' && $m[2] !== '') { $from = max(0, $size - (int)$m[2]); } else { $from = (int)$m[1]; if ($m[2] !== '') $to = min($to, (int)$m[2]); }
        if ($from > $to || $from >= $size) { header('HTTP/1.1 416 Range Not Satisfiable'); header("Content-Range: bytes */$size"); exit; }
        header('HTTP/1.1 206 Partial Content'); header("Content-Range: bytes $from-$to/$size");
    }
    header('Content-Length: ' . ($to - $from + 1));
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'HEAD') exit;
    $fh = fopen($path, 'rb'); fseek($fh, $from); $left = $to - $from + 1;
    while ($left > 0 && !feof($fh)) { $chunk = fread($fh, min(262144, $left)); if ($chunk === false || $chunk === '') break; echo $chunk; $left -= strlen($chunk); @flush(); if (connection_aborted()) break; }
    fclose($fh); exit;
}
/** Dashboard: a byte range of a recitation's audio (when the browser cannot read it directly). */
function bz_api_track_bytes(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    $c = bz_read_json(preg_replace('/\.json$/', '.scan.json', bz_track_timing_file($id)));
    if (!$c) bz_err('not_found', 404);
    $from = max(0, (int)bz_in('from', 0)); $to = min($c['size'] - 1, (int)bz_in('to', 0));
    if ($to < $from || $to - $from > 12 * MB_IN_BYTES) bz_err('bad_request', 422);
    $local = bz_track_local_path($c['audio']);
    if ($local) { $fh = fopen($local, 'rb'); fseek($fh, $from); $body = (string)fread($fh, $to - $from + 1); fclose($fh); }
    else {
        $res = wp_remote_get($c['url'], ['timeout' => 90, 'headers' => ['Range' => "bytes=$from-$to"]]);
        $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res); $body = is_wp_error($res) ? '' : (string)wp_remote_retrieve_body($res);
        if ($code === 200 && strlen($body) > $to) $body = substr($body, $from, $to - $from + 1); elseif ($code !== 206) bz_err('audio_unavailable', 502);
    }
    nocache_headers(); header('Content-Type: audio/mpeg'); header('Content-Length: ' . strlen($body)); echo $body; exit;
}

/**
 * Public: a cut of an uploaded recitation from ayah $from to ayah $to (continuous, as recited), for ayah of the day
 * and social clips. Header X-BZ-Start = position (ms) in the full recording where the cut begins.
 */
function bz_api_track_clip(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    [$id, $tm] = bz_track_part($id);
    $c = $id ? bz_read_json(preg_replace('/\.json$/', '.scan.json', bz_track_timing_file($id))) : null;
    if (!$tm || !$c || empty($tm['ayahs'])) bz_err('not_ready', 404);
    $fast = bz_track_fast($id); $fastPath = '';
    if ($fast) { $c = $fast; $fastPath = $fast['path']; }
    $from = (int)bz_in('from', 0); $to = max($from, (int)bz_in('to', $from));
    $a0 = null; $a1 = null;
    foreach ($tm['ayahs'] as $a) { if ((int)$a[0] === $from) $a0 = $a; if ((int)$a[0] === $to) $a1 = $a; }
    if (!$a0 || !$a1) bz_err('bad_request', 422);
    if (!$fastPath && !bz_track_is_mp3($c)) { header('Access-Control-Expose-Headers: X-BZ-Start'); bz_out(['ok' => false, 'error' => 'whole', 'url' => (string)$c['url'], 'start' => (int)$a0[1], 'end' => (int)$a1[2]]); }
    $per = $c['frameMs'] * $c['every']; $seek = $c['seek'];
    $i0 = max(0, (int)floor($a0[1] / $per)); $i1 = (int)ceil($a1[2] / $per);
    $fromB = $seek[min($i0, count($seek) - 1)]; $toB = $i1 < count($seek) ? $seek[$i1] - 1 : $c['size'] - 1;
    if ($toB - $fromB > 60 * MB_IN_BYTES) bz_err('too_long', 422);
    $local = $fastPath ?: bz_track_local_path($c['audio']);
    if ($local) { $fh = fopen($local, 'rb'); fseek($fh, $fromB); $body = (string)fread($fh, $toB - $fromB + 1); fclose($fh); }
    else {
        $res = wp_remote_get($c['url'], ['timeout' => 25, 'headers' => ['Range' => "bytes=$fromB-$toB"]]);
        $code = is_wp_error($res) ? 0 : (int)wp_remote_retrieve_response_code($res); $body = is_wp_error($res) ? '' : (string)wp_remote_retrieve_body($res);
        if ($code === 200 && strlen($body) > $toB) $body = substr($body, $fromB, $toB - $fromB + 1); elseif ($code !== 206) bz_err('audio_unavailable', 502);
    }
    nocache_headers(); header_remove('Cache-Control'); header_remove('Pragma'); header_remove('Expires');
    header('Content-Type: audio/mpeg'); header('Cache-Control: public, max-age=86400');
    header('X-BZ-Start: ' . (int)round($i0 * $per)); header('Access-Control-Expose-Headers: X-BZ-Start');
    header('Content-Length: ' . strlen($body)); echo $body; exit;
}


/**
 * After the model recognised a recitation: fill in its surah (when empty or wrong), its length and
 * classification tags (surah, juz', "in prayer"…). Tags the admin typed are kept.
 */
/** Surah names (as in the site's script). */
const BZ_SURAH_NAMES = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
/** The surah line of a recording with several surahs (a whole juz…): «الملك – المرسلات», or the names when there are a few. */
function bz_track_parts_name(array $tm, bool $raw = false): string {
    if (!$raw) $tm = bz_track_clean_extra($tm);
    $list = [(int)($tm['surah'] ?? 0)];
    foreach ((array)($tm['extra'] ?? []) as $x) if (!empty($x['surah']) && !empty($x['ayahs'])) $list[] = (int)$x['surah'];
    $list = array_values(array_unique(array_filter($list, fn($n) => $n >= 1 && $n <= 114)));
    if (!$list) return '';
    $names = array_map(fn($n) => BZ_SURAH_NAMES[$n - 1], $list);
    if (count($names) === 1) return $names[0];
    if (count($names) <= 3) return implode('، ', $names);
    return $names[0] . ' – ' . end($names);
}
function bz_track_classify(string $id, int $surah, string $name, $tags, int $dur, string $title = ''): void {
    $tags = is_array($tags) ? array_values(array_filter(array_map(fn($x) => trim(mb_substr((string)$x, 0, 40)), $tags))) : [];
    bz_locked('content', function () use ($id, $surah, $name, $tags, $dur, $title) {
        $d = bz_content(); $hit = false;
        foreach ($d['recitations'] as &$t) {
            if ((string)$t['id'] !== $id) continue;
            $hit = true;
            $t['surahNumber'] = $surah;
            if ($name !== '') $t['surah'] = $name;
            // a recording with several surahs is named by all of them, not only the first
            $tm = bz_read_json(bz_track_timing_file($id)); $pn = $tm ? bz_track_parts_name($tm) : '';
            if ($pn !== '' && !empty($tm['extra'])) $t['surah'] = $pn;
            if ($dur > 0 && empty($t['durationSec'])) $t['durationSec'] = $dur;
            // uploaded with «تسمية كل تلاوة باسم سورتها»: named after what the analysis heard
            if ($title !== '' && !empty($t['_autoTitle'])) { $t['title'] = $title; unset($t['_autoTitle']); }
            $auto = is_array($t['autoTags'] ?? null) ? $t['autoTags'] : [];
            $own = array_values(array_filter($t['tags'] ?? [], fn($x) => !in_array($x, $auto, true)));
            $t['tags'] = array_values(array_unique(array_merge($own, $tags)));
            $t['autoTags'] = $tags;
            $t['autoAt'] = gmdate(DATE_ATOM);
        }
        unset($t);
        if ($hit) bz_save_content($d);
    });
}

/** The whole Qur'an in the imla'i script, one array of ayah texts per surah — used to recognise any recitation. */
function bz_api_quran_all(): void {
    $file = bz_paths()['quran'] . '/all-quran-simple.json';
    $all = bz_read_json($file);
    if (count($all) !== 114) {
        $res = wp_remote_get('https://api.alquran.cloud/v1/quran/quran-simple', ['timeout' => 40]);
        $j = is_wp_error($res) ? null : json_decode(wp_remote_retrieve_body($res), true);
        $all = [];
        foreach (($j['data']['surahs'] ?? []) as $su) $all[] = array_map(fn($a) => (string)$a['text'], $su['ayahs'] ?? []);
        if (count($all) !== 114) bz_err('quran_api_unavailable', 503);
        bz_write_json($file, $all, false);
    }
    bz_out(['ok' => true, 'surahs' => $all]);
}

/** Is a recitation's file a plain MP3 (so it can be cut by frames)? m4a/mp4/wav/ogg are played whole and seeked. */
function bz_track_is_mp3(array $c): bool {
    if (empty($c['seek']) || empty($c['frameMs'])) return false;
    $local = bz_track_local_path((string)($c['audio'] ?? ''));
    if (!$local && isset($c['mp3'])) return (bool)$c['mp3'];
    if ($local) {
        $h = (string)@file_get_contents($local, false, null, 0, 12);
        if (substr($h, 0, 3) === 'ID3' && strlen($h) >= 10) { // skip the tag and look at what really follows it
            $sz = 10 + ((ord($h[6]) & 0x7f) << 21 | (ord($h[7]) & 0x7f) << 14 | (ord($h[8]) & 0x7f) << 7 | (ord($h[9]) & 0x7f)) + ((ord($h[5]) & 0x10) ? 10 : 0);
            $h = (string)@file_get_contents($local, false, null, $sz, 12);
            if ($h !== '' && ord($h[0]) === 0) { $fh = @fopen($local, 'rb'); if ($fh) { fseek($fh, $sz); $blk = (string)fread($fh, 65536); fclose($fh); $k = strspn($blk, "\0"); $h = substr($blk, $k, 12); } }
        }
        if (substr($h, 4, 4) === 'ftyp' || substr($h, 0, 4) === 'RIFF' || substr($h, 0, 4) === 'OggS' || substr($h, 0, 4) === 'fLaC') return false;
        return ord($h[0] ?? "\0") === 0xFF && (ord($h[1] ?? "\0") & 0xE0) === 0xE0 && ((ord($h[1]) >> 1) & 3) === 1; // MPEG Layer III, not AAC (ADTS)
    }
    return !preg_match('~\.(m4a|mp4|aac|wav|ogg|opus|webm|flac)(\?|$)~i', (string)($c['url'] ?? ''));
}

/* ---------- fast MP3 copy of a non-MP3 recitation (m4a…), encoded in the dashboard: ayahs are cut from it instantly */
function bz_track_fast(string $id): ?array {
    $base = bz_paths()['data'] . '/timings/tracks/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $id);
    if (!is_file($base . '.fast.mp3')) return null;
    $c = bz_read_json($base . '.fast.json'); if (!$c || empty($c['seek'])) return null;
    $c['path'] = $base . '.fast.mp3';
    return $c;
}
function bz_api_track_fast_save(): void {
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)bz_in('id', ''));
    $track = null; foreach (bz_content()['recitations'] as $r) if ((string)$r['id'] === $id) $track = $r;
    if (!$track) bz_err('not_found', 404);
    if (empty($_FILES['file']) || (int)$_FILES['file']['error'] !== UPLOAD_ERR_OK) bz_err('file_too_large', 400, ['max' => (int)wp_max_upload_size()]);
    $f = $_FILES['file']; if ((int)$f['size'] > 300 * MB_IN_BYTES) bz_err('file_too_large', 400);
    $h = (string)file_get_contents($f['tmp_name'], false, null, 0, 4);
    if (!(ord($h[0] ?? "\0") === 0xFF && (ord($h[1] ?? "\0") & 0xE0) === 0xE0) && substr($h, 0, 3) !== 'ID3') bz_err('type_not_allowed', 415);
    $base = bz_paths()['data'] . '/timings/tracks/' . $id; bz_track_timing_file($id);
    if (!@move_uploaded_file($f['tmp_name'], $base . '.fast.mp3')) bz_err('move_failed', 500);
    $scan = bz_mp3_scan($base . '.fast.mp3');
    if (!$scan || $scan['frames'] < 50) { @unlink($base . '.fast.mp3'); bz_err('audio_unreadable', 422); }
    bz_write_json($base . '.fast.json', ['frameMs' => $scan['frameMs'], 'every' => BZ_SEEK_EVERY, 'size' => $scan['size'], 'seek' => $scan['seek'], 'audio' => '', 'url' => '', 'mp3' => true, 'play' => bz_in('play', '') === '1', 'at' => gmdate(DATE_ATOM)], false);
    bz_read_index_touch();
    bz_out(['ok' => true]);
}

/* recordings with several surahs analysed before this version were named by their first surah only («الملك» for a whole juz) */
add_action('init', function () {
    if (get_option('bz_parts_name_fix') === '1') return;
    update_option('bz_parts_name_fix', '1', false);
    bz_locked('content', function () {
        $d = bz_content(); $n = 0;
        foreach ($d['recitations'] as &$t) {
            $tm = bz_read_json(bz_paths()['data'] . '/timings/tracks/' . preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$t['id']) . '.json');
            if (!$tm || empty($tm['extra']) || empty($tm['surah'])) continue;
            $one = BZ_SURAH_NAMES[(int)$tm['surah'] - 1] ?? '';
            if (trim((string)($t['surah'] ?? '')) !== $one) continue;      // a name the admin wrote himself stays
            $pn = bz_track_parts_name($tm); if ($pn !== '' && $pn !== $one) { $t['surah'] = $pn; $n++; }
        }
        unset($t);
        if ($n) bz_save_content($d);
    });
}, 20);
