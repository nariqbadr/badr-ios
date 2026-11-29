<?php
/**
 * «بيوت الله»: mosques near a place, a search for any mosque in the world, and the way to one on foot or by car.
 * The site, the Android app and (for the search fallback) the iPhone app all ask here, so OpenStreetMap's free services
 * see one polite, cached client instead of every phone: Overpass (mosques around a point), Nominatim (search by name)
 * and the FOSSGIS OSRM servers (routes). Answers are kept for a while per rounded place.
 */
if (!defined('ABSPATH')) exit;

const BZ_MOSQ_UA = 'BadrTilawat/1.0 (+https://bawazirquran.com)';

/** A coordinate pair from the request, or an error. */
function bz_mosq_ll(string $p = ''): array {
    $lat = (float)bz_in($p . 'lat', 'x'); $lng = (float)bz_in($p . 'lng', 'x');
    if (!is_numeric(bz_in($p . 'lat', 'x')) || !is_numeric(bz_in($p . 'lng', 'x')) || abs($lat) > 90 || abs($lng) > 180) bz_err('bad_location', 422);
    return [$lat, $lng];
}

/** Up to 40 requests a minute from one address: the services behind this are shared by everyone. */
function bz_mosq_limit(): void {
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $k = 'bz_mq_rl_' . md5($ip . '|' . gmdate('YmdHi'));
    $n = (int)get_transient($k);
    if ($n >= 40) bz_err('too_many', 429);
    set_transient($k, $n + 1, 120);
}

function bz_mosq_get(string $url, array $args = []): ?array {
    $res = wp_remote_request($url, $args + ['timeout' => 15, 'headers' => ['User-Agent' => BZ_MOSQ_UA, 'Accept-Language' => 'ar,en']]);
    if (is_wp_error($res) || wp_remote_retrieve_response_code($res) !== 200) return null;
    $j = json_decode(wp_remote_retrieve_body($res), true);
    return is_array($j) ? $j : null;
}

/** One mosque as every client reads it: the local name, the Arabic and English ones when OSM has them, the street. */
function bz_mosq_item(string $id, string $name, float $lat, float $lng, string $area = '', array $t = []): array {
    return ['id' => $id, 'name' => $name, 'ar' => trim((string)($t['name:ar'] ?? '')), 'en' => trim((string)($t['name:en'] ?? '')), 'street' => trim((string)($t['addr:street'] ?? '')),
        'lat' => round($lat, 6), 'lng' => round($lng, 6), 'area' => $area];
}

/** A short address from OSM tags: street, then the district / city. */
function bz_mosq_area(array $t): string {
    $parts = array_filter([(string)($t['addr:street'] ?? ''), (string)($t['addr:suburb'] ?? ($t['addr:district'] ?? '')), (string)($t['addr:city'] ?? '')]);
    return implode('، ', array_slice(array_values(array_unique($parts)), 0, 2));
}

/** The mosques added by hand in the dashboard (ones OpenStreetMap lacks): known keys only, valid places, at most 500. */
function bz_clean_mosques_extra($v): array {
    $out = [];
    foreach ((array)$v as $x) {
        if (!is_array($x)) continue;
        $name = bz_str($x['name'] ?? '', 120); $la = (float)($x['lat'] ?? 0); $lo = (float)($x['lng'] ?? 0);
        if ($name === '' || abs($la) > 90 || abs($lo) > 180 || (!$la && !$lo)) continue;
        $id = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($x['id'] ?? ''))) ?: 'x' . substr(md5($name . $la . $lo), 0, 10);
        $out[] = ['id' => $id, 'name' => $name, 'en' => bz_str($x['en'] ?? '', 120), 'area' => bz_str($x['area'] ?? '', 160), 'lat' => round($la, 6), 'lng' => round($lo, 6)];
    }
    return array_slice($out, 0, 500);
}

/** The hand-added mosques within r metres, as every client reads a mosque. */
function bz_mosques_extra_near(float $lat, float $lng, int $r): array {
    $out = [];
    foreach ((array)(bz_content()['site']['mosquesExtra'] ?? []) as $m) {
        $dy = ($m['lat'] - $lat) * 110540; $dx = ($m['lng'] - $lng) * 111320 * cos(deg2rad($lat));
        if (sqrt($dx * $dx + $dy * $dy) > $r) continue;
        $out[] = ['id' => 'x' . $m['id'], 'name' => $m['name'], 'ar' => preg_match('/\p{Arabic}/u', $m['name']) ? $m['name'] : '', 'en' => $m['en'] ?: (preg_match('/\p{Arabic}/u', $m['name']) ? '' : $m['name']),
            'street' => '', 'lat' => $m['lat'], 'lng' => $m['lng'], 'area' => $m['area']];
    }
    return $out;
}

