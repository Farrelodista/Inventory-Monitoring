"""Database abstraction layer supporting SQLite (localhost) and PostgreSQL (Vercel)"""
import os
import sqlite3
from pathlib import Path
from contextlib import contextmanager

# Detect environment
DATABASE_URL = os.environ.get('POSTGRES_URL')
IS_POSTGRES = DATABASE_URL is not None

if IS_POSTGRES:
    import psycopg2
    from psycopg2.extras import RealDictCursor
else:
    # SQLite for localhost
    ROOT = Path(__file__).resolve().parent
    DB_PATH = ROOT / 'warehouse.db'

@contextmanager
def get_db_connection():
    """Get database connection with auto-commit context manager"""
    if IS_POSTGRES:
        conn = psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        conn = sqlite3.connect(str(DB_PATH), timeout=30)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

def init_database():
    """Initialize database tables"""
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        if IS_POSTGRES:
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
        else:
            cursor.executescript('''
                CREATE TABLE IF NOT EXISTS records(
                    kind TEXT, 
                    id TEXT, 
                    payload TEXT, 
                    PRIMARY KEY(kind,id)
                );
                CREATE TABLE IF NOT EXISTS imports(
                    id INTEGER PRIMARY KEY AUTOINCREMENT, 
                    kind TEXT, 
                    name TEXT, 
                    digest TEXT, 
                    stamp TEXT, 
                    status TEXT, 
                    inserted INTEGER, 
                    updated INTEGER, 
                    skipped INTEGER, 
                    message TEXT
                );
            ''')

def execute_query(query, params=None, fetch=None):
    """Execute query with parameters
    
    Args:
        query: SQL query string
        params: Query parameters (tuple or dict)
        fetch: 'one', 'all', or None
    
    Returns:
        Query result or None
    """
    with get_db_connection() as conn:
        cursor = conn.cursor()
        
        if params:
            cursor.execute(query, params)
        else:
            cursor.execute(query)
        
        if fetch == 'one':
            return cursor.fetchone()
        elif fetch == 'all':
            return cursor.fetchall()
        
        return None

def dict_from_row(row):
    """Convert database row to dict"""
    if row is None:
        return None
    return dict(row)
