"""Fast migration using bulk insert"""
import sqlite3
import psycopg2
import psycopg2.extras
from pathlib import Path

POSTGRES_URL = "postgresql://postgres.yzufcxfruippizdmmnod:wEMU4W4MEvOZlPih@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres"
SQLITE_DB = Path(__file__).parent / 'warehouse.db'

print("🚀 Fast migration starting...")

# Connect
sqlite_conn = sqlite3.connect(str(SQLITE_DB))
sqlite_conn.row_factory = sqlite3.Row
postgres_conn = psycopg2.connect(POSTGRES_URL)

try:
    # Get all records from SQLite
    print("[1/3] Reading from SQLite...")
    cursor = sqlite_conn.execute('SELECT kind, id, payload FROM records')
    records = [(row['kind'], row['id'], row['payload']) for row in cursor.fetchall()]
    print(f"   Found {len(records):,} records")
    
    # Bulk insert with execute_values (much faster)
    print("[2/3] Bulk insert to Supabase...")
    with postgres_conn.cursor() as pg_cursor:
        # Clear existing data
        pg_cursor.execute("DELETE FROM records WHERE kind = 'grgi'")
        print("   GRGI cleared from Supabase")
        
        # Bulk insert
        psycopg2.extras.execute_values(
            pg_cursor,
            "INSERT INTO records (kind, id, payload) VALUES %s ON CONFLICT (kind, id) DO UPDATE SET payload = EXCLUDED.payload",
            records,
            page_size=500
        )
        postgres_conn.commit()
    print(f"   ✓ Inserted {len(records):,} records")
    
    # Migrate imports
    print("[3/3] Migrating import history...")
    cursor = sqlite_conn.execute('SELECT kind, name, digest, stamp, status, inserted, updated, skipped, message FROM imports ORDER BY id')
    imports = cursor.fetchall()
    
    with postgres_conn.cursor() as pg_cursor:
        pg_cursor.execute("DELETE FROM imports")
        for row in imports:
            pg_cursor.execute(
                'INSERT INTO imports (kind, name, digest, stamp, status, inserted, updated, skipped, message) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)',
                (row['kind'], row['name'], row['digest'], row['stamp'], row['status'], row['inserted'], row['updated'], row['skipped'], row['message'])
            )
        postgres_conn.commit()
    print(f"   ✓ Inserted {len(imports):,} import entries")
    
    # Verify
    with postgres_conn.cursor() as pg_cursor:
        pg_cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind ORDER BY kind")
        print("\n📊 Final data in Supabase:")
        for row in pg_cursor.fetchall():
            print(f"   {row[0]}: {row[1]:,} records")
        
        pg_cursor.execute("SELECT COUNT(*) FROM imports")
        print(f"   imports: {pg_cursor.fetchone()[0]:,} entries")
    
    print("\n✅ Migration completed!")
    
except Exception as e:
    print(f"\n❌ Error: {e}")
    import traceback
    traceback.print_exc()
finally:
    sqlite_conn.close()
    postgres_conn.close()
