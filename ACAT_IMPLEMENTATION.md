# A-CAT Intelligence

Implementasi tetap menggunakan JSON untuk demo. Akun Saeful Assegaf, kata sandi sebelumnya, hasil yang tersimpan, dan aturan kelayakan angka kredit + undangan dipertahankan. File runtime versi lama dimigrasikan otomatis.

## Struktur menu

1. **Dashboard**: total peserta, total asesmen/pelaksanaan, total ujian selesai, total bank soal; status kepesertaan yang saling eksklusif; jadwal mendatang beserta tanggal/waktu WIB dan jumlah peserta; rata-rata nilai dan kelulusan; aktivitas administrasi terbaru. Statistik kelulusan dihitung per hasil asesmen karena satu peserta dapat mengikuti beberapa asesmen.
2. **Bank Soal**: kode, pertanyaan, kategori/subkategori, jenis soal, kesulitan, status, tanggal dibuat; pencarian/filter, detail, edit, hapus/arsip, preview; klasifikasi jenis asesmen/materi; form kunci/bobot, pembahasan, gambar atau URL media, serta parameter a/b/c.
3. **Manajemen Paket Ujian**: paket soal terpisah dari pelaksanaan. Konfigurasi nama/kode, jenis asesmen, jenjang, deskripsi, durasi, instruksi, ketentuan, komposisi, dan distribusi kategori/kesulitan. Rakit otomatis menolak kuota yang melebihi soal tersedia.
4. **Manajemen Ujian**: daftar pelaksanaan dan wizard enam tahap: informasi → paket → jadwal/durasi → peserta otomatis → akses/token → review/publikasi. Mendukung perubahan jadwal sebelum ada sesi, penutupan, dan pembatalan. Konfigurasi inti dikunci setelah ada attempt agar sejarah tidak berubah.
5. **Analisis Hasil**: hasil dan detail per peserta; nilai, nomor peserta, theta/SE bila memakai IRT, kelulusan, durasi, distribusi kesulitan dan riwayat respons; statistik agregat, distribusi nilai, perbandingan periode, statistik penyelesaian; frekuensi penggunaan item, benar/nol/parsial, kesulitan empiris, daya pembeda, dan parameter IRT terkonfigurasi; review, finalisasi, publikasi, penetapan kelulusan dengan alasan, dan antrean SI-JFI. URL `/admin/hasil-ujian` diarahkan ke `/admin/analisis-hasil`.
6. **Monitoring dan Pengawasan**: pilih sesi Akan Berlangsung/Sedang Berlangsung dari Manajemen Ujian → Mulai Monitoring → dashboard khusus sesi → detail peserta → peringatan/catatan/penghentian. Tersedia notifikasi indikasi baru di layar, log, dan ekspor rekap CSV. Riwayat sesi selesai dapat dibuka kembali. Peringatan dikirim ke tampilan peserta melalui heartbeat.

Card Ruang Administrator di sidebar dihapus. Identitas produk, judul halaman, navbar, login, dan sertifikat menggunakan **A-CAT Intelligence**.

## Bank soal dan Excel

Modal soal memakai dropdown jenis asesmen, materi/kategori, serta subkategori yang mengikuti katalog klasifikasi. Parameter soal ditampilkan sebagai dropdown Daya Pembeda (Rendah/Sedang/Tinggi), Tingkat Kesulitan (Mudah/Sedang/Sulit), dan Model Penilaian (Dikotomis/Berbobot). Preset demo menerjemahkan daya pembeda ke a=0,6/1,2/1,8 dan kesulitan ke b=-1/0/1; c yang sudah ada dipertahankan (default 0,2). Angka terkalibrasi pada soal lama tidak diubah hanya karena modal dibuka. Model berbobot tidak memakai parameter 3PL.

Filter Analisis Hasil menggunakan dua field: teks bebas nama/kode ujian/asesmen dan dropdown kelulusan. Publikasi memerlukan pencarian yang mengidentifikasi satu ujian; tidak ada filter peserta, instansi, atau tanggal.

