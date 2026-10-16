# commit-report-automation

Menghasilkan laporan harian otomatis dari commit git, lalu mengirimkannya ke:
- **Turbify (Business Mail)** sebagai email, persis format yang kamu contohkan.
- **Odoo** sebagai Timesheet (`account.analytic.line`) — **satu baris per task**, bukan
  teks gabungan seperti email. `WORK_HOURS` dibagi rata ke semua task hari itu.

Claude (Anthropic API) dipakai untuk menerjemahkan commit message mentah (misalnya
`fix: bug selfie ktp` atau conventional-commit lain) menjadi kalimat laporan yang rapi,
plus menentukan status (`done` / `in progress`).

## 1. Setup

```bash
cd report-automation
npm install
cp .env.example .env
```

Isi `.env`:

| Variable | Cara dapatnya |
|---|---|
| `AI_PROVIDER` | `anthropic` (default), `openai`, atau `gemini` — pilih salah satu, isi API key yang sesuai saja |
| `ANTHROPIC_API_KEY` (kalau pakai Claude) | https://console.anthropic.com/settings/keys |
| `OPENAI_API_KEY` (kalau pakai ChatGPT) | https://platform.openai.com/api-keys |
| `GEMINI_API_KEY` (kalau pakai Gemini) | https://aistudio.google.com/apikey |
| `ODOO_URL/DB/USERNAME/PASSWORD` | `PASSWORD` sebaiknya **API Key** (Settings → Users → user kamu → Account Security → New API Key), bukan password login asli |
| `ODOO_DB` | **Boleh dikosongin** kalau kamu nggak tahu (nggak butuh akses admin). Script akan coba deteksi otomatis lewat `db.list()`, atau nebak dari subdomain URL (`https://acme.odoo.com` → `acme`). Kalau mau cari manual: buka halaman login Odoo → View Page Source (Ctrl+U) → cari `"db":`, atau lihat tab Network di DevTools saat login. |
| `ODOO_ENABLED` / `TURBIFY_ENABLED` | `true`/`false` — matikan salah satu channel kalau nggak dibutuhkan (misal lagi testing, atau cuma mau email dulu tanpa Odoo) |
| `ODOO_PROJECT_ID` / `ODOO_TASK_ID` | ID project/task tujuan timesheet (lihat di URL Odoo saat buka project/task tsb) |
| `TURBIFY_EMAIL` / `TURBIFY_APP_PASSWORD` | Login ke https://mail.turbify.com, buat **App Password** khusus (jangan pakai password login mailbox) |
| `TURBIFY_TO` | Alamat email penerima laporan |

## 2. Coba manual

```bash
npm run report
```

Ini akan ambil semua commit hari ini, kirim ke Claude, lalu kirim email + buat/update
timesheet Odoo.

## 3. Pakai untuk beberapa project sekaligus

Taruh folder `report-automation` ini di satu tempat pusat (misal `~/tools/report-automation`),
**bukan** di dalam salah satu project kamu. Lalu isi di `.env`:

```
GIT_REPOS=/home/kamu/projects/backend-api,/home/kamu/projects/mobile-app,/home/kamu/projects/web-dashboard
```

Commit dari semua repo di atas akan digabung jadi **satu laporan harian**. Kalau commit-nya
berasal dari lebih dari satu project, Claude otomatis kasih prefix nama project di tiap item,
misal:

```
* [backend-api] Fix login validation bug
Status: done
* [mobile-app] Create test for component selfie ktp section
Status: done
```

Coba manual:

```bash
npm run report
```

## 4. Pasang git hook di tiap project (auto-run tiap commit)

```bash
node scripts/installHook.js
```

Tanpa argumen, ini akan pasang hook `post-commit` ke **semua repo yang ada di `GIT_REPOS`**
sekaligus — tiap hook tinggal manggil balik ke folder automation pusat ini (jadi kamu nggak
perlu copy-paste folder ini ke tiap project).

Mau pasang ke satu repo aja secara manual:
```bash
node scripts/installHook.js /path/to/repo/lain
```

**Penting soal perilaku "tiap commit":**
- **Odoo**: aman — script hapus semua baris timesheet hari itu lalu buat ulang dari
  daftar task terbaru (jadi tidak numpuk duplikat meskipun kamu commit 10x sehari, dan jam
  per task otomatis kebagi ulang sesuai jumlah task terbaru).
- **Turbify (email)**: email yang sudah terkirim tidak bisa "diedit". Dengan setup default,
  tiap commit = tiap email baru, jadi kalau kamu commit 5x sehari, penerima akan dapat 5
  email terpisah (masing-masing berisi ringkasan commit hari itu sampai saat itu).

  Kalau kamu maunya **satu email rangkuman per hari**, opsi yang lebih umum dipakai:
  - Jangan pasang di `post-commit`. Jalankan `npm run report` lewat cron/Task Scheduler
    sekali di akhir hari kerja (misal jam 17:00), atau
  - Tetap pasang di `post-commit`, tapi ubah `emailSender.js` supaya hanya kirim kalau ini
    commit pertama hari itu (cek file penanda tanggal), lalu kirim ulang di akhir hari.

  Aku buat default-nya "kirim tiap commit" sesuai requestmu, tapi kasih tau kalau mau aku
  ubahkan ke salah satu opsi di atas.

  **Threading**: supaya nggak numpuk jadi banyak email terpisah, email-email dalam **bulan
  kalender yang sama** otomatis dikirim sebagai **reply** ke email pertama bulan itu (subjek
  sama + `Re:`, plus header `In-Reply-To`/`References`), jadi di inbox penerima ke-grup jadi
  satu thread. Begitu ganti bulan, otomatis mulai thread/email baru. Status thread disimpan
  di `report-thread-state.json` (sudah di-`.gitignore`, jangan dihapus manual kalau masih
  dalam bulan berjalan — kalau terhapus, laporan berikutnya akan mulai thread baru).

## Struktur

```
report-automation/
├── src/
│   ├── config.js          # load .env (termasuk daftar GIT_REPOS)
│   ├── gitCommits.js       # ambil commit hari ini dari 1 atau banyak repo
│   ├── aiFormatter.js      # Claude: commit -> {task, status}, otomatis tag [project] kalau multi-repo
│   ├── buildReportText.js  # susun teks laporan (format Turbify)
│   ├── odooClient.js       # JSON-RPC ke Odoo, sync timesheet 1 baris/task, auto-detect ODOO_DB
│   ├── emailSender.js      # kirim email via SMTP Turbify
│   └── generateReport.js   # orchestrator
├── scripts/installHook.js  # pasang post-commit hook ke satu/banyak repo, nunjuk balik ke sini
└── .env.example
```

Catatan kalau pakai multi-project: laporan tetap **satu email gabungan**, tapi di Odoo
setiap task tetap jadi baris timesheet terpisah (dengan jam yang dibagi rata ke semua task
dari semua repo). Kalau kamu justru mau tiap project punya `ODOO_PROJECT_ID` sendiri-sendiri
di Odoo (bukan digabung ke satu project/task), kasih tau — itu butuh sedikit penyesuaian lagi
di `odooClient.js`.

## Keamanan

- `.env` sudah di-`.gitignore` — jangan pernah commit file ini.
- Pakai **App Password** Turbify dan **API Key** Odoo, bukan password akun asli — supaya
  kalau bocor, cukup revoke key-nya tanpa ganti password utama.
- `report.log` (hasil hook) juga di-gitignore karena bisa berisi isi laporan.
