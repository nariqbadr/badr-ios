<?php
/** Privacy policy (/privacy) and account deletion (/delete-account) — linked from the app and Google Play only. */
if (!defined('ABSPATH')) { exit; }
$s = bz_content()['site'];
$brand = bz_brand();
$title = $s['title'];
$email = (string)($s['footer']['email'] ?? '');
$isDel = ($bz_legal ?? '') === 'delete-account';
$ajax = admin_url('admin-ajax.php');
$updated = '21 نوفمبر 2026';
?><!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,follow">
<title><?php echo esc_html(($isDel ? 'حذف الحساب' : 'سياسة الخصوصية') . ' — ' . $title); ?></title>
<link rel="icon" href="<?php echo esc_url(get_theme_file_uri('assets/img/icon-192.png') . '?v=2'); ?>">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap">
<style>
:root { --bg:#0c1715; --bg2:#0f1d1b; --surface:#13241f; --line:rgba(201,164,92,.22); --text:#ece4d2; --muted:#a3ada6; --gold:#c9a45c; --gold2:#e3c88d; --bad:#e07a5f; --ok:#6fc29a; }
@media (prefers-color-scheme: light) { :root { --bg:#f4eee2; --bg2:#ece4d3; --surface:#fbf8f1; --line:rgba(140,105,40,.25); --text:#1d2a26; --muted:#5b6762; --gold:#9a7428; --gold2:#b88d3a; } }
* { box-sizing: border-box; }
body { margin:0; background: radial-gradient(1200px 600px at 50% -200px, var(--bg2), var(--bg)); color: var(--text); font: 16px/1.9 "IBM Plex Sans Arabic", system-ui, sans-serif; }
.wrap { max-width: 760px; margin: 0 auto; padding: 28px 18px 60px; }
header { display:flex; align-items:center; gap:12px; margin-bottom: 26px; }
header img { width:46px; height:46px; border-radius: 12px; object-fit: cover; }
header a { color: inherit; text-decoration: none; font-family: Amiri, serif; font-size: 20px; font-weight: 700; }
h1 { font-family: Amiri, serif; font-size: 34px; line-height: 1.4; margin: 0 0 4px; color: var(--gold2); }
.sub { color: var(--muted); margin: 0 0 26px; font-size: 14px; }
h2 { font-size: 18px; margin: 30px 0 8px; color: var(--gold); }
p, li { color: var(--text); } ul { padding-inline-start: 22px; margin: 6px 0; } li { margin: 4px 0; }
.muted { color: var(--muted); font-size: 14px; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: 22px; padding: 22px; margin: 18px 0; }
label { display:block; font-weight:600; font-size:14px; margin: 12px 0 6px; }
input[type=text], input[type=password] { width:100%; padding: 12px 14px; border-radius: 14px; border:1px solid var(--line); background: var(--bg); color: var(--text); font: inherit; }
.check { display:flex; gap:10px; align-items:flex-start; font-weight: 500; margin-top: 14px; } .check input { margin-top: 7px; }
button { margin-top: 18px; width:100%; padding: 13px; border:0; border-radius: 99px; background: var(--bad); color:#fff; font: 600 16px "IBM Plex Sans Arabic", sans-serif; cursor:pointer; }
button:disabled { opacity:.6; cursor: default; }
.msg { margin-top: 14px; padding: 12px 14px; border-radius: 14px; display:none; } .msg.bad { display:block; background: rgba(224,122,95,.12); color: var(--bad); } .msg.ok { display:block; background: rgba(111,194,154,.12); color: var(--ok); }
.en { direction: ltr; text-align: left; font-size: 14px; color: var(--muted); border-top: 1px solid var(--line); margin-top: 40px; padding-top: 18px; }
.en h2 { color: var(--muted); font-size: 15px; }
a { color: var(--gold2); }
footer { margin-top: 40px; color: var(--muted); font-size: 13px; text-align:center; }
</style>
</head>
<body><div class="wrap">
<header><img src="<?php echo esc_url($brand['logo']); ?>" alt=""><a href="<?php echo esc_url(home_url('/')); ?>"><?php echo esc_html($title); ?></a></header>
<?php if (!$isDel): ?>
<h1>سياسة الخصوصية</h1>
<p class="sub">لموقع <?php echo esc_html(wp_parse_url(home_url(), PHP_URL_HOST)); ?> وتطبيق «بدر التلاوات» على أندرويد وآيفون — آخر تحديث: <?php echo esc_html($updated); ?></p>
<p>نحترم خصوصيتك. هذه الصفحة توضح ما نجمعه من بيانات، ولماذا، وكيف تتحكم فيه. لا نبيع بياناتك، ولا نعرض إعلانات، ولا نشاركها مع أي جهة للتسويق.</p>

<h2>١. ما تستخدمه بدون حساب</h2>
<ul>
  <li>الاستماع للتلاوات وقراءة المصحف والأذكار ومواقيت الصلاة متاح للجميع بدون تسجيل.</li>
  <li><b>المفضلة وقوائم التشغيل والسجل والتلاوات المحفوظة</b> تُحفظ على جهازك فقط.</li>
  <li><b>اسمك للتحية</b> (اختياري): يُحفظ على جهازك، ويُرسل مع الإحصائيات ليظهر لإدارة الموقع.</li>
  <li><b>الموقع الجغرافي</b> (اختياري): يُستخدم على جهازك لحساب مواقيت الصلاة واتجاه القبلة. إحداثياتك الدقيقة لا تُحفظ لدينا؛ نستقبل فقط اسم المدينة والدولة ضمن الإحصائيات.</li>
  <li><b>«بيوت الله» (المساجد القريبة)</b> (اختياري): عند فتحها يُطلب موقعك الدقيق لعرض أقرب المساجد والطريق إليها. تُرسل الإحداثيات إلى خادمنا لحظة الطلب فقط لجلب المساجد والمسار من خدمات OpenStreetMap المفتوحة (وفي تطبيق آيفون يُحسب المسار عبر خرائط Apple)، ولا تُربط بهويتك ولا تُحفظ إلا مؤقتًا كنتيجة بحث مجهولة لتسريع الطلبات التالية. والمساجد التي تحفظها تبقى على جهازك.</li>
  <li><b>البوصلة وحساسات الحركة</b>: تُستخدم على جهازك فقط لتحديد اتجاه القبلة، ولا يُرسل منها شيء.</li>
  <li><b>أصوات الأذان والإقامة</b> تُنزَّل وتُحفظ على جهازك لتعمل دون اتصال بالإنترنت، وتُحذف تلقائيًا إن أُزيل الصوت.</li>
  <li><b>صانع التصاميم</b>: الصور ومقاطع الفيديو التي تصنعها تُنشأ على جهازك وتُحفظ فيه، ولا تُرفع إلينا.</li>
  <li><b>الإعدادات</b> مثل الثيم ولون أيقونة التطبيق والويدجت ومتابعة الأئمة والورد اليومي تُحفظ على جهازك فقط.</li>
</ul>

<h2>٢. الإحصائيات</h2>
<p>لنعرف ما يفيد الزوار، نسجل بيانات استخدام عامة: الصفحات والأقسام التي تُفتح، والتلاوات التي يُستمع إليها ومدى إكمالها، وكلمات البحث، ونوع الجهاز ونظامه وإصدار التطبيق، والمدينة/الدولة والمنطقة الزمنية، وعنوان IP <?php echo ($s['analytics']['ipMode'] ?? 'masked') === 'full' ? 'كاملًا' : (($s['analytics']['ipMode'] ?? 'masked') === 'off' ? '(لا يُحفظ)' : 'مخفيًا جزئيًا'); ?>. يُميَّز جهازك برقم عشوائي يُنشأ عند أول استخدام، وليس مرتبطًا بهويتك أو بحساب جوجل. تُحذف الإحصائيات اليومية تلقائيًا بعد <?php echo (int)($s['analytics']['retentionDays'] ?? 90); ?> يومًا.</p>

<h2>٣. حساب المجتمع</h2>
<p>إن أنشأت حسابًا في «المجتمع» نحفظ: الاسم، واسم المستخدم، والبريد الإلكتروني (اختياري)، وكلمة المرور مشفّرة (لا يمكن لأحد قراءتها)، والنبذة والصورة الشخصية وصورة الغلاف إن أضفتها، وما تنشره من منشورات وردود وصور وفيديو، والإعجابات والمتابعات والتنبيهات، وآخر وقت دخول وعنوان IP لحماية الحسابات من إساءة الاستخدام. منشوراتك واسمك وصورتك ظاهرة لمن يتصفح المجتمع.</p>

<h2>٤. الإشعارات والأذونات</h2>
<ul>
  <li><b>إشعارات التطبيق</b> (الأذان والإقامة، وإمامة الأئمة الذين تتابعهم في الحرمين، والتلاوات الجديدة، والتذكيرات) تُنشأ وتُجدول على جهازك، ويمكنك إيقافها من إعدادات التطبيق أو الجهاز.</li>
  <li><b>إشعارات الموقع</b> على المتصفح تتم عبر خدمة OneSignal إن وافقت عليها.</li>
  <li><b>الصور والكاميرا</b>: يطلب التطبيق الوصول إليها فقط عندما تختار صورة أو فيديو للنشر في المجتمع أو تحفظ تصميمًا في معرض صورك.</li>
  <li>يمكنك منح أي إذن أو سحبه في أي وقت من إعدادات جهازك.</li>
</ul>

<h2>٥. خدمات خارجية</h2>
<ul>
  <li>البث المباشر يُعرض من YouTube.</li>
  <li>بعض تلاوات الآيات ونصوص التفسير تُحمّل من مصادر قرآنية عامة (مثل everyayah.com وalquran.cloud).</li>
  <li>يُوزَّع التطبيق عبر Google Play وApp Store. عند تقييم التطبيق من داخله تظهر نافذة Google Play الخاصة بالتقييم، ويُرسل تقييمك مباشرة إلى Google ولا يمر بنا. قد تزوّدنا Google وApple بتقارير عامة مجهولة عن الأعطال وعدد التنزيلات.</li>
  <li>الموقع مستضاف لدى مزوّد استضافة، وكل الاتصال مشفّر (HTTPS).</li>
</ul>
<p>لكل خدمة من هذه سياستها الخاصة.</p>

<h2>٦. حذف بياناتك</h2>
<ul>
  <li><b>حساب المجتمع:</b> من التطبيق: المجتمع ← حسابي ← تعديل الملف ← «حذف حسابي»، أو من صفحة <a href="<?php echo esc_url(home_url('/delete-account')); ?>">حذف الحساب</a>. يُحذف الحساب وكل منشوراته وصوره فورًا ونهائيًا.</li>
  <li><b>بيانات جهازك:</b> امسح بيانات التطبيق أو احذفه.</li>
  <?php if ($email): ?><li>لأي طلب آخر راسلنا على <a href="mailto:<?php echo esc_attr($email); ?>"><?php echo esc_html($email); ?></a>.</li><?php endif; ?>
</ul>

<h2>٧. الأطفال</h2>
<p>التطبيق للجميع، لكن إنشاء حساب في المجتمع لمن هم فوق 13 عامًا. لا نجمع عن قصد بيانات أطفال دون 13 عامًا، وإن علمنا بذلك نحذفها.</p>

<h2>٨. التعديلات</h2>
<p>قد نحدّث هذه السياسة، وسيظهر تاريخ آخر تحديث أعلى الصفحة.</p>

<div class="en">
<h2>Privacy Policy (English summary)</h2>
<p>Badr Al Tilawat (website, Android and iPhone apps) does not sell data or show ads. Listening, reading, adhkar and prayer times work without an account; favourites, playlists and history stay on the device. Precise location and the compass are used on the device for prayer times and the qibla; for «Houses of Allah» (nearby mosques, optional) the coordinates are sent to our server at the moment of the request only, to fetch mosques and routes from OpenStreetMap services (Apple Maps for routes on iPhone), without being tied to you; adhan voices, designs you make, settings, followed imams and the app-icon choice stay on the device; only city/country names are sent with anonymous usage statistics (pages, plays, searches, device model, app version, masked IP, a random device ID), kept up to <?php echo (int)($s['analytics']['retentionDays'] ?? 90); ?> days. Community accounts store name, username, optional email, a hashed password, profile and the content you post, which is public. App notifications (adhan, iqama, followed imams, new recitations) are scheduled on the device; website push uses OneSignal if you allow it. Photos/camera are accessed only when you pick media to post or save a design. In-app rating uses Google Play's own review window and goes straight to Google. All traffic uses HTTPS. You can delete your community account and all its content in the app (Community → Edit profile → Delete my account) or at <a href="<?php echo esc_url(home_url('/delete-account')); ?>"><?php echo esc_html(home_url('/delete-account')); ?></a>.<?php if ($email): ?> Contact: <?php echo esc_html($email); ?>.<?php endif; ?></p>
</div>

<?php else: ?>
<h1>حذف حساب المجتمع</h1>
<p class="sub">«بدر التلاوات» — الموقع وتطبيقا أندرويد وآيفون</p>
<p>يمكنك حذف حسابك في «المجتمع» في أي وقت. عند الحذف تُزال نهائيًا وفورًا هذه البيانات:</p>
<ul>
  <li>الحساب نفسه: الاسم واسم المستخدم والبريد وكلمة المرور والنبذة والصور.</li>
  <li>كل منشوراتك وردودك والصور والفيديو التي رفعتها.</li>
  <li>إعجاباتك ومتابعاتك وتنبيهاتك.</li>
</ul>
<p class="muted">لا يمكن التراجع عن الحذف. الإحصائيات العامة غير المرتبطة بحسابك تُحذف تلقائيًا بعد <?php echo (int)($s['analytics']['retentionDays'] ?? 90); ?> يومًا. يمكنك أيضًا الحذف من داخل التطبيق: المجتمع ← حسابي ← تعديل الملف ← «حذف حسابي».</p>
<div class="card">
  <form id="del" autocomplete="off">
    <label for="h">اسم المستخدم أو البريد</label><input type="text" id="h" dir="ltr" required>
    <label for="p">كلمة المرور</label><input type="password" id="p" dir="ltr" required>
    <label class="check"><input type="checkbox" id="c" required> أفهم أن حسابي وكل ما نشرته سيُحذف نهائيًا.</label>
    <button type="submit" id="b">حذف حسابي نهائيًا</button>
    <div class="msg" id="m"></div>
  </form>
</div>
<?php if ($email): ?><p class="muted">نسيت كلمة المرور؟ راسلنا من بريدك المسجل على <a href="mailto:<?php echo esc_attr($email); ?>?subject=<?php echo rawurlencode('طلب حذف حساب'); ?>"><?php echo esc_html($email); ?></a> مع اسم المستخدم، وسنحذفه خلال 7 أيام.</p><?php endif; ?>
<div class="en"><h2>Delete your community account</h2><p>Enter your username (or email) and password to permanently delete your Badr Al Tilawat community account together with all your posts, replies, uploaded photos/videos, likes, follows and notifications. This happens immediately and cannot be undone. You can also do it in the app: Community → Edit profile → Delete my account.<?php if ($email): ?> Forgot your password? Email <?php echo esc_html($email); ?> from your registered address.<?php endif; ?></p></div>
<script>
document.getElementById('del').onsubmit = async e => {
  e.preventDefault();
  const b = document.getElementById('b'), m = document.getElementById('m');
  b.disabled = true; m.className = 'msg';
  const fd = new FormData(); fd.append('handle', document.getElementById('h').value.trim()); fd.append('password', document.getElementById('p').value);
  try {
    const r = await fetch(<?php echo wp_json_encode($ajax . '?action=bz&do=c_delete_account'); ?>, { method: 'POST', body: fd, credentials: 'omit' });
    const j = await r.json();
    if (j.ok) { e.target.querySelectorAll('input,button').forEach(x => x.disabled = true); m.className = 'msg ok'; m.textContent = 'تم حذف حسابك وكل بياناته نهائيًا.'; return; }
    m.className = 'msg bad'; m.textContent = j.error === 'invalid_login' ? 'اسم المستخدم أو كلمة المرور غير صحيحة.' : j.error === 'locked' ? 'محاولات كثيرة — حاول بعد ربع ساعة.' : 'تعذّر الحذف، حاول مرة أخرى.';
  } catch { m.className = 'msg bad'; m.textContent = 'تعذّر الاتصال، تحقق من الإنترنت.'; }
  b.disabled = false;
};
</script>
<?php endif; ?>
<footer>© <?php echo esc_html(wp_date('Y') . ' ' . $title); ?></footer>
</div></body></html>
