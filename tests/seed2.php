<?php
// more members around carl (for «accounts like them»): carl's followers follow omar and huda; omar posts and is verified
global $wpdb;
$mt = bzc_t('members'); $f = bzc_t('follows'); $now = time(); $ids = [];
foreach (['owner','alice','bob','carl','dina','newbie','gone','eve'] as $h) $ids[$h] = (int)$wpdb->get_var($wpdb->prepare("SELECT id FROM $mt WHERE handle = %s", $h));
foreach ([['fahad', 'فهد', 0, 3], ['salma', 'سلمى', 0, 5], ['omar', 'عمر', 1, 8], ['huda', 'هدى', 0, 2], ['zaid', 'زيد', 0, 1]] as [$h, $n, $v, $posts]) {
  $wpdb->insert($mt, ['handle' => $h, 'name' => $n, 'badges' => '', 'verified' => $v, 'status' => 'active', 'token_ver' => 1, 'created' => $now - 40 * 86400, 'last_seen' => $now - 7200, 'posts' => $posts, 'bio' => '']);
  $ids[$h] = $wpdb->insert_id;
}
foreach ([['fahad', 'carl'], ['salma', 'carl'], ['fahad', 'omar'], ['salma', 'omar'], ['fahad', 'huda'], ['carl', 'zaid'], ['zaid', 'carl']] as [$a, $b])
  $wpdb->insert($f, ['follower' => $ids[$a], 'followee' => $ids[$b], 'created' => $now]);
$wpdb->query("UPDATE $mt m SET followers = (SELECT COUNT(*) FROM $f x WHERE x.followee = m.id), following = (SELECT COUNT(*) FROM $f x WHERE x.follower = m.id)");
echo json_encode($ids);
