# Implementation Plan: A-CAT Intelligence

Tanggal: 21 Desember 2026  
Status: Diimplementasikan sebagai demo berbasis JSON sesuai instruksi lanjutan pengguna. Lihat `DEMO.md` untuk akun, cara menjalankan, dan batasan Vercel.

Pembaruan fitur A-CAT: dashboard lima bagian, bank soal/Excel/parameter IRT, pemisahan paket dan pelaksanaan, wizard enam tahap, Analisis Hasil, serta monitoring per sesi telah diimplementasikan. Card Ruang Administrator dihapus. Lihat `ACAT_IMPLEMENTATION.md` untuk rincian arsitektur, metode adaptive, publikasi, dan batas integrasi SI-JFI.

## Penyesuaian cakupan demo

- Menggunakan file JSON, tanpa database/ORM dan tanpa dependency runtime tambahan.
- Seed berada di `data/demo.json`; perubahan lokal berada di `data/runtime/store.json`. Di Vercel, salinan kerja berada di `/tmp/cat-demo/store.json` karena filesystem aplikasi bersifat read-only.
- `/tmp` bersifat sementara dan hanya dapat dibaca oleh instance function yang sama. Perubahan tidak dijamin bertahan setelah cold start/redeploy atau konsisten antar-instance.
- Sesi login menggunakan signed cookie; akun demo tersedia dari seed pada setiap instance. Secret demo dapat diganti melalui `SESSION_SECRET`.
- Finalisasi deadline dijalankan pada akses data berikutnya, termasuk polling pengawasan. Background job permanen, PostgreSQL, dan jaminan sinkronisasi lintas instance ditunda untuk tahap produksi.
- Layout peserta menggunakan komponen shell bersama pada halaman yang memakai navbar; URL yang sudah ada dipertahankan tanpa pemindahan route group.
- Navbar dan sidebar berada di `components/app-shell.tsx`, menggantikan header lama yang tombol menunya belum berfungsi. State ujian tidak lagi bergantung pada provider mock di memori browser.
- Pengujian otomatis mencakup domain dan integrasi HTTP; pemeriksaan visual/keyboard di browser belum dilakukan dalam lingkungan ini.
- Penugasan manual diganti aturan otomatis: angka kredit mencukupi dan undangan ukom sesuai. Seed ditambah 50 peserta dummy; tersedia impor CSV/JSON massal, pratinjau kelayakan, alasan penolakan, serta migrasi runtime tanpa reset hasil.
- Tambahan data simulasi: 12 hasil ujian dan 4 sesi pengawasan berulang pada paket khusus bertanda `[DEMO]`. Pencarian hasil diganti dropdown peserta; detail pantau menampilkan progres, koneksi, waktu, dan peta jawaban.
- Akun demo peserta utama menggunakan Saeful Assegaf dengan kredensial lama dipertahankan. Ditambahkan paket latihan interaktif dan satu riwayat hasil/sertifikat khusus; migrasi tidak menghapus sesi yang sudah ada.

## 1. Tujuan

Menambahkan role `admin` di samping `peserta`, menyediakan lima menu admin, dan mengaktifkan tombol menu di navbar sebagai toggle sidebar untuk kedua role. Seluruh modul harus mendukung alur pengelolaan soal dan peserta, penyusunan paket, pelaksanaan ujian, penilaian otomatis, evaluasi hasil, serta pengawasan aktivitas peserta.

## 2. Temuan pada aplikasi saat ini

