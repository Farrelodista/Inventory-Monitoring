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
    # Create database if not exists
    if not DB.exists():
        init()
    c = sqlite3.connect(str(DB), timeout=30)
    c.row_factory = sqlite3.Row
    return c

def init():
    """Initialize database tables"""
    try:
        c = sqlite3.connect(str(DB), timeout=30)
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
        c.close()
    except Exception as e:
        print(f"Init error: {e}")

def data():
    """Get all data for frontend"""
    try:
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
    except Exception as e:
        print(f"Data error: {e}")
        return {
            'grgi': [],
            'stock': [],
            'po': [],
            'imports': [],
            'version': 0
        }

@app.route('/')
def index():
    """Serve index.html"""
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/style.css')
def serve_css():
    """Serve CSS file"""
    response = send_from_directory(app.static_folder, 'style.css')
    response.headers['Content-Type'] = 'text/css'
    return response

@app.route('/app.js')
def serve_js():
    """Serve JS file"""
    response = send_from_directory(app.static_folder, 'app.js')
    response.headers['Content-Type'] = 'application/javascript'
    return response

@app.route('/api/data')
def api_data():
    """API endpoint for data"""
    try:
        return jsonify(data())
    except Exception as e:
        return jsonify({'error': str(e), 'grgi': [], 'stock': [], 'po': [], 'imports': [], 'version': 0}), 200

@app.route('/api/version')
def api_version():
    """API endpoint for version"""
    try:
        with connect() as c:
            version = c.execute('SELECT COALESCE(MAX(id),0) FROM imports').fetchone()[0]
        return jsonify({'version': version})
    except Exception as e:
        return jsonify({'version': 0}), 200

# Initialize database on first import
init()

# For Vercel serverless
def handler(environ, start_response):
    """WSGI handler for Vercel"""
    return app(environ, start_response)
