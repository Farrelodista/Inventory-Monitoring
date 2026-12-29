# Setup Vercel Postgres

Kode sudah siap untuk PostgreSQL. Ikuti langkah ini untuk mengaktifkan database di Vercel:

## 1. Buat Vercel Postgres Database

1. Buka dashboard Vercel: https://vercel.com/dashboard
2. Pilih project `inventory-monitoring`
3. Klik tab **Storage**
4. Klik **Create Database**
5. Pilih **Postgres**
6. Pilih region terdekat (Singapore recommended)
7. Klik **Create**

## 2. Connect ke Project

1. Setelah database dibuat, klik **Connect Project**
2. Pilih project `inventory-monitoring`
3. Klik **Connect**
4. Environment variable `POSTGRES_URL` akan otomatis ditambahkan

## 3. Import Data dari SQLite

Setelah PostgreSQL aktif, jalankan script migrasi:

```bash
python migrate_to_postgres.py
```

Script ini akan:
- Membaca semua data dari `warehouse.db` (SQLite lokal)
- Upload ke Vercel Postgres
- Verifikasi jumlah records

## 4. Redeploy

Vercel akan auto-redeploy setelah PostgreSQL connected. Atau trigger manual:

```bash
git commit --allow-empty -m "Trigger redeploy with Postgres"
git push
```

## 5. Verifikasi

1. Buka https://inventory-monitoring.vercel.app
2. Dashboard akan load dengan data dari PostgreSQL
3. Upload file akan persisten (tidak hilang setelah deployment)

## Catatan

- **Localhost**: Tetap gunakan SQLite (`warehouse.db`)
- **Vercel**: Auto-detect `POSTGRES_URL` environment variable dan gunakan PostgreSQL
- **Data migration**: Hanya perlu dilakukan sekali (saat pertama setup)
- **Free tier**: Vercel Postgres free tier: 256 MB storage, 60 jam compute/bulan
