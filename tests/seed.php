<?php
// test members, follows and posts; prints the cookie name, alice's session and her csrf
bzc_install();
global $wpdb;
$mt = bzc_t('members'); $f = bzc_t('follows'); $pt = bzc_t('posts');
$now = time(); $ids = [];
$people = [
  'owner' => ['المالك', 'owner', 9, 0, 10], 'alice' => ['أليس', '', 0, 0, 90], 'bob' => ['بوب', '', 0, 3, 90], 'carl' => ['كارل', 'verified', 0, 2, 90],
  'dina' => ['دينا', '', 0, 4, 90], 'newbie' => ['عضو جديد', '', 0, 0, 1], 'gone' => ['غائب', '', 0, 5, 300], 'eve' => ['ايف يا حمار', '', 0, 1, 90],
];
foreach ($people as $h => [$n, $b, $v, $posts, $age]) {
  $wpdb->insert($mt, ['handle' => $h, 'name' => $n, 'badges' => $b, 'verified' => $v, 'status' => 'active', 'token_ver' => 1, 'created' => $now - $age * 86400,
    'last_seen' => $h === 'gone' ? $now - 200 * 86400 : $now - 3600, 'posts' => $posts, 'bio' => $h === 'eve' ? 'انا شرموطة؟ لا والله' : '']);
  $ids[$h] = $wpdb->insert_id;
}
foreach ([['bob', 'alice'], ['alice', 'dina'], ['dina', 'carl'], ['alice', 'owner'], ['eve', 'alice']] as [$a, $b])
  $wpdb->insert($f, ['follower' => $ids[$a], 'followee' => $ids[$b], 'created' => $now]);
$wpdb->query("UPDATE $mt m SET followers = (SELECT COUNT(*) FROM $f x WHERE x.followee = m.id), following = (SELECT COUNT(*) FROM $f x WHERE x.follower = m.id)");
foreach (['يا كلب انت شرموطة — مثلهم كمثل الحمار يحمل أسفارا، وكلبهم باسط ذراعيه', 'what the fuck, this is bullshit', 'إذا خوله نعمة منه، وإنه لفي زبر الأولين #جميل', 'ابن الكلب ده يلعن أبوك #شرموط'] as $i => $body)
  $wpdb->insert($pt, ['member_id' => $ids['bob'], 'kind' => 'post', 'body' => $body, 'media' => '', 'embed' => '', 'created' => $now - 100 + $i]);
$csrf = bzc_set_session(bzc_member($ids['alice']));
echo json_encode(['cookie' => BZC_COOKIE, 'tok' => $_COOKIE[BZC_COOKIE], 'csrf' => $csrf, 'ids' => $ids, 'maxUpload' => wp_max_upload_size()]);
