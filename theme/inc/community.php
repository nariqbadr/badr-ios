<?php
/**
 * «المجتمع» — an X-style community inside the site: member accounts (name, @username, password, optional e-mail),
 * profiles, posts (text ≤ 280, up to 4 images or one short video, an ayah or one of the site's recitations),
 * replies, likes, reposts, quotes, follows, notifications, verification badges and moderation from the dashboard.
 *
 * Usernames are unique across the whole site: a member's @username can't be used by a staff account and vice versa.
 * A member can (optionally) be linked to a dashboard account that uses the same username and password.
 */
if (!defined('ABSPATH')) exit;

const BZC_COOKIE = 'bzc_session';
const BZC_DB_VERSION = '6';
/** Badges an admin can give (several per member), in display order. */
const BZC_BADGES = ['owner', 'admin', 'mod', 'official', 'verified', 'reciter', 'teacher', 'supporter', 'founder'];
const BZC_MAX_TEXT = 280;
const BZC_RESERVED = ['admin', 'administrator', 'root', 'support', 'bawazir', 'bawazirquran', 'dashboard', 'community', 'settings', 'notifications', 'search', 'login', 'register', 'help', 'about', 'official', 'moderator', 'mod', 'staff', 'system', 'null', 'undefined'];

function bzc_t(string $name): string { global $wpdb; return $wpdb->prefix . 'bzc_' . $name; }

/* ---------------------------------------------------------------- tables */

function bzc_install(): void {
    global $wpdb;
    $c = $wpdb->get_charset_collate();
    $m = bzc_t('members'); $p = bzc_t('posts'); $l = bzc_t('likes'); $f = bzc_t('follows'); $n = bzc_t('notifs'); $r = bzc_t('reports');
    $wpdb->query("CREATE TABLE IF NOT EXISTS $m (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        handle VARCHAR(32) NOT NULL,
        name VARCHAR(80) NOT NULL DEFAULT '',
        email VARCHAR(190) NOT NULL DEFAULT '',
        pass VARCHAR(255) NOT NULL DEFAULT '',
        bio VARCHAR(400) NOT NULL DEFAULT '',
        avatar VARCHAR(255) NOT NULL DEFAULT '',
        cover VARCHAR(255) NOT NULL DEFAULT '',
        website VARCHAR(190) NOT NULL DEFAULT '',
        location VARCHAR(80) NOT NULL DEFAULT '',
        verified TINYINT NOT NULL DEFAULT 0,
        badges VARCHAR(255) NOT NULL DEFAULT '',
        status VARCHAR(12) NOT NULL DEFAULT 'active',
        token_ver INT NOT NULL DEFAULT 1,
        followers INT NOT NULL DEFAULT 0,
        following INT NOT NULL DEFAULT 0,
        posts INT NOT NULL DEFAULT 0,
        created INT NOT NULL DEFAULT 0,
        last_seen INT NOT NULL DEFAULT 0,
        last_ip VARCHAR(64) NOT NULL DEFAULT '',
        staff_id VARCHAR(40) NOT NULL DEFAULT '',
        PRIMARY KEY (id),
        UNIQUE KEY handle (handle)
    ) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS $p (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        member_id BIGINT UNSIGNED NOT NULL,
        kind VARCHAR(8) NOT NULL DEFAULT 'post',
        body TEXT,
        media TEXT,
        embed VARCHAR(255) NOT NULL DEFAULT '',
        reply_to BIGINT UNSIGNED NOT NULL DEFAULT 0,
        quote_of BIGINT UNSIGNED NOT NULL DEFAULT 0,
        repost_of BIGINT UNSIGNED NOT NULL DEFAULT 0,
        likes INT NOT NULL DEFAULT 0,
        reposts INT NOT NULL DEFAULT 0,
        replies INT NOT NULL DEFAULT 0,
        quotes INT NOT NULL DEFAULT 0,
        views INT NOT NULL DEFAULT 0,
        pinned TINYINT NOT NULL DEFAULT 0,
        deleted TINYINT NOT NULL DEFAULT 0,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY member_id (member_id),
        KEY reply_to (reply_to),
        KEY repost_of (repost_of)
    ) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS $l (
        member_id BIGINT UNSIGNED NOT NULL,
        post_id BIGINT UNSIGNED NOT NULL,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (member_id, post_id),
        KEY post_id (post_id)
    ) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS $f (
        follower BIGINT UNSIGNED NOT NULL,
        followee BIGINT UNSIGNED NOT NULL,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (follower, followee),
        KEY followee (followee)
    ) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS $n (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        member_id BIGINT UNSIGNED NOT NULL,
        actor_id BIGINT UNSIGNED NOT NULL,
        type VARCHAR(10) NOT NULL,
        post_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
        seen TINYINT NOT NULL DEFAULT 0,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY member_id (member_id)
    ) $c");
    $wpdb->query("CREATE TABLE IF NOT EXISTS $r (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        post_id BIGINT UNSIGNED NOT NULL,
        member_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
        reason VARCHAR(200) NOT NULL DEFAULT '',
        done TINYINT NOT NULL DEFAULT 0,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY post_id (post_id)
    ) $c");
    // v2: several badges per member (older installs: add the column, carry the single «verified» level over)
    $cols = $wpdb->get_col("SHOW COLUMNS FROM $m", 0);
    if (is_array($cols) && $cols && !in_array('badges', $cols, true)) {
        $wpdb->query("ALTER TABLE $m ADD COLUMN badges VARCHAR(255) NOT NULL DEFAULT ''");
        $wpdb->query("UPDATE $m SET badges = 'verified' WHERE verified = 1");
        $wpdb->query("UPDATE $m SET badges = 'official' WHERE verified = 2");
        $wpdb->query("UPDATE $m SET badges = 'owner' WHERE verified = 3");
    }
    // v3: block / mute / restrict between members, and «who can reply» per post
    $rel = bzc_t('rel');
    $wpdb->query("CREATE TABLE IF NOT EXISTS $rel (
        member_id BIGINT UNSIGNED NOT NULL,
        target_id BIGINT UNSIGNED NOT NULL,
        kind VARCHAR(10) NOT NULL,
        created INT NOT NULL DEFAULT 0,
        PRIMARY KEY (member_id, target_id, kind),
        KEY target_id (target_id)
    ) $c");
    $pcols = $wpdb->get_col("SHOW COLUMNS FROM $p", 0);
    if (is_array($pcols) && $pcols && !in_array('reply_rule', $pcols, true)) $wpdb->query("ALTER TABLE $p ADD COLUMN reply_rule VARCHAR(10) NOT NULL DEFAULT ''");
    // v4: the administration can limit a member for a while (no posting or interacting until then)
    $mcols = $wpdb->get_col("SHOW COLUMNS FROM $m", 0);
    if (is_array($mcols) && $mcols && !in_array('limited_until', $mcols, true)) {
        $wpdb->query("ALTER TABLE $m ADD COLUMN limited_until INT NOT NULL DEFAULT 0");
        $wpdb->query("ALTER TABLE $m ADD COLUMN limit_note VARCHAR(190) NOT NULL DEFAULT ''");
    }
    // v5: where each member signs in from (website / Android app / iPhone app, IP, device) — for the dashboard
    $seen = bzc_t('seen');
    $wpdb->query("CREATE TABLE IF NOT EXISTS $seen (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        member_id BIGINT UNSIGNED NOT NULL,
        ip VARCHAR(64) NOT NULL DEFAULT '',
        platform VARCHAR(10) NOT NULL DEFAULT '',
        device VARCHAR(80) NOT NULL DEFAULT '',
        ua VARCHAR(255) NOT NULL DEFAULT '',
        first INT NOT NULL DEFAULT 0,
        last INT NOT NULL DEFAULT 0,
        hits INT NOT NULL DEFAULT 0,
        PRIMARY KEY (id),
        KEY member_id (member_id, last)
    ) $c");
    // v6: a post kept back for an insult and then allowed by the administration is shown as written
    $pcols = $wpdb->get_col("SHOW COLUMNS FROM $p", 0);
    if (is_array($pcols) && $pcols && !in_array('allowed', $pcols, true)) $wpdb->query("ALTER TABLE $p ADD COLUMN allowed TINYINT NOT NULL DEFAULT 0");
    update_option('bzc_db', BZC_DB_VERSION, true);
}
/** Remember the member's IP / app / device: one row per (member, IP, device), refreshed at most every 5 minutes. */
function bzc_note_seen(int $mid, bool $force = false): void {
    global $wpdb;
    static $done = [];
    if (isset($done[$mid])) return; $done[$mid] = 1;
    $ua = substr(sanitize_text_field(wp_unslash((string)($_SERVER['HTTP_USER_AGENT'] ?? ''))), 0, 255);
    $pf = bz_platform($ua);
    $dev = $pf['platform'] === 'web' ? trim($pf['os'] . ' · ' . $pf['browser']) : trim(($pf['model'] ? $pf['model'] . ' · ' : '') . $pf['os'] . ' ' . $pf['osVer'] . ($pf['appVer'] ? ' · v' . $pf['appVer'] : ''));
    $ip = bz_client_ip(); $now = time(); $t = bzc_t('seen');
    $row = $wpdb->get_row($wpdb->prepare("SELECT id, last FROM $t WHERE member_id = %d AND ip = %s AND platform = %s AND device = %s", $mid, $ip, $pf['platform'], mb_substr($dev, 0, 80)), ARRAY_A);
    if ($row) { if ($force || (int)$row['last'] < $now - 300) $wpdb->query($wpdb->prepare("UPDATE $t SET last = %d, hits = hits + 1, ua = %s WHERE id = %d", $now, $ua, $row['id'])); }
    else {
        $wpdb->insert($t, ['member_id' => $mid, 'ip' => $ip, 'platform' => $pf['platform'], 'device' => mb_substr($dev, 0, 80), 'ua' => $ua, 'first' => $now, 'last' => $now, 'hits' => 1]);
        // keep the newest 50 rows per member
        $old = $wpdb->get_col($wpdb->prepare("SELECT id FROM $t WHERE member_id = %d ORDER BY last DESC LIMIT 1000 OFFSET 50", $mid));
        if ($old) $wpdb->query("DELETE FROM $t WHERE id IN (" . implode(',', array_map('intval', $old)) . ')');
    }
}
function bzc_badges_of(array $m): array { return array_values(array_intersect(BZC_BADGES, array_filter(explode(',', (string)($m['badges'] ?? ''))))); }
/** Sorting weight (suggestions and search put badged accounts first). */
function bzc_badge_rank(array $b): int { foreach ([['owner', 9], ['admin', 8], ['official', 7], ['mod', 6], ['verified', 5], ['reciter', 4], ['teacher', 3], ['founder', 2], ['supporter', 1]] as [$k, $r]) if (in_array($k, $b, true)) return $r; return 0; }
add_action('init', function () { if (get_option('bzc_db') !== BZC_DB_VERSION) bzc_install(); }, 5);

/* ---------------------------------------------------------------- settings & helpers */

/** The largest video an admin may allow (ميجا); a video comes in pieces of bzc_chunk(), so the server's own upload limit never stops it. */
const BZC_VIDEO_CAP_MB = 2048;
/** the size of a piece: 4 MB, or less when the server takes less in one upload (PHP's upload_max_filesize / post_max_size) */
function bzc_chunk(): int { $max = (int)wp_max_upload_size(); return $max > 0 ? max(256 * 1024, min(4 * 1048576, $max - 64 * 1024)) : 4 * 1048576; }
function bzc_cfg(): array {
    $s = (bz_content()['site']['community'] ?? []);
    return [
        'enabled' => ($s['enabled'] ?? true) !== false,
        'allowSignup' => ($s['allowSignup'] ?? true) !== false,
        'allowVideo' => ($s['allowVideo'] ?? true) !== false,
        'allowImages' => ($s['allowImages'] ?? true) !== false,
        // a size saved before videos came in pieces (when 200 was the most) counts as at least 500 until it is saved again
        'videoMaxMb' => max(5, min(BZC_VIDEO_CAP_MB, empty($s['videoV2']) ? max(500, (int)($s['videoMaxMb'] ?? 500)) : (int)($s['videoMaxMb'] ?? 500))),
        'postsPerHour' => max(1, min(500, (int)($s['postsPerHour'] ?? 30))),
        // «حسابات مقترحة»: 'x' — ranked as X ranks «who to follow» (the default), 'classic' — the earlier way (till 2.21.70)
        'suggest' => ($s['suggest'] ?? 'x') === 'classic' ? 'classic' : 'x',
    ];
}
function bzc_secret(): string { $c = bz_admin_cfg(); return hash('sha256', 'bzc|' . $c['token_secret']); }
function bzc_now(): int { return time(); }
function bzc_handle_ok(string $h): bool { return (bool)preg_match('/^[a-z0-9_]{3,20}$/', $h) && !in_array($h, BZC_RESERVED, true) && !preg_match('/^\d+$/', $h); }

/** Is a username free across the whole site (community members AND dashboard staff)? */
function bzc_username_free(string $u, int $exceptMember = 0, string $exceptStaff = ''): bool {
    global $wpdb;
    $lc = mb_strtolower(trim($u));
    if ($lc === '') return false;
    $mid = (int)$wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('members') . ' WHERE handle = %s', $lc));
    if ($mid && $mid !== $exceptMember) return false;
    foreach (bz_users(bz_admin_cfg()) as $s) if (mb_strtolower((string)$s['username']) === $lc && (string)$s['id'] !== $exceptStaff) return false;
    return true;
}

function bzc_member(int $id): ?array {
    global $wpdb;
    $r = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('members') . ' WHERE id = %d', $id), ARRAY_A);
    return $r ?: null;
}
function bzc_member_by_handle(string $h): ?array {
    global $wpdb;
    $r = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('members') . ' WHERE handle = %s', mb_strtolower($h)), ARRAY_A);
    return $r ?: null;
}
function bzc_media_url(string $v): string {
    if ($v === '') return '';
    if (preg_match('~^https?://~', $v)) return $v;
    return bz_paths()['mediaUrl'] . '/' . ltrim($v, '/');
}
/** Public shape of a member. */
function bzc_pub_member(array $m, bool $full = false): array {
    $o = ['id' => (int)$m['id'], 'handle' => $m['handle'], 'name' => $m['name'] !== '' ? bzc_clean($m['name']) : $m['handle'], 'avatar' => bzc_media_url($m['avatar']), 'verified' => (int)$m['verified'], 'badges' => bzc_badges_of($m)];
    if ($full) $o += ['bio' => bzc_clean((string)$m['bio']), 'cover' => bzc_media_url($m['cover']), 'website' => $m['website'], 'location' => $m['location'],
        'followers' => (int)$m['followers'], 'following' => (int)$m['following'], 'posts' => (int)$m['posts'], 'created' => (int)$m['created'], 'status' => $m['status']];
    return $o;
}

/* ---------------------------------------------------------------- sessions */

