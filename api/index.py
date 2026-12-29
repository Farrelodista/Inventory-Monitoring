"""Vercel serverless handler for SAP dashboard"""
import json
import sqlite3
import shutil
from pathlib import Path
from werkzeug.wrappers import Request, Response

# Get the project root directory
ROOT = Path(__file__).resolve().parent.parent
SOURCE_DB = ROOT / 'warehouse.db'

# Use /tmp for database on Vercel (writable ephemeral storage)
DB_PATH = Path('/tmp/warehouse.db')

# Copy database to /tmp on first access
if not DB_PATH.exists() and SOURCE_DB.exists():
    try:
        shutil.copy2(SOURCE_DB, DB_PATH)
        print(f"Database copied to {DB_PATH}")
    except Exception as e:
        print(f"Failed to copy database: {e}")
        DB_PATH = SOURCE_DB  # Fallback to read-only

def get_db_connection():
    """Get database connection"""
    try:
        conn = sqlite3.connect(str(DB_PATH), timeout=30)
        conn.row_factory = sqlite3.Row
        return conn
    except Exception as e:
        print(f"Database connection error: {e}")
        # Fallback to read-only mode
        conn = sqlite3.connect(f"file:{SOURCE_DB}?mode=ro", uri=True, timeout=30)
        conn.row_factory = sqlite3.Row
        return conn

def get_data():
    """Get all data for frontend"""
    try:
        with get_db_connection() as conn:
            result = {}
            
            # Get records for each kind
            for kind in ('grgi', 'stock', 'po'):
                cursor = conn.execute('SELECT payload FROM records WHERE kind=?', (kind,))
                result[kind] = [json.loads(row[0]) for row in cursor.fetchall()]
            
            # Get imports
            cursor = conn.execute(
                'SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100'
            )
            result['imports'] = [dict(row) for row in cursor.fetchall()]
            
            # Get version
            cursor = conn.execute('SELECT COALESCE(MAX(id),0) FROM imports')
            result['version'] = cursor.fetchone()[0]
            
        return result
    except Exception as e:
        print(f"Data retrieval error: {e}")
        import traceback
        traceback.print_exc()
        return {
            'grgi': [],
            'stock': [],
            'po': [],
            'imports': [],
            'version': 0
        }

@Request.application
def application(request):
    """WSGI application for Vercel"""
    path = request.path
    
    try:
        # API endpoints
        if path == '/api/data':
            data = get_data()
            return Response(
                json.dumps(data, ensure_ascii=False),
                mimetype='application/json',
                headers={'Cache-Control': 'no-cache'}
            )
        
        if path == '/api/version':
            with get_db_connection() as conn:
                cursor = conn.execute('SELECT COALESCE(MAX(id),0) FROM imports')
                version = cursor.fetchone()[0]
            return Response(
                json.dumps({'version': version}),
                mimetype='application/json',
                headers={'Cache-Control': 'no-cache'}
            )
        
        # Static files
        static_files = {
            '/': ('index.html', 'text/html'),
            '/style.css': ('style.css', 'text/css'),
            '/app.js': ('app.js', 'application/javascript')
        }
        
        if path in static_files:
            filename, mimetype = static_files[path]
            filepath = ROOT / 'static' / filename
            
            if filepath.exists():
                content = filepath.read_bytes()
                return Response(
                    content,
                    mimetype=f'{mimetype}; charset=utf-8',
                    headers={'Cache-Control': 'public, max-age=3600'}
                )
        
        # 404
        return Response('Not Found', status=404)
        
    except Exception as e:
        print(f"Error handling {path}: {e}")
        import traceback
        traceback.print_exc()
        return Response(
            json.dumps({'error': str(e)}),
            status=500,
            mimetype='application/json'
        )

# Vercel handler
handler = application