/** The OpenStreetMap list with the hand-added ones (an unnamed OSM point at the same place gives way to them). */
function bz_mosques_with_extra(array $items, float $lat, float $lng, int $r): array {
    $extra = bz_mosques_extra_near($lat, $lng, $r);
    if (!$extra) return $items;
    $items = array_values(array_filter($items, function ($m) use ($extra) {
        foreach ($extra as $x) { $dy = ($x['lat'] - $m['lat']) * 110540; $dx = ($x['lng'] - $m['lng']) * 111320 * cos(deg2rad($m['lat'])); if (sqrt($dx * $dx + $dy * $dy) < 40) return false; }
        return true;
    }));
    return array_merge($extra, $items);
}

/** ?lat&lng[&r=metres]: the mosques around, nearest first (at most 60). */
function bz_api_mosques_near(): void {
    [$lat, $lng] = bz_mosq_ll();
    $r = max(500, min(10000, (int)bz_in('r', 3000)));
    $key = 'bz_mq_n4_' . md5(round($lat, 3) . ',' . round($lng, 3) . ',' . $r);
    $hit = get_transient($key);
    if (is_array($hit)) bz_out(['ok' => true, 'items' => bz_mosques_with_extra($hit, $lat, $lng, $r), 'cached' => true]);
    bz_mosq_limit();
    // a mosque on OpenStreetMap: a Muslim place of worship, or a mosque building
    $a = '(around:' . $r . ',' . $lat . ',' . $lng . ')';
    $q = '[out:json][timeout:20];(nwr["amenity"="place_of_worship"]["religion"="muslim"]' . $a . ';nwr["building"="mosque"]' . $a . ';);out center tags 120;';
    $j = null; $quick = false;
    foreach (['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'] as $ep) {
        $j = bz_mosq_get($ep, ['method' => 'POST', 'body' => ['data' => $q], 'timeout' => 12]);
        if ($j) break;
    }
    // OpenStreetMap's servers are busy at times: its search (Nominatim) then gives the mosques in a box around the person
    if (!$j) {
        $d = $r / 111000;
        $n = bz_mosq_get('https://nominatim.openstreetmap.org/search?' . http_build_query(['amenity' => 'place_of_worship', 'viewbox' => ($lng - $d) . ',' . ($lat + $d) . ',' . ($lng + $d) . ',' . ($lat - $d),
            'bounded' => 1, 'format' => 'jsonv2', 'limit' => 40, 'extratags' => 1, 'namedetails' => 1]));
        if (!is_array($n)) bz_err('mosques_unavailable', 503);
        $j = ['elements' => []]; $quick = true;
        foreach ($n as $x) {
            $t = array_merge((array)($x['extratags'] ?? []), (array)($x['namedetails'] ?? []));
            $nm = (string)($t['name'] ?? ($x['name'] ?? ''));
            if (($t['religion'] ?? '') !== 'muslim' && ($t['building'] ?? '') !== 'mosque' && !preg_match('/مسجد|جامع|مصلى|زاوية|mosque|masjid/iu', $nm)) continue;
            $t['name'] = $nm;
            $j['elements'][] = ['type' => (string)($x['osm_type'] ?? 'node'), 'id' => $x['osm_id'] ?? 0, 'lat' => (float)$x['lat'], 'lon' => (float)$x['lon'], 'tags' => $t];
        }
    }
    $out = [];
    foreach ((array)($j['elements'] ?? []) as $e) {
        $t = (array)($e['tags'] ?? []);
        $la = (float)($e['lat'] ?? ($e['center']['lat'] ?? 0)); $lo = (float)($e['lon'] ?? ($e['center']['lon'] ?? 0));
        if (!$la && !$lo) continue;
        $name = trim((string)($t['name'] ?? ($t['name:ar'] ?? '')));
        $out[] = bz_mosq_item(substr((string)$e['type'], 0, 1) . $e['id'], $name, $la, $lo, bz_mosq_area($t), $t);
    }
    // one entry per mosque (its point and its building outline become one), the named one kept
    usort($out, fn($x, $y) => ($x['name'] === '' && $x['ar'] === '') <=> ($y['name'] === '' && $y['ar'] === ''));
    $keep = [];
    foreach ($out as $m) {
        $un = $m['name'] === '' && $m['ar'] === '' && $m['en'] === '';
        foreach ($keep as $k) { $dy = ($k['lat'] - $m['lat']) * 110540; $dx = ($k['lng'] - $m['lng']) * 111320 * cos(deg2rad($m['lat'])); if (sqrt($dx * $dx + $dy * $dy) < ($un ? 45 : 12)) continue 2; }
        $keep[] = $m;
    }
    $out = $keep;
    // OpenStreetMap's full list is kept 3 days; the quick search's shorter one only 20 minutes (a short list kept for days
    // showed two mosques where there are dozens)
    set_transient($key, $out, $quick ? 20 * MINUTE_IN_SECONDS : 3 * DAY_IN_SECONDS);
    bz_out(['ok' => true, 'items' => bz_mosques_with_extra($out, $lat, $lng, $r), 'quick' => $quick]);
}