function bzc_token(): string { return isset($_COOKIE[BZC_COOKIE]) ? preg_replace('/[^0-9a-f.]/', '', (string)wp_unslash($_COOKIE[BZC_COOKIE])) : ''; }
function bzc_current(): ?array {
    static $cache = false;
    if ($cache !== false) return $cache;
    $cache = null;
    $p = explode('.', bzc_token());
    if (count($p) !== 4) return null;
    [$exp, $id, $ver, $sig] = $p;
    if ((int)$exp < time() || !hash_equals(hash_hmac('sha256', "$exp.$id.$ver", bzc_secret()), $sig)) return null;
    $m = bzc_member((int)$id);
    if (!$m || $m['status'] !== 'active' || (int)$m['token_ver'] !== (int)$ver) return null;
    if ((int)$m['last_seen'] < time() - 300 || $m['last_ip'] !== bz_client_ip()) { global $wpdb; $wpdb->update(bzc_t('members'), ['last_seen' => time(), 'last_ip' => bz_client_ip()], ['id' => $m['id']]); }
    bzc_note_seen((int)$m['id']);
    return $cache = $m;
}
function bzc_csrf(): string { $t = bzc_token(); return $t ? substr(hash_hmac('sha256', 'csrf|' . $t, bzc_secret()), 0, 32) : ''; }
function bzc_set_session(array $m): string {
    $exp = time() + 60 * DAY_IN_SECONDS;
    $pl = $exp . '.' . (int)$m['id'] . '.' . (int)$m['token_ver'];
    $tok = $pl . '.' . hash_hmac('sha256', $pl, bzc_secret());
    setcookie(BZC_COOKIE, $tok, ['expires' => $exp, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax']);
    $_COOKIE[BZC_COOKIE] = $tok;
    bzc_note_seen((int)$m['id'], true);
    return bzc_csrf();
}
function bzc_clear_session(): void { setcookie(BZC_COOKIE, '', ['expires' => time() - 3600, 'path' => '/', 'secure' => is_ssl(), 'httponly' => true, 'samesite' => 'Lax']); unset($_COOKIE[BZC_COOKIE]); }
/** Signed-in member for a write action (checks the CSRF header). */
function bzc_require(): array {
    $m = bzc_current();
    if (!$m) bz_err('c_login_required', 401);
    $sent = (string)($_SERVER['HTTP_X_BZC_CSRF'] ?? '');
    if (!hash_equals(bzc_csrf(), $sent)) bz_err('csrf', 403);
    if (!bzc_cfg()['enabled']) bz_err('c_disabled', 403);
    return $m;
}
function bzc_rate(string $key, int $max, int $window): void {
    $k = 'bzc_rl_' . md5($key); $n = (int)get_transient($k);
    if ($n >= $max) bz_err('c_slow_down', 429);
    set_transient($k, $n + 1, $window);
}

/* ---------------------------------------------------------------- posts */

/** Limited by the administration: the time it ends (0 = not limited). */
function bzc_limited(array $m): int { $u = (int)($m['limited_until'] ?? 0); return $u > time() ? $u : 0; }
/** The dashboard account linked to this member, when it is active. */
function bzc_staff_of(array $m): ?array {
    if ((string)($m['staff_id'] ?? '') === '') return null;
    $u = bz_find_user(bz_admin_cfg(), 'id', (string)$m['staff_id']);
    return $u && ($u['active'] ?? true) !== false ? $u : null;
}
/** May this member limit others from the community itself (admin, or a role with «تقييد أعضاء المجتمع»)? */
function bzc_can_limit(?array $m): bool { $u = $m ? bzc_staff_of($m) : null; return $u ? bz_user_can('restrict', $u) : false; }
function bzc_set_limit(array $m, float $hrs, string $note): array {
    global $wpdb;
    $hrs = max(0, min(24 * 365, $hrs));
    $up = ['limited_until' => $hrs > 0 ? time() + (int)round($hrs * 3600) : 0, 'limit_note' => $hrs > 0 ? bz_str($note, 180) : ''];
    $wpdb->update(bzc_t('members'), $up, ['id' => $m['id']]);
    return $up;
}
function bzc_require_free(array $m): void { if ($u = bzc_limited($m)) bz_err('c_limited', 403, ['until' => $u, 'note' => (string)($m['limit_note'] ?? '')]); }
/* ---------------------------------------------------------------- block / mute / restrict */
/** The viewer's relations, read once per request: whom they block / mute / restrict, and who blocks them. */
function bzc_rel(?array $v): array {
    static $cache = [];
    $o = ['block' => [], 'blockedBy' => [], 'mute' => [], 'restrict' => [], 'nosug' => [], 'hide' => [], 'wall' => []];
    if (!$v) return $o;
    $id = (int)$v['id'];
    if (isset($cache[$id])) return $cache[$id];
    global $wpdb; $R = bzc_t('rel');
    foreach ((array)$wpdb->get_results($wpdb->prepare("SELECT member_id, target_id, kind FROM $R WHERE member_id = %d OR (target_id = %d AND kind = 'block')", $id, $id), ARRAY_A) as $r) {
        if ((int)$r['member_id'] === $id) { if (isset($o[$r['kind']])) $o[$r['kind']][] = (int)$r['target_id']; }
        else $o['blockedBy'][] = (int)$r['member_id'];
    }
    $o['wall'] = array_values(array_unique(array_merge($o['block'], $o['blockedBy'])));   // no contact at all
    $o['hide'] = array_values(array_unique(array_merge($o['wall'], $o['mute'])));          // not shown to the viewer
    return $cache[$id] = $o;
}
function bzc_blocked_between(int $a, int $b): bool {
    global $wpdb;
    return (bool)$wpdb->get_var($wpdb->prepare('SELECT 1 FROM ' . bzc_t('rel') . " WHERE kind = 'block' AND ((member_id = %d AND target_id = %d) OR (member_id = %d AND target_id = %d)) LIMIT 1", $a, $b, $b, $a));
}
/** May the viewer reply to this post? (blocks and the post's «who can reply») */
function bzc_can_reply(array $post, ?array $v, ?string $authorHandle = null): bool {
    if (!$v) return true;
    $aid = (int)$post['member_id'];
    if ($aid === (int)$v['id']) return true;
    if (in_array($aid, bzc_rel($v)['wall'], true)) return false;
    $rule = (string)($post['reply_rule'] ?? '');
    if ($rule === 'follow') { global $wpdb; return (bool)$wpdb->get_var($wpdb->prepare('SELECT 1 FROM ' . bzc_t('follows') . ' WHERE follower = %d AND followee = %d', $aid, $v['id'])); }
    if ($rule === 'mention') return (bool)preg_match('/@' . preg_quote((string)$v['handle'], '/') . '(?![a-z0-9_])/i', (string)$post['body']);
    return true;
}
function bzc_ids_sql(array $ids): string { return implode(',', array_map('intval', $ids ?: [0])); }

function bzc_parse_embed(string $e): string {
    if (preg_match('/^ayah:(\d{1,3}):(\d{1,3})(?:\|([a-zA-Z0-9:_-]{1,60}))?$/', $e, $x) && $x[1] >= 1 && $x[1] <= 114 && $x[2] >= 1 && $x[2] <= BZ_AYAH_COUNT[$x[1] - 1])
        return "ayah:{$x[1]}:{$x[2]}" . (!empty($x[3]) ? '|' . $x[3] : '');   // optional reciter (as in «آية اليوم»: yasser, sr:badr, tk:<reciter>)
    if (preg_match('/^track:([a-zA-Z0-9_-]{1,60})$/', $e, $x)) foreach (bz_content()['recitations'] as $t) if ((string)$t['id'] === $x[1]) return 'track:' . $x[1];
    return '';
}
/** Hydrate post rows for the viewer: authors, my likes/reposts, quoted posts, reply targets. */
function bzc_hydrate(array $rows, ?array $viewer, int $depth = 0): array {
    global $wpdb;
    if (!$rows) return [];
    $ids = array_map(fn($r) => (int)$r['id'], $rows);
    $mids = array_unique(array_map(fn($r) => (int)$r['member_id'], $rows));
    $quoteIds = array_values(array_filter(array_unique(array_map(fn($r) => (int)$r['quote_of'], $rows))));
    $replyIds = array_values(array_filter(array_unique(array_map(fn($r) => (int)$r['reply_to'], $rows))));
    $replyAuthors = [];
    if ($replyIds) foreach ($wpdb->get_results('SELECT p.id, m.handle FROM ' . bzc_t('posts') . ' p JOIN ' . bzc_t('members') . ' m ON m.id = p.member_id WHERE p.id IN (' . implode(',', $replyIds) . ')', ARRAY_A) as $x) $replyAuthors[(int)$x['id']] = $x['handle'];
    $authors = [];
    foreach ($wpdb->get_results('SELECT * FROM ' . bzc_t('members') . ' WHERE id IN (' . implode(',', $mids) . ')', ARRAY_A) as $m) $authors[(int)$m['id']] = $m;
    $liked = $reposted = [];
    if ($viewer) {
        $in = implode(',', $ids);
        foreach ($wpdb->get_col($wpdb->prepare('SELECT post_id FROM ' . bzc_t('likes') . " WHERE member_id = %d AND post_id IN ($in)", $viewer['id'])) as $x) $liked[(int)$x] = 1;
        foreach ($wpdb->get_col($wpdb->prepare('SELECT repost_of FROM ' . bzc_t('posts') . " WHERE member_id = %d AND kind = 'repost' AND deleted = 0 AND repost_of IN ($in)", $viewer['id'])) as $x) $reposted[(int)$x] = 1;
    }
    $quotes = [];
    if ($quoteIds && $depth < 1) {
        $qr = $wpdb->get_results('SELECT * FROM ' . bzc_t('posts') . ' WHERE id IN (' . implode(',', $quoteIds) . ')', ARRAY_A);
        $hideQ = bzc_rel($viewer)['hide'];
        foreach (bzc_hydrate($qr, $viewer, $depth + 1) as $q) $quotes[$q['id']] = ($q['author'] && in_array((int)$q['author']['id'], $hideQ, true)) ? ['id' => $q['id'], 'gone' => true] : $q;
    }
    $out = [];
    foreach ($rows as $r) {
        $a = $authors[(int)$r['member_id']] ?? null;
        $gone = (empty($GLOBALS['bzc_admin_view']) && (int)$r['deleted'] !== 0) || (int)$r['deleted'] === 1 || !$a || $a['status'] !== 'active';
        $out[] = [
            'id' => (int)$r['id'],
            'author' => $a ? bzc_pub_member($a) : null,
            'text' => $gone ? '' : (!empty($GLOBALS['bzc_admin_view']) || !empty($r['allowed']) ? (string)$r['body'] : bzc_clean((string)$r['body'])),
            'media' => $gone ? [] : (json_decode((string)$r['media'], true) ?: []),
            'embed' => $gone ? '' : (string)$r['embed'],
            'created' => (int)$r['created'],
            'likes' => (int)$r['likes'], 'reposts' => (int)$r['reposts'], 'replies' => (int)$r['replies'], 'quotes' => (int)$r['quotes'],
            'liked' => isset($liked[(int)$r['id']]), 'reposted' => isset($reposted[(int)$r['id']]),
            'replyTo' => (int)$r['reply_to'] ? ['id' => (int)$r['reply_to'], 'handle' => $replyAuthors[(int)$r['reply_to']] ?? ''] : null,
            'quote' => (int)$r['quote_of'] ? ($quotes[(int)$r['quote_of']] ?? ['id' => (int)$r['quote_of'], 'gone' => true]) : null,
            'pinned' => (int)$r['pinned'] === 1,
            'replyRule' => (string)($r['reply_rule'] ?? '') ?: 'all',
            'canReply' => !$gone && bzc_can_reply($r, $viewer),
            'gone' => $gone,
            'mine' => $viewer && (int)$viewer['id'] === (int)$r['member_id'],
        ];
    }
    return $out;
}
/** Timeline items: posts and reposts → [{key, post, repostBy}] */
function bzc_items(array $rows, ?array $viewer, bool $filter = true): array {
    global $wpdb;
    $hide = $filter ? bzc_rel($viewer)['hide'] : bzc_rel($viewer)['wall'];
    $origIds = array_values(array_filter(array_map(fn($r) => $r['kind'] === 'repost' ? (int)$r['repost_of'] : 0, $rows)));
    $orig = [];
    if ($origIds) foreach ($wpdb->get_results('SELECT * FROM ' . bzc_t('posts') . ' WHERE id IN (' . implode(',', array_unique($origIds)) . ')', ARRAY_A) as $o) $orig[(int)$o['id']] = $o;
    $postRows = [];
    foreach ($rows as $r) $postRows[] = $r['kind'] === 'repost' ? ($orig[(int)$r['repost_of']] ?? null) : $r;
    $hyd = bzc_hydrate(array_values(array_filter($postRows)), $viewer);
    $byId = []; foreach ($hyd as $h) $byId[$h['id']] = $h;
    $reposters = [];
    $rmids = array_unique(array_map(fn($r) => (int)$r['member_id'], array_filter($rows, fn($r) => $r['kind'] === 'repost')));
    if ($rmids) foreach ($wpdb->get_results('SELECT * FROM ' . bzc_t('members') . ' WHERE id IN (' . implode(',', $rmids) . ')', ARRAY_A) as $m) $reposters[(int)$m['id']] = $m;
    $out = [];
    foreach ($rows as $i => $r) {
        $p = $postRows[$i] ? ($byId[(int)$postRows[$i]['id']] ?? null) : null;
        if (!$p || $p['gone']) continue;
        if ($hide && (in_array((int)$r['member_id'], $hide, true) || ($p['author'] && in_array((int)$p['author']['id'], $hide, true)))) continue;
        $out[] = ['key' => (int)$r['id'], 'post' => $p, 'repostBy' => $r['kind'] === 'repost' && isset($reposters[(int)$r['member_id']]) ? bzc_pub_member($reposters[(int)$r['member_id']]) : null];
    }
    return $out;
}
function bzc_notify(int $to, int $actor, string $type, int $post = 0): void {
    global $wpdb;
    if ($to === $actor || !$to) return;
    // nothing from someone the person blocked or muted, or who blocked them
    if ($wpdb->get_var($wpdb->prepare('SELECT 1 FROM ' . bzc_t('rel') . " WHERE (member_id = %d AND target_id = %d AND kind IN ('block','mute')) OR (member_id = %d AND target_id = %d AND kind = 'block') LIMIT 1", $to, $actor, $actor, $to))) return;
    if (in_array($type, ['like', 'repost', 'follow'], true)) {
        $dup = $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('notifs') . ' WHERE member_id = %d AND actor_id = %d AND type = %s AND post_id = %d', $to, $actor, $type, $post));
        if ($dup) return;
    }
    $wpdb->insert(bzc_t('notifs'), ['member_id' => $to, 'actor_id' => $actor, 'type' => $type, 'post_id' => $post, 'seen' => 0, 'created' => time()]);
}
function bzc_bump(int $post, string $col, int $d): void {
    global $wpdb;
    if (!in_array($col, ['likes', 'reposts', 'replies', 'quotes'], true)) return;
    $t = bzc_t('posts');
    $wpdb->query($d > 0 ? $wpdb->prepare("UPDATE $t SET $col = $col + 1 WHERE id = %d", $post) : $wpdb->prepare("UPDATE $t SET $col = CASE WHEN $col > 0 THEN $col - 1 ELSE 0 END WHERE id = %d", $post));
}
function bzc_bump_member(int $id, string $col, int $d): void {
    global $wpdb;
    if (!in_array($col, ['followers', 'following', 'posts'], true)) return;
    $t = bzc_t('members');
    $wpdb->query($d > 0 ? $wpdb->prepare("UPDATE $t SET $col = $col + 1 WHERE id = %d", $id) : $wpdb->prepare("UPDATE $t SET $col = CASE WHEN $col > 0 THEN $col - 1 ELSE 0 END WHERE id = %d", $id));
}

/* ---------------------------------------------------------------- public API: account */

function bzc_password_hash(string $p): string { return password_hash($p, PASSWORD_DEFAULT); }
/** Keep a linked dashboard account's password in step with the member's. */
function bzc_sync_staff_hash(array $m, string $hash): void {
    if (empty($m['staff_id'])) return;
    bz_admin_cfg_update(function ($c) use ($m, $hash) {
        foreach ($c['users'] as &$u) if ((string)$u['id'] === (string)$m['staff_id']) { $u['hash'] = $hash; $u['tokenVersion'] = (int)($u['tokenVersion'] ?? 1) + 1; }
        unset($u);
        return $c;
    });
}

/**
 * A dashboard account signing in to the community for the first time: create its community account (same username
 * and password, linked both ways). The site owner gets the «مالك الموقع» badge. $handle overrides the username
 * when the staff username can't be a community @username (Arabic letters, dots…).
 */
function bzc_member_from_staff(array $su, string $handle = ''): array {
    global $wpdb;
    $h = mb_strtolower(trim($handle !== '' ? $handle : (string)$su['username']));
    if (!bzc_handle_ok($h)) return ['error' => 'c_staff_handle'];
    if (!bzc_username_free($h, 0, (string)$su['id'])) return ['error' => 'c_handle_taken'];
    $ok = $wpdb->insert(bzc_t('members'), ['handle' => $h, 'name' => mb_substr((string)($su['name'] ?? $h), 0, 50) ?: $h, 'email' => '', 'pass' => (string)$su['hash'],
        'verified' => ($su['role'] ?? '') === 'owner' ? 9 : 0, 'badges' => ($su['role'] ?? '') === 'owner' ? 'owner' : '', 'status' => 'active', 'token_ver' => 1, 'created' => time(), 'last_seen' => time(), 'last_ip' => bz_client_ip(), 'staff_id' => (string)$su['id']]);
    if (!$ok) return ['error' => 'c_handle_taken'];
    $mid = (int)$wpdb->insert_id;
    bz_admin_cfg_update(function ($c) use ($su, $mid, $h) { foreach ($c['users'] as &$u) if ((string)$u['id'] === (string)$su['id']) $u['memberId'] = $mid; unset($u); return $c; });
    bz_audit('community', 'ربط حساب لوحة التحكم ' . $su['username'] . ' بالمجتمع: @' . $h);
    return ['member' => bzc_member($mid)];
}

