# Publishing the Haram prayers automatically

Every loud prayer (Fajr, Maghrib, Isha) from Makkah and Madinah: recorded from the official stream (1080p), cut
(the loud rak'ahs one after another, no ruku'/sujud), stored, and published on bawazirquran.com (collection «صلوات الحرمين»)
— the site and both apps show it at once.

## Where things are
- `.github/workflows/haram-rec.yml` on **main** (GitHub runs schedules only from the default branch); it checks out
  the code from the branch **haram-rec** (`rec/rec.py`, `rec/plan.py`, `rec/publish.py`, `rec/state.py`).
- State (claimed / published prayers, YouTube uploads per day, playlist ids): branch `haram-rec-state` (state.json).
- Logs of each prayer (report, transcript, cut pictures, publish result): branch `rec-log`, folder `mk-YYYY-MM-DD-isha`.

## Switching it on
1. Secrets (Settings → Secrets and variables → Actions → New repository secret):
   - `BZ_REC_KEY` — the key the site accepts (the theme keeps only its SHA-256). Required.
   - Storage, at least one:
     - archive.org: `IA_ACCESS_KEY`, `IA_SECRET_KEY` (https://archive.org/account/s3.php) → one item per prayer
       `badr-haram-{mk|md}-{prayer}-{YYYYMMDD}`: prayer.mp4 (1080p), prayer-480.mp4, prayer.m4a, poster.jpg;
       the site gets direct MP4 links (played by the site and both apps as a video recitation).
     - YouTube: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` (OAuth, scope youtube) → public video +
       a playlist per mosque. When present YouTube's video is shown on the site («مشاهدة الفيديو»); the archive.org item,
       if any, still gives the audio and stays as a copy. At most 6 YouTube uploads a day (the API quota).
2. Variable (Settings → Secrets and variables → Actions → Variables): `REC_ENABLED` = `1`. Until then the schedule does nothing.
   Optional `SITE_URL` (default https://bawazirquran.com).
3. A test any time: Actions → haram-rec → Run workflow (mosque, prayer, "now").

## Safety
- Published only when the iqama was heard and at least one rak'ah has its surah recognised (≥ 6 ayah words);
  otherwise the run ends without publishing (the log keeps why).
- The same prayer is never published twice (state + the site's own id `hp-{mosque}-{date}-{prayer}` is updated, not duplicated).
- The imam is the week's schedule on the site (a day's change first); the dashboard can hide any published prayer
  (البث المباشر ← صلوات الحرمين المنشورة) and switch the notification for new prayers.
