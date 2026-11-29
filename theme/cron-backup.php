<?php
/* Legacy cron URL: forwards to the new backup trigger (?bz_cron=KEY on the home page). */
$wpLoad = dirname(__DIR__, 3) . '/wp-load.php';
if (!is_file($wpLoad)) { http_response_code(404); exit; }
require_once $wpLoad;
$key = (string)($_GET['key'] ?? '');
$c = bz_admin_cfg();
if (PHP_SAPI !== 'cli' && ($c['backup_cron_key'] === '' || !hash_equals($c['backup_cron_key'], $key))) { http_response_code(403); exit('Forbidden'); }
$name = bz_backup_create('cron');
if ($name) { bz_backup_cleanup(); bz_admin_cfg_update(function ($c) { $c['last_auto_backup'] = gmdate(DATE_ATOM); return $c; }); }
header('Content-Type: text/plain; charset=utf-8');
echo $name ? 'OK ' . $name : 'Backup failed';