function bz_api_c_me(): void {
    $m = bzc_current();
    // stay signed in while the app/site is used: a session with less than 45 of its 60 days left is renewed
    if ($m) { $exp = (int)explode('.', bzc_token())[0]; if ($exp - time() < 45 * DAY_IN_SECONDS) bzc_set_session($m); }
    global $wpdb;
    $unread = $m ? (int)$wpdb->get_var($wpdb->prepare('SELECT COUNT(*) FROM ' . bzc_t('notifs') . ' WHERE member_id = %d AND seen = 0', $m['id'])) : 0;
    $cfg = bzc_cfg();
    bz_out(['ok' => true, 'me' => $m ? bzc_pub_member($m, true) + ['email' => $m['email'], 'staff' => $m['staff_id'] !== '', 'canLimit' => bzc_can_limit($m), 'canFeedPin' => bzc_can_feed_pin($m), 'feedPin' => (int)get_option('bzc_feed_pin', 0), 'limitedUntil' => bzc_limited($m), 'limitNote' => bzc_limited($m) ? (string)($m['limit_note'] ?? '') : ''] : null, 'csrf' => $m ? bzc_csrf() : '', 'unread' => $unread,
        'cfg' => ['enabled' => $cfg['enabled'], 'allowSignup' => $cfg['allowSignup'], 'allowVideo' => $cfg['allowVideo'], 'allowImages' => $cfg['allowImages'], 'videoMaxMb' => $cfg['videoMaxMb'], 'chunk' => bzc_chunk(), 'maxText' => BZC_MAX_TEXT]]);
}
/** The e-mail check of a new account: sends the code (c_code_sent) or checks it (bad_code / code_expired); returns when it is right. */
function bzc_signup_code_check(string $email, string $h, string $name): void {
    $key = 'bzsv_' . md5(mb_strtolower($email));
    $code = preg_replace('/\D/', '', strtr((string)bz_in('code', ''), ['٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9', '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9']));
    if ($code === '') {
        $old = get_transient($key);
        if (is_array($old) && time() - (int)($old['at'] ?? 0) < 60) bz_err('c_code_sent', 422, ['email' => $email, 'sent' => false, 'wait' => max(1, 60 - (time() - (int)$old['at']))]);   // one code a minute
        if (!bz_reset_hit('bzsv_ip_' . md5(bz_client_ip()), 10, HOUR_IN_SECONDS) || !bz_reset_hit($key . '_n', 5, HOUR_IN_SECONDS)) bz_err('too_many', 429);
        $c = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        set_transient($key, ['h' => bz_reset_hash($c, $key), 'exp' => time() + BZ_RESET_TTL, 'tries' => 0, 'at' => time()], BZ_RESET_TTL);
        $site = (string)(bz_content()['site']['title'] ?? get_bloginfo('name'));
        $html = '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5dcc6;border-radius:16px;background:#fffdf7;color:#2b2416">'
            . '<h2 style="margin:0 0 12px;color:#8a6a2c">' . esc_html($site) . '</h2>'
            . '<p style="margin:0 0 8px">السلام عليكم ' . esc_html($name) . '،</p>'
            . '<p style="margin:0 0 16px">لتأكيد بريدك وإنشاء حسابك في المجتمع (<span dir="ltr">@' . esc_html($h) . '</span>)، اكتب رمز التحقق:</p>'
            . '<p style="font-size:34px;letter-spacing:10px;font-weight:bold;text-align:center;margin:0 0 16px;direction:ltr;color:#2b2416">' . $c . '</p>'
            . '<p style="margin:0 0 6px;color:#6b5f48">الرمز صالح ١٥ دقيقة. لا تشاركه مع أحد.</p>'
            . '<p style="margin:0;color:#6b5f48">إن لم تطلب ذلك فتجاهل هذه الرسالة.</p></div>';
        if (!wp_mail($email, 'رمز تأكيد البريد: ' . $c . ' — ' . $site, $html, ['Content-Type: text/html; charset=UTF-8'])) { delete_transient($key); bz_err('mail_failed', 502); }
        bz_err('c_code_sent', 422, ['email' => $email, 'sent' => true, 'wait' => 60]);
    }
    $st = get_transient($key);
    if (!is_array($st) || (int)$st['exp'] < time()) bz_err('code_expired', 422);
    if (strlen($code) !== 6 || !hash_equals((string)$st['h'], bz_reset_hash($code, $key))) {
        $st['tries'] = (int)$st['tries'] + 1;
        if ($st['tries'] >= BZ_RESET_TRIES) { delete_transient($key); bz_err('code_expired', 422); }
        set_transient($key, $st, max(1, (int)$st['exp'] - time()));
        bz_err('bad_code', 422, ['left' => BZ_RESET_TRIES - $st['tries']]);
    }
    delete_transient($key);
}
function bz_api_c_register(): void {
    global $wpdb;
    if (!bzc_cfg()['enabled'] || !bzc_cfg()['allowSignup']) bz_err('c_signup_closed', 403);
    if (!bz_reset_hit('bzc_reg_' . md5(bz_client_ip()), 15, HOUR_IN_SECONDS)) bz_err('too_many', 429);
    $name = bz_str(bz_in('name', ''), 50);
    $h = mb_strtolower(trim((string)bz_in('handle', '')));
    $pw = (string)bz_in('password', '');
    $email = sanitize_email((string)bz_in('email', ''));
    if ($name === '') bz_err('c_name_required', 422);
    if (bzc_has_bad($name) || bzc_has_bad($h)) bz_err('c_bad_words', 422);   // a name with an insult in it is not taken
    if (!bzc_handle_ok($h)) bz_err('c_bad_handle', 422);
    if (mb_strlen($pw) < 8) bz_err('password_too_short', 422);
    // the e-mail is required: it's where «نسيت كلمة المرور» sends the code
    if (trim((string)bz_in('email', '')) === '') bz_err('c_email_required', 422);
    if (!is_email($email)) bz_err('c_bad_email', 422);
    if (!bzc_username_free($h)) {
        $su = bz_find_user(bz_admin_cfg(), 'username', $h);
        if ($su && empty($su['memberId']) && password_verify($pw, (string)$su['hash'])) {
            $r = bzc_member_from_staff($su);
            if (isset($r['error'])) bz_err($r['error'], 409);
            bz_out(['ok' => true, 'csrf' => bzc_set_session($r['member']), 'me' => bzc_pub_member($r['member'], true), 'linked' => true]);
        }
        bz_err($su ? 'c_handle_staff' : 'c_handle_taken', 409);
    }
    if ($email !== '' && $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('members') . ' WHERE LOWER(email) = %s', mb_strtolower($email)))) bz_err('c_email_taken', 409);
    // a new account confirms its e-mail with a 6-digit code (website, Android, iPhone): without «code» the code is sent and
    // the answer is c_code_sent; the same form is sent again with the code. Accounts made before this only add their e-mail.
    if (bz_reset_mail_ready()) bzc_signup_code_check($email, $h, $name);
    $ok = $wpdb->insert(bzc_t('members'), ['handle' => $h, 'name' => $name, 'email' => $email, 'pass' => bzc_password_hash($pw), 'created' => time(), 'last_seen' => time(), 'last_ip' => bz_client_ip(), 'status' => 'active', 'token_ver' => 1]);
    if (!$ok) bz_err('c_handle_taken', 409);
    $m = bzc_member((int)$wpdb->insert_id);
    bz_out(['ok' => true, 'csrf' => bzc_set_session($m), 'me' => bzc_pub_member($m, true)]);
}
function bz_api_c_login(): void {
    $ip = bz_client_ip();
    $k = 'bzc_fail_' . md5($ip);
    if ((int)get_transient($k) >= 8) bz_err('locked', 429, ['wait' => 900]);
    $id = mb_strtolower(trim(ltrim((string)bz_in('handle', ''), '@')));
    $m = bzc_member_by_handle($id);
    if (!$m && is_email($id)) { global $wpdb; $r = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('members') . ' WHERE LOWER(email) = %s', $id), ARRAY_A); $m = $r ?: null; }
    if (!$m) {
        // a dashboard account: sign in with the same username & password (its community account is created once)
        $raw = trim((string)bz_in('handle', ''));
        $su = bz_find_user(bz_admin_cfg(), 'username', ltrim($raw, '@'));
        if (!$su && is_email($raw)) foreach (bz_users(bz_admin_cfg()) as $x) if (mb_strtolower((string)($x['email'] ?? '')) === mb_strtolower($raw)) { $su = $x; break; }
        if ($su && ($su['active'] ?? true) !== false && bz_pw_ok((string)bz_in('password', ''), (string)$su['hash'])) {
            if (!empty($su['memberId']) && ($x = bzc_member((int)$su['memberId']))) $m = $x;
            else {
                $r = bzc_member_from_staff($su, (string)bz_in('newHandle', ''));
                if (isset($r['error'])) bz_err($r['error'], 409, ['staffName' => $su['name'] ?? '']);
                $m = $r['member'];
            }
            if ($m['status'] !== 'active') bz_err('c_suspended', 403);
            delete_transient($k);
            bz_login_note($raw, true);
            bz_out(['ok' => true, 'csrf' => bzc_set_session($m), 'me' => bzc_pub_member($m, true), 'linked' => true]);
        }
    }
    if (!$m || !bz_pw_ok((string)bz_in('password', ''), (string)$m['pass'])) { set_transient($k, (int)get_transient($k) + 1, 15 * MINUTE_IN_SECONDS); bz_login_note((string)bz_in('handle', ''), false); usleep(350000); bz_err('invalid_login', 401); }
    if ($m['status'] !== 'active') bz_err('c_suspended', 403);
    delete_transient($k);
    bz_login_note((string)bz_in('handle', ''), true);
    bz_out(['ok' => true, 'csrf' => bzc_set_session($m), 'me' => bzc_pub_member($m, true)]);
}
function bz_api_c_logout(): void { bzc_clear_session(); bz_out(['ok' => true]); }

/**
 * «حذف حسابي» (from the app or /delete-account): the member confirms with their password; their account, posts, replies,
 * uploaded photos/videos, likes, follows and notifications are removed for good.
 */
function bz_api_c_delete_account(): void {
    $ip = bz_client_ip();
    $k = 'bzc_fail_' . md5($ip);
    if ((int)get_transient($k) >= 8) bz_err('locked', 429, ['wait' => 900]);
    $m = bzc_current();
    if ($m) { if (!hash_equals(bzc_csrf(), (string)($_SERVER['HTTP_X_BZC_CSRF'] ?? ''))) bz_err('csrf', 403); }
    else {
        $id = mb_strtolower(trim(ltrim((string)bz_in('handle', ''), '@')));
        $m = $id !== '' ? bzc_member_by_handle($id) : null;
        if (!$m && is_email($id)) { global $wpdb; $r = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('members') . ' WHERE LOWER(email) = %s', $id), ARRAY_A); $m = $r ?: null; }
    }
    if (!$m || !password_verify((string)bz_in('password', ''), (string)$m['pass'])) { set_transient($k, (int)get_transient($k) + 1, 15 * MINUTE_IN_SECONDS); usleep(350000); bz_err('invalid_login', 401); }
    delete_transient($k);
    bzc_delete_member($m);
    bzc_clear_session();
    bz_out(['ok' => true]);
}
function bzc_delete_member(array $m): void {
    global $wpdb;
    $id = (int)$m['id'];
    $P = bzc_t('posts'); $L = bzc_t('likes'); $F = bzc_t('follows'); $N = bzc_t('notifs'); $R = bzc_t('reports'); $M = bzc_t('members');
    // posts: keep everyone else's counters right, then remove the rows
    foreach ($wpdb->get_results($wpdb->prepare("SELECT * FROM $P WHERE member_id = %d AND deleted = 0", $id), ARRAY_A) as $p) bzc_remove_post($p);
    $wpdb->query($wpdb->prepare("DELETE FROM $P WHERE member_id = %d", $id));
    foreach ($wpdb->get_col($wpdb->prepare("SELECT post_id FROM $L WHERE member_id = %d", $id)) as $pid) bzc_bump((int)$pid, 'likes', -1);
    $wpdb->query($wpdb->prepare("DELETE FROM $L WHERE member_id = %d", $id));
    foreach ($wpdb->get_col($wpdb->prepare("SELECT followee FROM $F WHERE follower = %d", $id)) as $x) bzc_bump_member((int)$x, 'followers', -1);
    foreach ($wpdb->get_col($wpdb->prepare("SELECT follower FROM $F WHERE followee = %d", $id)) as $x) bzc_bump_member((int)$x, 'following', -1);
    $wpdb->query($wpdb->prepare("DELETE FROM $F WHERE follower = %d OR followee = %d", $id, $id));
    $wpdb->query($wpdb->prepare("DELETE FROM $N WHERE member_id = %d OR actor_id = %d", $id, $id));
    $wpdb->query($wpdb->prepare("DELETE FROM $R WHERE member_id = %d", $id));
    $wpdb->query($wpdb->prepare('DELETE FROM ' . bzc_t('rel') . ' WHERE member_id = %d OR target_id = %d', $id, $id));
    $wpdb->query($wpdb->prepare("DELETE FROM $M WHERE id = %d", $id));
    // uploaded files are named «community/YYYYMM/<member id>-…»
    foreach ((array)glob(bz_paths()['media'] . '/community/*/' . $id . '-*') as $f) if (is_file($f)) @unlink($f);
    if (!empty($m['staff_id'])) bz_admin_cfg_update(function ($c) use ($id) { foreach ($c['users'] as &$u) if ((int)($u['memberId'] ?? 0) === $id) unset($u['memberId']); unset($u); return $c; });
    bz_audit('community', 'حذف عضو لحسابه بنفسه: @' . $m['handle']);
}

function bz_api_c_profile_save(): void {
    global $wpdb;
    $m = bzc_require();
    $up = [];
    if (isset($_POST['name'])) { $up['name'] = bz_str(bz_in('name'), 50); if ($up['name'] === '') bz_err('c_name_required', 422); }
    if (isset($_POST['bio'])) $up['bio'] = mb_substr(sanitize_textarea_field((string)bz_in('bio')), 0, 160);
    if (isset($_POST['location'])) $up['location'] = bz_str(bz_in('location'), 40);
    foreach (['name', 'bio', 'location'] as $k) if (isset($up[$k]) && bzc_has_bad((string)$up[$k])) bz_err('c_bad_words', 422);   // insults are not taken here
    if (isset($_POST['website'])) { $w = esc_url_raw(trim((string)bz_in('website'))); $up['website'] = preg_match('~^https?://~i', $w) ? mb_substr($w, 0, 180) : ''; }
    foreach (['avatar', 'cover'] as $k) if (isset($_POST[$k])) { $v = (string)bz_in($k); $up[$k] = preg_match('~^community/[0-9]{6}/[a-zA-Z0-9._-]+$~', $v) || $v === '' ? $v : $m[$k]; }
    if (isset($_POST['email'])) {
        $e = sanitize_email((string)bz_in('email'));
        if ((string)bz_in('email') !== '' && !is_email($e)) bz_err('c_bad_email', 422);
        if ($e === '' && (string)$m['email'] !== '') bz_err('c_email_required', 422);   // an e-mail can be changed, not removed
        if ($e !== '' && $wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('members') . ' WHERE email = %s AND id <> %d', $e, $m['id']))) bz_err('c_email_taken', 409);
        $up['email'] = $e;
    }
    if (isset($_POST['handle'])) {
        $h = mb_strtolower(trim((string)bz_in('handle')));
        if ($h !== $m['handle']) {
            if (!bzc_handle_ok($h)) bz_err('c_bad_handle', 422);
            if (bzc_has_bad($h)) bz_err('c_bad_words', 422);
            if (!bzc_username_free($h, (int)$m['id'], (string)$m['staff_id'])) bz_err('c_handle_taken', 409);
            $up['handle'] = $h;
            if ($m['staff_id'] !== '') bz_admin_cfg_update(function ($c) use ($m, $h) { foreach ($c['users'] as &$u) if ((string)$u['id'] === (string)$m['staff_id']) $u['username'] = $h; unset($u); return $c; });
        }
    }
    if (isset($_POST['newPassword']) && (string)bz_in('newPassword') !== '') {
        if (!password_verify((string)bz_in('password'), $m['pass'])) bz_err('c_wrong_password', 403);
        if (mb_strlen((string)bz_in('newPassword')) < 8) bz_err('password_too_short', 422);
        $up['pass'] = bzc_password_hash((string)bz_in('newPassword'));
        $up['token_ver'] = (int)$m['token_ver'] + 1;
    }
    if ($up) $wpdb->update(bzc_t('members'), $up, ['id' => $m['id']]);
    $m = bzc_member((int)$m['id']);
    $csrf = isset($up['pass']) ? bzc_set_session($m) : bzc_csrf();
    if (isset($up['pass'])) bzc_sync_staff_hash($m, $up['pass']);
    bz_out(['ok' => true, 'me' => bzc_pub_member($m, true) + ['email' => $m['email']], 'csrf' => $csrf]);
}

