"""Vercel serverless function for SAP dashboard"""
import json
import sqlite3
import shutil
from pathlib import Path
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse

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

class handler(BaseHTTPRequestHandler):
    """Vercel Python handler using BaseHTTPRequestHandler pattern"""
    
    def do_GET(self):
        """Handle GET requests"""
        path = urlparse(self.path).path
        
        try:
            # API endpoints
            if path == '/api/data':
                data = get_data()
                self.send_json(data)
                return
            
            if path == '/api/version':
                with get_db_connection() as conn:
                    cursor = conn.execute('SELECT COALESCE(MAX(id),0) FROM imports')
                    version = cursor.fetchone()[0]
                self.send_json({'version': version})
                return
            
            # Static files
            static_files = {
                '/': 'index.html',
                '/style.css': 'style.css',
                '/app.js': 'app.js'
            }
            
            if path in static_files:
                filename = static_files[path]
                filepath = ROOT / 'static' / filename
                
                if filepath.exists():
                    content = filepath.read_bytes()
                    
                    # Set Content-Type based on file extension
                    content_types = {
                        '.html': 'text/html; charset=utf-8',
                        '.css': 'text/css; charset=utf-8',
                        '.js': 'application/javascript; charset=utf-8'
                    }
                    ext = filepath.suffix
                    content_type = content_types.get(ext, 'application/octet-stream')
                    
                    self.send_response(200)
                    self.send_header('Content-Type', content_type)
                    self.send_header('Content-Length', str(len(content)))
                    self.send_header('Cache-Control', 'public, max-age=3600')
                    self.end_headers()
                    self.wfile.write(content)
                    return
            
            # 404 for unknown paths
            self.send_error(404, 'Not Found')
            
        except Exception as e:
            print(f"Error handling GET {path}: {e}")
            import traceback
            traceback.print_exc()
            self.send_json({'error': str(e)}, status=500)
    
    def send_json(self, obj, status=200):
        """Send JSON response"""
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.end_headers()
        self.wfile.write(body)