- Aplikasi menggunakan Next.js App Router, React, TypeScript, Tailwind, dan komponen UI yang sudah tersedia.
- `components/app-header.tsx` menyediakan tombol `Menu`, tetapi belum memiliki handler maupun state sidebar. Komponen sidebar belum tersedia.
- `app/dashboard/page.tsx` merupakan halaman daftar ujian peserta. Halaman informasi dan hasil ujian juga memasang `AppHeader` masing-masing.
- Halaman sesi ujian menggunakan `SessionHeader` tersendiri; halaman sertifikat memiliki tampilan tersendiri.
- `app/api/login/route.ts` membaca akun dari `data/participants.json`, mencocokkan password secara langsung, dan menyimpan cookie `userId`. Belum ada role dan pemeriksaan izin.
- `lib/session.ts` mengembalikan peserta pertama ketika cookie tidak tersedia atau tidak cocok. Perilaku ini perlu diganti untuk halaman terlindungi.
- Login selalu mengarahkan pengguna ke `/dashboard`. Logout saat ini hanya berupa tautan ke `/login` dan belum menghapus sesi.
- Pendaftaran menyebarkan input pengguna ke objek peserta; role harus ditetapkan oleh server agar pendaftaran publik tidak bisa membuat admin.
- Paket dan bank soal berasal dari `lib/mock-data.ts`. Bank contoh berisi 15 soal dan engine mengulang soal untuk memenuhi jumlah paket.
- Pengambilan soal dan penilaian berjalan di browser, termasuk data skor setiap opsi. `ExamProvider` menyimpan hasil dalam memori, dan halaman hasil memiliki fallback hasil contoh.
- Belum ada penyimpanan hasil bersama, API monitoring, atau mekanisme anti-cheating. Belum ada script test atau lint pada `package.json`.

## 3. Role, menu, dan akses

| Role | Menu sidebar | Rute yang direncanakan |
| --- | --- | --- |
| Admin | Dashboard | `/admin/dashboard` |
| Admin | Bank Soal | `/admin/bank-soal` |
| Admin | Pengaturan Paket Ujian | `/admin/paket-ujian` |
| Admin | Pengecekan Hasil Ujian | `/admin/hasil-ujian` |
| Admin | Modul Pengawasan | `/admin/pengawasan` |
| Peserta | Daftar Ujian | `/dashboard` |
| Peserta | Hasil Ujian Saya | `/hasil-ujian` |

- Tetap gunakan satu halaman login; role akun menentukan tujuan setelah login.
- `/admin` mengarahkan admin ke `/admin/dashboard`.
- Pengguna tanpa sesi diarahkan ke login untuk halaman terlindungi; API mengembalikan `401`.
- Peserta yang mengakses halaman/API admin ditolak; API mengembalikan `403`.
- Admin menggunakan area admin; akses halaman peserta diarahkan ke dashboard admin. Preview soal tersedia di modul admin.
- Peserta hanya dapat mengakses paket yang ditugaskan kepadanya, attempt, hasil, dan sertifikat miliknya. Periksa izin di server untuk setiap operasi.
- Pengelolaan penugasan peserta ditempatkan dalam detail paket ujian, sehingga lima menu utama admin tetap sesuai permintaan.
- Pendaftaran publik selalu menghasilkan akun peserta. Akun admin awal dibuat melalui seed/prosedur server, bukan pilihan role di formulir publik.

## 4. Navigasi bersama dan toggle sidebar

Bangun `AppShell`, provider state sidebar, dan `AppSidebar` bersama. `AppHeader` menerima identitas pengguna umum, bukan hanya `Participant`, dan tombol menu memanggil aksi toggle dari provider yang sama.

- Desktop: sidebar tampil secara default; tombol navbar menyembunyikan/menampilkan sidebar dan area konten mengikuti lebar yang tersedia.
- Mobile: sidebar tertutup secara default dan terbuka sebagai drawer dengan overlay. Tutup melalui tombol menu, tombol tutup, overlay, Escape, atau setelah memilih menu.
- State desktop dan drawer mobile dipisahkan agar perubahan ukuran layar tidak meninggalkan overlay atau scroll lock.
- Simpan preferensi desktop secara lokal; render awal harus menghindari hydration mismatch. Drawer mobile tidak dipulihkan menjadi terbuka.
- Menu mengikuti role, memiliki ikon, label, indikator halaman aktif, dan penanda `aria-current`.
- Tombol memiliki `aria-expanded`, `aria-controls`, serta label buka/tutup yang sesuai. Drawer mengelola fokus, mengembalikan fokus ke pemicu, dan mencegah interaksi dengan konten di belakangnya.
- Pertahankan logo, identitas pengguna, jam, warna, dan komponen UI yang ada; arah logo mengikuti dashboard role.
- Gunakan route group/layout bersama untuk halaman peserta tanpa mengubah URL yang sudah ada; hilangkan pemasangan header berulang pada halaman yang sudah memakai shell.
- Sesi ujian tetap memakai header ujian khusus agar navigasi tidak memicu keluar ujian tanpa penanganan. Sidebar global berlaku pada halaman dengan navbar aplikasi; sertifikat tetap mendukung tampilan cetak tanpa sidebar.

