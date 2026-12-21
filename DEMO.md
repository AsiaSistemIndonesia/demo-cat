# Demo A-CAT Intelligence

## Menjalankan

Gunakan Node.js 22 LTS. Jalankan `npm ci`, lalu `npm run dev`. Data awal sudah tersedia di `data/demo.json`, sehingga tidak memerlukan database, migrasi, atau environment variable untuk mencoba demo.

| Role | Email | Kata sandi demo |
| --- | --- | --- |
| Admin | `admin@cat.demo` | `AdminDemo2026!` |
| Peserta — Saeful Assegaf | `saeful.assegaf@cat.go.id` | Kata sandi akun Saeful yang sudah ada (dipertahankan) |

Akun demo peserta utama adalah **Saeful Assegaf**. ID, email, dan kata sandinya dipertahankan; kata sandi akun ini tidak ditampilkan pada halaman login. Akun admin demo sengaja ditampilkan untuk demonstrasi. Semua akun lama tetap tersedia sebagai peserta, dengan password tersimpan sebagai hash di seed.

Saeful memiliki paket **[DEMO] Latihan UKOM Saeful Assegaf** yang dapat langsung dikerjakan, satu **[DEMO] Riwayat UKOM Saeful Assegaf** dengan hasil lulus dan sertifikat, serta akses paket utama melalui aturan angka kredit/undangan. Data demo angka kreditnya minimal 150 dan undangan ukom sudah ditambahkan. Hasil/sesi yang sebelumnya dikerjakan tidak dihapus. Akun generik dan puluhan akun dummy tetap menjadi data pendukung untuk tampilan admin.

Tersedia **50 peserta dummy tambahan** (`peserta001@cat.demo` sampai `peserta050@cat.demo`), sehingga seed memiliki 53 peserta. Kata sandi semua akun dummy: `PesertaDemo2026!`. Data mencakup beberapa instansi, variasi angka kredit, peserta diundang, dan peserta tanpa undangan.

Contoh paket pertama (ambang demo 100, kode `UKOM-DEMO-2026`): `peserta003@cat.demo` memenuhi syarat tepat pada angka kredit 100; `peserta002@cat.demo` punya undangan tetapi kredit 85; `peserta005@cat.demo` punya kredit 150 tetapi belum mendapat undangan yang sesuai.

## Alur mencoba

1. Login admin untuk membuka Dashboard, Bank Soal, Manajemen Paket Ujian, Manajemen Ujian, Analisis Hasil, Monitoring dan Pengawasan, serta User Management. Panduan lengkap fitur baru ada di `ACAT_IMPLEMENTATION.md`.
2. Paket pertama sudah dipublikasikan, berisi 15 soal unik, dan otomatis tersedia bagi peserta yang memenuhi angka kredit minimum **serta** mendapat undangan sesuai kode ukom. Paket lainnya berupa draft.
3. Gunakan browser/profil terpisah untuk login sebagai Saeful Assegaf. Buka paket latihan, lalu mulai sesi ujian. Menu Hasil Ujian Saya sudah memuat riwayat hasil dan sertifikat demo.
4. Simpan jawaban; admin dapat menekan Perbarui atau menunggu polling 10 detik pada pengawasan. Pindah tab akan menambahkan indikator aktivitas.
5. Submit ujian, lalu lihat hasil di kedua role. Detail admin memuat jawaban, nilai per kategori, dan ekspor CSV sesuai filter. Publikasi hasil dapat diatur pada paket.
6. Tombol menu navbar menampilkan/menyembunyikan sidebar desktop. Pada mobile, menu menjadi drawer dengan overlay, Escape, dan pengelolaan fokus bawaan dialog browser.

Paket **[DEMO] UKOM Hasil & Pengawasan** memuat 12 contoh hasil ujian (lulus dan tidak lulus) serta 4 sesi pengawasan. Filter Analisis Hasil hanya menggunakan teks bebas nama/kode ujian atau asesmen dan dropdown kelulusan. Filter peserta, instansi, serta rentang tanggal sudah dihilangkan. Detail hasil memuat jawaban dan skor yang dihitung konsisten dari snapshot soal.