/**
 * ?lat&lng: the well-known mosques of the person's region (within ~40 km): those OpenStreetMap links to Wikipedia / Wikidata,
 * the biggest first by how much is known of them; the apps show the world's famous mosques only when none is found.
 */
function bz_api_mosques_famous(): void {
    [$lat, $lng] = bz_mosq_ll();
    $key = 'bz_mq_f1_' . md5(round($lat, 1) . ',' . round($lng, 1));
    $hit = get_transient($key);
    if (is_array($hit)) bz_out(['ok' => true, 'items' => $hit, 'cached' => true]);
    bz_mosq_limit();
    $q = '[out:json][timeout:25];(nwr["amenity"="place_of_worship"]["religion"="muslim"]["wikidata"](around:40000,' . $lat . ',' . $lng . ');'
        . 'nwr["amenity"="place_of_worship"]["religion"="muslim"]["wikipedia"](around:40000,' . $lat . ',' . $lng . '););out center tags 120;';
    $j = null; $quick = false;
    foreach (['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'] as $ep) {
        $j = bz_mosq_get($ep, ['method' => 'POST', 'body' => ['data' => $q], 'timeout' => 30]);
        if ($j) break;
    }
    if (!$j) bz_err('mosques_unavailable', 503);
    $out = []; $seen = [];
    foreach ((array)($j['elements'] ?? []) as $e) {
        $t = (array)($e['tags'] ?? []);
        $la = (float)($e['lat'] ?? ($e['center']['lat'] ?? 0)); $lo = (float)($e['lon'] ?? ($e['center']['lon'] ?? 0));
        $name = trim((string)($t['name'] ?? ($t['name:ar'] ?? ($t['name:en'] ?? ''))));
        if ((!$la && !$lo) || $name === '') continue;
        $id = substr((string)$e['type'], 0, 1) . $e['id'];
        if (isset($seen[$id])) continue; $seen[$id] = 1;
        $item = bz_mosq_item($id, $name, $la, $lo, bz_mosq_area($t), $t);
        $item['rank'] = count($t);   // a mosque with more known about it is usually the better known one
        $out[] = $item;
    }
    usort($out, fn($a, $b) => $b['rank'] <=> $a['rank']);
    $out = array_slice($out, 0, 30);
    set_transient($key, $out, 7 * DAY_IN_SECONDS);
    bz_out(['ok' => true, 'items' => $out]);
}

/** ?q[&lat&lng]: any mosque in the world by name («مسجد الحسين», «Sultan Ahmed»…). */
function bz_api_mosques_search(): void {
    $q = trim(wp_strip_all_tags((string)bz_in('q', '')));
    if (mb_strlen($q) < 2 || mb_strlen($q) > 80) bz_err('bad_query', 422);
    $key = 'bz_mq_s_' . md5(mb_strtolower($q));
    $hit = get_transient($key);
    if (!is_array($hit)) {
        bz_mosq_limit();
        $hit = [];
        // the name as typed, then with «مسجد» before it when that alone found no mosque
        foreach (array_unique([$q, preg_match('/مسجد|جامع|mosque|masjid|cami/iu', $q) ? $q : 'مسجد ' . $q]) as $term) {
            $j = bz_mosq_get('https://nominatim.openstreetmap.org/search?' . http_build_query(['format' => 'jsonv2', 'q' => $term, 'limit' => 15, 'accept-language' => 'ar', 'addressdetails' => 1]));
            foreach ((array)$j as $x) {
                $isM = ($x['type'] ?? '') === 'place_of_worship' || preg_match('/مسجد|جامع|mosque|masjid|cami/iu', (string)($x['name'] ?? ''));
                if (!$isM) continue;
                $a = (array)($x['address'] ?? []);
                $area = implode('، ', array_filter([(string)($a['city'] ?? ($a['town'] ?? ($a['state'] ?? ''))), (string)($a['country'] ?? '')]));
                $hit[] = bz_mosq_item(substr((string)($x['osm_type'] ?? 'n'), 0, 1) . ($x['osm_id'] ?? ''), (string)($x['name'] ?: $x['display_name']), (float)$x['lat'], (float)$x['lon'], $area);
            }
            if ($hit) break;
            usleep(1100000); // Nominatim: one request a second
        }
        $seen = []; $hit = array_values(array_filter($hit, function ($m) use (&$seen) { if (isset($seen[$m['id']])) return false; return $seen[$m['id']] = true; }));
        set_transient($key, $hit, 7 * DAY_IN_SECONDS);
    }
    bz_out(['ok' => true, 'items' => $hit]);
}