/** Images (re-encoded, max 2048 px — strips anything hidden in the file) and short videos (mp4/webm/mov). */
function bz_api_c_upload(): void {
    $m = bzc_require();
    $cfg = bzc_cfg();
    bzc_rate('up|' . $m['id'], 60, HOUR_IN_SECONDS);
    if (empty($_FILES['file']) || (int)$_FILES['file']['error'] !== UPLOAD_ERR_OK) bz_err('file_too_large', 400, ['max' => (int)wp_max_upload_size()]);
    $f = $_FILES['file'];
    $mime = (string)(function_exists('finfo_open') ? finfo_file(finfo_open(FILEINFO_MIME_TYPE), $f['tmp_name']) : ($f['type'] ?? ''));
    $dir = 'community/' . gmdate('Ym');
    $abs = bz_paths()['media'] . '/' . $dir; if (!is_dir($abs)) wp_mkdir_p($abs);
    $base = $m['id'] . '-' . bin2hex(random_bytes(6));
    if (preg_match('~^image/(jpeg|png|webp|gif)$~', $mime)) {
        if (!$cfg['allowImages'] && bz_in('kind') === 'post') bz_err('c_images_off', 403);
        if ((int)$f['size'] > 12 * MB_IN_BYTES) bz_err('file_too_large', 400);
        $kind = (string)bz_in('kind', 'post');
        $ed = wp_get_image_editor($f['tmp_name']);
        if (is_wp_error($ed)) bz_err('type_not_allowed', 415);
        $max = $kind === 'avatar' ? 400 : ($kind === 'cover' ? 1500 : 2048);
        $sz = $ed->get_size();
        if ($kind === 'avatar') { $s = min($sz['width'], $sz['height']); $ed->crop((int)(($sz['width'] - $s) / 2), (int)(($sz['height'] - $s) / 2), $s, $s, $max, $max); }
        elseif ($sz['width'] > $max || $sz['height'] > $max) $ed->resize($max, $max, false);
        $ed->set_quality(84);
        $ext = $mime === 'image/png' ? 'png' : ($mime === 'image/gif' ? 'gif' : 'jpg');
        $saved = $ed->save($abs . '/' . $base . '.' . $ext, $ext === 'png' ? 'image/png' : ($ext === 'gif' ? 'image/gif' : 'image/jpeg'));
        if (is_wp_error($saved)) bz_err('move_failed', 500);
        $rel = $dir . '/' . basename($saved['path']);
        bz_out(['ok' => true, 'type' => 'image', 'path' => $rel, 'url' => bzc_media_url($rel), 'w' => (int)$saved['width'], 'h' => (int)$saved['height']]);
    }
    if (preg_match('~^video/(mp4|webm|quicktime)$~', $mime)) {
        if (!$cfg['allowVideo']) bz_err('c_video_off', 403);
        if ((int)$f['size'] > $cfg['videoMaxMb'] * MB_IN_BYTES) bz_err('file_too_large', 400, ['max' => $cfg['videoMaxMb'] * MB_IN_BYTES]);
        $ext = $mime === 'video/webm' ? 'webm' : 'mp4';
        if (!@move_uploaded_file($f['tmp_name'], $abs . '/' . $base . '.' . $ext)) bz_err('move_failed', 500);
        $rel = $dir . '/' . $base . '.' . $ext;
        bz_out(['ok' => true, 'type' => 'video', 'path' => $rel, 'url' => bzc_media_url($rel), 'w' => (int)bz_in('w', 0), 'h' => (int)bz_in('h', 0)]);
    }
    bz_err('type_not_allowed', 415);
}

/**
 * A video in pieces (the apps and the site send any video this way): id = the client's own random name for it, i = 0…n-1,
 * size = the whole file. Each piece is added at its place; the last one checks the whole and answers as c_upload does.
 * A piece sent again (a lost answer) is taken again at the same place, so a retry never doubles anything.
 */
function bz_api_c_upload_chunk(): void {
    $m = bzc_require();
    $cfg = bzc_cfg();
    if (!$cfg['allowVideo']) bz_err('c_video_off', 403);
    $id = preg_replace('/[^a-f0-9]/', '', strtolower((string)bz_in('id', '')));
    $i = (int)bz_in('i', 0); $n = (int)bz_in('n', 0); $size = (int)bz_in('size', 0);
    $max = $cfg['videoMaxMb'] * MB_IN_BYTES;
    if (strlen($id) < 16 || strlen($id) > 40 || $n < 1 || $i < 0 || $i >= $n || $size < 1) bz_err('bad_request', 400);
    if ($size > $max) bz_err('file_too_large', 400, ['max' => $max]);
    if ($n !== (int)ceil($size / bzc_chunk())) bz_err('bad_request', 400, ['chunk' => bzc_chunk()]);
    if (empty($_FILES['file']) || (int)$_FILES['file']['error'] !== UPLOAD_ERR_OK) bz_err('file_too_large', 400, ['max' => $max, 'chunk' => bzc_chunk()]);
    $len = (int)$_FILES['file']['size'];
    $want = $i < $n - 1 ? bzc_chunk() : $size - bzc_chunk() * ($n - 1);
    if ($len !== $want) bz_err('bad_request', 400, ['chunk' => bzc_chunk()]);
    $tmpDir = bz_paths()['media'] . '/community/tmp'; if (!is_dir($tmpDir)) { wp_mkdir_p($tmpDir); @file_put_contents($tmpDir . '/index.html', ''); @file_put_contents($tmpDir . '/.htaccess', "Require all denied\nDeny from all\n"); }
    $part = $tmpDir . '/' . (int)$m['id'] . '-' . $id . '.part';
    if ($i === 0) {
        bzc_rate('up|' . $m['id'], 60, HOUR_IN_SECONDS);
        foreach (glob($tmpDir . '/*.part') ?: [] as $old) if (filemtime($old) < time() - DAY_IN_SECONDS) @unlink($old);   // pieces of videos never finished
    } elseif (!is_file($part) || filesize($part) < bzc_chunk() * $i) bz_err('c_upload_lost', 409, ['have' => is_file($part) ? (int)floor(filesize($part) / bzc_chunk()) : 0]);
    $out = @fopen($part, $i === 0 ? 'wb' : 'r+b'); $in = @fopen($_FILES['file']['tmp_name'], 'rb');
    if (!$out || !$in) bz_err('move_failed', 500);
    fseek($out, bzc_chunk() * $i); $c = stream_copy_to_stream($in, $out); fclose($in);
    if ($i === $n - 1) ftruncate($out, $size);
    fclose($out);
    if ($c !== $len) bz_err('move_failed', 500);
    if ($i < $n - 1) bz_out(['ok' => true, 'next' => $i + 1]);
    clearstatcache(true, $part);
    if (filesize($part) !== $size) bz_err('c_upload_lost', 409, ['have' => (int)floor(filesize($part) / bzc_chunk())]);
    $mime = (string)(function_exists('finfo_open') ? finfo_file(finfo_open(FILEINFO_MIME_TYPE), $part) : '');
    if (!preg_match('~^video/(mp4|webm|quicktime|x-m4v)$~', $mime)) { @unlink($part); bz_err('type_not_allowed', 415); }
    $dir = 'community/' . gmdate('Ym');
    $abs = bz_paths()['media'] . '/' . $dir; if (!is_dir($abs)) wp_mkdir_p($abs);
    $ext = $mime === 'video/webm' ? 'webm' : 'mp4';
    $file = $abs . '/' . $m['id'] . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
    if (!@rename($part, $file)) { @unlink($part); bz_err('move_failed', 500); }
    @chmod($file, 0644);
    // the index to the front, so it starts playing before the whole video has come (as the recitations' videos)
    if ($ext === 'mp4' && function_exists('bz_fs_needed') && bz_fs_needed($file)) wp_schedule_single_event(time() + 5, 'bz_faststart_one', [$file]);
    $rel = $dir . '/' . basename($file);
    bz_out(['ok' => true, 'type' => 'video', 'path' => $rel, 'url' => bzc_media_url($rel), 'w' => (int)bz_in('w', 0), 'h' => (int)bz_in('h', 0)]);
}

/* ---------------------------------------------------------------- public API: posting */

function bz_api_c_post(): void {
    global $wpdb;
    $m = bzc_require();
    $cfg = bzc_cfg();
    bzc_require_free($m);
    bzc_rate('post|' . $m['id'], $cfg['postsPerHour'], HOUR_IN_SECONDS);
    bzc_rate('postq|' . $m['id'], 6, 60);
    $text = trim(str_replace("\r", '', (string)bz_in('text', '')));
    $text = preg_replace("/\n{3,}/", "\n\n", wp_check_invalid_utf8($text));
    $text = wp_strip_all_tags($text);
    if (mb_strlen($text) > BZC_MAX_TEXT) bz_err('c_too_long', 422);
    $media = [];
    foreach ((array)json_decode((string)bz_in('media', '[]'), true) as $x) {
        $p = (string)($x['path'] ?? '');
        if (!preg_match('~^community/[0-9]{6}/' . (int)$m['id'] . '-[a-f0-9]{12}\.(jpg|png|gif|mp4|webm)$~', $p) || !is_file(bz_paths()['media'] . '/' . $p)) continue;
        $type = preg_match('/\.(mp4|webm)$/', $p) ? 'video' : 'image';
        $media[] = ['type' => $type, 'url' => bzc_media_url($p), 'path' => $p, 'w' => (int)($x['w'] ?? 0), 'h' => (int)($x['h'] ?? 0)];
    }
    $vids = array_filter($media, fn($x) => $x['type'] === 'video');
    if ($vids) $media = [reset($vids)]; else $media = array_slice($media, 0, 4);
    $embed = bzc_parse_embed((string)bz_in('embed', ''));
    $reply = (int)bz_in('replyTo', 0); $quote = (int)bz_in('quoteOf', 0);
    $t = bzc_t('posts');
    $target = function (int $id) use ($wpdb, $t) { return $id ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND deleted = 0 AND kind = 'post'", $id), ARRAY_A) : null; };
    $rp = $target($reply); if ($reply && !$rp) bz_err('c_post_gone', 404);
    $qp = $target($quote); if ($quote && !$qp) bz_err('c_post_gone', 404);
    if ($rp && !bzc_can_reply($rp, $m)) bz_err(in_array((int)$rp['member_id'], bzc_rel($m)['wall'], true) ? 'c_blocked' : 'c_reply_limited', 403);
    if ($qp && in_array((int)$qp['member_id'], bzc_rel($m)['wall'], true)) bz_err('c_blocked', 403);
    $rule = $rp ? '' : (in_array((string)bz_in('replyRule', 'all'), ['follow', 'mention'], true) ? (string)bz_in('replyRule') : '');
    if ($text === '' && !$media && !$embed && !$qp) bz_err('c_empty', 422);
    // an insult in it: kept back (deleted = 2, seen by no one) until the administration allows it («تنتظر الموافقة»)
    $held = bzc_has_bad($text);
    $wpdb->insert($t, ['member_id' => $m['id'], 'kind' => 'post', 'body' => $text, 'media' => $media ? wp_json_encode($media) : '', 'embed' => $embed,
        'reply_to' => $rp ? (int)$rp['id'] : 0, 'quote_of' => $qp ? (int)$qp['id'] : 0, 'repost_of' => 0, 'reply_rule' => $rule, 'created' => time(), 'deleted' => $held ? 2 : 0]);
    $id = (int)$wpdb->insert_id;
    if (!$id) bz_err('c_failed', 500);
    $row = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d", $id), ARRAY_A);
    // the poster is told, with the words that kept it back marked (as «***») and the post's number, to take it back and fix it
    if ($held) bz_out(['ok' => true, 'held' => true, 'post' => null, 'id' => $id, 'preview' => bzc_clean($text)]);
    bzc_after_post($row);
    bz_out(['ok' => true, 'post' => bzc_hydrate([$row], $m)[0]]);
}
/** What a post sets going once it is out (at once, or when the administration allows a post kept back): counts, notices. */
function bzc_after_post(array $row): void {
    global $wpdb;
    $t = bzc_t('posts'); $id = (int)$row['id']; $mid = (int)$row['member_id'];
    $get = fn(int $x) => $x ? $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND deleted = 0", $x), ARRAY_A) : null;
    bzc_bump_member($mid, 'posts', 1);
    if ($rp = $get((int)$row['reply_to'])) { bzc_bump((int)$rp['id'], 'replies', 1); bzc_notify((int)$rp['member_id'], $mid, 'reply', $id); }
    if ($qp = $get((int)$row['quote_of'])) { bzc_bump((int)$qp['id'], 'quotes', 1); bzc_notify((int)$qp['member_id'], $mid, 'quote', $id); }
    if (preg_match_all('/@([a-z0-9_]{3,20})/i', (string)$row['body'], $mm)) foreach (array_slice(array_unique(array_map('mb_strtolower', $mm[1])), 0, 10) as $h) { $x = bzc_member_by_handle($h); if ($x) bzc_notify((int)$x['id'], $mid, 'mention', $id); }
}
function bz_api_c_delete(): void {
    global $wpdb;
    $m = bzc_require();
    $t = bzc_t('posts');
    $p = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND deleted IN (0, 2)", (int)bz_in('id', 0)), ARRAY_A);
    if (!$p || (int)$p['member_id'] !== (int)$m['id']) bz_err('not_found', 404);
    // still waiting for approval: taken back by its writer (nothing was counted for it yet)
    if ((int)$p['deleted'] === 2) { $wpdb->update($t, ['deleted' => 1], ['id' => $p['id']]); bz_out(['ok' => true]); }
    bzc_remove_post($p);
    bz_out(['ok' => true]);
}
function bzc_remove_post(array $p): void {
    global $wpdb;
    $wpdb->update(bzc_t('posts'), ['deleted' => 1], ['id' => $p['id']]);
    if ($p['kind'] === 'post') {
        bzc_bump_member((int)$p['member_id'], 'posts', -1);
        if ((int)$p['reply_to']) bzc_bump((int)$p['reply_to'], 'replies', -1);
        if ((int)$p['quote_of']) bzc_bump((int)$p['quote_of'], 'quotes', -1);
        $wpdb->query($wpdb->prepare('UPDATE ' . bzc_t('posts') . " SET deleted = 1 WHERE kind = 'repost' AND repost_of = %d", $p['id']));
    }
}
function bz_api_c_like(): void {
    global $wpdb;
    $m = bzc_require();
    $id = (int)bz_in('id', 0); $on = bz_in('on', '1') === '1';
    $p = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('posts') . " WHERE id = %d AND deleted = 0 AND kind = 'post'", $id), ARRAY_A);
    if (!$p) bz_err('c_post_gone', 404);
    if ($on) bzc_require_free($m);
    if ($on && in_array((int)$p['member_id'], bzc_rel($m)['wall'], true)) bz_err('c_blocked', 403);
    $has = (bool)$wpdb->get_var($wpdb->prepare('SELECT post_id FROM ' . bzc_t('likes') . ' WHERE member_id = %d AND post_id = %d', $m['id'], $id));
    if ($on && !$has) { $wpdb->insert(bzc_t('likes'), ['member_id' => $m['id'], 'post_id' => $id, 'created' => time()]); bzc_bump($id, 'likes', 1); bzc_notify((int)$p['member_id'], (int)$m['id'], 'like', $id); }
    if (!$on && $has) { $wpdb->delete(bzc_t('likes'), ['member_id' => $m['id'], 'post_id' => $id]); bzc_bump($id, 'likes', -1); }
    bz_out(['ok' => true, 'likes' => (int)$wpdb->get_var($wpdb->prepare('SELECT likes FROM ' . bzc_t('posts') . ' WHERE id = %d', $id)), 'liked' => $on]);
}
function bz_api_c_repost(): void {
    global $wpdb;
    $m = bzc_require();
    $t = bzc_t('posts');
    $id = (int)bz_in('id', 0); $on = bz_in('on', '1') === '1';
    $p = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND deleted = 0 AND kind = 'post'", $id), ARRAY_A);
    if (!$p) bz_err('c_post_gone', 404);
    if ($on) bzc_require_free($m);
    if ($on && in_array((int)$p['member_id'], bzc_rel($m)['wall'], true)) bz_err('c_blocked', 403);
    $mine = $wpdb->get_var($wpdb->prepare("SELECT id FROM $t WHERE member_id = %d AND kind = 'repost' AND repost_of = %d AND deleted = 0", $m['id'], $id));
    if ($on && !$mine) { bzc_rate('rp|' . $m['id'], 120, HOUR_IN_SECONDS); $wpdb->insert($t, ['member_id' => $m['id'], 'kind' => 'repost', 'body' => '', 'media' => '', 'embed' => '', 'repost_of' => $id, 'created' => time()]); bzc_bump($id, 'reposts', 1); bzc_notify((int)$p['member_id'], (int)$m['id'], 'repost', $id); }
    if (!$on && $mine) { $wpdb->update($t, ['deleted' => 1], ['id' => (int)$mine]); bzc_bump($id, 'reposts', -1); }
    bz_out(['ok' => true, 'reposts' => (int)$wpdb->get_var($wpdb->prepare("SELECT reposts FROM $t WHERE id = %d", $id)), 'reposted' => $on]);
}
function bz_api_c_follow(): void {
    global $wpdb;
    $m = bzc_require();
    $o = bzc_member_by_handle((string)bz_in('handle', ''));
    if (!$o || $o['status'] !== 'active' || (int)$o['id'] === (int)$m['id']) bz_err('not_found', 404);
    $on = bz_in('on', '1') === '1';
    if ($on) bzc_require_free($m);
    if ($on && bzc_blocked_between((int)$m['id'], (int)$o['id'])) bz_err('c_blocked', 403);
    $has = (bool)$wpdb->get_var($wpdb->prepare('SELECT follower FROM ' . bzc_t('follows') . ' WHERE follower = %d AND followee = %d', $m['id'], $o['id']));
    if ($on && !$has) { $wpdb->insert(bzc_t('follows'), ['follower' => $m['id'], 'followee' => $o['id'], 'created' => time()]); bzc_bump_member((int)$m['id'], 'following', 1); bzc_bump_member((int)$o['id'], 'followers', 1); bzc_notify((int)$o['id'], (int)$m['id'], 'follow'); }
    if (!$on && $has) { $wpdb->delete(bzc_t('follows'), ['follower' => $m['id'], 'followee' => $o['id']]); bzc_bump_member((int)$m['id'], 'following', -1); bzc_bump_member((int)$o['id'], 'followers', -1); }
    bz_out(['ok' => true, 'following' => $on, 'followers' => (int)bzc_member((int)$o['id'])['followers']]);
}
function bz_api_c_pin(): void {
    global $wpdb;
    $m = bzc_require();
    $t = bzc_t('posts'); $id = (int)bz_in('id', 0); $on = bz_in('on', '1') === '1';
    $p = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND member_id = %d AND kind = 'post' AND deleted = 0", $id, $m['id']), ARRAY_A);
    if (!$p) bz_err('not_found', 404);
    $wpdb->query($wpdb->prepare("UPDATE $t SET pinned = 0 WHERE member_id = %d", $m['id']));
    if ($on) $wpdb->update($t, ['pinned' => 1], ['id' => $id]);
    bz_out(['ok' => true]);
}
function bz_api_c_report(): void {
    global $wpdb;
    $m = bzc_require();
    bzc_rate('rep|' . $m['id'], 20, HOUR_IN_SECONDS);
    $id = (int)bz_in('id', 0);
    if (!$wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('posts') . ' WHERE id = %d', $id))) bz_err('not_found', 404);
    $wpdb->insert(bzc_t('reports'), ['post_id' => $id, 'member_id' => $m['id'], 'reason' => bz_str(bz_in('reason', ''), 190), 'created' => time()]);
    bz_out(['ok' => true]);
}

