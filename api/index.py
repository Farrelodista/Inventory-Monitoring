"""Vercel serverless handler for SAP dashboard"""
import json
import os
from pathlib import Path
from werkzeug.wrappers import Request, Response

# Get the project root directory
ROOT = Path(__file__).resolve().parent.parent

def get_data():
    """Get all data for frontend"""
    try:
        # Check if PostgreSQL is available
        POSTGRES_URL = os.environ.get('POSTGRES_URL')
        
        if POSTGRES_URL:
            # Use PostgreSQL
            import psycopg2
            from psycopg2.extras import RealDictCursor
            
            # Clean URL - remove unsupported parameters
            clean_url = POSTGRES_URL.split('?')[0]  # Remove all query params for now
            
            conn = psycopg2.connect(clean_url, cursor_factory=RealDictCursor)
            cursor = conn.cursor()
            
            result = {}
            
            # Get records for each kind
            for kind in ('grgi', 'stock', 'po'):
                cursor.execute('SELECT payload FROM records WHERE kind=%s', (kind,))
                result[kind] = [json.loads(row['payload']) for row in cursor.fetchall()]
            
            # Get imports
            cursor.execute('SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100')
            result['imports'] = [dict(row) for row in cursor.fetchall()]
            
            # Get version
            cursor.execute('SELECT COALESCE(MAX(id),0) as max_id FROM imports')
            result['version'] = cursor.fetchone()['max_id']
            
            conn.close()
            return result
        else:
            # Use SQLite for localhost
            import sqlite3
            DB_PATH = ROOT / 'warehouse.db'
            
            conn = sqlite3.connect(str(DB_PATH))
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            
            result = {}
            for kind in ('grgi', 'stock', 'po'):
                cursor.execute('SELECT payload FROM records WHERE kind=?', (kind,))
                result[kind] = [json.loads(row[0]) for row in cursor.fetchall()]
            
            cursor.execute('SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100')
            result['imports'] = [dict(row) for row in cursor.fetchall()]
            
            cursor.execute('SELECT COALESCE(MAX(id),0) FROM imports')
            result['version'] = cursor.fetchone()[0]
            
            conn.close()
            return result
            
    except Exception as e:
        print(f"❌ Data retrieval error: {e}")
        import traceback
        traceback.print_exc()
        return {
            'grgi': [],
            'stock': [],
            'po': [],
            'imports': [],
            'version': 0,
            'error': str(e)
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
            try:
                POSTGRES_URL = os.environ.get('POSTGRES_URL')
                if POSTGRES_URL:
                    import psycopg2
                    clean_url = POSTGRES_URL.split('?')[0]
                    conn = psycopg2.connect(clean_url)
                    cursor = conn.cursor()
                    cursor.execute('SELECT COALESCE(MAX(id),0) FROM imports')
                    version = cursor.fetchone()[0]
                    conn.close()
                else:
                    import sqlite3
                    conn = sqlite3.connect(str(ROOT / 'warehouse.db'))
                    cursor = conn.cursor()
                    cursor.execute('SELECT COALESCE(MAX(id),0) FROM imports')
                    version = cursor.fetchone()[0]
                    conn.close()
                    
                return Response(
                    json.dumps({'version': version}),
                    mimetype='application/json',
                    headers={'Cache-Control': 'no-cache'}
                )
            except Exception as e:
                return Response(
                    json.dumps({'version': 0, 'error': str(e)}),
                    mimetype='application/json'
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
        print(f"❌ Error handling {path}: {e}")
        import traceback
        traceback.print_exc()
        return Response(
            json.dumps({'error': str(e), 'path': path}),
            status=500,
            mimetype='application/json'
        )

# Vercel handler
handler = application
