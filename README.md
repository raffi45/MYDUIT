# DompetKu — Pencatatan & Dashboard Keuangan Pribadi

Web app mobile-first (dioptimalkan untuk iPhone 11 / Safari iOS), React + Vite, data di **Supabase (PostgreSQL)**.
Tanpa login, tanpa PWA, tanpa LocalStorage untuk data keuangan. Bisa di-deploy gratis ke Vercel atau Netlify.

## Struktur folder

```
PERSONAL_FINANCE/
├─ index.html               # viewport-fit=cover, tanpa manifest/service worker
├─ package.json
├─ vite.config.js
├─ netlify.toml             # konfigurasi build Netlify
├─ .env.example             # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├─ supabase/
│  └─ schema.sql            # tabel, trigger saldo, RPC, budget rollover, seed, RLS
└─ src/
   ├─ main.jsx, App.jsx     # shell + bottom nav + sheet tambah/edit
   ├─ styles.css            # mobile-first, safe-area, dark/light
   ├─ context/
   │  ├─ FinanceContext.jsx # state global, realtime sync, toast
   │  └─ ThemeContext.jsx   # dark/light/sistem
   ├─ lib/
   │  ├─ supabase.js        # client (persistSession: false)
   │  ├─ api.js             # query + RPC
   │  ├─ constants.js       # kategori (MMP, Bensin, MMS, Listrik, Lainnya / Gaji, Lainnya)
   │  ├─ dates.js, format.js, stats.js
   │  └─ export.js          # CSV & Excel (.xlsx)
   ├─ components/           # AccountCarousel, WeeklyBudgetCard, DonutChart,
   │                        # TransactionSheet, TransactionItem, AmountInput, BottomNav, ...
   └─ pages/                # Home, History, Stats, Settings
```

## 1. Siapkan Supabase (gratis)

1. Buat project di <https://supabase.com> (Free plan).
2. Buka **SQL Editor → New query**, tempel seluruh isi [`supabase/schema.sql`](supabase/schema.sql), lalu **Run**.
   Ini membuat tabel `accounts`, `transactions`, `weekly_settings`, trigger saldo, RPC, policy RLS, realtime,
   dan seed awal: **BRI Rp 40.029.000, DANA Rp 4.000, Cash Rp 0 (total Rp 40.033.000)**, limit Rp 1.000.000/minggu.
3. Buka **Project Settings → API** (Data API), salin **Project URL** dan **anon public key**
   (atau **publishable key** `sb_publishable_...`). **Jangan** pakai `service_role`/secret key.

> Catatan: project Free Supabase di-*pause* setelah ±7 hari tidak ada aktivitas. Cukup buka dashboard
> Supabase dan klik *Restore* bila terjadi.

## 2. Variabel lingkungan