/** Block, mute or restrict a member (on = 1 / 0). Blocking also ends follows both ways. */
/** Admin limit from the community (site / app): only for a member linked to a dashboard account allowed to limit. */
function bz_api_c_limit(): void {
    $m = bzc_require();
    if (!bzc_can_limit($m)) bz_err('forbidden', 403);
    $o = bzc_member_by_handle((string)bz_in('handle', ''));
    if (!$o || $o['status'] === 'deleted') bz_err('not_found', 404);
    if ((int)$o['id'] === (int)$m['id'] || bzc_staff_of($o)) bz_err('c_cant_limit', 403);
    $up = bzc_set_limit($o, (float)bz_in('hours', 0), (string)bz_in('note', ''));
    $by = bzc_staff_of($m);
    bz_audit('community', ($up['limited_until'] ? 'تقييد' : 'إلغاء تقييد') . ' @' . $o['handle'] . ' — بواسطة ' . ($by['name'] ?? $by['username'] ?? $m['handle']) . ' من المجتمع');
    bz_out(['ok' => true, 'limitedUntil' => (int)$up['limited_until']]);
}
function bz_api_c_rel(): void {
    global $wpdb;
    $m = bzc_require();
    bzc_rate('rel|' . $m['id'], 120, HOUR_IN_SECONDS);
    $kind = (string)bz_in('kind', '');
    if (!in_array($kind, ['block', 'mute'], true)) bz_err('bad_request', 400);
    $o = bzc_member_by_handle((string)bz_in('handle', ''));
    if (!$o || (int)$o['id'] === (int)$m['id']) bz_err('not_found', 404);
    $on = bz_in('on', '1') === '1';
    $R = bzc_t('rel'); $F = bzc_t('follows');
    if ($on) {
        $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $R (member_id, target_id, kind, created) VALUES (%d, %d, %s, %d)", $m['id'], $o['id'], $kind, time()));
        if ($kind === 'block') foreach ([[(int)$m['id'], (int)$o['id']], [(int)$o['id'], (int)$m['id']]] as [$a, $b]) {
            if ($wpdb->delete($F, ['follower' => $a, 'followee' => $b])) { bzc_bump_member($a, 'following', -1); bzc_bump_member($b, 'followers', -1); }
        }
    } else $wpdb->delete($R, ['member_id' => $m['id'], 'target_id' => $o['id'], 'kind' => $kind]);
    $has = array_map('strval', $wpdb->get_col($wpdb->prepare("SELECT kind FROM $R WHERE member_id = %d AND target_id = %d", $m['id'], $o['id'])));
    bz_out(['ok' => true, 'rel' => ['block' => in_array('block', $has, true), 'mute' => in_array('mute', $has, true), 'restrict' => in_array('restrict', $has, true)]]);
}
/** The people I blocked / muted / restricted. */
function bz_api_c_rels(): void {
    global $wpdb;
    $m = bzc_current();
    if (!$m) bz_err('c_login_required', 401);
    $kind = (string)bz_in('kind', 'block');
    if (!in_array($kind, ['block', 'mute', 'restrict'], true)) bz_err('bad_request', 400);
    $rows = $wpdb->get_results($wpdb->prepare('SELECT m.* FROM ' . bzc_t('rel') . ' r JOIN ' . bzc_t('members') . " m ON m.id = r.target_id WHERE r.member_id = %d AND r.kind = %s AND m.status <> 'deleted' ORDER BY r.created DESC LIMIT 500", $m['id'], $kind), ARRAY_A);
    bz_out(['ok' => true, 'people' => array_map(fn($r) => bzc_pub_member($r, true), $rows)]);
}

/* ---------------------------------------------------------------- public API: reading */

function bzc_page_rows(string $where, array $args, int $before, int $limit = 20): array {
    global $wpdb;
    $t = bzc_t('posts');
    $hide = empty($GLOBALS['bzc_profile']) ? bzc_rel(bzc_current())['hide'] : bzc_rel(bzc_current())['wall'];
    $sql = "SELECT p.* FROM $t p JOIN " . bzc_t('members') . " m ON m.id = p.member_id WHERE p.deleted = 0 AND m.status = 'active' AND ($where)" . ($hide ? ' AND p.member_id NOT IN (' . bzc_ids_sql($hide) . ')' : '') . ($before ? ' AND p.id < %d' : '') . " ORDER BY p.id DESC LIMIT $limit";
    if ($before) $args[] = $before;
    return $wpdb->get_results($args ? $wpdb->prepare($sql, ...$args) : $sql, ARRAY_A);
}
function bzc_feed_out(array $rows, ?array $viewer, int $limit = 20): void {
    $items = bzc_items($rows, $viewer);
    bz_out(bzc_with_pin(['ok' => true, 'items' => $items, 'next' => count($rows) >= $limit ? (int)end($rows)['id'] : 0]));
}
/** The post pinned to the top of «لك» (by the owner or a community manager): on the first page, above everything, and not again below. */
function bzc_feed_pin_post(?array $viewer): ?array {
    global $wpdb;
    $id = (int)get_option('bzc_feed_pin', 0); if (!$id) return null;
    $p = $wpdb->get_row($wpdb->prepare('SELECT p.* FROM ' . bzc_t('posts') . ' p JOIN ' . bzc_t('members') . " m ON m.id = p.member_id WHERE p.id = %d AND p.deleted = 0 AND p.kind = 'post' AND m.status = 'active'", $id), ARRAY_A);
    if (!$p || in_array((int)$p['member_id'], bzc_rel($viewer)['hide'], true)) return null;
    $h = bzc_hydrate([$p], $viewer)[0] ?? null;
    if (!$h || $h['gone']) return null;
    $h['feedPinned'] = true;   // («pinned» stays the author's own profile pin)
    return $h;
}
function bzc_with_pin(array $out): array {
    if (empty($GLOBALS['bzc_feed_pin_on'])) return $out;
    $pin = bzc_feed_pin_post(bzc_current());
    if (!$pin) return $out;
    $out['items'] = array_values(array_filter($out['items'], fn($i) => (int)$i['post']['id'] !== (int)$pin['id'] || $i['repostBy']));
    $out['pinned'] = $pin;
    return $out;
}
/** Pin a post to the top of «لك» for everyone (on=0: unpin). The site owner only. */
function bz_api_c_feed_pin(): void {
    $m = bzc_require();
    if (!bzc_can_feed_pin($m)) bz_err('forbidden', 403);
    $id = (int)bz_in('id', 0);
    if (bz_in('on', '1') === '1') {
        global $wpdb;
        if (!$wpdb->get_var($wpdb->prepare('SELECT id FROM ' . bzc_t('posts') . " WHERE id = %d AND deleted = 0 AND kind = 'post' AND reply_to = 0", $id))) bz_err('not_found', 404);
        update_option('bzc_feed_pin', $id, false);
        bz_audit('community', 'تثبيت منشور في أول المجتمع: ' . $id);
    } else {
        if ($id && (int)get_option('bzc_feed_pin', 0) !== $id) bz_out(['ok' => true]);
        delete_option('bzc_feed_pin');
        bz_audit('community', 'إلغاء تثبيت المنشور من أول المجتمع');
    }
    bz_out(['ok' => true]);
}
/** The site owner only: the owner's community account(s), or the community account linked to the owner's dashboard account. */
function bzc_can_feed_pin(?array $m): bool { if (!$m) return false; $u = bzc_staff_of($m); return in_array((int)$m['id'], bzc_owner_ids(), true) || ($u && ($u['role'] ?? '') === 'owner'); }
/** The site owner's community account(s). */
function bzc_owner_ids(): array {
    global $wpdb; static $ids = null;
    if ($ids === null) $ids = array_map('intval', $wpdb->get_col('SELECT id FROM ' . bzc_t('members') . " WHERE status = 'active' AND (verified = 9 OR CONCAT(',', badges, ',') LIKE '%,owner,%')") ?: []);
    return $ids;
}
/**
 * «لك» — like X, but calm:
 *  - a visitor without an account: only the owner's posts
 *  - a member: the owner's and official accounts' posts, their own, and the people they follow; plus now and then
 *    (about one in five, a different pick each day) a post others liked or answered from someone they don't follow.
 *    A post nobody interacted with is never pushed to people who don't follow its author.
 */