Pada **Modul Pengawasan**, sesi aktif ditempatkan di awal: 3 peserta terhubung dan 1 koneksi terputus. Tekan **Pantau** untuk melihat progres, sisa waktu, peta jawaban tersimpan, timeline aktivitas, dan catatan pengawas. Sesi simulasi bertanda demo menggunakan siklus waktu berulang dan diperbarui saat polling agar tetap bisa dicoba kapan pun halaman dibuka. Sesi nyata tetap mengikuti deadline sebenarnya.

Data pengawasan berulang menggunakan akun dummy dan paket khusus. Riwayat Saeful juga diberi label demo; paket latihan Saeful tetap interaktif dan mengikuti timer biasa. Sesi pengawasan simulasi hanya untuk dilihat, tidak dapat diambil alih sebagai sesi ujian biasa. Data runtime lama dimigrasikan tanpa menghapus hasil/catatan yang sudah ada.

## Hak akses role dan Audit Trail

Buka **User Management → Hak Akses Role**, pilih role, centang menu yang boleh diakses, lalu tekan **Simpan Hak Akses**. Administrator secara bawaan dapat membuka seluruh tujuh menu admin. Peserta memiliki checkbox **Daftar Ujian** dan **Hasil Ujian Saya**. Akses User Management milik role admin tetap aktif agar pengaturan tidak terkunci.

**Tambah Role SSO** mendaftarkan kode role seperti `pengawas`; role baru belum memiliki akses sampai checkbox menu disimpan. Ini hanya pemetaan hak akses, tidak membuat atau mengubah akun, kata sandi, maupun penugasan role ke orang tertentu. Integrasi login SSO sebenarnya belum terpasang; demo tetap memakai akun yang sudah tersedia.

Tab **Audit Trail** menampilkan aktivitas, waktu, pelaku, role, filter, dan paginasi. Detail perubahan hak akses memuat menu sebelum dan sesudah perubahan. Hak akses disimpan pada JSON runtime, diperiksa pada halaman dan API, serta menentukan menu sidebar dan halaman tujuan login. Role yang belum dikenali atau tanpa izin diarahkan ke halaman akses tidak tersedia.

## Kelayakan dan penugasan otomatis

Di **Pengaturan Paket Ujian → Kelola**, admin mengatur kode undangan ukom dan angka kredit minimum. Tidak ada pemilihan peserta satu per satu. Kedua syarat wajib terpenuhi, termasuk angka kredit tepat pada ambang minimum. Nilai 100/150 pada seed adalah contoh demo, bukan ketentuan resmi.

Pratinjau menampilkan jumlah peserta yang memenuhi syarat, alasan belum memenuhi syarat, serta sesi yang dipertahankan. Daftar dapat dicari, difilter, dan dipaginasi 10 peserta per halaman. Data yang berubah dihitung ulang saat akses berikutnya; server juga memeriksa kelayakan ketika peserta memulai ujian. Nilai `participantIds` pada file merupakan hasil perhitungan, bukan sumber penugasan manual.

Peserta baru yang datanya memenuhi kedua syarat otomatis mendapat paket. Undangan tidak dibuat hanya karena angka kredit cukup. Peserta yang belum memulai akan kehilangan paket ketika salah satu syarat tidak lagi terpenuhi. Sesi/hasil yang sudah dimulai tetap dapat diakses dan ditandai sebagai sesi dipertahankan, bukan peserta baru yang memenuhi syarat.

Gunakan **Impor Angka Kredit & Undangan** untuk menyinkronkan data sumber secara massal berdasarkan NIP. File CSV/JSON dapat berisi hingga 10.000 baris (maksimal 2 MB). Sistem menampilkan dampak ke semua paket sebelum tombol **Terapkan & Hitung Otomatis** ditekan. Seluruh file ditolak bila ada NIP tidak ditemukan, NIP duplikat, atau nilai tidak valid.

Contoh JSON:

```json
[
  { "nip": "199001012020011000", "creditPoints": 120, "ukomInvitations": ["UKOM-DEMO-2026"] },
  { "nip": "199001012020011001", "creditPoints": 160, "ukomInvitations": ["UKOM-DEMO-2026", "UKOM-DEMO-MUDA"] }
]
```

Contoh CSV (NIP harus dipertahankan sebagai teks saat mengedit di spreadsheet):

