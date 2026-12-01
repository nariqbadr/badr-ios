<?php
/**
 * The community's language filter: a clear insult or obscenity is shown as «***»; every other word stays as written.
 *
 * Precise on purpose: whole words only (never part of a word), after the spelling is evened out (diacritics, tatweel,
 * أ/إ/آ → ا, ة → ه, ى → ي, a letter repeated to stretch it). Words that are ordinary as well as insulting (كلب، حمار،
 * حيوان، زاني…) are left alone — the Qur'an and the hadith have them — and are hidden only when said to someone («يا كلب»)
 * or in a known insult («ابن الكلب», «يلعن أبوك»). Nothing is changed in what is stored: the filter applies when it is
 * shown, so a word added or removed in the dashboard (المجتمع ← كلمات تُخفى) counts for older posts too.
 */

if (!defined('ABSPATH')) exit;

/** the spelling evened out: no diacritics or tatweel, one alef, ه for ة, ي for ى, lower case, no letter twice in a row */
function bzc_bw_norm(string $w): string {
    $w = preg_replace('/[\x{0610}-\x{061A}\x{064B}-\x{065F}\x{0670}\x{06D6}-\x{06ED}\x{0640}]/u', '', $w);
    $w = strtr($w, ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ٱ' => 'ا', 'ة' => 'ه', 'ى' => 'ي', 'ؤ' => 'و', 'ئ' => 'ي', 'گ' => 'ك', 'ک' => 'ك', 'ی' => 'ي']);
    $w = mb_strtolower($w, 'UTF-8');
    return preg_replace('/(.)\1+/u', '$1', $w);
}

/** [words that are always an insult (they may take و/ف/ب/ل/ال/يا before them), words that are one only when said to someone] */
function bzc_bw_lists(): array {
    static $l = null;
    if ($l !== null) return $l;
    $bad = [
        // Arabic
        'شرموط', 'شرموطه', 'شراميط', 'شرموطات', 'عرص', 'عرصين', 'معرص', 'معرصه', 'معرصين', 'متعرص', 
        'منيوك', 'منيوكه', 'منيوكين', 'منايك', 'منيك', 'نياك', 'نيك', 'نيكه', 'نيكك', 'انيك', 'انيكك', 'ينيك', 'نيكني',
        'متناك', 'متناكه', 'متناكين', 'اتناك', 'تتناك', 'اتناكت', 'كس', 'كسمك', 'كسامك', 'كسختك', 'كسم', 'كسها', 'كسك',
        'طيز', 'طيزك', 'طيزه', 'طيزها', 'طيزي', 'زب', 'زبي', 'زبك', 'زبه', 'قحبه', 'قحاب', 'قحبات', 'احا', 'خرا', 'مومس',
        // Arabic in Latin letters
        'kos', 'kosomak', 'kosomk', 'kosom', 'kosmk', 'kosomok', 'a7a', 'ah7a', '3ars', 'm3ars', 'sharmoota', 'sharmota', 'sharmouta', 'sharmot',
        'metnak', 'mtnak', 'mitnak', 'manyak', 'manyok', 'khawal', '5awal', 'zeby', 'zebi', 'teezak', 'tizak', 'neek', 
        // English
        'fuck', 'fucking', 'fuckin', 'fucker', 'fucked', 'fucks', 'motherfucker', 'motherfucking', 'shit', 'shitty', 'bullshit', 'bitch', 'bitches',
        'asshole', 'assholes', 'bastard', 'cunt', 'pussy', 'whore', 'slut', 'sluts', 'nigger', 'nigga', 'faggot', 'dickhead', 'wtf', 'stfu', 'porn', 'porno',
    ];
    // «خول»: never with something before or after it (خوّله / خوّلناه are other words, in the Qur'an too). Left out on
    // purpose: «زبر» (زُبُر الأولين), «عرصه» (a courtyard), «نكتك» (your jokes), «nik», «fag», «mf»
    $exact = ['خول', 'خولات'];
    // ordinary words that are an insult said to someone («يا كلب», «ياكلب»)
    $toSomeone = ['كلب', 'كلبه', 'حمار', 'حماره', 'حيوان', 'حيوانه', 'خنزير', 'خنزيره', 'زباله', 'واطي', 'حقير', 'حقيره', 'وسخ', 'وسخه', 'بهيم', 'بهيمه', 'جزمه', 'قذر', 'قذره', 'منحط', 'سافل', 'سافله', 'كلاب', 'حمير', 'حيوانات', 'خنازير', 'بهايم', 'زبالين', 'واطيين', 'حقيرين', 'سافلين'];
    // «انت كلب», «انتو حمير»: said to someone just the same
    $you = ['انت', 'انتي', 'انتو', 'انتوا', 'انتم', 'انتما', 'انتن'];
    // «ابن الكلب», «بنت الوسخه»…
    $family = ['ابن', 'بن', 'بنت', 'ولاد', 'اولاد', 'يابن', 'ياابن', 'يبن', 'ابناء'];
    $ofWhat = ['الكلب', 'الكلاب', 'الكلبه', 'الوسخه', 'الوسخ', 'الشرموطه', 'المتناكه', 'المتناك', 'العرص', 'الحرام', 'الزنا', 'القحبه', 'الحمار', 'الجزمه', 'الزباله'];
    // «يلعن أبوك»
    $curse = ['يلعن', 'لعن', 'يلعنك', 'لعنه'];
    $whom = ['ابوك', 'امك', 'دينك', 'اهلك', 'ابوكي', 'امكم', 'دينكم', 'ابوكم', 'اهلكم', 'شكلك', 'سماك', 'جدك', 'اختك', 'ابو', 'ام'];
    $extra = array_filter(array_map('trim', preg_split('/[\r\n,،]+/u', (string)((bz_content()['site']['community'] ?? [])['badWords'] ?? ''))));
    $n = fn(array $a) => array_fill_keys(array_map('bzc_bw_norm', $a), 1);
    $l = ['bad' => $n(array_merge($bad, $extra)), 'exact' => $n($exact), 'some' => $n($toSomeone), 'you' => $n($you), 'fam' => $n($family), 'of' => $n($ofWhat), 'curse' => $n($curse), 'whom' => $n($whom)];
    return $l;
}

/** a word on its own: is it an insult whatever is around it? (و/ف/ب/ل/ال/يا may stand before it) */
function bzc_bw_bad(string $n, array $l): bool {
    if (isset($l['bad'][$n]) || isset($l['exact'][$n])) return true;
    foreach (['وال', 'فال', 'بال', 'يال', 'لل', 'ال', 'يا', 'و', 'ف', 'ب', 'ل'] as $p) {
        if (mb_strlen($n) - mb_strlen($p) < 2 || mb_strpos($n, $p) !== 0) continue;
        $r = mb_substr($n, mb_strlen($p));
        if (isset($l['bad'][$r])) return true;
        if ($p === 'يا' && isset($l['some'][$r])) return true;          // «ياكلب»
    }
    return false;
}

/** The text with each insult as «***» (the rest exactly as written). */
function bzc_clean(string $t): string {
    if ($t === '' || (((bz_content()['site']['community'] ?? [])['filter'] ?? true) === false)) return $t;
    if (!preg_match_all('/[\p{L}\p{N}\x{064B}-\x{065F}\x{0670}\x{0640}]+/u', $t, $m, PREG_OFFSET_CAPTURE)) return $t;
    $l = bzc_bw_lists();
    $w = $m[0]; $k = count($w); $hide = [];
    $norm = array_map(fn($x) => bzc_bw_norm($x[0]), $w);
    for ($i = 0; $i < $k; $i++) {
        $n = $norm[$i]; $next = $norm[$i + 1] ?? '';
        if (bzc_bw_bad($n, $l)) $hide[$i] = 1;
        if ($n === 'يا' && isset($l['some'][$next])) $hide[$i + 1] = 1;                    // «يا كلب»
        if (isset($l['you'][$n]) && isset($l['some'][$next])) $hide[$i + 1] = 1;           // «انت كلب»
        if (isset($l['fam'][$n]) && isset($l['of'][$next])) { $hide[$i] = 1; $hide[$i + 1] = 1; }   // «ابن الكلب»
        if (isset($l['curse'][$n]) && isset($l['whom'][$next])) { $hide[$i] = 1; $hide[$i + 1] = 1; } // «يلعن أبوك»
    }
    if (!$hide) return $t;
    krsort($hide);
    foreach (array_keys($hide) as $i) $t = substr_replace($t, '***', $w[$i][1], strlen($w[$i][0]));
    return $t;
}
/** a hashtag or name with an insult in it is left out (trends) */
function bzc_has_bad(string $t): bool { return $t !== '' && bzc_clean($t) !== $t; }
