"""Local SAP dashboard. No cloud services. Python 3.10+."""
import csv, io, json, hashlib, sqlite3, threading, time, re, math, mimetypes, os
from datetime import datetime, date
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse
from openpyxl import load_workbook
ROOT=Path(__file__).resolve().parent
DB=ROOT/'warehouse.db'; LOCK=threading.RLock()
MT={'101','102','201','202','261','262','301','302','311','312','551','552'}
def txt(v): return '' if v is None else str(v).strip()
def dt(v):
    if isinstance(v,(datetime,date)): return v.strftime('%Y-%m-%d')
    for fmt in ('%Y-%m-%d','%d/%m/%Y','%d.%m.%Y','%d-%m-%Y'):
        try:return datetime.strptime(txt(v),fmt).date().isoformat()
        except ValueError:pass
    raise ValueError('Tanggal tidak valid: '+txt(v))
def num(v):
    if v is None or txt(v)=='': return None
    s=txt(v).replace(' ','')
    if ',' in s: s=s.replace('.','').replace(',','.')
    n=float(s)
    if not math.isfinite(n):raise ValueError('Angka tidak valid')
    return n
def connect():
    c=sqlite3.connect(DB,timeout=30);c.row_factory=sqlite3.Row;return c
def init():
    with connect() as c:
        c.executescript('''CREATE TABLE IF NOT EXISTS records(kind TEXT, id TEXT, payload TEXT, PRIMARY KEY(kind,id));CREATE TABLE IF NOT EXISTS imports(id INTEGER PRIMARY KEY, kind TEXT, name TEXT, digest TEXT, stamp TEXT, status TEXT, inserted INTEGER, updated INTEGER, skipped INTEGER, message TEXT);''')
def rows(blob,name):
    if name.lower().endswith('.csv'):
        return list(csv.reader(io.StringIO(blob.decode('utf-8-sig'))))
    if not name.lower().endswith('.xlsx'): raise ValueError('Gunakan .xlsx atau .csv')
    w=load_workbook(io.BytesIO(blob),read_only=True,data_only=True)
    try:
        # Cek apakah ini file ZSTOCK2 multi-sheet
        # Deteksi: lebih dari 1 sheet DAN sheet pertama memiliki header ZSTOCK2 di baris 7
        if len(w.sheetnames) > 1:
            first_sheet = w[w.sheetnames[0]]
            first_rows = list(first_sheet.values)
            if len(first_rows) > 7:
                header_check = [txt(x).lower() for x in first_rows[7] if txt(x)]
                if any('material' in h for h in header_check) and any('unrestr' in h for h in header_check):
                    # Ini adalah ZSTOCK2 multi-sheet
                    # Proses: ambil header dari sheet pertama, lalu tambahkan data dari semua sheets
                    all_rows = first_rows[:9]  # Header dan metadata (baris 0-8)
                    for sheet_name in w.sheetnames:
                        sheet = w[sheet_name]
                        sheet_rows = list(sheet.values)
                        if len(sheet_rows) > 9:
                            # Ambil hanya data (mulai baris 9/index 9)
                            all_rows.extend(sheet_rows[9:])
                    return all_rows
        
        # Default: single sheet atau bukan ZSTOCK2
        return list(w.active.values)
    finally:w.close()
