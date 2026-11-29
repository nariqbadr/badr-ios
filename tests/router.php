<?php
// php -S: real files as they are, everything else through WordPress
$p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($p !== '/' && is_file(__DIR__ . $p)) return false;
$_SERVER['SCRIPT_NAME'] = '/wp/index.php';
require __DIR__ . '/wp/index.php';
