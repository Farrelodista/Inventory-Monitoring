"""Migrate data from SQLite to Supabase PostgreSQL

⚠️  PERHATIAN: Script ini akan mengirim data inventory internal ke Supabase cloud database.
    
Data yang akan dikirim:
- 15,499 GRGI records (goods receipt/issue transactions)
- 9,291 Stock records (material inventory snapshots)
- 3 Import history entries

Sebelum menjalankan:
1. Pastikan POSTGRES_URL sudah di-set (dari Vercel environment variables)
2. Verifikasi koneksi ke Supabase aman
3. Backup warehouse.db jika diperlukan

Usage:
    # Get POSTGRES_URL from Vercel dashboard:
    # https://vercel.com/farrelodista/inventory-monitoring/settings/environment-variables
    
    $env:POSTGRES_URL = "postgresql://postgres.[PROJECT]:[PASSWORD]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
    
    python migrate_to_postgres.py
"""
import os
import sys
import sqlite3
import psycopg2
from pathlib import Path

# Check if POSTGRES_URL is set
POSTGRES_URL = os.environ.get('POSTGRES_URL')
if not POSTGRES_URL:
    print("❌ ERROR: POSTGRES_URL environment variable tidak di-set")
    print("\nDapatkan POSTGRES_URL dari Vercel dashboard:")
    print("1. Buka https://vercel.com/dashboard")
    print("2. Pilih project 'inventory-monitoring'")
    print("3. Klik Settings > Environment Variables")
    print("4. Copy value POSTGRES_URL")
    print("\nSetelah itu jalankan:")
    print('  $env:POSTGRES_URL = "your-postgres-url-here"')
    print('  python migrate_to_postgres.py')
    sys.exit(1)

# Paths
ROOT = Path(__file__).resolve().parent
SQLITE_DB = ROOT / 'warehouse.db'

if not SQLITE_DB.exists():
    print(f"❌ ERROR: SQLite database tidak ditemukan: {SQLITE_DB}")
    sys.exit(1)

print("=" * 70)
print("MIGRASI DATA INVENTORY KE SUPABASE POSTGRESQL")
print("=" * 70)
print(f"\n📂 Source: {SQLITE_DB}")
print(f"🔗 Target: {POSTGRES_URL.split('@')[1].split('/')[0]}...")

# Count records first
sqlite_conn = sqlite3.connect(str(SQLITE_DB))
cursor = sqlite_conn.cursor()
cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind")
data_summary = cursor.fetchall()
cursor.execute("SELECT COUNT(*) FROM imports")
imports_count = cursor.fetchone()[0]
cursor.execute("SELECT COUNT(*) FROM records")
total_records = cursor.fetchone()[0]
sqlite_conn.close()

print("\n📊 Data yang akan dikirim ke Supabase:")
for kind, count in data_summary:
    print(f"   {kind}: {count:,} records")
print(f"   imports: {imports_count:,} entries")
print(f"   TOTAL: {total_records:,} records")

print("\n⚠️  KONFIRMASI DIPERLUKAN")
print("Data inventory internal akan dikirim ke Supabase cloud database.")
print("Pastikan ini sesuai dengan kebijakan keamanan data perusahaan Anda.")

confirmation = input("\nLanjutkan migrasi? (yes/no): ").strip().lower()
if confirmation != 'yes':
    print("\n❌ Migrasi dibatalkan oleh user.")
    sys.exit(0)

# Connect to both databases
print("\n[1/5] Menghubungkan ke database...")
sqlite_conn = sqlite3.connect(str(SQLITE_DB))
sqlite_conn.row_factory = sqlite3.Row

try:
    postgres_conn = psycopg2.connect(POSTGRES_URL)
    print("   ✓ Koneksi Supabase berhasil")
except Exception as e:
    print(f"   ❌ Gagal koneksi ke Supabase: {e}")
    sqlite_conn.close()
    sys.exit(1)