def norm(s):return re.sub(r'[^a-z0-9]','',txt(s).lower())
def parse(kind, rr):
    # Untuk file Excel dengan multiple sheets yang sudah digabung,
    # kita perlu mengecek apakah ini format ZSTOCK2 dengan multiple sheets
    # Strategi baru: deteksi apakah ada header ZSTOCK2 berulang (menandakan multiple sheets)
    
    # Deteksi format ZSTOCK2 pada sheet pertama
    is_zstock2 = False
    if kind=='stock' and len(rr)>9:
        potential_header = [norm(x) for x in rr[7] if txt(x)]
        if 'material' in potential_header and 'unrestr' in potential_header:
            is_zstock2 = True
    
    # Filter baris kosong (kecuali untuk ZSTOCK2)
    if not is_zstock2:
        rr=[r for r in rr if any(txt(x) for x in r)]
        if not rr: raise ValueError('File kosong')
    
    # Proses format ZSTOCK2
    if is_zstock2:
        snapshot_date = datetime.now().date().isoformat()
        out = {}
        
        # Fungsi untuk memproses satu batch data dengan headernya
        def process_batch(header_row, data_rows, batch_num):
            header_normalized = [norm(x) if x else '' for x in header_row]
            
            def find_col(names):
                for name in names:
                    try:
                        return header_normalized.index(name)
                    except ValueError:
                        continue
                return None
            
            idx = {
                'material': find_col(['material']),
                'description': find_col(['materialdescription', 'description']),
                'sloc': find_col(['sloc', 'storagelocation']),
                'uom': find_col(['bun', 'uom', 'baseunitofmeasure']),
                'stock': find_col(['unrestr', 'unrestricteduse', 'stock']),
                'reservation': find_col(['resqty', 'reservationquantity', 'reservation']),
                'open_order': find_col(['openorder', 'openpo']),
                'safety': find_col(['safetystk', 'safetystock', 'safety'])
            }
            
            required_cols = ['material', 'uom', 'stock']
            missing = [k for k in required_cols if idx.get(k) is None]
            if missing:
                raise ValueError(f'Batch {batch_num}: Kolom tidak ditemukan - {", ".join(missing)}')
            
            for j, r in enumerate(data_rows, 1):
                if not any(txt(x) for x in r):
                    continue
                try:
                    material = txt(r[idx['material']]) if idx['material'] < len(r) else ''
                    description = txt(r[idx['description']]) if idx['description'] is not None and idx['description'] < len(r) else ''
                    sloc = txt(r[idx['sloc']]) if idx['sloc'] is not None and idx['sloc'] < len(r) else ''
                    uom = txt(r[idx['uom']]) if idx['uom'] < len(r) else ''
                    
                    if not material or not uom:
                        continue
                    
                    stock_val = num(r[idx['stock']]) if idx['stock'] < len(r) else 0
                    reservation_val = num(r[idx['reservation']]) if idx['reservation'] is not None and idx['reservation'] < len(r) else 0
                    open_order_val = num(r[idx['open_order']]) if idx['open_order'] is not None and idx['open_order'] < len(r) else 0
                    safety_val = num(r[idx['safety']]) if idx['safety'] is not None and idx['safety'] < len(r) else 0
                    
                    if stock_val is None: stock_val = 0
                    if reservation_val is None: reservation_val = 0
                    if open_order_val is None: open_order_val = 0
                    if safety_val is None: safety_val = 0
                    
                    d = {
                        'material': material,
                        'description': description,
                        'plant': '',
                        'sloc': sloc,
                        'uom': uom,
                        'snapshot': snapshot_date,
                        'stock': stock_val,
                        'safety': safety_val,
                        'reservation': reservation_val,
                        'open_order': open_order_val
                    }
                    
                    key = [d[k] for k in ('snapshot', 'material', 'plant', 'sloc', 'uom')]
                    ident = json.dumps(key, ensure_ascii=False)
                    
                    if ident in out and out[ident] != d:
                        raise ValueError(f'Batch {batch_num}, baris {j}: Identitas ganda')
                    out[ident] = d
                except Exception as e:
                    raise ValueError(f'Batch {batch_num}, baris {j}: {e}') from e
        
        # Proses batch pertama (baris 9+)
        process_batch(rr[7], rr[9:], 1)
        
        if not out:
            raise ValueError('Tidak ada data valid')
        return out, len([r for r in rr[9:] if any(txt(x) for x in r)])
    
    # Format standar dengan aliases
    aliases={'material':['material','materialnumber','materialcode','kodematerial'],'description':['description','materialdescription','materialtext','materialshorttext'],'sloc':['sloc','storagelocation','storage location','gudang'],'plant':['plant'],'uom':['uom','baseunitofmeasure','unitofmeasure','unit','bun'],'date':['date','postingdate','tanggal'],'doc':['doc','materialdocument','materialdocumentnumber'],'item':['item','materialdocumentitem'],'mty':['mty','movementtype'],'qty':['qty','quantity','quantityinbaseunit','quantityinunitofentry'],'stock':['stock','currentstock','availablestock','unrestr'],'safety':['safety','safetystock','safetystk'],'reservation':['reservation','reservationquantity','resqty','resqty'],'open_order':['openorder','openorderquantity','openpo'],'snapshot':['snapshot','snapshotdate','tanggaldata'],'po':['po','ponumber','purchaseorder'],'po_item':['poitem','purchaseorderitem'],'schedule':['schedule','scheduleline'],'vendor':['vendor','supplier'],'delivery':['delivery','deliverydate'],'ordered':['ordered','orderquantity'],'received':['received','receivedquantity'],'open_qty':['openqty','openquantity'],'status':['status','postatus'],'order':['order','ordernumber'],'cost_center':['costcenter'],'year':['year','materialdocumentyear']}
    h=[norm(x) for x in rr[0]]; idx={k:next((i for i,x in enumerate(h) if x in [norm(a) for a in aa]),None) for k,aa in aliases.items()}
    # The supplied workbook has no headers. Exact column positions are documented.
    if kind=='grgi' and len(rr[0])==25 and txt(rr[0][5]) in MT:
        idx={'doc':0,'date':1,'material':2,'description':4,'mty':5,'sloc':6,'uom':7,'qty':10,'order':11,'item':22}; header=False
    else:header=True
    required={'grgi':['doc','date','material','mty','sloc','uom','qty','item'],'stock':['material','uom','stock','safety','reservation','open_order','snapshot'],'po':['po','po_item','material','uom','delivery','snapshot']}[kind]
    missing=[k for k in required if idx.get(k) is None]
    if missing:raise ValueError('Kolom belum cocok: '+', '.join(missing)+'. Gunakan template README.')
    out={}
    for j,r in enumerate(rr[1:] if header else rr,2 if header else 1):
        def g(k):
            i=idx.get(k);return r[i] if i is not None and i<len(r) else None
        try:
            d={k:txt(g(k)) for k in ('material','description','plant','sloc','uom')}
            if not d['material'] or not d['uom']:raise ValueError('Material/UoM kosong')
            if kind=='grgi':
                d.update({k:txt(g(k)) for k in ('doc','item','mty','order','cost_center')}); d['date']=dt(g('date'));d['qty']=num(g('qty'))
                if not all(d[k] for k in ('doc','item','mty','sloc')) or d['qty'] is None:raise ValueError('Identitas transaksi atau qty kosong')
                d['year']=txt(g('year')) or d['date'][:4];key=[d['year'],d['doc'],d['item']]
            elif kind=='stock':
                d['snapshot']=dt(g('snapshot'))
                for k in ('stock','safety','reservation','open_order'):d[k]=num(g(k))
                key=[d[k] for k in ('snapshot','material','plant','sloc','uom')]
            else:
                d.update({k:txt(g(k)) for k in ('po','po_item','schedule','vendor','status')});d['snapshot']=dt(g('snapshot'));d['delivery']=dt(g('delivery')) if txt(g('delivery')) else ''
                for k in ('ordered','received','open_qty'):d[k]=num(g(k))
                if d['open_qty'] is None and d['ordered'] is not None and d['received'] is not None:d['open_qty']=max(0,d['ordered']-d['received'])
                if d['status'].lower() in ('completed','closed','cancelled','canceled','deleted'):d['open_qty']=0
                if not d['po'] or not d['po_item']:raise ValueError('PO/item kosong')
                key=[d[k] for k in ('snapshot','po','po_item','schedule')]
            ident=json.dumps(key,ensure_ascii=False)
            if ident in out and out[ident]!=d:raise ValueError('Identitas ganda dengan nilai berbeda')
            out[ident]=d
        except Exception as e:raise ValueError(f'Baris {j}: {e}') from e
    if not out:raise ValueError('Tidak ada data')
    return out,len(rr)-(1 if header else 0)