- Status: Draft, Menunggu Validasi, Disetujui, Ditolak, Aktif, Tidak Aktif; arsip digunakan untuk penghapusan tanpa menghilangkan snapshot historis.
- Hanya soal aktif dengan struktur jawaban valid yang dapat dipakai pada pelaksanaan baru. Soal pending/disetujui tetapi belum aktif tidak dapat dipublikasikan sebagai bank pelaksanaan.
- Template Excel: tombol **Unduh Template Excel (.xlsx)** pada tab Tambah & Impor Excel. Impor membaca sheet pertama, shared strings / inline strings / nilai numerik. Formula, macro, format `.xls` lama, dan workbook kompleks bukan cakupan impor demo.
- Maksimal 1.000 soal / 1,5 MB. Pratinjau memvalidasi seluruh baris; penerapan bersifat atomik. Kode duplikat atau nilai tidak valid membatalkan seluruh impor.
- `correctKey` berisi A–E. Soal berbobot menggunakan `scores` seperti `5;4;3;2;1`. Parameter a,b,c hanya berlaku pada pilihan tunggal.
- Gambar dapat diunggah sebagai data image (maks. 1 MB) agar kompatibel dengan demo JSON; URL HTTPS juga dapat dipakai. Peserta dapat melihat gambar, audio/video, atau membuka PDF sesuai URL media.

## Adaptive testing yang diimplementasikan

Model yang tersedia adalah **IRT 3PL dikotomis**, dengan D=1. Pengguna dapat menonaktifkan adaptive dan memakai ujian tetap. Soal berbobot seperti TKP tetap memakai penilaian biasa dan ditolak jika dimasukkan ke bank 3PL. Nilai parameter seed adalah contoh demo, bukan hasil kalibrasi psikometrik.

- Probability: `P = c + (1-c) / (1 + exp(-a*(theta-b)))`.
- Estimasi kemampuan: EAP dengan prior normal standar dan quadrature -4 sampai 4.
- Pemilihan item: Maximum Fisher Information atau kesulitan b terdekat dengan estimasi theta.
- Konfigurasi: theta awal, minimum/maksimum soal, stopping berdasarkan panjang atau target standard error setelah minimum soal tercapai.
- Soal berikutnya dipilih server setelah respons disimpan. Tidak ada pengulangan item; respons adaptif yang sudah dikirim dikunci. Refresh memulihkan soal terakhir dan waktu yang sama.
- Batas waktu tetap berlaku. Pengawas dapat menghentikan sesi dengan alasan meskipun minimum soal belum tercapai.
- Nilai akhir tetap merupakan skor jawaban; theta dilaporkan terpisah. Passing grade adaptif memakai persentase ambang paket terhadap maksimum skor soal yang diterima, supaya ambang tidak bergantung pada jumlah item tetap.
- Contoh **[DEMO] Asesmen Adaptive 3PL** tersedia untuk peserta yang memenuhi aturan. Hasil contoh berparameter theta/SE juga tersedia pada Analisis Hasil.