## 5. Cakupan modul admin

### 5.1 Dashboard

- Kartu jumlah soal aktif, paket, peserta terdaftar/ditugaskan, sesi berjalan, dan ujian selesai.
- Ringkasan kelulusan, rata-rata nilai, serta capaian per kategori kompetensi.
- Daftar jadwal terdekat, aktivitas terbaru, dan peringatan pengawasan yang belum ditinjau.
- Filter paket/periode; angka harus berasal dari data yang sama dengan modul hasil dan pengawasan.

### 5.2 Bank soal

- Daftar, pencarian, filter kategori/status, pagination, tambah, ubah, preview, dan arsip soal.
- Form memuat kategori kompetensi, teks soal, pilihan jawaban, mode penilaian, serta kunci/bobot opsi. Gunakan kategori TWK/TIU/TKP sebagai data awal.
- Dukung pilihan tunggal dengan kunci benar dan pilihan tunggal berbobot seperti TKP.
- Validasi opsi tidak kosong, ID opsi unik, kunci valid, dan bobot sesuai aturan penilaian.
- Soal berstatus draft/aktif/arsip; hanya soal aktif dapat dipilih untuk paket baru.
- Simpan versi/snapshot soal dan aturan skor untuk attempt. Perubahan atau pengarsipan soal tidak mengubah hasil historis.
- Kunci dan bobot hanya tersedia bagi admin dan proses penilaian server; payload peserta hanya memuat soal dan pilihan jawaban.

### 5.3 Pengaturan paket ujian

- Daftar, pencarian, tambah, ubah draft, publikasi, penutupan, dan arsip paket.
- Atur judul, jenjang, deskripsi, jadwal mulai/akhir, durasi, passing grade, komposisi kategori, soal, pengacakan, dan kebijakan pengawasan.
- Simpan waktu sebagai timestamp/ISO dan tampilkan dalam zona Asia/Jakarta.
- Tentukan penerima secara otomatis dari angka kredit minimum dan kode undangan ukom. Tampilkan pratinjau dengan pencarian, filter, dan pagination; sediakan impor data sumber secara massal, tanpa checkbox pemilihan peserta.
- Validasi jadwal, durasi positif, passing grade terhadap nilai maksimum, serta kecukupan soal unik per kategori sebelum publikasi. Jangan mengulang soal untuk memenuhi kuota paket nyata.
- Status paket: draft, terjadwal, berlangsung, ditutup, arsip. Ketersediaan peserta mengikuti jadwal dan penugasan dari server.
- Batasi perubahan konfigurasi paket setelah ada attempt; revisi berikutnya tidak mengubah snapshot sesi yang sudah dimulai.
- Tahap awal memakai satu attempt per peserta per paket; ujian ulang di luar cakupan awal.

### 5.4 Pengecekan hasil ujian

- Rekap per paket/peserta, pencarian, filter periode, instansi, dan kelulusan; pagination serta ekspor CSV sesuai filter.
- Detail menampilkan identitas peserta, waktu mulai/selesai, durasi, skor total/maksimum, passing grade, kelulusan, dan capaian per kategori.
- Tampilkan jawaban peserta serta rincian penilaian untuk pemeriksaan admin. Peserta hanya melihat hasil miliknya sesuai kebijakan publikasi paket.
- Pertahankan arti skor berbobot: opsi bernilai sebagian tidak disamakan begitu saja dengan jawaban bernilai nol. Definisikan label rekap untuk benar/nilai maksimum, parsial, salah/nol, dan tidak dijawab.
- Ringkasan evaluasi berisi rata-rata, nilai tertinggi/terendah, tingkat kelulusan, serta persentase capaian kompetensi per kategori. Jangan menyimpulkan label kompetensi tanpa ambang yang ditetapkan.
- Hilangkan fallback hasil contoh pada alur nyata; tampilkan status belum ada hasil atau hasil belum dipublikasikan.

### 5.5 Modul pengawasan