/** Arabic wording of one OSRM step. */
function bz_mosq_say(array $s, bool $last): string {
    $m = (string)($s['maneuver']['modifier'] ?? ''); $ty = (string)($s['maneuver']['type'] ?? '');
    $road = trim((string)($s['name'] ?? ''));
    $to = $road !== '' ? ' إلى ' . $road : '';
    if ($ty === 'depart') return 'انطلق' . ($road !== '' ? ' عبر ' . $road : '');
    if ($ty === 'arrive' || $last) return 'وصلت إلى المسجد';
    if ($ty === 'roundabout' || $ty === 'rotary') { $n = (int)($s['maneuver']['exit'] ?? 0); return 'في الدوّار خذ ' . ($n ? 'المخرج ' . $n : 'المخرج') . $to; }
    $dir = ['uturn' => 'استدر للخلف', 'sharp right' => 'انعطف يمينًا بحدّة', 'right' => 'انعطف يمينًا', 'slight right' => 'اتجه قليلًا إلى اليمين',
        'straight' => 'تابع مباشرة', 'slight left' => 'اتجه قليلًا إلى اليسار', 'left' => 'انعطف يسارًا', 'sharp left' => 'انعطف يسارًا بحدّة'][$m] ?? 'تابع';
    return $dir . $to;
}

/** ?flat&flng&tlat&tlng&mode=foot|car: the way, its length (m), time (s), the line and the steps in Arabic. */
function bz_api_mosque_route(): void {
    [$fa, $fo] = bz_mosq_ll('f'); [$ta, $to] = bz_mosq_ll('t');
    $mode = bz_in('mode', 'foot') === 'car' ? 'car' : 'foot';
    $key = 'bz_mq_r2_' . md5(round($fa, 4) . ',' . round($fo, 4) . '|' . round($ta, 5) . ',' . round($to, 5) . '|' . $mode);
    $hit = get_transient($key);
    if (is_array($hit)) bz_out(['ok' => true] + $hit);
    bz_mosq_limit();
    $u = 'https://routing.openstreetmap.de/routed-' . $mode . '/route/v1/driving/' . $fo . ',' . $fa . ';' . $to . ',' . $ta . '?overview=full&geometries=geojson&steps=true';
    $j = bz_mosq_get($u);
    $r = $j['routes'][0] ?? null;
    if (!$r) bz_err('route_unavailable', 503);
    $steps = []; $all = (array)($r['legs'][0]['steps'] ?? []);
    foreach ($all as $i => $s) {
        $loc = (array)($s['maneuver']['location'] ?? [0, 0]);
        $steps[] = ['text' => bz_mosq_say((array)$s, $i === count($all) - 1), 'type' => $i === count($all) - 1 ? 'arrive' : (string)($s['maneuver']['type'] ?? ''), 'mod' => (string)($s['maneuver']['modifier'] ?? ''),
            'road' => trim((string)($s['name'] ?? '')), 'exit' => (int)($s['maneuver']['exit'] ?? 0),
            'dist' => (int)round((float)($s['distance'] ?? 0)), 'lat' => round((float)($loc[1] ?? 0), 6), 'lng' => round((float)($loc[0] ?? 0), 6)];
    }
    $line = array_map(fn($p) => [round((float)$p[0], 6), round((float)$p[1], 6)], (array)($r['geometry']['coordinates'] ?? []));
    $out = ['mode' => $mode, 'dist' => (int)round((float)$r['distance']), 'dur' => (int)round((float)$r['duration']), 'line' => $line, 'steps' => $steps];
    set_transient($key, $out, 6 * HOUR_IN_SECONDS);
    bz_out(['ok' => true] + $out);
}
