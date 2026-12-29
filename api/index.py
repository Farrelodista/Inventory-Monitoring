"""Vercel serverless function for SAP dashboard - Flask WSGI app"""
import json
import sqlite3
import shutil
from pathlib import Path
from flask import Flask, jsonify, send_from_directory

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

# Create Flask app
app = Flask(__name__, static_folder=str(ROOT / 'static'))

@app.route('/')
def index():
    """Serve index.html"""
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/style.css')
def serve_css():
    """Serve CSS file"""
    return send_from_directory(app.static_folder, 'style.css', mimetype='text/css')

@app.route('/app.js')
def serve_js():
    """Serve JS file"""
    return send_from_directory(app.static_folder, 'app.js', mimetype='application/javascript')

@app.route('/api/data')
def api_data():
    """Return all data as JSON"""
    try:
        data = get_data()
        return jsonify(data)
    except Exception as e:
        print(f"API data error: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({
            'error': str(e),
            'grgi': [],
            'stock': [],
            'po': [],
            'imports': [],
            'version': 0
        }), 200

@app.route('/api/version')
def api_version():
    """Return version"""
    try:
        with get_db_connection() as conn:
            cursor = conn.execute('SELECT COALESCE(MAX(id),0) FROM imports')
            version = cursor.fetchone()[0]
        return jsonify({'version': version})
    except Exception as e:
        print(f"API version error: {e}")
        return jsonify({'version': 0}), 200

# Vercel expects app or handler
# For Python runtime, Vercel looks for 'app' (WSGI) or 'handler' (ASGI)
handler = app