- Daftar peserta per paket: belum mulai, mengerjakan, selesai, atau koneksi terputus berdasarkan heartbeat; tampilkan waktu aktivitas terakhir, progres tersimpan, dan sisa waktu dari deadline server.
- Detail sesi menampilkan timeline aktivitas, jumlah peringatan, status koneksi, dan catatan tindak lanjut admin.
- Catat start, save jawaban, submit, timeout, halaman tersembunyi/kembali aktif (`visibilitychange`), serta keluar fullscreen bila fullscreen diwajibkan paket.
- Heartbeat awal setiap 15 detik; tandai koneksi terputus setelah 45 detik tanpa heartbeat. Bedakan status koneksi dari status akhir attempt.
- Gunakan polling admin awal setiap 10 detik; sediakan waktu pembaruan terakhir dan status data kedaluwarsa/gagal dimuat.
- Event memiliki ID unik, waktu penerimaan server, identitas sesi, dan detail terbatas. Retry tidak boleh menggandakan event.
- Fokus/tab/fullscreen merupakan indikator untuk ditinjau, bukan bukti pasti kecurangan. Sediakan catatan dan status tindak lanjut; keputusan tidak otomatis menggagalkan peserta.
- Pemeriksaan sesi aktif mencegah dua sesi menulis jawaban pada attempt yang sama. Pemulihan sesi harus dilakukan secara terkontrol.
- Jelaskan aturan pengawasan sebelum ujian. Kamera, mikrofon, perekaman layar, dan analisis wajah tidak termasuk tahap awal.

## 6. Fondasi data, sesi, dan integrasi ujian

Penyimpanan bersama diperlukan agar admin melihat aktivitas dan hasil dari browser/perangkat peserta yang berbeda. Local storage atau context React hanya digunakan untuk state UI, bukan sumber kebenaran hasil ujian.

Model data minimum:

| Entitas | Data utama |
| --- | --- |
| User | ID, nama, email unik, password hash, role `admin/peserta`, status akun |
| ParticipantProfile | User ID, NIP, instansi, profil peserta yang sudah ada |
| Session | Identitas sesi, user ID, waktu kedaluwarsa |
| Question / QuestionVersion | Kategori, teks, opsi, kunci/bobot, status, versi |
| ExamPackage / PackageQuestion | Pengaturan paket dan referensi versi soal |
| ExamAssignment | Paket dan peserta yang berhak mengikuti |
| ExamAttempt / AttemptQuestion | Peserta, paket, snapshot soal/aturan, urutan, deadline, status, sesi aktif |
| ExamAnswer | Attempt, soal, opsi terpilih, waktu simpan |
| ExamResult | Attempt unik, skor, rekap kategori, kelulusan, publikasi |
| MonitoringEvent | Attempt, event ID unik, jenis, waktu server, detail |
| MonitoringReview / AuditLog | Catatan pengawas dan riwayat perubahan admin |

Implementasi demo menggunakan koleksi JSON untuk model di atas, dengan soal/aturan dan hasil disimpan sebagai snapshot attempt. `lib/json-store.ts` menyediakan baca, mutasi sinkron, dan penulisan atomic melalui file sementara lalu rename. PostgreSQL/ORM menjadi pengembangan produksi berikutnya, bukan prasyarat demo.

- Migrasikan peserta lama sebagai role peserta, pertahankan ID/profil, dan hash password saat migrasi. Jangan mengirim password/hash dalam respons login atau daftar pengguna.
- Ganti cookie identitas mentah dengan sesi server yang memiliki masa berlaku; gunakan cookie HttpOnly, SameSite, dan Secure pada HTTPS. Pakai library autentikasi/password hashing yang mapan.
- Sediakan `getCurrentUser`, `requireUser`, `requireRole`, dan pemeriksaan kepemilikan resource. Logout menghapus sesi server dan cookie.
- Validasi input dan otorisasi pada setiap endpoint; lindungi mutasi berbasis cookie terhadap CSRF sesuai mekanisme sesi yang dipilih.
- Start attempt memvalidasi jadwal, penugasan, dan batas attempt, lalu menyimpan urutan soal, pilihan jawaban, serta deadline di server.
- Simpan jawaban di server dengan status tersimpan/gagal dan retry. Refresh atau reconnect memulihkan jawaban serta waktu tersisa dari attempt yang sama.
- Submit dan timeout menghitung nilai di server memakai snapshot, bukan skor dari browser. Finalisasi bersifat idempotent dan jawaban tidak dapat berubah setelah final.
- Attempt yang melewati deadline difinalisasi saat endpoint/halaman membaca data berikutnya, termasuk polling admin. Job server berkala ditunda dari cakupan demo Vercel.
- Ganti `ExamProvider` mock dengan state sesi yang membaca API. Hasil dan monitoring admin membaca file JSON kerja yang sama pada instance aktif.

