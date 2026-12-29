"""Migrate data from SQLite to Vercel Postgres

Run this script AFTER creating Vercel Postgres database and setting POSTGRES_URL environment variable.

Usage:
    # Set environment variable first
    $env:POSTGRES_URL = "postgres://user:pass@host/db"
    
    # Run migration
    python migrate_to_postgres.py
"""
import os
import sys
import json
import sqlite3
import psycopg2
from pathlib import Path

# Check if POSTGRES_URL is set
POSTGRES_URL = os.environ.get('POSTGRES_URL')
if not POSTGRES_URL:
    print("ERROR: POSTGRES_URL environment variable not set")
    print("\nGet your POSTGRES_URL from Vercel dashboard:")
    print("1. Open https://vercel.com/dashboard")
    print("2. Go to Storage > Your Postgres Database")
    print("3. Click '.env.local' tab")
    print("4. Copy POSTGRES_URL value")
    print("\nThen run:")
    print('  $env:POSTGRES_URL = "your-postgres-url-here"')
    print('  python migrate_to_postgres.py')
    sys.exit(1)

# Paths
ROOT = Path(__file__).resolve().parent
SQLITE_DB = ROOT / 'warehouse.db'

if not SQLITE_DB.exists():
    print(f"ERROR: SQLite database not found: {SQLITE_DB}")
    sys.exit(1)

print("=" * 60)
print("SQLite to PostgreSQL Migration")
print("=" * 60)
print(f"\nSource: {SQLITE_DB}")
print(f"Target: {POSTGRES_URL[:50]}...")

# Connect to both databases
print("\n[1/4] Connecting to databases...")
sqlite_conn = sqlite3.connect(str(SQLITE_DB))
sqlite_conn.row_factory = sqlite3.Row
postgres_conn = psycopg2.connect(POSTGRES_URL)

try:
    # Create tables in PostgreSQL
    print("[2/4] Creating PostgreSQL tables...")
    with postgres_conn.cursor() as cursor:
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
    print("   ✓ Tables created")
    
    # Migrate records
    print("[3/4] Migrating records...")
    sqlite_cursor = sqlite_conn.execute('SELECT kind, id, payload FROM records')
    records = sqlite_cursor.fetchall()
    
    with postgres_conn.cursor() as cursor:
        for row in records:
            cursor.execute(
                'INSERT INTO records (kind, id, payload) VALUES (%s, %s, %s) ON CONFLICT (kind, id) DO UPDATE SET payload = EXCLUDED.payload',
                (row['kind'], row['id'], row['payload'])
            )
        postgres_conn.commit()
    
    print(f"   ✓ Migrated {len(records)} records")
    
    # Migrate imports
    print("[4/4] Migrating import history...")
    sqlite_cursor = sqlite_conn.execute('SELECT kind, name, digest, stamp, status, inserted, updated, skipped, message FROM imports ORDER BY id')
    imports = sqlite_cursor.fetchall()
    
    with postgres_conn.cursor() as cursor:
        for row in imports:
            cursor.execute(
                'INSERT INTO imports (kind, name, digest, stamp, status, inserted, updated, skipped, message) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)',
                (row['kind'], row['name'], row['digest'], row['stamp'], row['status'], row['inserted'], row['updated'], row['skipped'], row['message'])
            )
        postgres_conn.commit()
    
    print(f"   ✓ Migrated {len(imports)} import entries")
    
    # Verify
    print("\n" + "=" * 60)
    print("Verification")
    print("=" * 60)
    
    with postgres_conn.cursor() as cursor:
        cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind")
        for row in cursor.fetchall():
            print(f"  {row[0]}: {row[1]} records")
        
        cursor.execute("SELECT COUNT(*) FROM imports")
        import_count = cursor.fetchone()[0]
        print(f"  imports: {import_count} entries")
    
    print("\n✅ Migration completed successfully!")
    print("\nNext steps:")
    print("1. Push to GitHub (triggers Vercel deployment)")
    print("2. Wait for deployment")
    print("3. Test https://inventory-monitoring.vercel.app")
    
except Exception as e:
    print(f"\n❌ Migration failed: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)
finally:
    sqlite_conn.close()
    postgres_conn.close()
