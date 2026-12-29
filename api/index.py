"""Vercel serverless handler for SAP dashboard"""
import json
import sys
from pathlib import Path
from werkzeug.wrappers import Request, Response

# Add parent directory to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent))

from database import get_db_connection, init_database

# Get the project root directory
ROOT = Path(__file__).resolve().parent.parent

# Initialize database on module load
try:
    init_database()
    print("Database initialized successfully")
except Exception as e:
    print(f"Database init warning: {e}")

def get_data():
    """Get all data for frontend"""
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            result = {}
            
            # Get records for each kind
            for kind in ('grgi', 'stock', 'po'):
                cursor.execute('SELECT payload FROM records WHERE kind=%s' if 'psycopg2' in sys.modules else 'SELECT payload FROM records WHERE kind=?', (kind,))
                result[kind] = [json.loads(row['payload'] if isinstance(row, dict) else row[0]) for row in cursor.fetchall()]
            
            # Get imports
            cursor.execute(
                'SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100'
            )
            result['imports'] = [dict(row) for row in cursor.fetchall()]
            
            # Get version
            cursor.execute('SELECT COALESCE(MAX(id),0) as max_id FROM imports')
            version_row = cursor.fetchone()
            result['version'] = version_row['max_id'] if isinstance(version_row, dict) else version_row[0]
            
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
                cursor = conn.cursor()
                cursor.execute('SELECT COALESCE(MAX(id),0) as max_id FROM imports')
                version_row = cursor.fetchone()
                version = version_row['max_id'] if isinstance(version_row, dict) else version_row[0]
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
