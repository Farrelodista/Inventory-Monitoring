import sqlite3
conn = sqlite3.connect('warehouse.db')
cur = conn.cursor()

cur.execute("SELECT COUNT(*) FROM records WHERE kind='stock'")
print('Stock records in DB:', cur.fetchone()[0])

cur.execute("SELECT stamp, status, inserted, updated, message FROM imports ORDER BY id DESC LIMIT 5")
rows = cur.fetchall()
print('\nImport history (last 5):')
for r in rows:
    print(' ', r)

conn.close()