function bz_api_c_feed(): void {
    global $wpdb;
    if (!bzc_cfg()['enabled']) bz_err('c_disabled', 403);
    $v = bzc_current();
    $before = (int)bz_in('before', 0);
    $owners = bzc_owner_ids();
    $GLOBALS['bzc_feed_pin_on'] = !$before && bz_in('tab', 'all') !== 'following';   // «لك», first page
    if (bz_in('tab', 'all') === 'following' && $v) {
        $ids = array_map('intval', $wpdb->get_col($wpdb->prepare('SELECT followee FROM ' . bzc_t('follows') . ' WHERE follower = %d', $v['id'])));
        $ids[] = (int)$v['id'];
        bzc_feed_out(bzc_page_rows("p.reply_to = 0 AND p.member_id IN (" . implode(',', $ids) . ')', [], $before), $v);
    }
    if (!$v) bzc_feed_out(bzc_page_rows('p.reply_to = 0 AND p.member_id IN (' . bzc_ids_sql($owners) . ')', [], $before), null);
    // the owner and the moderators see every member's posts (they look after the community), newest first
    if (in_array((int)$v['id'], $owners, true) || bzc_can_limit($v)) bzc_feed_out(bzc_page_rows('p.reply_to = 0', [], $before), $v);
    $official = array_map('intval', $wpdb->get_col('SELECT id FROM ' . bzc_t('members') . " WHERE status = 'active' AND (verified > 0 OR CONCAT(',', badges, ',') LIKE '%,official,%')") ?: []);   // official and verified accounts
    $core = array_values(array_unique(array_merge($owners, $official, [(int)$v['id']], array_map('intval', $wpdb->get_col($wpdb->prepare('SELECT followee FROM ' . bzc_t('follows') . ' WHERE follower = %d', $v['id'])) ?: []))));
    $rows = bzc_page_rows('p.reply_to = 0 AND p.member_id IN (' . bzc_ids_sql($core) . ')', [], $before);
    $full = count($rows) >= 20;
    // discovery: only inside this page's time span, so pages never repeat a post
    $lo = $full ? (int)end($rows)['id'] : 0;
    // about one in five on a full page; on the last page (a small community, or few people followed) fill it up with
    // other members' posts that people engaged with, so the feed never looks empty
    $want = $full ? min(4, max(1, intdiv(count($rows), 5))) : max(3, 20 - count($rows));
    $cand = bzc_page_rows("p.reply_to = 0 AND p.kind <> 'repost' AND (p.likes + p.replies + p.reposts + p.quotes) > 0 AND p.member_id NOT IN (" . bzc_ids_sql($core) . ') AND p.id > %d', [$lo], $before, 60);
    $day = wp_date('Y-m-d');
    if ($full) $cand = array_filter($cand, fn($r) => crc32($day . '|' . $v['id'] . '|' . $r['id']) % 3 !== 0);   // a different pick each day
    usort($cand, fn($a, $b) => ((int)$b['likes'] + 2 * (int)$b['replies'] + 2 * (int)$b['reposts'] + 2 * (int)$b['quotes']) <=> ((int)$a['likes'] + 2 * (int)$a['replies'] + 2 * (int)$a['reposts'] + 2 * (int)$a['quotes']));
    $seenAuthors = []; $extra = [];
    $perAuthor = $full ? 1 : 3;
    foreach ($cand as $r) { if (count($extra) >= $want) break; $n = $seenAuthors[$r['member_id']] ?? 0; if ($n >= $perAuthor) continue; $seenAuthors[$r['member_id']] = $n + 1; $extra[] = $r; }
    $all = array_merge($rows, $extra);
    usort($all, fn($a, $b) => (int)$b['id'] <=> (int)$a['id']);
    bz_out(bzc_with_pin(['ok' => true, 'items' => bzc_items($all, $v), 'next' => $full ? $lo : 0]));
}
function bz_api_c_user(): void {
    global $wpdb;
    if (!bzc_cfg()['enabled']) bz_err('c_disabled', 403);
    $v = bzc_current();
    $u = bzc_member_by_handle((string)bz_in('handle', ''));
    if (!$u || $u['status'] === 'deleted') bz_err('not_found', 404);
    $tab = (string)bz_in('tab', 'posts'); $before = (int)bz_in('before', 0);
    $prof = bzc_pub_member($u, true);
    if ($u['status'] !== 'active') bz_out(['ok' => true, 'user' => $prof, 'suspended' => true, 'items' => [], 'next' => 0]);
    $rel = bzc_rel($v); $uid = (int)$u['id'];
    $prof['rel'] = ['block' => in_array($uid, $rel['block'], true), 'mute' => in_array($uid, $rel['mute'], true), 'restrict' => in_array($uid, $rel['restrict'], true), 'blockedMe' => in_array($uid, $rel['blockedBy'], true)];
    if (bzc_can_limit($v)) $prof['limitedUntil'] = bzc_limited($u);
    if ($prof['rel']['blockedMe'] || $prof['rel']['block']) bz_out(['ok' => true, 'user' => $prof, 'blocked' => true, 'items' => [], 'next' => 0]);
    $GLOBALS['bzc_profile'] = true;   // a muted person's own page still shows their posts
    $prof['followsMe'] = $v ? (bool)$wpdb->get_var($wpdb->prepare('SELECT follower FROM ' . bzc_t('follows') . ' WHERE follower = %d AND followee = %d', $u['id'], $v['id'])) : false;
    $prof['iFollow'] = $v ? (bool)$wpdb->get_var($wpdb->prepare('SELECT follower FROM ' . bzc_t('follows') . ' WHERE follower = %d AND followee = %d', $v['id'], $u['id'])) : false;
    $pinned = null;
    if ($tab === 'replies') $rows = bzc_page_rows("p.member_id = %d AND p.kind = 'post' AND p.reply_to > 0", [(int)$u['id']], $before);
    elseif ($tab === 'media') $rows = bzc_page_rows("p.member_id = %d AND p.kind = 'post' AND p.media <> ''", [(int)$u['id']], $before);
    elseif ($tab === 'likes') {
        $t = bzc_t('posts'); $l = bzc_t('likes');
        $rows = $wpdb->get_results($wpdb->prepare("SELECT p.* FROM $l k JOIN $t p ON p.id = k.post_id WHERE k.member_id = %d AND p.deleted = 0" . ($before ? ' AND p.id < %d' : '') . ' ORDER BY p.id DESC LIMIT 20', ...($before ? [(int)$u['id'], $before] : [(int)$u['id']])), ARRAY_A);
    } else {
        $rows = bzc_page_rows("p.member_id = %d AND p.reply_to = 0", [(int)$u['id']], $before);
        $pageFull = count($rows) >= 20; $pageLast = $rows ? (int)end($rows)['id'] : 0;   // before taking the pinned post out
        if (!$before) {
            $pr = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('posts') . " WHERE member_id = %d AND pinned = 1 AND deleted = 0 AND kind = 'post'", $u['id']), ARRAY_A);
            if ($pr) { $pinned = bzc_hydrate([$pr], $v)[0]; $rows = array_values(array_filter($rows, fn($r) => (int)$r['id'] !== (int)$pr['id'])); }
        }
    }
    $items = bzc_items($rows, $v, false);
    $next = isset($pageFull) ? ($pageFull ? $pageLast : 0) : (count($rows) >= 20 ? (int)end($rows)['id'] : 0);
    bz_out(['ok' => true, 'user' => $prof, 'pinned' => $pinned, 'items' => $items, 'next' => $next]);
}
function bz_api_c_thread(): void {
    global $wpdb;
    if (!bzc_cfg()['enabled']) bz_err('c_disabled', 403);
    $v = bzc_current();
    $t = bzc_t('posts');
    $p = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d AND kind = 'post'", (int)bz_in('id', 0)), ARRAY_A);
    if (!$p) bz_err('not_found', 404);
    $rel = bzc_rel($v);
    if (in_array((int)$p['member_id'], $rel['wall'], true)) bz_err('c_blocked', 403);
    // ancestors (the conversation above), up to 8
    $up = []; $cur = $p;
    for ($i = 0; $i < 8 && (int)$cur['reply_to']; $i++) { $cur = $wpdb->get_row($wpdb->prepare("SELECT * FROM $t WHERE id = %d", (int)$cur['reply_to']), ARRAY_A); if (!$cur) break; array_unshift($up, $cur); }
    if ((int)bz_in('view', 0) === 1 && (int)$p['deleted'] === 0) $wpdb->query($wpdb->prepare("UPDATE $t SET views = views + 1 WHERE id = %d", $p['id']));
    $replies = $wpdb->get_results($wpdb->prepare("SELECT p.* FROM $t p JOIN " . bzc_t('members') . " m ON m.id = p.member_id WHERE p.reply_to = %d AND p.deleted = 0 AND m.status = 'active' ORDER BY p.likes DESC, p.id ASC LIMIT 100", $p['id']), ARRAY_A);
    // hidden: people the viewer blocked or muted (or who blocked them); a restricted member's replies are seen only by them and the post's author
    $restrictedBy = array_map('intval', $wpdb->get_col($wpdb->prepare('SELECT target_id FROM ' . bzc_t('rel') . " WHERE member_id = %d AND kind = 'restrict'", $p['member_id'])));
    $vid = $v ? (int)$v['id'] : 0;
    $replies = array_values(array_filter($replies, function ($r) use ($rel, $restrictedBy, $vid, $p) {
        $a = (int)$r['member_id'];
        if (in_array($a, $rel['hide'], true)) return false;
        if (in_array($a, $restrictedBy, true) && $vid !== $a && $vid !== (int)$p['member_id']) return false;
        return true;
    }));
    $up = array_values(array_filter($up, fn($r) => !in_array((int)$r['member_id'], $rel['wall'], true)));
    $main = bzc_hydrate([$p], $v)[0];
    $main['views'] = (int)$p['views'];
    $rh = bzc_hydrate($replies, $v);
    foreach ($rh as &$x) if ($x['author'] && in_array((int)$x['author']['id'], $restrictedBy, true)) $x['restricted'] = true;
    unset($x);
    bz_out(['ok' => true, 'post' => $main, 'ancestors' => bzc_hydrate($up, $v), 'replies' => $rh]);
}
function bz_api_c_people(): void {
    global $wpdb;
    $v = bzc_current();
    $u = bzc_member_by_handle((string)bz_in('handle', ''));
    if (!$u) bz_err('not_found', 404);
    $f = bzc_t('follows'); $mt = bzc_t('members');
    $list = (string)bz_in('list', 'followers');
    $per = 30; $off = max(0, (int)bz_in('off', 0));
    $q = trim(ltrim(bz_str(bz_in('q', ''), 60), '@'));
    $join = $list === 'following' ? 'm.id = f.followee WHERE f.follower = %d' : 'm.id = f.follower WHERE f.followee = %d';
    $where = " AND m.status = 'active'"; $args = [(int)$u['id']];
    if ($list === 'verified') $where .= " AND (m.verified > 0 OR m.badges <> '')";   // any account with a badge (verified, official, reciter…)
    if ($q !== '') { $like = '%' . $wpdb->esc_like($q) . '%'; $where .= ' AND (m.handle LIKE %s OR m.name LIKE %s)'; $args[] = $like; $args[] = $like; }
    $wall = bzc_rel($v)['wall'];
    if ($wall) $where .= ' AND m.id NOT IN (' . implode(',', array_map('intval', $wall)) . ')';
    $args[] = $per + 1; $args[] = $off;
    $rows = $wpdb->get_results($wpdb->prepare("SELECT m.* FROM $f f JOIN $mt m ON $join$where ORDER BY f.created DESC, m.id DESC LIMIT %d OFFSET %d", ...$args), ARRAY_A);
    $more = count($rows) > $per; $rows = array_slice($rows, 0, $per);
    $mine = []; $back = [];
    if ($v && $rows) {
        $ids = implode(',', array_map(fn($r) => (int)$r['id'], $rows));
        foreach ($wpdb->get_col($wpdb->prepare("SELECT followee FROM $f WHERE follower = %d AND followee IN ($ids)", $v['id'])) as $x) $mine[(int)$x] = 1;
        foreach ($wpdb->get_col($wpdb->prepare("SELECT follower FROM $f WHERE followee = %d AND follower IN ($ids)", $v['id'])) as $x) $back[(int)$x] = 1;
    }
    $out = ['ok' => true, 'people' => array_map(fn($r) => bzc_pub_member($r, true) + ['iFollow' => isset($mine[(int)$r['id']]), 'followsMe' => isset($back[(int)$r['id']])], $rows), 'next' => $more ? $off + $per : 0];
    if ($off === 0) $out['user'] = bzc_pub_member($u, true);
    bz_out($out);
}
function bz_api_c_search(): void {
    global $wpdb;
    $v = bzc_current();
    $q = trim(bz_str(bz_in('q', ''), 60));
    if (mb_strlen($q) < 2) bz_out(['ok' => true, 'people' => [], 'items' => []]);
    $like = '%' . $wpdb->esc_like(ltrim($q, '@')) . '%';
    $people = $wpdb->get_results($wpdb->prepare('SELECT * FROM ' . bzc_t('members') . " WHERE status = 'active' AND (handle LIKE %s OR name LIKE %s) ORDER BY verified DESC, followers DESC LIMIT 8", $like, $like), ARRAY_A);
    $wall = bzc_rel($v)['wall']; $people = array_values(array_filter($people, fn($r) => !in_array((int)$r['id'], $wall, true)));
    $rows = bzc_page_rows("p.kind = 'post' AND p.body LIKE %s", ['%' . $wpdb->esc_like($q) . '%'], (int)bz_in('before', 0));
    bz_out(['ok' => true, 'people' => array_map(fn($r) => bzc_pub_member($r, true), $people), 'items' => bzc_items($rows, $v), 'next' => count($rows) >= 20 ? (int)end($rows)['id'] : 0]);
}
/**
 * «حسابات مقترحة», for everyone (visitors too), ranked as X ranks «who to follow»: each account gets points — it follows
 * you (you have not followed back): most; people you follow follow it (one share per person); a badge (verified, reciter…);
 * how many follow it; how lately it was here and whether it posts; a new member a little lift, so the members find each
 * other — and a small mix that changes each day, so the same few are not always shown. The owner comes first until you
 * follow the owner. Never: yourself, people you already follow, hidden or stopped accounts.
 */
function bz_api_c_suggest(): void {
    global $wpdb;
    $v = bzc_current(); $mt = bzc_t('members'); $f = bzc_t('follows');
    $vid = $v ? (int)$v['id'] : 0;
    $owners = bzc_owner_ids();
    $mine = $v ? array_map('intval', $wpdb->get_col($wpdb->prepare("SELECT followee FROM $f WHERE follower = %d", $vid)) ?: []) : [];
    // never: yourself, people you follow, hidden accounts, and those you closed with «×» (a visitor's own list comes with the ask)
    $skip = array_merge($mine, $vid ? [$vid] : [], $v ? bzc_rel($v)['hide'] : [], $v ? bzc_rel($v)['nosug'] : [], bzc_skip_handles((string)bz_in('skip', '')));
    $for = trim((string)bz_in('for', ''));
    // the ones already on screen: others come first, they fill in when there are too few
    if ($for !== '') { bzc_suggest_related($v, $for, $skip, $mine, bzc_skip_handles((string)bz_in('shown', ''))); return; }
    $not = ' AND id NOT IN (' . bzc_ids_sql($skip) . ')';
    if (bzc_cfg()['suggest'] === 'classic') { bzc_suggest_out(bzc_suggest_classic($v, $owners, $mine, $skip)); }
    $score = []; $rows = [];
    $take = function (array $rs, callable $pts) use (&$score, &$rows, $skip) {
        foreach ($rs as $r) { $id = (int)$r['id']; if (in_array($id, $skip, true) || ($r['status'] ?? 'active') !== 'active') continue; $rows[$id] = $r; $score[$id] = ($score[$id] ?? 0) + $pts($r); }
    };
    // those who follow you (to follow back)
    $back = $vid ? array_map('intval', $wpdb->get_col($wpdb->prepare("SELECT follower FROM $f WHERE followee = %d", $vid)) ?: []) : [];
    if ($back) $take($wpdb->get_results("SELECT * FROM $mt WHERE id IN (" . bzc_ids_sql(array_slice($back, 0, 200)) . ")$not", ARRAY_A) ?: [], fn($r) => 60);
    // followed by the people you follow
    if ($mine) $take($wpdb->get_results("SELECT m.*, COUNT(*) n FROM $f x JOIN $mt m ON m.id = x.followee WHERE x.follower IN (" . bzc_ids_sql(array_slice($mine, 0, 300)) . ") AND m.id NOT IN (" . bzc_ids_sql($skip) . ") GROUP BY m.id ORDER BY n DESC LIMIT 40", ARRAY_A) ?: [], fn($r) => 12 * min(5, (int)$r['n']));
    // badged, then the members around lately (posting or new)
    $take($wpdb->get_results("SELECT * FROM $mt WHERE status = 'active' AND (verified > 0 OR badges <> '')$not ORDER BY followers DESC LIMIT 30", ARRAY_A) ?: [], fn($r) => 14);
    $take($wpdb->get_results($wpdb->prepare("SELECT * FROM $mt WHERE status = 'active' AND last_seen > %d$not ORDER BY last_seen DESC LIMIT 120", time() - 60 * DAY_IN_SECONDS), ARRAY_A) ?: [], fn($r) => 0);
    $day = wp_date('Y-m-d'); $now = time();
    foreach ($rows as $id => $r) {
        $days = max(0, ($now - (int)$r['last_seen']) / DAY_IN_SECONDS);
        $score[$id] += 6 * log(1 + (int)$r['followers'])               // followed by many
            + ((int)$r['posts'] > 0 ? 6 + 2 * log(1 + (int)$r['posts']) : 0) // posts
            + max(0, 10 - $days / 3)                                        // here lately
            + ($now - (int)$r['created'] < 14 * DAY_IN_SECONDS ? 5 : 0)     // new member
            + (crc32($day . '|' . $vid . '|' . $id) % 1000) / 100;          // the day's mix (0–10)
    }
    arsort($score);
    $ids = array_slice(array_keys($score), 0, 10);
    // the owner first, until followed
    $own = array_values(array_filter($owners, fn($o) => !in_array($o, $skip, true)));
    if ($own) { $ids = array_values(array_unique(array_merge($own, $ids))); foreach ($own as $o) if (!isset($rows[$o])) { $r = bzc_member($o); if ($r) $rows[$o] = $r; } }
    $ids = array_slice(array_values(array_filter($ids, fn($i) => isset($rows[$i]))), 0, 10);
    $backSet = array_fill_keys($back, 1);
    bzc_suggest_out(array_map(fn($i) => bzc_pub_member($rows[$i], true) + ['iFollow' => false, 'followsMe' => isset($backSet[$i])], $ids));
}
/** handles sent along: a visitor's closed suggestions (kept on the device), and the ones already on screen (not shown twice) */
function bzc_skip_handles(string $csv): array {
    global $wpdb;
    $hs = array_slice(array_values(array_filter(array_map(fn($h) => strtolower(preg_replace('/[^A-Za-z0-9_.]/', '', ltrim(trim($h), '@'))), explode(',', $csv)))), 0, 200);
    if (!$hs) return [];
    return array_map('intval', $wpdb->get_col('SELECT id FROM ' . bzc_t('members') . " WHERE handle IN ('" . implode("','", array_map('esc_sql', $hs)) . "')") ?: []);
}
/**
 * After following someone (as on X): accounts like them — followed by the people who follow them, the ones they follow,
 * the ones who follow them — weighed with the usual signs (followers, posts, here lately). Up to six, never the same
 * ones as above; topped up with the usual suggestions when they have too few around them.
 */
