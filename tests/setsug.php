<?php
// the dashboard's «ترتيب الحسابات المقترحة» (argument: x | classic), saved as the dashboard saves it
$c = bz_content(); $c['site']['community'] = array_merge($c['site']['community'] ?? [], ['suggest' => $args[0] ?? 'x']);
bz_save_content($c);
echo json_encode(['saved' => bzc_cfg()['suggest']]);
