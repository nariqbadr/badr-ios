<?php
/** iPhone launch screens for the home-screen app (one per screen size): the opening's own dark background, so the opening draws the logo on it with no jump. */
if (!defined('ABSPATH')) { exit; }
foreach ([[440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [375, 667, 2], [414, 736, 3]] as [$w, $h, $r]) {
    $f = 'assets/app/splash/' . ($w * $r) . 'x' . ($h * $r) . '.png';
    if (!is_file(get_theme_file_path($f))) continue;
    printf('<link rel="apple-touch-startup-image" media="screen and (device-width: %dpx) and (device-height: %dpx) and (-webkit-device-pixel-ratio: %d) and (orientation: portrait)" href="%s">' . "\n", $w, $h, $r, esc_url(add_query_arg('v', '2', get_theme_file_uri($f))));
}
