"""Vercel serverless handler - Flask app"""
import json
import os
from pathlib import Path
from flask import Flask, jsonify, send_from_directory

# Project root
ROOT = Path(__file__).resolve().parent.parent

# Create Flask app
app = Flask(__name__, static_folder=str(ROOT / 'static'))

def get_db_data():
    """Get data from PostgreSQL or SQLite"""
    try:
        POSTGRES_URL = os.environ.get('POSTGRES_URL')
        
        if POSTGRES_URL:
            # PostgreSQL for Vercel
            import psycopg2
            from psycopg2.extras import RealDictCursor
            
            # Clean connection string
            clean_url = POSTGRES_URL.split('?')[0]
            conn = psycopg2.connect(clean_url, cursor_factory=RealDictCursor)
            cursor = conn.cursor()
            
            result = {}
            for kind in ('grgi', 'stock', 'po'):
                cursor.execute('SELECT payload FROM records WHERE kind=%s', (kind,))
                result[kind] = [json.loads(row['payload']) for row in cursor.fetchall()]
            
            cursor.execute('SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100')
            result['imports'] = [dict(row) for row in cursor.fetchall()]
            
            cursor.execute('SELECT COALESCE(MAX(id),0) as max_id FROM imports')
            result['version'] = cursor.fetchone()['max_id']
            
            conn.close()
            return result
        else:
            # SQLite for localhost
            import sqlite3
            conn = sqlite3.connect(str(ROOT / 'warehouse.db'))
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
        print(f"❌ Database error: {e}")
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

@app.route('/')
def index():
    """Serve index.html"""
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/style.css')
def serve_css():
    """Serve CSS"""
    return send_from_directory(app.static_folder, 'style.css', mimetype='text/css')

@app.route('/app.js')
def serve_js():
    """Serve JavaScript"""
    return send_from_directory(app.static_folder, 'app.js', mimetype='application/javascript')

@app.route('/api/data')
def api_data():
    """API endpoint - get all data"""
    data = get_db_data()
    return jsonify(data)

@app.route('/api/version')
def api_version():
    """API endpoint - get version"""
    try:
        POSTGRES_URL = os.environ.get('POSTGRES_URL')
        if POSTGRES_URL:
            import psycopg2
            conn = psycopg2.connect(POSTGRES_URL.split('?')[0])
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
        return jsonify({'version': version})
    except Exception as e:
        return jsonify({'version': 0, 'error': str(e)})

# Vercel expects 'app' for Flask
# No handler wrapper needed