def ingest(kind,blob,name):
    if kind not in ('grgi','stock','po'):raise ValueError('Jenis data tidak dikenal')
    digest=hashlib.sha256(blob).hexdigest(); stamp=datetime.now().isoformat(timespec='seconds')
    
    # Deteksi ZSTOCK2 multi-sheet
    if kind=='stock' and name.lower().endswith('.xlsx'):
        try:
            w_check=load_workbook(io.BytesIO(blob),read_only=True,data_only=True)
            is_multisheet_zstock=False
            if len(w_check.sheetnames)>1:
                first_rows=list(w_check[w_check.sheetnames[0]].values)
                if len(first_rows)>7:
                    h_check=[txt(x).lower() for x in first_rows[7] if txt(x)]
                    if any('material' in h for h in h_check) and any('unrestr' in h for h in h_check):
                        is_multisheet_zstock=True
            w_check.close()
            
            if is_multisheet_zstock:
                # Proses ZSTOCK2 multi-sheet
                with LOCK,connect() as c:
                    if c.execute('SELECT 1 FROM imports WHERE kind=? AND digest=? AND status=\'OK\' AND NOT EXISTS (SELECT 1 FROM imports i2 WHERE i2.kind=imports.kind AND i2.status=\'OK\' AND i2.id>imports.id) LIMIT 1',(kind,digest)).fetchone():
                        return {'message':'File terakhir sudah diimpor','inserted':0,'updated':0,'skipped':0}
                    try:
                        snapshot_date=datetime.now().date().isoformat()
                        w=load_workbook(io.BytesIO(blob),read_only=True,data_only=True)
                        all_data={}
                        for sheet_name in w.sheetnames:
                            sheet=w[sheet_name];sheet_rows=list(sheet.values)
                            if len(sheet_rows)<10:continue
                            header_row=sheet_rows[7];header_normalized=[norm(x) if x else '' for x in header_row]
                            if 'material' not in header_normalized or 'unrestr' not in header_normalized:continue
                            def find_col(names):
                                for n in names:
                                    try:return header_normalized.index(n)
                                    except ValueError:continue
                                return None
                            idx={'material':find_col(['material']),'description':find_col(['materialdescription','description']),'sloc':find_col(['sloc','storagelocation']),'uom':find_col(['bun','uom']),'stock':find_col(['unrestr']),'reservation':find_col(['resqty']),'resv_trans':find_col(['resvtrans']),'open_order':find_col(['openorder']),'safety':find_col(['safetystk','safetystock']),'avg_usage':find_col(['avgusgqt','avgusagequantity','averageusage']),'mtype':find_col(['mtyp','materialtype']),'matl_group':find_col(['matlgroup','materialgroup']),'pgr':find_col(['pgr','purchasinggroup']),'mrpc':find_col(['mrpc','mrpcontroller'])}
                            for r in sheet_rows[9:]:
                                if not any(txt(x) for x in r):continue
                                material=txt(r[idx['material']]) if idx['material'] is not None and idx['material']<len(r) else ''
                                uom=txt(r[idx['uom']]) if idx['uom'] is not None and idx['uom']<len(r) else ''
                                if not material or not uom:continue
                                description=txt(r[idx['description']]) if idx['description'] is not None and idx['description']<len(r) else ''
                                sloc=txt(r[idx['sloc']]) if idx['sloc'] is not None and idx['sloc']<len(r) else ''
                                stock_val=num(r[idx['stock']]) if idx['stock'] is not None and idx['stock']<len(r) else 0
                                reservation_val=num(r[idx['reservation']]) if idx['reservation'] is not None and idx['reservation']<len(r) else 0
                                open_order_val=num(r[idx['open_order']]) if idx['open_order'] is not None and idx['open_order']<len(r) else 0
                                safety_val=num(r[idx['safety']]) if idx['safety'] is not None and idx['safety']<len(r) else 0
                                avg_usage_val=num(r[idx['avg_usage']]) if idx['avg_usage'] is not None and idx['avg_usage']<len(r) else 0
                                if stock_val is None:stock_val=0
                                if reservation_val is None:reservation_val=0
                                if open_order_val is None:open_order_val=0
                                if safety_val is None:safety_val=0
                                if avg_usage_val is None:avg_usage_val=0
                                resv_trans_val=num(r[idx['resv_trans']]) if idx.get('resv_trans') is not None and idx['resv_trans']<len(r) else None
                                mtype_val=txt(r[idx['mtype']]) if idx.get('mtype') is not None and idx['mtype']<len(r) else ''
                                matl_group_val=txt(r[idx['matl_group']]) if idx.get('matl_group') is not None and idx['matl_group']<len(r) else ''
                                pgr_val=txt(r[idx['pgr']]) if idx.get('pgr') is not None and idx['pgr']<len(r) else ''
                                mrpc_val=txt(r[idx['mrpc']]) if idx.get('mrpc') is not None and idx['mrpc']<len(r) else ''
                                d={'material':material,'description':description,'plant':'','sloc':sloc,'uom':uom,'snapshot':snapshot_date,'stock':stock_val,'safety':safety_val,'reservation':reservation_val,'resv_trans':resv_trans_val,'open_order':open_order_val,'avg_usage':avg_usage_val,'mtype':mtype_val,'matl_group':matl_group_val,'pgr':pgr_val,'mrpc':mrpc_val}
                                key=[d[k] for k in ('snapshot','material','plant','sloc','uom')];ident=json.dumps(key,ensure_ascii=False);all_data[ident]=d
                        w.close()
                        ins=upd=skip=0
                        for key,d in all_data.items():
                            payload=json.dumps(d,ensure_ascii=False,sort_keys=True);old=c.execute('SELECT payload FROM records WHERE kind=? AND id=?',(kind,key)).fetchone()
                            if old and old[0]==payload:skip+=1;continue
                            if old:upd+=1
                            else:ins+=1
                            c.execute('INSERT OR REPLACE INTO records VALUES(?,?,?)',(kind,key,payload))
                        c.execute('INSERT INTO imports(kind,name,digest,stamp,status,inserted,updated,skipped,message) VALUES(?,?,?,?,?,?,?,?,?)',(kind,name,digest,stamp,'OK',ins,upd,skip,''))
                        return {'message':'Import berhasil','inserted':ins,'updated':upd,'skipped':skip}
                    except Exception as e:
                        c.rollback();c.execute('INSERT INTO imports(kind,name,digest,stamp,status,inserted,updated,skipped,message) VALUES(?,?,?,?,?,?,?,?,?)',(kind,name,digest,stamp,'ERROR',0,0,0,str(e)));c.commit();raise
        except:pass
    
    # Proses normal (non-multisheet atau bukan ZSTOCK2)
    with LOCK,connect() as c:
        if c.execute('SELECT 1 FROM imports WHERE kind=? AND digest=? AND status=\'OK\' AND NOT EXISTS (SELECT 1 FROM imports i2 WHERE i2.kind=imports.kind AND i2.status=\'OK\' AND i2.id>imports.id) LIMIT 1',(kind,digest)).fetchone():return {'message':'File terakhir sudah diimpor','inserted':0,'updated':0,'skipped':0}
        try:
            parsed,count=parse(kind,rows(blob,name)); ins=upd=0;skip=count-len(parsed)
            for key,d in parsed.items():
                payload=json.dumps(d,ensure_ascii=False,sort_keys=True);old=c.execute('SELECT payload FROM records WHERE kind=? AND id=?',(kind,key)).fetchone()
                if old and old[0]==payload:skip+=1;continue
                if old:upd+=1
                else:ins+=1
                c.execute('INSERT OR REPLACE INTO records VALUES(?,?,?)',(kind,key,payload))
            c.execute('INSERT INTO imports(kind,name,digest,stamp,status,inserted,updated,skipped,message) VALUES(?,?,?,?,?,?,?,?,?)',(kind,name,digest,stamp,'OK',ins,upd,skip,''))
            return {'message':'Import berhasil','inserted':ins,'updated':upd,'skipped':skip}
        except Exception as e:
            c.rollback();c.execute('INSERT INTO imports(kind,name,digest,stamp,status,inserted,updated,skipped,message) VALUES(?,?,?,?,?,?,?,?,?)',(kind,name,digest,stamp,'ERROR',0,0,0,str(e)));c.commit();raise
