# SI-SPJ BOSP — Sistem Otomatisasi SPJ Dana BOSP Lintas Tahun Anggaran

**SI-SPJ BOSP** adalah aplikasi web *zero-build* (100% berjalan di sisi klien/browser tanpa server backend maupun Node.js) yang dirancang khusus untuk membantu Bendahara Sekolah mengotomatisasi pembuatan 10 dokumen Surat Pertanggungjawaban (SPJ) langsung dari file ekspor **BKU ARKAS** (`.xlsx`, `.xls`, `.csv`).

## Fitur Utama
1. **Lintas Tahun Anggaran (Multi-Year):** Mendeteksi Tahun Anggaran otomatis dari tanggal transaksi BKU serta memisahkan database tiap tahun anggaran (`2026`, `2027`, `2028`, dst.).
2. **Privasi Data 100% Lokal:** Seluruh data BKU, NIP, NPWP, dan foto tersimpan di `localStorage` browser perangkat Anda. Dilengkapi fitur **Backup & Restore `.json`** per tahun anggaran.
3. **Rule Engine Klasifikasi & Kepatuhan BOSP:** Otomatis mendeteksi jenis belanja dari Kode Rekening & Uraian untuk menentukan dokumen SPJ wajib dan memberikan peringatan kepatuhan (batas meterai Rp10.000, transaksi SIPLah, dan batas honorarium).
4. **10 Dokumen SPJ Otomatis Siap Cetak (F4 / A4) & Ekspor Word (`.doc`):**
   - Kwitansi Pembayaran (dengan kotak Meterai Rp10.000 otomatis)
   - Lembar A2 (Tanda Bukti Pengeluaran)
   - Nota Pesanan Barang/Jasa
   - Berita Acara Serah Terima (BAST) dengan narasi tanggal/hari otomatis
   - Invoice / Faktur Penyedia
   - Tanda Terima Honorarium (potongan PPh 21 otomatis)
   - Tanda Terima SPPD (Perjalanan Dinas)
   - Dokumentasi Kegiatan (Lampiran 2–4 foto terkompresi otomatis)
   - Tanda Terima Upah Jasa / Tukang
   - Lembar Perhitungan, Bukti Pungut/Setor & Rekapitulasi Pajak

## Cara Upload ke GitHub & Mengaktifkan GitHub Pages
1. Buat repositori baru di [GitHub](https://github.com) dengan nama misalnya `si-spj-bosp` (pilih **Public**).
2. Unggah seluruh struktur file berikut ke repositori tersebut:
   ```text
   si-spj-bosp/
   ├── index.html
   ├── .nojekyll
   ├── README.md
   ├── css/
   │   └── print.css
   └── js/
       ├── app.js
       ├── tax-terbilang.js
       └── templates.js
