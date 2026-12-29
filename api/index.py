"""Vercel serverless function for SAP dashboard"""
import json
import sqlite3
import os
from pathlib import Path
from flask import Flask, request, send_from_directory, jsonify

# Get the project root directory
ROOT = Path(__file__).resolve().parent.parent
DB = ROOT / 'warehouse.db'

app = Flask(__name__, static_folder='../static')

def connect():
    """Connect to SQLite database"""
    c = sqlite3.connect(str(DB), timeout=30)
    c.row_factory = sqlite3.Row
    return c

def init():
    """Initialize database tables"""
    with connect() as c:
        c.executescript('''
            CREATE TABLE IF NOT EXISTS records(
                kind TEXT, 
                id TEXT, 
                payload TEXT, 
                PRIMARY KEY(kind,id)
            );
            CREATE TABLE IF NOT EXISTS imports(
                id INTEGER PRIMARY KEY, 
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

def data():
    """Get all data for frontend"""
    with connect() as c:
        result = {
            k: [json.loads(r[0]) for r in c.execute('SELECT payload FROM records WHERE kind=?', (k,))] 
            for k in ('grgi', 'stock', 'po')
        }
        result['imports'] = [
            dict(r) for r in c.execute(
                'SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100'
            )
        ]
        result['version'] = c.execute('SELECT COALESCE(MAX(id),0) FROM imports').fetchone()[0]
    return result

@app.route('/')
def index():
    """Serve index.html"""
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:filename>')
def serve_static(filename):
    """Serve static files"""
    if filename.endswith(('.css', '.js', '.html', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg')):
        return send_from_directory(app.static_folder, filename)
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/api/data')
def api_data():
    """API endpoint for data"""
    try:
        return jsonify(data())
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/version')
def api_version():
    """API endpoint for version"""
    try:
        with connect() as c:
            version = c.execute('SELECT COALESCE(MAX(id),0) FROM imports').fetchone()[0]
        return jsonify({'version': version})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Initialize database on startup
try:
    init()
except Exception as e:
    print(f"Database initialization error: {e}")

# Vercel serverless handler
def handler(request):
    """Vercel serverless handler"""
    with app.app_context():
        return app.full_dispatch_request()