SEEN={}
def scan():
    results=[]
    with LOCK:
        for kind in ('grgi','stock','po'):
            for p in sorted((ROOT/'incoming'/kind).glob('*')):
                if p.name.startswith('~$') or p.suffix.lower() not in ('.xlsx','.csv'):continue
                try:
                    st=p.stat();sig=(st.st_mtime_ns,st.st_size)
                    if SEEN.get(p)==sig:continue
                    b=p.read_bytes();st2=p.stat()
                    if (st2.st_mtime_ns,st2.st_size)!=sig:continue
                    digest=hashlib.sha256(b).hexdigest()
                    with connect() as c: old=c.execute('SELECT 1 FROM imports WHERE kind=? AND digest=? AND status=\'OK\'',(kind,digest)).fetchone()
                    if not old:results.append(ingest(kind,b,p.name))
                    SEEN[p]=sig
                except Exception as e:results.append({'message':p.name+': '+str(e)});SEEN[p]=sig
    return results
def worker():
    while True:
        time.sleep(30)
        try:scan()
        except Exception as e:print('Sync:',e)
def data():
    with connect() as c:
        result={k:[json.loads(r[0]) for r in c.execute('SELECT payload FROM records WHERE kind=?',(k,))] for k in ('grgi','stock','po')}
        result['imports']=[dict(r) for r in c.execute('SELECT kind,name,stamp,status,inserted,updated,skipped,message FROM imports ORDER BY id DESC LIMIT 100')]
        result['version']=c.execute('SELECT COALESCE(MAX(id),0) FROM imports').fetchone()[0]
    return result