## 7. Struktur perubahan yang direncanakan

| Area | File/folder |
| --- | --- |
| Dokumentasi | `IMPLEMENTATION_PLAN.md` |
| Tipe domain | `lib/types.ts` atau folder `lib/domain/`, memisahkan tipe dari mock |
| Akses data dan sesi | `lib/session.ts`, `lib/db.ts`, `lib/repositories/`, schema/migrasi database |
| Auth | `app/api/login/route.ts`, `app/api/register/route.ts`, `app/api/logout/route.ts`, `components/login-form.tsx` |
| Navigasi bersama | `components/app-shell.tsx`, `components/app-sidebar.tsx`, `components/sidebar-provider.tsx`, `components/app-header.tsx`, `lib/navigation.ts` |
| Layout peserta | `app/(peserta)/layout.tsx`, pindahkan dashboard/hasil serta halaman informasi/hasil ujian ke route group dengan URL tetap |
| Layout khusus ujian/cetak | Route group terpisah untuk sesi dan sertifikat, tetap dilindungi pemeriksaan peserta/kepemilikan |
| Halaman admin | `app/admin/layout.tsx`, `app/admin/page.tsx`, lima subfolder menu admin |
| UI admin | `components/admin/` untuk dashboard, tabel, form, detail hasil, monitoring |
| API admin | `app/api/admin/` untuk dashboard, soal, paket, penugasan, hasil, ekspor, dan pengawasan |
| API peserta | `app/api/exams/`, `app/api/attempts/` untuk daftar paket, mulai/pulih attempt, jawaban, submit, heartbeat/event, hasil milik sendiri |
| Integrasi ujian | `components/exam-provider.tsx`, `components/exam-session/`, `lib/exam-engine.ts`, komponen hasil/sertifikat |

Nama file akhir dapat disesuaikan saat implementasi; batas modul dan pemeriksaan akses tetap mengikuti rencana ini.

## 8. Tahapan pengerjaan

1. **Fondasi data dan role:** tipe domain, seed JSON, migrasi peserta ke seed, sesi yang tervalidasi, guard server, login berdasarkan role, pendaftaran peserta, dan logout.
2. **Shell dan sidebar:** navigasi role, layout bersama, toggle desktop/mobile, aksesibilitas, dan integrasi halaman peserta yang sudah ada.
3. **Bank soal:** CRUD, validasi, mode penilaian, versi, status, dan pencarian/filter.
4. **Paket dan penugasan peserta:** konfigurasi, publikasi, validasi kuota soal, jadwal, penugasan, dan pembatasan revisi.
5. **Pelaksanaan dan hasil bersama:** start/resume, penyimpanan jawaban, penilaian server, timeout, hasil/sertifikat pemilik, rekap admin, dan ekspor.
6. **Pengawasan:** heartbeat, event browser, sesi aktif, timeline, catatan pengawas, polling dan penanganan koneksi terputus.
7. **Dashboard dan verifikasi terpadu:** agregasi data nyata, empty/loading/error state, tampilan responsif, dan pengujian alur lengkap.

Setiap tahap menghasilkan fungsi yang dapat diperiksa. Halaman UI yang masih memakai data contoh harus ditandai sebagai demo dan tidak dianggap memenuhi integrasi lintas pengguna.

## 9. Verifikasi dan kriteria penerimaan