Tidak perlu file `.env` di komputer. Dua variabel ini cukup diisi di dashboard Vercel/Netlify (langkah 4):

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...   # atau sb_publishable_...
```

## 3. Unggah kode ke GitHub (tanpa install apa pun)

Tidak perlu Node.js, npm, atau git di komputer — build dilakukan oleh server Vercel/Netlify.

1. Login ke <https://github.com> → **New repository** → beri nama (mis. `dompetku`) → pilih **Private** → **Create repository**.
2. Di halaman repo kosong, klik **uploading an existing file**.
3. Buka folder project di File Explorer, pilih **semua isinya** (`src`, `supabase`, `index.html`, `package.json`,
   `package-lock.json`, `vite.config.js`, `netlify.toml`, `README.md`, `.gitignore`, `.env.example`),
   lalu seret ke halaman GitHub. Struktur folder `src/...` ikut terunggah.
4. Klik **Commit changes**.

Untuk perubahan berikutnya, edit/unggah file langsung di GitHub; Vercel/Netlify akan otomatis build & deploy ulang.

## 4. Deploy gratis

### Vercel
1. <https://vercel.com> → **Add New → Project** → impor repo.
2. Framework terdeteksi **Vite** (Build: `npm run build`, Output: `dist`).
3. **Environment Variables**: tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
4. **Deploy**. Setiap push ke branch utama akan otomatis deploy ulang.

### Netlify
1. <https://app.netlify.com> → **Add new site → Import an existing project** → pilih repo.
2. Pengaturan build dibaca dari `netlify.toml` (Build: `npm run build`, Publish: `dist`).
3. **Site configuration → Environment variables**: tambahkan dua variabel yang sama.
4. **Deploy site** (jika variabel ditambahkan setelah deploy pertama, jalankan *Trigger deploy* ulang —
   variabel `VITE_*` ditanam saat build).

## (Opsional) Jalankan lokal

Hanya bila suatu saat ingin mengembangkan di komputer: pasang Node.js 18+, salin `.env.example` menjadi `.env`,
lalu `npm install` dan `npm run dev`.

## Logika bisnis

| Aksi | Saldo | Limit mingguan |
|---|---|---|
| Pengeluaran | rekening sumber − nominal | **dipotong** |
| Pemasukan | rekening tujuan + nominal | tidak |
| Transfer (Tarik Tunai BRI→Cash, Top Up DANA BRI→DANA, bebas) | asal − (nominal + admin), tujuan + nominal | tidak |

- **Saldo** dijaga oleh trigger PostgreSQL pada tabel `transactions`: insert/update/delete otomatis
  membalik efek lama dan menerapkan efek baru dalam satu transaksi database (atomik).
  Aplikasi menulis lewat RPC `save_transaction` / `delete_transaction`. Ada juga RPC `recalculate_balances`
  (tombol *Hitung ulang saldo*) untuk membangun ulang saldo dari `initial_balance` + semua transaksi.
- **Budget mingguan (Senin–Minggu)** dihitung di RPC `get_weekly_budget`:
  `Sisa yang bisa dipakai = Sisa minggu lalu (±) + Limit minggu ini − Pengeluaran minggu ini`.
  Saat limit diubah, rollover sampai minggu lalu "dibekukan" dengan limit lama, dan limit baru berlaku mulai minggu ini.
  Zona waktu mengikuti perangkat (mis. `Asia/Jayapura`).
- Warna indikator: **hijau** aman, **kuning** > 80% terpakai, **merah** minus/overbudget.
- **Rekening tambahan** (Pengaturan → Rekening → *Tambah rekening*): buat rekening lain seperti BCA, Mandiri,
  GoPay, OVO, atau Tabungan dengan nama, kode unik, saldo awal, dan warna. Rekening baru langsung muncul di kartu
  beranda, pilihan rekening transaksi/transfer, filter riwayat, dan statistik. Lewat RPC `create_account` /
  `delete_account`; rekening hanya bisa dihapus bila belum punya transaksi, dan BRI/DANA/Cash bawaan tidak bisa dihapus.
  Untuk database yang sudah berjalan, jalankan ulang seluruh `schema.sql` (aman, data tidak terhapus).

## Optimasi iPhone 11 / Safari iOS

- `viewport-fit=cover` + `env(safe-area-inset-top/bottom)` pada header, bottom nav, sheet, dan toast.
- Input nominal `type="text" inputMode="numeric" pattern="[0-9]*"` (keypad angka) dan **semua input/select ≥ 16px**
  sehingga Safari tidak auto-zoom. Tidak memakai `maximum-scale=1` (pinch-zoom tetap bisa untuk aksesibilitas).
- Kartu rekening memakai scroll-snap native dengan inset 24px dari tepi layar (di luar zona edge-swipe Safari),
  `overscroll-behavior-x: contain`, dan aplikasi tidak pernah menambah riwayat browser (`pushState`),
  sehingga swipe kartu tidak memicu swipe-back.
- Tidak ada manifest, service worker, atau meta `apple-mobile-web-app-capable` (bukan PWA).

## ⚠️ Risiko keamanan (tanpa Auth)

Anon/publishable key ikut ter-bundle di JavaScript dan terlihat publik. Siapa pun yang mengetahui URL web Anda
dapat **membaca** semua data dan **mengubah/menghapus** transaksi lewat RPC. Yang sudah dilakukan untuk membatasi:
RLS aktif (anon hanya `SELECT` langsung), penulisan langsung ke tabel dicabut, semua perubahan lewat fungsi tervalidasi,
`robots: noindex`. Tetap: jangan bagikan URL, gunakan repo private, ekspor data berkala sebagai cadangan, dan
tambahkan Supabase Auth bila suatu saat dibutuhkan keamanan sungguhan.

Satu-satunya pemakaian `localStorage` adalah preferensi tema (terang/gelap) — bukan data keuangan.