class Handler(BaseHTTPRequestHandler):
    def reply(self,obj,status=200):
        b=json.dumps(obj,ensure_ascii=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(b)
    def do_GET(self):
        path=urlparse(self.path).path
        if path=='/api/data':return self.reply(data())
        if path=='/api/version':
            with connect() as c:return self.reply({'version':c.execute('SELECT COALESCE(MAX(id),0) FROM imports').fetchone()[0]})
        files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}
        if path not in files:self.send_error(404);return
        p=ROOT/'static'/files[path];b=p.read_bytes();self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(p)[0]+'; charset=utf-8');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
    def do_POST(self):
        try:
            if self.headers.get('Origin') and self.headers['Origin'] not in (f'http://localhost:{self.server.server_port}',f'http://127.0.0.1:{self.server.server_port}'):return self.reply({'message':'Origin tidak diizinkan'},403)
            if self.path=='/api/sync':return self.reply({'results':scan()})
            if self.path!='/api/import':return self.reply({'message':'Not found'},404)
            n=int(self.headers.get('Content-Length',0));
            if not 0<n<=50*1024*1024:raise ValueError('Ukuran file maksimum 50 MB')
            from urllib.parse import unquote
            return self.reply(ingest(self.headers.get('X-Data-Kind',''),self.rfile.read(n),Path(unquote(self.headers.get('X-File-Name','file.xlsx'))).name))
        except Exception as e:return self.reply({'message':str(e)},400)
if __name__=='__main__':
    init();print('Import folder awal:',scan());threading.Thread(target=worker,daemon=True).start();port=int(os.getenv('PORT','8080'));print(f'Dashboard: http://localhost:{port}');ThreadingHTTPServer(('127.0.0.1',port),Handler).serve_forever()