function bzc_suggest_related(?array $v, string $for, array $skip, array $mine, array $shown = []): void {
    global $wpdb;
    $mt = bzc_t('members'); $f = bzc_t('follows');
    $t = bzc_member_by_handle(ltrim($for, '@'));
    if (!$t) bz_out(['ok' => true, 'people' => [], 'tags' => []]);
    $tid = (int)$t['id']; $skip[] = $tid;
    $score = []; $rows = [];
    $take = function (array $rs, callable $pts) use (&$score, &$rows, $skip) {
        foreach ($rs as $r) { $id = (int)$r['id']; if (in_array($id, $skip, true) || ($r['status'] ?? 'active') !== 'active') continue; $rows[$id] = $r; $score[$id] = ($score[$id] ?? 0) + $pts($r); }
    };
    $not = ' AND m.id NOT IN (' . bzc_ids_sql($skip) . ')';
    // who follows them also follows…
    $take($wpdb->get_results($wpdb->prepare("SELECT m.*, COUNT(*) n FROM $f a JOIN $f b ON b.follower = a.follower JOIN $mt m ON m.id = b.followee WHERE a.followee = %d AND m.status = 'active'$not GROUP BY m.id ORDER BY n DESC LIMIT 40", $tid), ARRAY_A) ?: [], fn($r) => 10 * min(6, (int)$r['n']));
    // the ones they follow, and the ones who follow them
    $take($wpdb->get_results($wpdb->prepare("SELECT m.* FROM $f x JOIN $mt m ON m.id = x.followee WHERE x.follower = %d AND m.status = 'active'$not LIMIT 60", $tid), ARRAY_A) ?: [], fn($r) => 16);
    $take($wpdb->get_results($wpdb->prepare("SELECT m.* FROM $f x JOIN $mt m ON m.id = x.follower WHERE x.followee = %d AND m.status = 'active'$not ORDER BY m.followers DESC LIMIT 60", $tid), ARRAY_A) ?: [], fn($r) => 6);
    $now = time();
    foreach ($rows as $id => $r) if ($now - (int)$r['last_seen'] > 120 * DAY_IN_SECONDS) unset($rows[$id], $score[$id]);   // away for months
    foreach ($rows as $id => $r) {
        $days = max(0, ($now - (int)$r['last_seen']) / DAY_IN_SECONDS);
        $score[$id] += 5 * log(1 + (int)$r['followers']) + ((int)$r['posts'] > 0 ? 5 : 0) + max(0, 8 - $days / 4) + ((int)$r['verified'] > 0 || (string)$r['badges'] !== '' ? 6 : 0);
    }
    arsort($score);
    $ranked = array_keys($score);
    $fresh = array_values(array_filter($ranked, fn($i) => !in_array($i, $shown, true)));
    $ids = array_slice(count($fresh) >= 4 ? $fresh : array_merge($fresh, array_values(array_diff($ranked, $fresh))), 0, 6);
    // too few around them: the usual ones (badged and active members), the most followed first
    if (count($ids) < 3) {
        $more = $wpdb->get_results($wpdb->prepare("SELECT * FROM $mt m WHERE m.status = 'active' AND m.last_seen > %d AND (m.posts > 0 OR m.verified > 0 OR m.badges <> '')$not AND m.id NOT IN (" . bzc_ids_sql(array_merge($ids, [0])) . ") ORDER BY m.verified DESC, m.followers DESC, m.last_seen DESC LIMIT " . (6 - count($ids)), time() - 90 * DAY_IN_SECONDS), ARRAY_A) ?: [];
        foreach ($more as $r) { $rows[(int)$r['id']] = $r; $ids[] = (int)$r['id']; }
    }
    $back = $v ? array_fill_keys(array_map('intval', $wpdb->get_col($wpdb->prepare("SELECT follower FROM $f WHERE followee = %d", (int)$v['id'])) ?: []), 1) : [];
    bz_out(['ok' => true, 'for' => $t['handle'], 'people' => array_map(fn($i) => bzc_pub_member($rows[$i], true) + ['iFollow' => false, 'followsMe' => isset($back[$i])], $ids), 'tags' => []]);
}
/** «×» on a suggested account: not suggested to this member again (undone with on=0) */
function bz_api_c_suggest_hide(): void {
    global $wpdb;
    $m = bzc_require();
    bzc_rate('sughide|' . $m['id'], 300, HOUR_IN_SECONDS);
    $o = bzc_member_by_handle(ltrim((string)bz_in('handle', ''), '@'));
    if (!$o || (int)$o['id'] === (int)$m['id']) bz_err('not_found', 404);
    $R = bzc_t('rel');
    if (bz_in('on', '1') === '1') $wpdb->query($wpdb->prepare("INSERT IGNORE INTO $R (member_id, target_id, kind, created) VALUES (%d, %d, 'nosug', %d)", $m['id'], $o['id'], time()));
    else $wpdb->delete($R, ['member_id' => $m['id'], 'target_id' => $o['id'], 'kind' => 'nosug']);
    bz_out(['ok' => true]);
}
/**
 * The earlier «حسابات مقترحة» (chosen in the dashboard: المجتمع ← ترتيب الحسابات المقترحة ← الترتيب السابق): first the owner;
 * once you follow the owner — accounts with a badge, people followed by the people you follow, and a few active members
 * (a different few each day). Never yourself, people you follow, hidden accounts, or accounts that haven't posted yet.
 */
function bzc_suggest_classic(?array $v, array $owners, array $mine, array $skip): array {
    global $wpdb;
    $mt = bzc_t('members'); $f = bzc_t('follows');
    $pick = [];
    $add = function (array $rows) use (&$pick, $skip) { foreach ($rows as $r) { $id = (int)$r['id']; if (count($pick) >= 5 || isset($pick[$id]) || in_array($id, $skip, true)) continue; $pick[$id] = $r; } };
    if ($owners) $add($wpdb->get_results('SELECT * FROM ' . $mt . ' WHERE id IN (' . bzc_ids_sql($owners) . ')', ARRAY_A) ?: []);
    $followsOwner = $v && (!$owners || array_intersect($owners, $mine) || in_array((int)$v['id'], $owners, true));
    if ($followsOwner) {
        $not = ' AND id NOT IN (' . bzc_ids_sql($skip) . ')';
        $day = wp_date('Y-m-d');
        $badged = $wpdb->get_results("SELECT * FROM $mt WHERE status = 'active' AND (verified > 0 OR badges <> '')$not ORDER BY followers DESC LIMIT 20", ARRAY_A) ?: [];
        usort($badged, fn($a, $b) => crc32($day . $a['id']) <=> crc32($day . $b['id']));
        $add(array_slice($badged, 0, 2));
        if ($mine) $add($wpdb->get_results($wpdb->prepare("SELECT m.*, COUNT(*) n FROM $f x JOIN $mt m ON m.id = x.followee WHERE x.follower IN (" . bzc_ids_sql($mine) . ") AND m.status = 'active' AND m.posts > 0 AND m.id NOT IN (" . bzc_ids_sql($skip) . ") GROUP BY m.id ORDER BY n DESC, m.followers DESC LIMIT %d", 3), ARRAY_A) ?: []);
        $active = $wpdb->get_results($wpdb->prepare("SELECT * FROM $mt WHERE status = 'active' AND posts > 0 AND last_seen > %d$not ORDER BY followers DESC LIMIT 40", time() - 30 * DAY_IN_SECONDS), ARRAY_A) ?: [];
        usort($active, fn($a, $b) => crc32($day . '|' . ($v['id'] ?? 0) . '|' . $a['id']) <=> crc32($day . '|' . ($v['id'] ?? 0) . '|' . $b['id']));
        $add($active);
    }
    // «رد المتابعة» shows here too
    $back = $v ? array_fill_keys(array_map('intval', $wpdb->get_col($wpdb->prepare("SELECT follower FROM $f WHERE followee = %d", (int)$v['id'])) ?: []), 1) : [];
    return array_map(fn($r) => bzc_pub_member($r, true) + ['iFollow' => false, 'followsMe' => isset($back[(int)$r['id']])], array_values($pick));
}
/** the people chosen (either way) and the week's hashtags (none with an insult in it) */
function bzc_suggest_out(array $people): void {
    global $wpdb;
    $tags = [];
    foreach ($wpdb->get_col($wpdb->prepare('SELECT body FROM ' . bzc_t('posts') . " WHERE deleted = 0 AND kind = 'post' AND created > %d AND body LIKE %s ORDER BY id DESC LIMIT 400", time() - 7 * DAY_IN_SECONDS, '%#%')) as $b)
        if (preg_match_all('/#([\p{L}\p{N}_]{2,40})/u', $b, $mm)) foreach (array_unique($mm[1]) as $tg) $tags[$tg] = ($tags[$tg] ?? 0) + 1;
    arsort($tags);
    $tags = array_filter($tags, fn($k) => !bzc_has_bad((string)$k), ARRAY_FILTER_USE_KEY);
    bz_out(['ok' => true, 'people' => $people, 'tags' => array_slice(array_map(fn($k, $n) => ['tag' => $k, 'n' => $n], array_keys($tags), $tags), 0, 6)]);
}
function bz_api_c_notifs(): void {
    global $wpdb;
    $m = bzc_current();
    if (!$m) bz_err('c_login_required', 401);
    $n = bzc_t('notifs');
    $rows = $wpdb->get_results($wpdb->prepare("SELECT * FROM $n WHERE member_id = %d ORDER BY id DESC LIMIT 60", $m['id']), ARRAY_A);
    $actors = []; $posts = [];
    $aids = array_unique(array_map(fn($r) => (int)$r['actor_id'], $rows));
    if ($aids) foreach ($wpdb->get_results('SELECT * FROM ' . bzc_t('members') . ' WHERE id IN (' . implode(',', $aids) . ')', ARRAY_A) as $a) $actors[(int)$a['id']] = $a;
    $pids = array_values(array_filter(array_unique(array_map(fn($r) => (int)$r['post_id'], $rows))));
    if ($pids) foreach (bzc_hydrate($wpdb->get_results('SELECT * FROM ' . bzc_t('posts') . ' WHERE id IN (' . implode(',', $pids) . ')', ARRAY_A), $m) as $p) $posts[$p['id']] = $p;
    $out = [];
    $hideN = bzc_rel($m)['hide'];
    foreach ($rows as $r) { $a = $actors[(int)$r['actor_id']] ?? null; if (!$a || $a['status'] !== 'active' || in_array((int)$a['id'], $hideN, true)) continue;
        $out[] = ['id' => (int)$r['id'], 'type' => $r['type'], 'actor' => bzc_pub_member($a), 'post' => $posts[(int)$r['post_id']] ?? null, 'seen' => (int)$r['seen'] === 1, 'created' => (int)$r['created']]; }
    if (bz_in('mark', '') === '1' && isset($_SERVER['HTTP_X_BZC_CSRF']) && hash_equals(bzc_csrf(), (string)$_SERVER['HTTP_X_BZC_CSRF'])) $wpdb->query($wpdb->prepare("UPDATE $n SET seen = 1 WHERE member_id = %d AND seen = 0", $m['id']));
    bz_out(['ok' => true, 'items' => $out]);
}

/* ---------------------------------------------------------------- dashboard (perm: community) */