- Login admin membuka dashboard admin dengan lima menu; login peserta membuka daftar ujian dengan menu peserta.
- URL maupun API admin menolak peserta. Pengguna tanpa sesi tidak lagi mendapatkan identitas peserta pertama.
- Pendaftaran publik tidak dapat menyuntikkan role admin, dan logout benar-benar mengakhiri sesi.
- Tombol navbar membuka/menutup sidebar pada kedua role, area konten menyesuaikan, dan drawer mobile dapat dipakai melalui keyboard tanpa fokus bocor.
- URL peserta yang sudah ada tetap berfungsi; sesi ujian, hasil, dan sertifikat hanya dapat diakses peserta yang berhak.
- Admin dapat membuat soal, mengatur paket, menetapkan peserta, dan memublikasikan paket; peserta melihat paket sesuai penugasan/jadwal.
- Validasi menolak paket dengan soal tidak cukup, passing grade di luar batas, atau jadwal tidak valid.
- Penilaian pilihan tunggal dan berbobot sesuai fixture yang dihitung manual, termasuk jawaban kosong dan skor parsial.
- Uji submit ganda, submit bersamaan dengan timeout, refresh, reconnect, dan deadline lewat saat browser tertutup. Satu attempt menghasilkan satu hasil final.
- Admin di browser berbeda dapat melihat progres/event peserta dan hasil akhir yang sama; monitoring tidak bergantung pada context browser peserta.
- Perubahan soal/paket tidak mengubah nilai historis, dan kunci/bobot tidak muncul di payload peserta.
- Rekap dan CSV cocok dengan filter serta hasil detail; data kosong tidak menampilkan nilai contoh sebagai hasil nyata.
- Uji unit untuk validasi/skor; uji integrasi untuk role, kepemilikan, dan transaksi finalisasi; uji end-to-end alur admin–peserta. Tambahkan test runner/script saat implementasi karena proyek belum memilikinya.
- Jalankan pemeriksaan TypeScript dan `npm run build`, lalu smoke test tampilan desktop/mobile. Jika build terhambat layanan eksternal, catat keterbatasannya secara spesifik.

## 10. Batas cakupan awal dan ketergantungan

- Cakupan awal: lima menu admin, dua role, sidebar bersama, pengelolaan soal/paket/penugasan, ujian dan penilaian tersimpan, rekap CSV, serta monitoring event/heartbeat.
- Import massal soal/peserta, laporan PDF khusus, ujian esai, ujian ulang, integrasi SSO, dan proctoring kamera dapat dikembangkan berikutnya.
- Demo lintas browser pada server lokal membaca file yang sama. Pada Vercel, konsistensi lintas instance serta penyimpanan permanen memerlukan storage bersama pada pengembangan produksi.
- Fullscreen dan event browser memiliki keterbatasan dukungan serta tidak mencegah penggunaan perangkat lain; indikator pengawasan tetap memerlukan peninjauan admin.

## 11. Hasil implementasi dan verifikasi

- [x] Dua role, login berdasarkan role, guard halaman/API, logout, dan pendaftaran yang selalu menetapkan role peserta.
- [x] Lima menu admin, sidebar kedua role, toggle desktop, dan drawer mobile.
- [x] Form bank soal, preview, status, versi, pilihan tunggal, dan bobot opsi.
- [x] Paket, jadwal WIB, pemilihan soal unik, publikasi, penguncian konfigurasi setelah sesi, dan penugasan peserta.
- [x] Sesi start/resume, jawaban tersimpan, deadline server, finalisasi idempotent, dan hasil tanpa fallback contoh.
- [x] Rekap/filter hasil, pemeriksaan jawaban, capaian kategori, dan ekspor CSV.
- [x] Monitoring progres, heartbeat, event tab/fullscreen, polling, timeline, dan catatan pengawas.
- [x] Seed JSON disertakan dalam output tracing Next.js untuk Vercel.
- [x] TypeScript, 40 pengujian domain, dan 90 pemeriksaan HTTP lulus. Build produksi berhasil. Evaluasi aturan juga diuji dengan 10.000 kandidat (bukan pengujian sesi bersamaan).
- [ ] Pemeriksaan visual interaktif dan keyboard pada browser desktop/mobile.
- [ ] Deployment aktual ke Vercel; belum diminta untuk menerbitkan aplikasi.

Bagian struktur file yang menyebut ORM, API terpisah, dan route group merupakan rancangan awal. Implementasi demo memusatkan API data pada `app/api/demo/[...path]/route.ts` dan akses JSON pada `lib/json-store.ts` serta `lib/repository.ts`.
