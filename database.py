"""Database abstraction layer supporting SQLite (localhost) and PostgreSQL (Vercel)"""
import os
import sqlite3
from pathlib import Path
from contextlib import contextmanager
from urllib.parse import urlparse, parse_qs

# Detect environment and clean connection string
DATABASE_URL = os.environ.get('POSTGRES_URL')
IS_POSTGRES = DATABASE_URL is not None

if IS_POSTGRES:
    # Clean connection string - remove unsupported parameters for psycopg2
    parsed = urlparse(DATABASE_URL)
    
    # Remove query parameters that psycopg2 doesn't support
    clean_url = f"{parsed.scheme}://{parsed.netloc}{parsed.path}"
    
    # Only keep sslmode if present
    if parsed.query:
        query_params = parse_qs(parsed.query)
        if 'sslmode' in query_params:
            clean_url += f"?sslmode={query_params['sslmode'][0]}"
    
    DATABASE_URL = clean_url
    
    try:
        import psycopg2
        from psycopg2.extras import RealDictCursor
    except ImportError as e:
        print(f"⚠️ psycopg2 not available: {e}")
        IS_POSTGRES = False

if not IS_POSTGRES:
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
