<?php
$wpLoad = dirname(__DIR__, 3) . '/wp-load.php';
if (is_file($wpLoad)) { require_once $wpLoad; wp_safe_redirect(bz_dashboard_url()); exit; }
http_response_code(404);
