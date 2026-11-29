<?php
/**
 * «بدء أسرع» for MP4/M4A files: many cameras and phones write the file's index (the «moov» box) at the END of the file,
 * so a browser or phone has to fetch the end of a large file before it can show the first frame. This moves the index
 * to the front (like qt-faststart / ffmpeg -movflags +faststart), in plain PHP without decoding anything:
 * the boxes are copied as they are and only the chunk offsets inside the index are shifted.
 * Files uploaded from now on are fixed right after upload; the ones already on the site are fixed in the background (WP-Cron).
 */
defined('ABSPATH') || exit;

const BZ_FS_CONTAINERS = ['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'udta', 'mvex'];

/** Top-level boxes: [type, offset, size] (size 0 = to the end of the file). */
function bz_fs_boxes($fh, int $total): ?array {
    $out = []; $pos = 0;
    while ($pos < $total) {
        if (fseek($fh, $pos) !== 0) return null;
        $h = fread($fh, 8); if (strlen($h) < 8) return null;
        $u = unpack('Nsize/a4type', $h); $size = $u['size']; $type = $u['type'];
        if ($size === 1) { $x = fread($fh, 8); if (strlen($x) < 8) return null; $p = unpack('Nhi/Nlo', $x); $size = $p['hi'] * 4294967296 + $p['lo']; }
        elseif ($size === 0) $size = $total - $pos;
        if ($size < 8 || $pos + $size > $total) return null;
        $out[] = [$type, $pos, $size]; $pos += $size;
    }
    return $out;
}

/** Whether the file starts slowly (its index comes after the media data). */
function bz_fs_needed(string $file): bool {
    $fh = @fopen($file, 'rb'); if (!$fh) return false;
    $boxes = bz_fs_boxes($fh, (int)filesize($file)); fclose($fh);
    if (!$boxes) return false;
    $moov = $mdat = -1;
    foreach ($boxes as $i => $b) { if ($b[0] === 'moov' && $moov < 0) $moov = $i; if ($b[0] === 'mdat' && $mdat < 0) $mdat = $i; }
    return $moov > 0 && $mdat >= 0 && $moov > $mdat;
}

/** Shift every chunk offset (stco / co64) inside a moov box by $by bytes. False when an offset would not fit. */
function bz_fs_patch(string &$buf, int $start, int $end, int $by): bool {
    $p = $start;
    while ($p + 8 <= $end) {
        $u = unpack('Nsize/a4type', substr($buf, $p, 8)); $size = $u['size']; $type = $u['type']; $hdr = 8;
        if ($size === 1) { $q = unpack('Nhi/Nlo', substr($buf, $p + 8, 8)); $size = $q['hi'] * 4294967296 + $q['lo']; $hdr = 16; }
        elseif ($size === 0) $size = $end - $p;
        if ($size < $hdr || $p + $size > $end) return false;
        if (in_array($type, BZ_FS_CONTAINERS, true)) { if (!bz_fs_patch($buf, $p + $hdr, $p + $size, $by)) return false; }
        elseif ($type === 'stco' || $type === 'co64') {
            // all the offsets of the box at once (a long video has hundreds of thousands)
            $n = unpack('N', substr($buf, $p + $hdr + 4, 4))[1]; $o = $p + $hdr + 8; $w = $type === 'stco' ? 4 : 8;
            if ($o + $n * $w > $p + $size) return false;
            if ($n > 0) {
                $v = array_values(unpack('N*', substr($buf, $o, $n * $w)));
                if ($type === 'stco') {
                    foreach ($v as $i => $x) { $x += $by; if ($x > 4294967295) return false; $v[$i] = $x; }
                    $bin = pack('N*', ...$v);
                } else {
                    $bin = '';
                    for ($i = 0; $i < $n; $i++) { $x = $v[2 * $i] * 4294967296 + $v[2 * $i + 1] + $by; $bin .= pack('NN', intdiv($x, 4294967296), $x % 4294967296); }
                }
                $buf = substr_replace($buf, $bin, $o, $n * $w);
            }
        }
        $p += $size;
    }
    return true;
}

/** Move the index of one file to the front. 'done' | 'already' | 'skip' (not a file we can safely change) | 'retry' (try again later: no room, could not write). */
function bz_mp4_faststart(string $file): string {
    if (!is_file($file) || !preg_match('/\.(mp4|m4a|m4v|mov)$/i', $file)) return 'skip';
    $total = (int)filesize($file);
    $fh = @fopen($file, 'rb'); if (!$fh) return 'skip';
    $boxes = bz_fs_boxes($fh, $total);
    if (!$boxes) { fclose($fh); return 'skip'; }
    $mi = -1; $first = -1;
    foreach ($boxes as $i => $b) { if ($b[0] === 'moov' && $mi < 0) $mi = $i; if ($b[0] === 'mdat' && $first < 0) $first = $i; }
    if ($mi < 0 || $first < 0) { fclose($fh); return 'skip'; }
    if ($mi < $first) { fclose($fh); return 'already'; }
    // every media box must lie before the index (the usual camera layout), and the index must be a sane size
    foreach ($boxes as $i => $b) if ($i > $mi && $b[0] === 'mdat') { fclose($fh); return 'skip'; }
    [, $mOff, $mSize] = $boxes[$mi];
    if ($mSize > 64 * 1048576) { fclose($fh); return 'skip'; }
    fseek($fh, $mOff); $moov = fread($fh, $mSize);
    if (strlen($moov) !== $mSize) { fclose($fh); return 'skip'; }
    $sz0 = unpack('Nsize', substr($moov, 0, 4))['size'];
    if ($sz0 === 0) { fclose($fh); return 'skip'; }   // «to the end of the file»: moved to the front it would swallow the rest
    $hdr = $sz0 === 1 ? 16 : 8;
    // a full copy is written next to the file before the swap: only when there is clearly room for it
    $free = @disk_free_space(dirname($file));
    if ($free !== false && $free < $total + 200 * 1048576) { fclose($fh); return 'retry'; }
    if (!bz_fs_patch($moov, $hdr, $mSize, $mSize)) { fclose($fh); return 'skip'; }
    $tmp = $file . '.fs-' . bin2hex(random_bytes(3));
    $out = @fopen($tmp, 'wb'); if (!$out) { fclose($fh); return 'retry'; }
    $ok = true;
    $copy = function (int $off, int $len) use ($fh, $out, &$ok) { fseek($fh, $off); $c = stream_copy_to_stream($fh, $out, $len); if ($c !== $len) $ok = false; };
    foreach ($boxes as $i => $b) { if ($i === $first) { if (fwrite($out, $moov) !== $mSize) $ok = false; } if ($i !== $mi) $copy($b[1], $b[2]); if (!$ok) break; }
    fclose($fh); fclose($out);
    if (!$ok || filesize($tmp) !== $total || !@rename($tmp, $file)) { @unlink($tmp); return 'retry'; }
    @chmod($file, 0644);
    return 'done';
}

/* the files already on the site: a few at a time in the background, until none is left */
add_action('bz_faststart_run', function () {
    if (function_exists('set_time_limit')) @set_time_limit(120);
    $dir = bz_paths()['media'] ?? '';
    if (!$dir || !is_dir($dir)) return;
    $t0 = microtime(true); $left = false;
    $seen = get_option('bz_fs_seen', []); if (!is_array($seen)) $seen = [];
    // copies left half-written by a run that was cut off (older than an hour)
    foreach (glob($dir . '/*.fs-*') ?: [] as $t) if (filemtime($t) < time() - HOUR_IN_SECONDS) @unlink($t);
    foreach (array_filter(glob($dir . '/*') ?: [], fn($x) => preg_match('/\.(mp4|m4a|m4v|mov)$/i', $x)) as $f) {
        $k = basename($f) . ':' . filesize($f);
        if (isset($seen[$k])) continue;
        if (microtime(true) - $t0 > 25) { $left = true; break; }
        $r = bz_fs_needed($f) ? bz_mp4_faststart($f) : 'already';
        if ($r !== 'retry') $seen[basename($f) . ':' . filesize($f)] = 1;   // a passing problem: tried again next time
    }
    update_option('bz_fs_seen', array_slice($seen, -2000, null, true), false);
    if ($left) wp_schedule_single_event(time() + 60, 'bz_faststart_run');
});
/* one file just uploaded: fixed a few seconds later in the background, so the upload itself never waits for it */
add_action('bz_faststart_one', function ($f) { if (function_exists('set_time_limit')) @set_time_limit(300); if (is_string($f) && is_file($f) && bz_fs_needed($f)) bz_mp4_faststart($f); });
add_action('init', function () {
    if (get_option('bz_fs_ver') === BZ_VERSION) return;
    update_option('bz_fs_ver', BZ_VERSION, false);
    if (!wp_next_scheduled('bz_faststart_run')) wp_schedule_single_event(time() + 30, 'bz_faststart_run');
});