function bzc_admin_member(array $r, ?array $seen = null): array {
    $o = bzc_pub_member($r, true) + ['lastSeen' => (int)$r['last_seen'], 'staffId' => $r['staff_id'], 'limitedUntil' => bzc_limited($r), 'limitNote' => (string)($r['limit_note'] ?? '')];
    // e-mail, IP addresses and devices: only for «إدارة المجتمع» (a moderator who can only limit doesn't see them)
    if (bz_can('community')) {
        $o += ['email' => $r['email'], 'lastIp' => $r['last_ip']];
        if ($seen) $o += ['lastPlatform' => $seen['platform'], 'lastDevice' => $seen['device']];
    }
    return $o;
}
/** The latest «seen» row of each member in $ids. */
function bzc_last_seen_rows(array $ids): array {
    global $wpdb; $ids = array_filter(array_map('intval', $ids)); if (!$ids) return [];
    $t = bzc_t('seen'); $out = [];
    foreach ($wpdb->get_results("SELECT member_id, platform, device, last FROM $t WHERE member_id IN (" . implode(',', $ids) . ') ORDER BY last DESC', ARRAY_A) ?: [] as $r) if (!isset($out[(int)$r['member_id']])) $out[(int)$r['member_id']] = $r;
    return $out;
}
/** Dashboard: a member's sign-in history (IP, website / app, device, first and last time). */
function bz_api_cm_member_seen(): void {
    global $wpdb;
    $id = (int)bz_in('id', 0);
    $m = $id ? bzc_member($id) : null; if (!$m) bz_err('not_found', 404);
    $rows = $wpdb->get_results($wpdb->prepare('SELECT ip, platform, device, ua, first, last, hits FROM ' . bzc_t('seen') . ' WHERE member_id = %d ORDER BY last DESC LIMIT 50', $id), ARRAY_A) ?: [];
    bz_out(['ok' => true, 'items' => array_map(fn($r) => ['ip' => $r['ip'], 'platform' => $r['platform'], 'device' => $r['device'], 'ua' => $r['ua'], 'first' => (int)$r['first'], 'last' => (int)$r['last'], 'hits' => (int)$r['hits']], $rows)]);
}
function bz_api_cm_members(): void {
    global $wpdb;
    $q = trim(bz_str(bz_in('q', ''), 60)); $f = (string)bz_in('filter', 'all');
    $w = ["status <> 'deleted'"]; $a = [];
    if ($q !== '') { $w[] = '(handle LIKE %s OR name LIKE %s OR email LIKE %s)'; $l = '%' . $wpdb->esc_like(ltrim($q, '@')) . '%'; array_push($a, $l, $l, $l); }
    if ($f === 'verified') $w[] = 'verified > 0'; elseif ($f === 'suspended') $w[] = "status = 'suspended'"; elseif ($f === 'staff') $w[] = "staff_id <> ''";
    $sql = 'SELECT * FROM ' . bzc_t('members') . ' WHERE ' . implode(' AND ', $w) . ' ORDER BY id DESC LIMIT 300';
    $rows = $wpdb->get_results($a ? $wpdb->prepare($sql, ...$a) : $sql, ARRAY_A);
    $total = (int)$wpdb->get_var('SELECT COUNT(*) FROM ' . bzc_t('members') . " WHERE status <> 'deleted'");
    $posts = (int)$wpdb->get_var('SELECT COUNT(*) FROM ' . bzc_t('posts') . " WHERE deleted = 0 AND kind = 'post'");
    $reports = (int)$wpdb->get_var('SELECT COUNT(*) FROM ' . bzc_t('reports') . ' WHERE done = 0');
    $held = bzc_held_count();
    $seen = bz_can('community') ? bzc_last_seen_rows(array_column($rows, 'id')) : [];
    bz_out(['ok' => true, 'members' => array_map(fn($r) => bzc_admin_member($r, $seen[(int)$r['id']] ?? null), $rows), 'total' => $total, 'posts' => $posts, 'reports' => $reports, 'held' => $held]);
}
/** Create a member from the dashboard, or change one: verify, suspend, rename, reset password, delete. */
function bzc_badges_in(): array { $b = json_decode((string)bz_in('badges', '[]'), true); return array_values(array_intersect(BZC_BADGES, is_array($b) ? array_map('strval', $b) : [])); }
function bz_api_cm_member_save(): void {
    global $wpdb;
    $id = (int)bz_in('id', 0);
    $t = bzc_t('members');
    $full = bz_user_can('community');   // «مشرف المجتمع» (only «تقييد») may change the limit and nothing else
    if (!$full) { foreach (['badges', 'status', 'name', 'email', 'handle', 'password'] as $k) unset($_POST[$k]); if (!$id) bz_err('forbidden', 403); }
    if (!$id) {
        $h = mb_strtolower(trim((string)bz_in('handle', ''))); $pw = (string)bz_in('password', '');
        if (!bzc_handle_ok($h)) bz_err('c_bad_handle', 422);
        if (!bzc_username_free($h)) bz_err('c_handle_taken', 409);
        if (mb_strlen($pw) < 8) bz_err('password_too_short', 422);
        $wpdb->insert($t, ['handle' => $h, 'name' => bz_str(bz_in('name', $h), 50) ?: $h, 'email' => sanitize_email((string)bz_in('email', '')), 'pass' => bzc_password_hash($pw), 'badges' => implode(',', $bdg = bzc_badges_in()), 'verified' => bzc_badge_rank($bdg), 'status' => 'active', 'token_ver' => 1, 'created' => time()]);
        $id = (int)$wpdb->insert_id;
        bz_audit('community', 'إنشاء حساب في المجتمع: @' . $h);
        bz_out(['ok' => true, 'member' => bzc_admin_member(bzc_member($id))]);
    }
    $m = bzc_member($id); if (!$m) bz_err('not_found', 404);
    // an account that also signs in to the dashboard: its password / username / status are the dashboard's too —
    // only «إدارة الطاقم» may change them, and only the owner may touch the owner's account
    if ((string)$m['staff_id'] !== '' && array_intersect(['password', 'status', 'handle'], array_keys(array_filter($_POST, fn($v) => (string)$v !== '')))) {
        if (!bz_user_can('staff')) bz_err('forbidden', 403, ['perm' => 'staff']);
        $su = null; foreach (bz_admin_cfg()['users'] as $u) if ((string)$u['id'] === (string)$m['staff_id']) $su = $u;
        $me = bz_current_user();
        if ($su && ($su['role'] ?? '') === 'owner' && ($me['role'] ?? '') !== 'owner') bz_err('forbidden', 403);
    }
    $up = [];
    if (isset($_POST['badges'])) { $bdg = bzc_badges_in(); $up['badges'] = implode(',', $bdg); $up['verified'] = bzc_badge_rank($bdg); }
    if (isset($_POST['status'])) { $s = (string)bz_in('status'); if (in_array($s, ['active', 'suspended', 'deleted'], true)) { $up['status'] = $s; if ($s !== 'active') $up['token_ver'] = (int)$m['token_ver'] + 1; } }
    if (isset($_POST['name'])) $up['name'] = bz_str(bz_in('name'), 50) ?: $m['handle'];
    if (isset($_POST['email'])) $up['email'] = sanitize_email((string)bz_in('email'));
    if (isset($_POST['handle'])) { $h = mb_strtolower(trim((string)bz_in('handle'))); if ($h !== $m['handle']) { if (!bzc_handle_ok($h)) bz_err('c_bad_handle', 422); if (!bzc_username_free($h, $id, (string)$m['staff_id'])) bz_err('c_handle_taken', 409); $up['handle'] = $h; } }
    // limit for N hours (0 = lift the limit), with an optional note shown to the member
    if (isset($_POST['limitHours'])) {
        if (!bz_user_can('restrict')) bz_err('forbidden', 403, ['perm' => 'restrict']);
        if ((string)$m['staff_id'] !== '' && (float)bz_in('limitHours', 0) > 0) bz_err('c_cant_limit', 403);
        $hrs = max(0, min(24 * 365, (float)bz_in('limitHours', 0)));
        $up['limited_until'] = $hrs > 0 ? time() + (int)round($hrs * 3600) : 0;
        $up['limit_note'] = $hrs > 0 ? bz_str(bz_in('limitNote', ''), 180) : '';
    }
    if ((string)bz_in('password', '') !== '') { if (mb_strlen((string)bz_in('password')) < 8) bz_err('password_too_short', 422); $up['pass'] = bzc_password_hash((string)bz_in('password')); $up['token_ver'] = (int)$m['token_ver'] + 1; }
    if ($up) $wpdb->update($t, $up, ['id' => $id]);
    if (isset($up['status']) && $up['status'] === 'deleted') {
        // free the username for good? No — keep it reserved (a deleted account's username is not reused).
        $wpdb->query($wpdb->prepare('UPDATE ' . bzc_t('posts') . ' SET deleted = 1 WHERE member_id = %d', $id));
    }
    $m2 = bzc_member($id);
    if (isset($up['pass'])) bzc_sync_staff_hash($m2, $up['pass']);
    if (isset($up['handle']) && $m2['staff_id'] !== '') bz_admin_cfg_update(function ($c) use ($m2) { foreach ($c['users'] as &$u) if ((string)$u['id'] === (string)$m2['staff_id']) $u['username'] = $m2['handle']; unset($u); return $c; });
    if (isset($up['status']) && $up['status'] !== 'active' && $m2['staff_id'] !== '') bz_admin_cfg_update(function ($c) use ($m2) { foreach ($c['users'] as &$u) if ((string)$u['id'] === (string)$m2['staff_id'] && ($u['role'] ?? '') !== 'owner') { $u['active'] = false; $u['tokenVersion'] = (int)($u['tokenVersion'] ?? 1) + 1; } unset($u); return $c; });
    $labels = ['limited_until' => 'تقييد', 'limit_note' => 'سبب التقييد', 'badges' => 'العلامات', 'verified' => 'العلامات', 'status' => 'حالة', 'pass' => 'كلمة مرور', 'handle' => 'اسم مستخدم', 'name' => 'اسم', 'email' => 'بريد'];
    bz_audit('community', 'تعديل عضو @' . $m2['handle'] . ': ' . implode('، ', array_map(fn($k) => $labels[$k] ?? $k, array_keys(array_diff_key($up, ['token_ver' => 1, 'verified' => 1, 'limit_note' => 1])))));
    bz_out(['ok' => true, 'member' => bzc_admin_member($m2)]);
}
/** Give a member access to the dashboard with the same username and password (or take it away). */
function bz_api_cm_staff_link(): void {
    $m = bzc_member((int)bz_in('id', 0)); if (!$m) bz_err('not_found', 404);
    global $wpdb;
    // never change (or remove) the owner's dashboard account from here
    foreach (bz_admin_cfg()['users'] as $u) if ((string)$m['staff_id'] !== '' && (string)$u['id'] === (string)$m['staff_id'] && ($u['role'] ?? '') === 'owner') bz_err('forbidden', 403);
    if (bz_in('remove', '') === '1') {
        $sid = (string)$m['staff_id'];
        bz_admin_cfg_update(function ($c) use ($sid) { $c['users'] = array_values(array_filter($c['users'], fn($u) => (string)$u['id'] !== $sid || ($u['role'] ?? '') === 'owner')); return $c; });
        $wpdb->update(bzc_t('members'), ['staff_id' => ''], ['id' => $m['id']]);
        bz_audit('community', 'إلغاء دخول لوحة التحكم للعضو @' . $m['handle']);
        bz_out(['ok' => true]);
    }
    $roles = bz_role_presets();
    $role = array_key_exists((string)bz_in('role', ''), $roles) && bz_in('role') !== 'owner' ? (string)bz_in('role') : 'custom';
    $perms = array_values(array_intersect(array_keys(bz_perm_labels()), (array)json_decode((string)bz_in('perms', '[]'), true)));
    if ($role !== 'custom' && !$perms) $perms = $roles[$role]['perms'];
    $sid = (string)$m['staff_id'];
    $err = null;
    bz_admin_cfg_update(function ($c) use ($m, $role, $perms, &$sid, &$err) {
        foreach ($c['users'] as $u) if (mb_strtolower((string)$u['username']) === $m['handle'] && (string)$u['id'] !== $sid) { $err = 'username_taken'; return $c; }
        $found = false;
        foreach ($c['users'] as &$u) if ($sid !== '' && (string)$u['id'] === $sid) { $u['role'] = $role; $u['perms'] = $perms; $u['active'] = true; $u['username'] = $m['handle']; $u['hash'] = $m['pass']; $found = true; }
        unset($u);
        if (!$found) { $sid = 'u' . bin2hex(random_bytes(5)); $c['users'][] = ['id' => $sid, 'username' => $m['handle'], 'name' => $m['name'] ?: $m['handle'], 'role' => $role, 'perms' => $perms, 'hash' => $m['pass'], 'active' => true, 'createdAt' => gmdate(DATE_ATOM), 'tokenVersion' => 1, 'memberId' => (int)$m['id']]; }
        return $c;
    });
    if ($err) bz_err($err, 409);
    $wpdb->update(bzc_t('members'), ['staff_id' => $sid], ['id' => $m['id']]);
    bz_audit('community', 'دخول لوحة التحكم للعضو @' . $m['handle'] . ' (' . ($roles[$role]['label'] ?? $role) . ')');
    bz_out(['ok' => true, 'staffId' => $sid]);
}
/** posts kept back for an insult, waiting for the administration */
function bzc_held_count(): int { global $wpdb; return (int)$wpdb->get_var('SELECT COUNT(*) FROM ' . bzc_t('posts') . " WHERE deleted = 2 AND kind = 'post'"); }
function bz_api_cm_posts(): void {
    global $wpdb;
    $t = bzc_t('posts');
    $f = (string)bz_in('filter', 'recent'); $q = trim(bz_str(bz_in('q', ''), 60));
    $GLOBALS['bzc_admin_view'] = true;   // as written, the insults too
    if ($f === 'held') {
        $rows = $wpdb->get_results("SELECT * FROM $t WHERE deleted = 2 AND kind = 'post' ORDER BY id DESC LIMIT 200", ARRAY_A);
    } elseif ($f === 'reported') {
        $rows = $wpdb->get_results("SELECT p.*, COUNT(r.id) AS rcount, MAX(r.reason) AS rreason FROM " . bzc_t('reports') . " r JOIN $t p ON p.id = r.post_id WHERE r.done = 0 GROUP BY p.id ORDER BY MAX(r.id) DESC LIMIT 100", ARRAY_A);
    } else {
        $sql = "SELECT * FROM $t WHERE deleted = 0 AND kind = 'post'" . ($q !== '' ? ' AND body LIKE %s' : '') . ' ORDER BY id DESC LIMIT 100';
        $rows = $q !== '' ? $wpdb->get_results($wpdb->prepare($sql, '%' . $wpdb->esc_like($q) . '%'), ARRAY_A) : $wpdb->get_results($sql, ARRAY_A);
    }
    $h = bzc_hydrate($rows, null);
    foreach ($h as $i => &$p) { $p['reports'] = (int)($rows[$i]['rcount'] ?? 0); $p['reason'] = (string)($rows[$i]['rreason'] ?? ''); $p['deleted'] = (int)$rows[$i]['deleted'] === 1; $p['held'] = (int)$rows[$i]['deleted'] === 2; }
    unset($p);
    bz_out(['ok' => true, 'posts' => $h, 'feedPin' => (int)get_option('bzc_feed_pin', 0), 'held' => bzc_held_count()]);
}
function bz_api_cm_post_action(): void {
    global $wpdb;
    $p = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . bzc_t('posts') . ' WHERE id = %d', (int)bz_in('id', 0)), ARRAY_A);
    if (!$p) bz_err('not_found', 404);
    if (in_array(bz_in('act'), ['feedpin', 'feedunpin'], true)) {   // the top of «لك» for everyone — the site owner only
        if ((bz_current_user()['role'] ?? '') !== 'owner') bz_err('forbidden', 403);
        if (bz_in('act') === 'feedpin') { if ((int)$p['deleted'] || $p['kind'] !== 'post' || (int)$p['reply_to']) bz_err('bad_request', 422); update_option('bzc_feed_pin', (int)$p['id'], false); }
        elseif ((int)get_option('bzc_feed_pin', 0) === (int)$p['id']) delete_option('bzc_feed_pin');
        bz_audit('community', (bz_in('act') === 'feedpin' ? 'تثبيت منشور في أول المجتمع' : 'إلغاء تثبيت منشور من أول المجتمع') . ' #' . $p['id']);
        bz_out(['ok' => true]);
    }
    // a post kept back for an insult: allowed (out now, as if just posted) or refused (removed)
    if (in_array(bz_in('act'), ['allow', 'refuse'], true)) {
        if ((int)$p['deleted'] !== 2) bz_err('bad_request', 422);
        if (bz_in('act') === 'allow') { $wpdb->update(bzc_t('posts'), ['deleted' => 0, 'created' => time(), 'allowed' => 1], ['id' => $p['id']]); $p['deleted'] = 0; bzc_after_post($p); }
        else $wpdb->update(bzc_t('posts'), ['deleted' => 1], ['id' => $p['id']]);
        bz_audit('community', (bz_in('act') === 'allow' ? 'السماح بمنشور كان ينتظر الموافقة' : 'رفض منشور فيه ألفاظ غير لائقة') . ' #' . $p['id']);
        bz_out(['ok' => true, 'held' => bzc_held_count()]);
    }
    if (bz_in('act') === 'delete' && (int)$p['deleted'] === 0) bzc_remove_post($p);
    $wpdb->update(bzc_t('reports'), ['done' => 1], ['post_id' => $p['id']]);
    bz_audit('community', (bz_in('act') === 'delete' ? 'حذف منشور' : 'تجاهل بلاغ على منشور') . ' #' . $p['id']);
    bz_out(['ok' => true]);
}

/* ---------------------------------------------------------------- e-mail (Gmail SMTP from the dashboard) */

add_action('phpmailer_init', function ($mailer) {
    $c = bz_admin_cfg();
    if (empty($c['smtp_user']) || empty($c['smtp_pass'])) return;
    $mailer->isSMTP();
    $mailer->Host = (string)($c['smtp_host'] ?? 'smtp.gmail.com') ?: 'smtp.gmail.com';
    $mailer->Port = (int)($c['smtp_port'] ?? 587) ?: 587;
    $mailer->SMTPAuth = true;
    $mailer->SMTPSecure = (int)$mailer->Port === 465 ? 'ssl' : 'tls';
    $mailer->Username = (string)$c['smtp_user'];
    $mailer->Password = (string)$c['smtp_pass'];
    $mailer->setFrom((string)$c['smtp_user'], (string)($c['smtp_name'] ?? '') ?: (bz_content()['site']['title'] ?? get_bloginfo('name')), false);
});
function bz_api_mail_settings(): void {
    $c = bz_admin_cfg();
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        $c = bz_admin_cfg_update(function ($c) {
            $c['smtp_host'] = bz_str(bz_in('host', 'smtp.gmail.com'), 120) ?: 'smtp.gmail.com';
            $c['smtp_port'] = (int)bz_in('port', 587) ?: 587;
            $c['smtp_user'] = sanitize_email((string)bz_in('user', ''));
            $c['smtp_name'] = bz_str(bz_in('name', ''), 80);
            $pw = preg_replace('/\s+/', '', (string)bz_in('pass', ''));
            if ($pw !== '' && $pw !== '__keep__') $c['smtp_pass'] = $pw;
            if (bz_in('clear', '') === '1') $c['smtp_pass'] = '';
            return $c;
        });
        bz_audit('settings', 'إعدادات إرسال البريد');
    }
    bz_out(['ok' => true, 'host' => $c['smtp_host'] ?? 'smtp.gmail.com', 'port' => (int)($c['smtp_port'] ?? 587), 'user' => $c['smtp_user'] ?? '', 'name' => $c['smtp_name'] ?? '', 'hasPass' => !empty($c['smtp_pass'])]);
}
function bz_api_mail_test(): void {
    $to = sanitize_email((string)bz_in('to', ''));
    if (!is_email($to)) bz_err('c_bad_email', 422);
    $err = '';
    add_action('wp_mail_failed', function ($e) use (&$err) { $err = $e->get_error_message(); });
    $ok = wp_mail($to, 'تجربة إرسال البريد — ' . (bz_content()['site']['title'] ?? ''), '<div dir="rtl" style="font-family:sans-serif">وصلت الرسالة — إعدادات البريد تعمل ✓</div>', ['Content-Type: text/html; charset=UTF-8']);
    if (!$ok) bz_err('mail_failed', 502, ['detail' => mb_substr($err, 0, 300)]);
    bz_out(['ok' => true]);
}