try:
    # Create tables in PostgreSQL
    print("[2/5] Membuat tabel di Supabase...")
    with postgres_conn.cursor() as cursor:
        # Drop existing tables if needed (commented out for safety)
        # cursor.execute('DROP TABLE IF EXISTS imports CASCADE')
        # cursor.execute('DROP TABLE IF EXISTS records CASCADE')
        
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS records(
                kind TEXT NOT NULL, 
                id TEXT NOT NULL, 
                payload TEXT NOT NULL,
                PRIMARY KEY(kind, id)
            )
        ''')
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS imports(
                id SERIAL PRIMARY KEY, 
                kind TEXT NOT NULL, 
                name TEXT NOT NULL, 
                digest TEXT NOT NULL, 
                stamp TEXT NOT NULL, 
                status TEXT NOT NULL, 
                inserted INTEGER NOT NULL, 
                updated INTEGER NOT NULL, 
                skipped INTEGER NOT NULL, 
                message TEXT
            )
        ''')
        postgres_conn.commit()
    print("   ✓ Tabel dibuat")
    
    # Migrate records
    print("[3/5] Migrasi records...")
    sqlite_cursor = sqlite_conn.execute('SELECT kind, id, payload FROM records')
    records = sqlite_cursor.fetchall()
    
    batch_size = 1000
    migrated = 0
    
    with postgres_conn.cursor() as cursor:
        for i in range(0, len(records), batch_size):
            batch = records[i:i+batch_size]
            for row in batch:
                cursor.execute(
                    'INSERT INTO records (kind, id, payload) VALUES (%s, %s, %s) ON CONFLICT (kind, id) DO UPDATE SET payload = EXCLUDED.payload',
                    (row['kind'], row['id'], row['payload'])
                )
            postgres_conn.commit()
            migrated += len(batch)
            print(f"   Progress: {migrated:,}/{len(records):,} records ({migrated*100//len(records)}%)")
    
    print(f"   ✓ Migrated {len(records):,} records")
    
    # Migrate imports
    print("[4/5] Migrasi import history...")
    sqlite_cursor = sqlite_conn.execute('SELECT kind, name, digest, stamp, status, inserted, updated, skipped, message FROM imports ORDER BY id')
    imports = sqlite_cursor.fetchall()
    
    with postgres_conn.cursor() as cursor:
        for row in imports:
            cursor.execute(
                'INSERT INTO imports (kind, name, digest, stamp, status, inserted, updated, skipped, message) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)',
                (row['kind'], row['name'], row['digest'], row['stamp'], row['status'], row['inserted'], row['updated'], row['skipped'], row['message'])
            )
        postgres_conn.commit()
    
    print(f"   ✓ Migrated {len(imports):,} import entries")
    
    # Verify
    print("[5/5] Verifikasi data di Supabase...")
    with postgres_conn.cursor() as cursor:
        cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind ORDER BY kind")
        print("\n📊 Data di Supabase:")
        for row in cursor.fetchall():
            print(f"   {row[0]}: {row[1]:,} records")
        
        cursor.execute("SELECT COUNT(*) FROM imports")
        import_count = cursor.fetchone()[0]
        print(f"   imports: {import_count:,} entries")
        
        cursor.execute("SELECT COUNT(*) FROM records")
        total = cursor.fetchone()[0]
        print(f"   TOTAL: {total:,} records")
    
    print("\n" + "=" * 70)
    print("✅ MIGRASI BERHASIL!")
    print("=" * 70)
    print("\nLangkah selanjutnya:")
    print("1. Vercel akan auto-redeploy dalam 1-2 menit")
    print("2. Test: https://inventory-monitoring.vercel.app")
    print("3. Upload file akan persisten (tidak hilang setelah redeploy)")
    
except Exception as e:
    print(f"\n❌ Migrasi gagal: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
finally:
    sqlite_conn.close()
    postgres_conn.close()