```csv
nip,creditPoints,ukomInvitations
199001012020011000,120,UKOM-DEMO-2026
199001012020011001,160,UKOM-DEMO-2026;UKOM-DEMO-MUDA
```

Properti/kolom yang tidak disertakan tidak diubah. Daftar undangan yang disertakan mengganti daftar sebelumnya; daftar kosong mencabut seluruh undangan pada baris tersebut. Registrasi publik tidak dapat menetapkan angka kredit atau undangan sendiri.

Runtime JSON lama akan dimigrasikan sekali untuk menambahkan dummy dan aturan otomatis tanpa menghapus akun, hasil, atau catatan yang sudah ada. `npm run demo:participants` memperbarui seed secara idempotent; tidak perlu mereset file runtime.

## Penyimpanan JSON dan Vercel

- `data/demo.json`: seed yang disertakan dalam deployment, berisi akun, soal, paket, dan koleksi hasil/aktivitas.
- Lokal: aplikasi otomatis menyalinnya ke `data/runtime/store.json`. Semua perubahan disimpan ke file ini menggunakan tulis sementara lalu rename. Folder runtime diabaikan Git.
- Vercel: aplikasi menggunakan `/tmp/cat-demo/store.json`, bukan menulis ke folder aplikasi. `next.config.mjs` menyertakan seed melalui output file tracing.
- Data `/tmp` hanya berlaku pada satu instance function. Perubahan dapat hilang saat cold start/redeploy dan tidak tersinkron antar-instance. Dashboard, hasil, akun baru, dan catatan monitoring dapat kembali ke seed atau berbeda antar-instance. Ini batas demo berbasis file, bukan penyimpanan permanen/multiuser yang dijamin.
- Signed session cookie menggunakan ID akun seed agar login akun demo tetap dikenali antar-instance. Set `SESSION_SECRET` di Vercel untuk mengganti secret khusus demo bawaan. Logout mencabut sesi pada instance aktif dan menghapus cookie browser.
- Finalisasi deadline berjalan ketika ada akses berikutnya ke data/sesi, termasuk polling pengawasan. Tidak ada background job yang dijamin berjalan saat function Vercel berhenti.

Referensi: [filesystem Vercel Functions](https://vercel.com/docs/functions/runtimes).

Untuk deploy, impor repository sebagai proyek Next.js di Vercel dan gunakan build command `npm run build`. Tidak memerlukan layanan database. Deployment belum dilakukan dari workspace ini.

## Pemeriksaan dan reset

Jika `npm run dev` masih memuat hook instrumentation lama atau meminta `drizzle-orm`, hentikan server lalu jalankan `npm run clean:dev` dan `npm run dev`. Ini membersihkan cache hasil kompilasi `.next/dev` dari rancangan database sebelumnya; data JSON tidak dihapus. Implementasi demo tidak memerlukan Drizzle.

- `npm run typecheck`: pemeriksaan TypeScript.
- `npm test`: pengujian domain dengan file JSON terisolasi di folder sementara.
- `npm run build`: build produksi (font Google yang sudah digunakan proyek memerlukan jaringan saat build).
- `node scripts/smoke.cjs`: pemeriksaan HTTP terhadap server di `http://localhost:3217`, atau alamat dari `TEST_BASE_URL`. Gunakan `DEMO_DATA_FILE` terpisah saat menjalankan server pengujian karena smoke test membuat paket dan peserta.
- Untuk reset lokal, hentikan server, hapus hanya `data/runtime/store.json`, lalu jalankan kembali. Seed tidak berubah oleh aktivitas aplikasi.
- `npm run demo:seed` membuat seed bila belum ada dan menambahkan fixture peserta/aturan melalui migrasi idempotent; data yang sudah tersedia dipertahankan.

Pengujian evaluasi 10.000 kandidat memverifikasi logika pemilihan massal, bukan kapasitas 10.000 sesi ujian bersamaan. Penyimpanan JSON tetap untuk demo dengan batasan Vercel di atas.

Fullscreen, perpindahan tab, dan heartbeat adalah indikator pengawasan. Aktivitas tersebut tidak otomatis membuktikan kecurangan. Kamera, mikrofon, esai, ujian ulang, SSO, dan import massal tidak termasuk demo ini.
