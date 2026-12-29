# Warehouse Monitoring System v2 — SAP GR/GI & Stock

Dashboard lokal untuk Visual Studio Code (Windows / macOS / Linux). Frontend HTML/CSS/JavaScript murni, backend Python HTTP, SQLite, pembacaan Excel menggunakan openpyxl. Tidak memerlukan Node.js, Flask, akun cloud, atau API eksternal. Tidak terhubung langsung ke SAP.

## Jalankan di Windows / VS Code
1. Ekstrak seluruh ZIP (jangan menjalankan dari dalam ZIP).
2. Instal Python 3.10+ dari python.org jika belum tersedia. Saat instalasi, aktifkan Add Python to PATH. Buka folder `warehouse_monitoring_v2` di VS Code (File > Open Folder).
3. Terminal > New Terminal. Jalankan:

```powershell
py -m pip install -r requirements.txt
py app.py
```

Jika `py` tidak tersedia, gunakan `python` untuk kedua perintah. Alternatif: klik dua kali `start_windows.bat`. Instalasi openpyxl pertama kali memerlukan internet atau paket yang disediakan IT.
4. Setelah terminal menampilkan `Dashboard: http://localhost:8080`, buka alamat tersebut di Edge/Chrome. Jangan gunakan Live Server atau membuka index.html langsung: dashboard memerlukan backend Python.
5. Biarkan terminal berjalan. Untuk menghentikan, tekan Ctrl+C. Bila port 8080 dipakai aplikasi lain, hentikan aplikasi itu atau di PowerShell gunakan `$env:PORT='8081'; py app.py`, lalu buka http://localhost:8081.

## Data percobaan asli
File `incoming/grgi/16 okt sd 20 okt GR GI.XLSX` sudah disertakan. Saat pertama dijalankan, file otomatis diimpor dan database `warehouse.db` dibuat. Tidak perlu upload lagi. Data aktual mencakup 16, 17, 19, 20, dan 21 Oktober 2026; 15.499 baris, 8 SLOC, 13 UoM. Tanggal 21 ada dalam isi file meski tidak tercantum di nama file. Tanggal pada dashboard mengacu pada kolom B.

| Movement type | Baris | Perlakuan |
|---|---:|---|
| 101 | 644 | GR |
| 102 | 1 | Reversal GR |
| 201 | 201 | GI Cost Center |
| 261 | 14.286 | GI Order |
| 301 | 15 | Transfer antar-plant |
| 311 | 352 | Transfer antar-SLOC |

KPI default adalah jumlah baris, termasuk reversal; bukan jumlah barang fisik. Pilih Quantity (PC/L/KG/dll) untuk mendapatkan qty bersih per UoM. GR/GI quantity mengikuti tanda asli Excel; GI bersih ditampilkan sebagai minus jumlah signed quantity. Transfer dipisahkan dan arah ditentukan dari tanda qty pada baris SLOC yang tersedia. Jika tujuan transfer tidak ada, tidak direkonstruksi. Aktivitas gudang bukan ukuran produktivitas atau SLA. Net Movement adalah jumlah signed qty dari transaksi yang terfilter, bukan current stock.