Rujukan metode: [catR reference manual](https://cran.r-universe.dev/catR/doc/manual.html), [catR nextItem](https://search.r-project.org/CRAN/refmans/catR/html/nextItem.html). Implementasi demo memerlukan kalibrasi item dan validasi psikometrik sebelum dipakai untuk keputusan asesmen resmi.

## Publikasi dan SI-JFI

Review dan finalisasi dicatat terpisah. Finalisasi ditolak saat masih ada peserta aktif. Publikasi mensyaratkan seluruh hasil sudah final. Perubahan kelulusan memerlukan hasil ditarik dari publikasi dan catatan alasan. Seluruh tindakan dicatat pada audit.

SI-JFI disediakan sebagai antrean payload JSON, ekspor payload, status queued/sent/failed, dan adapter pengiriman HTTP. Pengiriman nyata membutuhkan `SIJFI_RESULTS_URL` (HTTPS) dan `SIJFI_API_TOKEN` pada server. Adapter mengirim POST JSON dengan Bearer token dan Idempotency-Key. Kontrak field/endpoint SI-JFI sebenarnya belum diberikan, sehingga payload adapter perlu disesuaikan dengan kontrak layanan tersebut. Tanpa konfigurasi, sistem menyatakan belum terhubung dan tidak menandai antrean sebagai terkirim. Tidak ada pengiriman nyata dilakukan selama pengujian.

## Penyimpanan, monitoring, dan verifikasi

`Store.blueprints` menyimpan paket, sedangkan `Store.packages` mempertahankan pelaksanaan ujian demi kompatibilitas URL/data lama. Attempt menyimpan snapshot soal/pengaturan dan respons. Migrasi tidak mereset akun, kredensial, atau hasil lama.

Monitoring menggunakan polling 10 detik dan heartbeat peserta 15 detik; koneksi ditandai terputus setelah 45 detik. Ini pembaruan berkala, bukan streaming video atau koneksi WebSocket. Sesi simulasi berulang tetap diberi label demo dan terpisah dari attempt peserta nyata.

JSON lokal disimpan di `data/runtime/store.json`. Di Vercel, `/tmp` tetap sementara dan tidak tersinkron antar-instance; batasan ini tidak berubah. Demo tidak mengklaim kapasitas ribuan sesi bersamaan.

Pemeriksaan: `npm run typecheck`, `npm test`, `npm run build`, dan `node scripts/smoke.cjs` pada server pengujian terisolasi. Template XLSX juga diverifikasi menggunakan parser ZIP/XML independen. Belum ada pengujian visual interaktif desktop/mobile atau koneksi nyata SI-JFI dalam lingkungan ini.

Hasil pemeriksaan implementasi ini: 46 tes domain dan 117 pemeriksaan HTTP lulus, TypeScript serta build produksi berhasil.

## User Management dan hak akses role

Menu `/admin/user-management` memiliki tab Hak Akses Role dan Audit Trail. Pengaturan menggunakan checkbox menu untuk masing-masing role; identitas akun tetap terpisah dari pengelolaan hak akses. Administrator mendapat seluruh tujuh menu admin, peserta mendapat Daftar Ujian dan Hasil Ujian Saya. Role SSO tambahan dapat didaftarkan dengan akses awal kosong. Integrasi autentikasi SSO yang sesungguhnya belum diimplementasikan.

`Store.roleAccess` menyimpan kode role, lingkup, daftar menu, versi, waktu pembaruan, dan pelaku. Migrasi revisi 6 menambahkan konfigurasi bawaan tanpa mereset data lama atau konfigurasi akses yang sudah ada. Penyimpanan memakai JSON dengan batasan demo Vercel yang sama. Penyimpanan versi lama ditolak dengan HTTP 409 untuk menghindari penimpaan perubahan dari admin lain. Admin tidak dapat mencabut akses User Management dari role admin.

Sidebar, tujuan setelah login, halaman admin/peserta, template Excel, dan endpoint mutasi memeriksa izin menu. Endpoint data admin menerima `?menu=...` dan membatasi respons sesuai kebutuhan menu, termasuk menghilangkan kunci soal dan pool adaptif dari data pengawasan. Role tanpa konfigurasi tidak memperoleh akses. Pemetaan menu dan dependensi baca berada pada `lib/menu-access.ts` dan `lib/access-data.ts`.

Audit Trail hanya dapat dibaca oleh role berizin User Management. Tersedia filter pelaku/aktivitas, paginasi, dan detail perubahan role dengan akses sebelum/sesudah. Riwayat administrasi yang sudah ada tetap ditampilkan. Tidak ada fitur membuat akun, mengubah kata sandi, atau memasangkan role ke akun dalam modul ini.
