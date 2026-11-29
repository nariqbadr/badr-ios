<?php
// the dashboard's side, without its sign-in: the list of posts kept back, then allow / refuse (argument: act id, or list)
$a = $args[0] ?? 'list';
$_GET['filter'] = 'held'; $_POST['act'] = $a; $_POST['id'] = $args[1] ?? 0;
if ($a === 'list') bz_api_cm_posts(); else bz_api_cm_post_action();