## Memperbarui data
- **Tanpa upload manual:** export Excel dari SAP ke `incoming/grgi/`, `incoming/stock/` atau `incoming/po/` sesuai jenis data. Server memindai folder setiap 30 detik dan browser memeriksa perubahan setiap 15 detik. Tombol Sinkronkan memindai langsung. File perlu selesai ditulis sebelum dibaca; tutup Excel jika diperlukan. Gunakan nama file baru untuk setiap ekspor. File yang identik tidak diimpor ulang oleh folder sync.
- **Upload manual:** menu Data Management, pilih jenis data, pilih file XLSX/CSV, klik Import. Riwayat import menampilkan jumlah baru, update, duplikat dan pesan kesalahan. Import gagal tidak menimpa data yang valid.
- **Stock & MRP (ZSTOCK2 asli dari SAP):** sistem sekarang **mendukung format file ZSTOCK2 asli dari SAP** tanpa perlu konversi! Langsung export dari SAP (transaksi ZSTOCK2) dan simpan file `.xlsx` ke folder `incoming/stock/`. Format yang didukung:
  - **Format ZSTOCK2 asli**: header di baris 7, data mulai baris 9. Kolom: MTyp, Matl Group, PGr, MRPC, Material, Material Description, SLoc, BUn, Unrestr., Blocked, Res.qty., Resv.Trans, Open Order, Sisa PR, PR Qty, PO Qty, Prod Order, PDT, Clt, SL, Vendor, Kurang Or, Amount, Safety Stk, Avg Usg Qt, Strength(h, Safety Qty. Sistem otomatis mendeteksi dan membaca format ini.
  - **Format template CSV**: jika menggunakan format lama, salin data export ZSTOCK2 ke format `templates/stock.csv` atau XLSX dengan header yang sama. 
  - **Tanggal snapshot**: untuk ZSTOCK2 asli, sistem otomatis menggunakan tanggal import sebagai snapshot date. Untuk format template, isi tanggal snapshot aktual untuk semua baris.
  - Gunakan snapshot lengkap per tanggal, bukan ekspor sebagian. Masukkan stock, safety, reservation dan open order sesuai definisi resmi SAP perusahaan; jangan kurangi reservation dua kali bila available stock sudah memperhitungkannya.
- **Open PO:** salin data ME2M/ME2N ke format `templates/po.csv` atau XLSX. Gunakan snapshot lengkap; isi schedule line jika ada beberapa jadwal. Untuk PO selesai/dibatalkan gunakan status COMPLETED/CLOSED/CANCELLED/DELETED. Open Qty SAP lebih diutamakan daripada hitungan order minus receipt.
- CSV memakai koma sebagai delimiter, UTF-8, angka desimal titik atau desimal koma yang diapit kutip, tanggal YYYY-MM-DD. Simpan kode material sebagai teks agar nol awal tidak hilang. Format angka ambigu dan format SAP khusus perlu dinormalisasi terlebih dahulu. Header alias umum didukung.

## Mapping file GR/GI tanpa header
File contoh mempunyai baris pertama kosong dan 25 kolom. Mapping diduga dari pola data dan harus diverifikasi terhadap field SAP yang asli. A = Material Document, B = Posting Date, C = Material Number, E = Description, F = Movement Type, G = SLOC, H = UoM, K = signed Qty, L = Order (dugaan), W = Document Item (dugaan). Tahun dokumen sementara memakai tahun Posting Date. A + tahun + W unik untuk semua baris file percobaan. Plant, cost center dan field yang tidak jelas tidak dipaksakan. Kolom yang berisi user/host/IP internal tidak ditampilkan atau disimpan ke database. File sumber asli tetap disertakan; jangan membagikannya ke pihak lain tanpa izin.

Untuk ekspor dengan header gunakan template `templates/grgi.csv`, isi tahun dokumen asli bila tersedia. Sistem memakai satu sumber SAP; untuk multi-client / multi-system tambahkan identitas sumber ke key database. Hanya worksheet aktif pada XLSX yang dibaca. Parser menerima file maksimal 50 MB melalui upload.

## Fitur
Overview: tanggal awal/akhir, SLOC, movement type, metrik UoM, pencarian material, GR/GI trend harian/mingguan/bulanan/tahunan, klik titik grafik untuk filter, aktivitas tiap SLOC, klik gudang, detail transaksi dengan pagination 15 baris dan sorting. Export CSV seluruh hasil filter (dapat dibuka di Excel). Menu GR/GI Monitoring memiliki tab Semua, GR, GI dan Transfer. Overview juga menampilkan ringkasan stok terkini secara terpisah.

Stock & MRP (tab Stock & Urgency, Stock Alert, Open PO opsional): status kuantitas berdasarkan stock dibanding reservation + safety stock; open order tidak cukup tetap mendesak. Data yang kosong diberi status DATA BELUM LENGKAP. Belum mempertimbangkan waktu kebutuhan vs jadwal PO secara kronologis. Indikator ini tidak menggantikan MRP SAP. Stock snapshot menggunakan tanggal terbaru secara global.

Open PO: due today, due soon (7 hari), overdue, completed, on schedule, unknown. Tanggal acuan komputer; snapshot lama diberi keterangan. Detail PO per baris dan pencarian material. Data asli tidak memiliki snapshot stok atau daftar open PO; layar awal fitur tersebut sengaja kosong.

Material Search: klik material pada tabel untuk melihat histori penuh, stok per lokasi dan PO terkait. Fast & Slow Moving disembunyikan dari menu utama; fungsi movementPage tetap disimpan di app.js untuk pengembangan lanjutan. Logika sebelumnya: periode 30/90/180/365 hari, batas frekuensi default 12/4 dapat diubah. Reversal mengurangi frekuensi secara indikatif, belum dicocokkan dengan dokumen asal. Klasifikasi hanya indikatif jika rentang histori mencakup periode; kelengkapan transaksi harus dicek pengguna. Data 6 hari tidak cukup untuk klasifikasi 30+ hari. Potential dead stock membutuhkan stok positif dan periode 365 hari tanpa konsumsi tercatat.

Filter tanggal, MTy dan metric berlaku untuk GR/GI; Stock/PO memakai snapshot terbaru; filter SLOC dan material berlaku pada tampilan terkait. Material detail menampilkan histori penuh. Filter tanggal dan metrik disembunyikan pada Stock & MRP dan Material Search. Tidak ada upload otomatis dari SAP: export SAP masih perlu dijalankan oleh pengguna/IT. Folder sync hanya menghilangkan langkah upload ke website.

## Struktur project
```
warehouse_monitoring_v2/
  app.py                    # backend, parser SAP, SQLite, sinkronisasi
  requirements.txt          # dependensi Python
  start_windows.bat         # alternatif menjalankan di Windows
  static/index.html         # layout
  static/style.css          # desain responsive
  static/app.js             # grafik, filter, KPI, tabel, analisis
  incoming/grgi/            # Excel asli percobaan dan export baru
  incoming/stock/           # ZSTOCK2
  incoming/po/              # Open PO
  templates/                # header CSV untuk import
  .vscode/launch.json       # konfigurasi debug opsional (Python extension)
  warehouse.db              # dibuat saat aplikasi dijalankan
```

## Upgrade dari versi lama
Untuk menjaga database yang sudah ada, hentikan server (Ctrl+C), backup folder lama, lalu salin tiga file di folder static versi baru ke folder static lama dengan Replace. Backend app.py sama dengan yang dikirim pengguna. Jangan mengganti warehouse.db atau menghapus folder incoming. Alternatif: ekstrak ZIP baru dan jalankan dari folder baru untuk percobaan terpisah.

## Pengujian dan batasan
Import Excel asli: 15.499 transaksi berhasil; jumlah masing-masing movement sesuai tabel. Import ulang tidak menambah data. Template stock dan PO diuji dengan data sintetis terisolasi (tidak disimpan di project), termasuk leading zero dan perhitungan open qty. JavaScript lolos node --check. UI diuji di Chromium dengan respons API yang diambil dari database asli dan diinjeksi ke browser karena navigasi localhost dibatasi di lingkungan pengujian: pagination halaman 1/2, filter 101, material history, halaman stok/PO kosong, dan histori movement kurang lengkap berhasil tanpa pageerror. Koneksi HTTP di komputer pengguna masih harus diuji setelah instalasi. Belum ada pengujian live terhadap SAP maupun file asli ZSTOCK2/ME2M. Versi ini merupakan prototipe baru berdasarkan screenshot, bukan patch source code lama (source lama tidak diberikan).

Backend hanya listen pada 127.0.0.1. Untuk deployment perusahaan multiuser diperlukan autentikasi, otorisasi, HTTPS, backup, pengujian keamanan dan persetujuan IT. Jangan ubah bind ke 0.0.0.0 sebelum persyaratan itu terpenuhi. Simpan backup warehouse.db setelah menghentikan server. Jangan memasukkan data SAP ke Git publik.

## Pengujian versi 2
Backend HTTP membaca 15.499 baris dari file percobaan. UI Chromium dengan respons API aktual yang diinjeksi: 5 menu, tab GR (645 baris termasuk 1 reversal), pagination 15 baris dan halaman kedua, tab Stock Alert dan PO kosong, detail material, Data Management, serta klasifikasi stock sintetis terisolasi berhasil tanpa pageerror. Browser localhost dibatasi pada lingkungan uji; backend HTTP diuji terpisah. Data stok sintetis tidak disertakan.

## Update Log

### 14 Desember 2026 - Dukungan Format ZSTOCK2 Asli
Sistem sekarang mendukung **format ZSTOCK2 asli dari SAP** tanpa konversi manual:
- Parser otomatis mendeteksi format ZSTOCK2 (header di baris 7, data mulai baris 9)
- Mapping kolom otomatis: Material (index 5), Material Description (6), SLoc (7), BUn/UoM (8), Unrestr./Stock (9), Res.qty./Reservation (11), Open Order (13), Safety Stk (24)
- Snapshot date otomatis menggunakan tanggal import
- File percobaan `Zstock 2.xlsx` dengan 535 record berhasil diimport
- Format template CSV/XLSX dengan header standar masih didukung untuk kompatibilitas mundur

**Cara pakai**: Export ZSTOCK2 dari SAP, simpan file `.xlsx` langsung ke folder `incoming/stock/` tanpa perlu edit apapun!
