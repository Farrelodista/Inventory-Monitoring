"""Remove GRGI data from SQLite database"""
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / 'warehouse.db'

conn = sqlite3.connect(DB_PATH)
cursor = conn.cursor()

print("Sebelum penghapusan:")
cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind")
for row in cursor.fetchall():
    print(f"  {row[0]}: {row[1]:,} records")

print("\nMenghapus GRGI data...")
cursor.execute("DELETE FROM records WHERE kind = 'grgi'")
conn.commit()

print("\nSetelah penghapusan:")
cursor.execute("SELECT kind, COUNT(*) FROM records GROUP BY kind")
for row in cursor.fetchall():
    print(f"  {row[0]}: {row[1]:,} records")

cursor.execute("SELECT COUNT(*) FROM records")
total = cursor.fetchone()[0]
print(f"\nTotal records: {total:,}")

conn.close()
print("\n✅ GRGI data berhasil dihapus dari warehouse.db")
