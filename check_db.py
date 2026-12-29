"""Check SQLite database schema and data"""
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / 'warehouse.db'

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

print("=" * 60)
print("SQLite Database Schema")
print("=" * 60)
cursor.execute("SELECT sql FROM sqlite_master WHERE type='table'")
for row in cursor.fetchall():
    print(row[0])
    print()

print("=" * 60)
print("Data Summary")
print("=" * 60)
cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind")
for row in cursor.fetchall():
    print(f"{row[0]}: {row[1]:,} records")

cursor.execute("SELECT COUNT(*) FROM imports")
print(f"imports: {cursor.fetchone()[0]:,} entries")

cursor.execute("SELECT COUNT(*) FROM records")
print(f"\nTotal records: {cursor.fetchone()[0]:,}")

conn.close()
