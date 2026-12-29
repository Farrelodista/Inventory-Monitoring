"""Check Supabase database status"""
import os
import psycopg2

POSTGRES_URL = "postgresql://postgres.yzufcxfruippizdmmnod:wEMU4W4MEvOZlPih@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"

try:
    conn = psycopg2.connect(POSTGRES_URL)
    cursor = conn.cursor()
    
    print("📊 Data di Supabase:")
    cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind ORDER BY kind")
    for row in cursor.fetchall():
        print(f"   {row[0]}: {row[1]:,} records")
    
    cursor.execute("SELECT COUNT(*) FROM imports")
    import_count = cursor.fetchone()[0]
    print(f"   imports: {import_count:,} entries")
    
    cursor.execute("SELECT COUNT(*) FROM records")
    total = cursor.fetchone()[0]
    print(f"\n   TOTAL: {total:,} records")
    
    conn.close()
    print("\n✅ Koneksi Supabase berhasil")
except Exception as e:
    print(f"❌ Error: {e}")
