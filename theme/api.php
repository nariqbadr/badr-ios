<?php
/* Legacy endpoint kept for pages cached in visitors' browsers from v1.x. New code uses admin-ajax.php?action=bz */
$wpLoad = dirname(__DIR__, 3) . '/wp-load.php';
if (!is_file($wpLoad)) { http_response_code(410); exit; }
require_once $wpLoad;
$action = $_GET['action'] ?? $_POST['action'] ?? 'data';
if ($action === 'data') bz_out(bz_public_data());
if ($action === 'track') bz_out(['ok' => true]);
if ($action === 'push_public') bz_api_push_public();
if ($action === 'quran_surah') bz_api_quran_surah();
bz_err('moved', 410, ['dashboard' => bz_dashboard_url()]);
