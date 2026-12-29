'use strict';

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   UTILITIES
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
const $=id=>document.getElementById(id);
const fmt=n=>n==null?'-':Number(n).toLocaleString('id-ID',{maximumFractionDigits:2});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=(a,f)=>a.reduce((s,r)=>s+(f(r)||0),0);
const unique=a=>[...new Set(a)].sort();
const today=()=>new Date().toLocaleDateString('sv-SE');
const daydiff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   STATE
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
let D={grgi:[],stock:[],po:[],imports:[],version:-1};
let page='overview';
let currentMaterial='';
let tables={};
let exportSets={};
let initialized=false;

// Per-page local filter state
let ovAttStatusFilter='', ovAttSlocFilter='';
let monStatusFilter='', monPengadaanFilter='', monSlocFilter='';
let urgStatusFilter='',  urgSlocFilter='';
let poStatusFilter='';

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   MENU (sidebar)
   Nav groups: flat entries where label starts with 'â"‚' are sub-items rendered indented
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
const menus=[
  ['overview',
   `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="7" height="7" rx="1.5"/><rect x="11" y="2" width="7" height="7" rx="1.5"/><rect x="2" y="11" width="7" height="7" rx="1.5"/><rect x="11" y="11" width="7" height="7" rx="1.5"/></svg>`,
   'Overview'],
  ['__group_stock','','Stock & MRP',true],
  ['monitor',
   `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h3l2-5 3 10 2-5h4"/><circle cx="17" cy="10" r=".5" fill="currentColor"/></svg>`,
   'Stock & Inventory Monitoring',false,true],
  ['material',
   `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="8.5" r="5"/><path d="M15 15l-3.5-3.5"/></svg>`,
   'Material Search'],
  ['data',
   `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="10" cy="5" rx="7" ry="2.5"/><path d="M3 5v4c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5V5"/><path d="M3 9v4c0 1.38 3.13 2.5 7 2.5s7-1.12 7-2.5V9"/></svg>`,
   'Data Management'],
];

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   STATUS PILL
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function statusPill(s){
  const cls=
    s==='NEGATIVE STOCK'                           ?'darkred':
    s==='ZERO STOCK'||s==='CRITICAL'               ?'red':
    s==='FULLY RESERVED'                           ?'orange':
    s==='MENDESAK'||s==='URGENT'                   ?'red':
    s==='FOLLOW UP'                                ?'yellow':
    s==='BELOW SAFETY STOCK'||s==='BELOW SAFETY'   ?'orange':
    s.startsWith('FOLLOW UP')                      ?'orange':
    s==='AMAN'||s==='HEALTHY'                      ?'green':
    s==='OVERSTOCK'                                ?'purple':
    'gray';
  return `<span class="pill ${cls}">${esc(s)}</span>`;
}

function poStatusPill(s){
  const cls=
    s==='OVERDUE'   ?'red':
    s==='DUE TODAY' ?'red':
    s==='DUE SOON'  ?'orange':
    s==='COMPLETED' ?'green':
    s==='ON SCHEDULE'?'green':
    'gray';
  return `<span class="pill ${cls}">${esc(s)}</span>`;
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   NOTICE
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function notice(t){$('notice').hidden=!t;$('notice').textContent=t||'';}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   API
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
async function request(path,opt){
  const r=await fetch(path,opt);
  const d=await r.json();
  if(!r.ok)throw Error(d.message||'Request gagal');
  return d;
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   FILTER HELPERS
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function opts(el,values,allLabel='Semua'){
  if(!el)return;
  const old=el.value;
  el.innerHTML=`<option value="">${esc(allLabel)}</option>`+
    values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if([...el.options].some(o=>o.value===old))el.value=old;
}

function latestSnapshot(){
  const snaps=unique(D.stock.map(r=>r.snapshot)).filter(Boolean);
  const sel=$('f-snapshot')?.value;
  return sel||snaps.at(-1)||'';
}

function applyFilters(src){
  const snap=latestSnapshot();
  const sloc=$('f-sloc')?.value||'';
  const mtype=$('f-mtype')?.value||'';
  const mgroup=$('f-mgroup')?.value||'';
  const mrpc=$('f-mrpc')?.value||'';
  const q=$('search')?.value.toLowerCase().trim()||'';
  return src.filter(r=>
    (!snap||r.snapshot===snap)&&
    (!sloc||r.sloc===sloc)&&
    (!mtype||r.mtype===mtype)&&
    (!mgroup||r.matl_group===mgroup)&&
    (!mrpc||r.mrpc===mrpc)&&
    (!q||`${r.material} ${r.description}`.toLowerCase().includes(q))
  );
}

function latestPoSnapshot(){
  const snaps=unique((D.po||[]).map(r=>r.snapshot)).filter(Boolean);
  return snaps.at(-1)||'';
}

function populateFilters(){
  const snaps=unique(D.stock.map(r=>r.snapshot)).filter(Boolean).reverse();
  opts($('f-snapshot'),snaps,'Snapshot terbaru');
  opts($('f-sloc'),unique(D.stock.map(r=>r.sloc).filter(Boolean)),'Semua SLOC');
  opts($('f-mtype'),unique(D.stock.map(r=>r.mtype||'').filter(Boolean)),'Semua Tipe');
  opts($('f-mgroup'),unique(D.stock.map(r=>r.matl_group||'').filter(Boolean)),'Semua Grup');
  opts($('f-mrpc'),unique(D.stock.map(r=>r.mrpc||'').filter(Boolean)),'Semua MRPC');
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   STOCK ENRICHMENT
   Field dari ZSTOCK2:
     stock      = Unrestr. (stok tidak terblok)
     reservation = Res.qty. (kebutuhan yang sudah direservasi)
     open_order  = Open Order (qty PO yang belum masuk, sudah ada di ZSTOCK2)
     safety      = Safety Stk

   Rumus per spec:
     available_stock = stock - reservation
     stock_gap       = MAX(0, reservation + safety - stock)
                     = MAX(0, safety - available_stock)  [sama secara aljabar]

   CATATAN: open_order di ZSTOCK2 sudah merupakan field independen
   (bukan duplikasi dari data PO). Jangan tambahkan open_qty dari
   tabel PO ke open_order ZSTOCK2 - itu akan menghitung ganda.
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   ENRICHMENT FUNCTIONS
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */

/**
 * computeRow() - Legacy enrichment for backward compatibility (monitor, urgent, openpo pages)
 * Uses old classification logic
 */
function computeRow(r){
  const hasStock  = r.stock!=null       && Number.isFinite(r.stock);
  const hasRes    = r.reservation!=null && Number.isFinite(r.reservation);
  const hasSafety = r.safety!=null      && Number.isFinite(r.safety);
  const hasOO     = r.open_order!=null  && Number.isFinite(r.open_order);

  // Data incomplete: stock value not available at all
  if(!hasStock) return {...r, available:null, gap:null, urgency:'DATA BELUM LENGKAP', stockEmpty:false};

  const stock      = r.stock;
  const res        = hasRes    ? r.reservation : 0;
  const safety     = hasSafety ? r.safety      : 0;
  const open_order = hasOO     ? r.open_order  : 0;

  const available  = stock - res;                           // Available Stock
  const gap        = Math.max(0, res + safety - stock);     // Stock Gap (shortage vs reservation+safety)
  const stockEmpty = stock <= 0 || available <= 0;

  // Classification per spec
  let urgency;
  if(!hasSafety){
    // No safety stock data -> incomplete for urgency classification
    urgency = stockEmpty ? 'ZERO STOCK' : 'DATA BELUM LENGKAP';
  } else if(stockEmpty){
    urgency = 'ZERO STOCK';
  } else if(available >= safety){
    urgency = 'AMAN';
  } else {
    // available < safety  ->  there is a gap
    if(gap <= 0){
      urgency = 'AMAN'; // shouldn't happen but guard
    } else if(open_order <= 0){
      urgency = 'MENDESAK';                       // no open order at all
    } else if(open_order >= gap){
      // Open order covers gap in quantity, but we have no delivery date
      // -> "FOLLOW UP - CEK TANGGAL" per spec
      urgency = 'FOLLOW UP - CEK TANGGAL';
    } else {
      urgency = 'MENDESAK';                       // open order insufficient
    }
  }

  return {...r, available, gap, urgency, stockEmpty};
}

/**
 * computeRowV2() - Legacy V2 enrichment for backward compatibility (Overview page)
 * Uses old combined classification logic
 */
function computeRowV2(r){
  const hasStock  = r.stock!=null       && Number.isFinite(r.stock);
  const hasRes    = r.reservation!=null && Number.isFinite(r.reservation);
  const hasSafety = r.safety!=null      && Number.isFinite(r.safety);
  const hasOO     = r.open_order!=null  && Number.isFinite(r.open_order);

  // Data incomplete: stock value not available
  if(!hasStock) return {...r, physicalStock:null, available:null, gap:null, health:'DATA BELUM LENGKAP'};

  const physical   = r.stock;
  const res        = hasRes    ? r.reservation : 0;
  const safety     = hasSafety ? r.safety      : 0;
  const open_order = hasOO     ? r.open_order  : 0;

  const available  = physical - res;                        // Available Stock
  const gap        = Math.max(0, safety - available);       // Stock Gap (shortage from safety)

  let health;

  // Priority classification
  if(physical < 0){
    health = 'NEGATIVE STOCK';
  } else if(physical === 0){
    health = 'ZERO STOCK';
  } else if(available <= 0){
    health = 'FULLY RESERVED';
  } else if(!hasSafety){
    // No safety stock data - cannot determine if below safety
    health = 'DATA BELUM LENGKAP';
  } else if(available >= safety){
    health = 'HEALTHY';
  } else {
    // available < safety -> there's a gap
    if(!hasOO){
      // No open order data available
      health = 'BELOW SAFETY';
    } else if(open_order <= 0){
      // No open order at all
      health = 'MENDESAK';
    } else if(open_order >= gap){
      // Open order covers the gap quantity-wise, but needs date verification
      health = 'FOLLOW UP';
    } else {
      // Open order insufficient
      health = 'MENDESAK';
    }
  }

  return {...r, physicalStock:physical, available, gap, health};
}

/**
 * computeRowV3() - NEW: Separate Stock Status and Status Pengadaan
 * 
 * Terminology:
 * - Physical Stock = stock field (Unrestr. from ZSTOCK2)
 * - Available Stock = Physical Stock - Reservation
 * - Stock Gap = MAX(0, Reservation + Safety Stock - Physical Stock)
 * 
 * STOCK STATUS (Kondisi Persediaan Fisik):
 * 1. DATA INCOMPLETE - Missing critical data
 * 2. NEGATIVE STOCK - Physical Stock < 0
 * 3. ZERO STOCK - Physical Stock = 0
 * 4. RESERVATION EXCEEDS STOCK - Physical > 0 AND Available < 0
 * 5. FULLY RESERVED - Physical > 0 AND Available = 0
 * 6. BELOW SAFETY - 0 < Available < Safety
 * 7. AMAN - Available >= Safety
 * 
 * STATUS PENGADAAN (Kondisi Pesanan):
 * 1. TIDAK PERLU PENGADAAN - Stock Gap = 0
 * 2. BELUM ADA OPEN ORDER - Gap > 0 AND Open Order = 0
 * 3. OPEN ORDER TIDAK CUKUP - Gap > 0 AND 0 < OO < Gap
 * 4. OPEN ORDER MENCUKUPI - OO >= Gap AND PDT tersedia dan belum lewat
 * 5. PDT BELUM TERSEDIA - OO >= Gap AND PDT kosong
 * 6. PDT TERLEWAT - PDT sudah lewat tanggal hari ini
 * 7. DATA OPEN ORDER BELUM TERSEDIA - Data OO tidak tersedia
 */
function computeRowV3(r){
  const hasStock  = r.stock!=null       && Number.isFinite(r.stock);
  const hasRes    = r.reservation!=null && Number.isFinite(r.reservation);
  const hasSafety = r.safety!=null      && Number.isFinite(r.safety);
  const hasOO     = r.open_order!=null  && Number.isFinite(r.open_order);
  const hasAvgUsage = r.avg_usage!=null && Number.isFinite(r.avg_usage);

  // Data incomplete: stock value not available
  if(!hasStock) {
    return {
      ...r, 
      physicalStock:null, 
      available:null, 
      gap:null, 
      stockStatus:'DATA INCOMPLETE',
      statusPengadaan:'DATA OPEN ORDER BELUM TERSEDIA',
      movement:'DATA INCOMPLETE'
    };
  }

  const physical   = r.stock;
  const res        = hasRes    ? r.reservation : 0;
  const safety     = hasSafety ? r.safety      : 0;
  const open_order = hasOO     ? r.open_order  : 0;
  const avg_usage  = hasAvgUsage ? r.avg_usage : 0;

  const available  = physical - res;                           // Available Stock
  const gap        = Math.max(0, res + safety - physical);     // Stock Gap

  // === STOCK STATUS (Kondisi Persediaan Fisik) ===
  let stockStatus;
  
  if(!hasSafety && physical > 0 && available > 0){
    // Safety stock tidak tersedia tetapi ada stok
    stockStatus = 'DATA INCOMPLETE';
  } else if(physical < 0){
    stockStatus = 'NEGATIVE STOCK';
  } else if(physical === 0){
    stockStatus = 'ZERO STOCK';
  } else if(available < 0){
    // Physical > 0 but Available < 0 (Reservation > Physical)
    stockStatus = 'RESERVATION EXCEEDS STOCK';
  } else if(available === 0){
    // Physical > 0 but Available = 0 (Reservation = Physical)
    stockStatus = 'FULLY RESERVED';
  } else if(!hasSafety){
    // Available > 0 but no safety data
    stockStatus = 'DATA INCOMPLETE';
  } else if(available >= safety){
    stockStatus = 'HEALTHY';
  } else {
    // 0 < Available < Safety
    stockStatus = 'BELOW SAFETY';
  }

  // === STATUS PENGADAAN (Kondisi Pesanan) ===
  let statusPengadaan;
  
  if(gap === 0){
    // No gap, no procurement needed
    // Special case: Fully reserved but no gap based on safety calculation
    if(stockStatus === 'FULLY RESERVED' || stockStatus === 'RESERVATION EXCEEDS STOCK'){
      statusPengadaan = 'TIDAK PERLU PENGADAAN';
      // Note stored separately for tooltip/detail display
    } else {
      statusPengadaan = 'TIDAK PERLU PENGADAAN';
    }
  } else {
    // gap > 0, check open order
    if(!hasOO){
      statusPengadaan = 'DATA OPEN ORDER BELUM TERSEDIA';
    } else if(open_order === 0){
      statusPengadaan = 'BELUM ADA OPEN ORDER';
    } else if(open_order < gap){
      statusPengadaan = 'OPEN ORDER TIDAK CUKUP';
    } else {
      // open_order >= gap
      // PDT not available in current ZSTOCK2 export → classify as OPEN ORDER MENCUKUPI
      statusPengadaan = 'OPEN ORDER MENCUKUPI';
    }
  }

  // === MOVEMENT CLASSIFICATION (for Overview page) ===
  let movement;
  if(avg_usage === 0 && physical > 0){
    movement = 'DEAD STOCK';
  } else if(avg_usage > 0 && avg_usage < 10){
    movement = 'SLOW MOVING';
  } else if(avg_usage >= 10){
    movement = 'FAST MOVING';
  } else {
    movement = 'NO DATA';
  }

  return {
    ...r, 
    physicalStock: physical, 
    available, 
    gap, 
    stockStatus,
    statusPengadaan,
    movement,
    avg_usage
  };
}

function enrichAll(src){
  return src.map(computeRow);
}

function enrichAllV2(src){
  return src.map(computeRowV2);
}

function enrichAllV3(src){
  return src.map(computeRowV3);
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   LOAD
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
async function load(){
  D=await request('/api/data');
  console.log('Data loaded:', D.stock?.length||0, 'stock rows');
  populateFilters();
  const snap=latestSnapshot();
  const lastImport=D.imports.find(r=>r.status==='OK')?.stamp.replace('T',' ')||'-';
  $('syncinfo').textContent=`Snapshot: ${snap||'-'} | Update: ${lastImport}`;
  initialized=true;
  console.log('Calling render(), page:', page);
  render();
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   PANEL / TABLE / EMPTY helpers
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
const panel=(title,sub,body)=>
  `<section class="panel"><h2>${esc(title)}</h2>${sub?`<p class="hint">${esc(sub)}</p>`:''}${body}</section>`;
const empty=(t,icon='"­')=>
  `<div class="empty"><div class="empty-icon">${icon}</div>${esc(t)}</div>`;
const matlink=r=>`<button class="link" data-material="${esc(r.material)}">${esc(r.material)}</button>`;

function table(id,rows,cols,{paginate=true,pageSize=15}={}){
  let st=tables[id]??={p:1,sort:'',dir:1};
  exportSets[id]={rows,cols};
  let sorted=[...rows];
  if(st.sort){
    const key=st.sort;
    sorted.sort((a,b)=>{
      const x=a[key],y=b[key];
      return st.dir*(typeof x==='number'&&typeof y==='number'?x-y:
        String(x??'').localeCompare(String(y??''),'id',{numeric:true}));
    });
  }
  const max=Math.max(1,Math.ceil(sorted.length/pageSize));
  st.p=Math.min(max,Math.max(1,st.p));
  const start=paginate?(st.p-1)*pageSize:0;
  const visible=paginate?sorted.slice(start,start+pageSize):sorted;
  const nums=unique([1,max,st.p-1,st.p,st.p+1].filter(n=>n>=1&&n<=max)).map(Number).sort((a,b)=>a-b);
  return `
  <div class="toolbar"><span class="hint">${fmt(rows.length)} baris</span>
  </div>
  ${rows.length?`<div class="scroll"><table>
    <thead><tr>${cols.map(c=>`<th><button data-sort="${id}" data-key="${c[0]}">${esc(c[1])}${st.sort===c[0]?(st.dir===1?' ↑':' ↓'):''}</button></th>`).join('')}</tr></thead>
    <tbody>${visible.map(r=>`<tr>${cols.map(c=>`<td class="${c[0]==='description'?'desc':typeof r[c[0]]==='number'?'num':''}">${c[2]?c[2](r):esc(typeof r[c[0]]==='number'?fmt(r[c[0]]):r[c[0]]??'-')}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`:empty('Tidak ada data.')}
  ${paginate?`<div class="pager">
    <span class="hint">${rows.length?`${start+1}-${Math.min(start+pageSize,rows.length)} dari ${fmt(rows.length)}`:'0 baris'}</span>
    <div>${[['<<',1],['<',st.p-1],...nums.map(n=>[n,n]),['>',st.p+1],['>>',max]].map(([l,n])=>
      `<button class="${typeof l==='number'&&l===st.p?'':'secondary'}" data-table="${id}" data-page="${n}"
        ${(n<1||n>max||!rows.length||((l==='<<'||l==='>>')&&n===st.p))?'disabled':''}>${l}</button>`).join('')}
    </div></div>`:''}`;
}

function kpiBar(items){
  return `<div class="kpis">${items.map(([label,val,sub,color])=>`
    <div class="kpi" style="--c:${color||'#2563b9'}">
      <div class="lab">${esc(label)}</div>
      <strong>${esc(typeof val==='number'?fmt(val):val)}</strong>
      <small>${esc(sub||'')}</small>
    </div>`).join('')}</div>`;
}

function noDataPage(msg='Import ZSTOCK2 melalui Data Management.'){
  return panel('Belum Ada Data','',empty(msg,'"‚')+
    `<div class="section-actions"><button data-nav="data">Buka Data Management -></button></div>`);
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   A. OVERVIEW PAGE - INVENTORY CONTROL & MONITORING
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function overviewPage(){
  if(!D.stock.length)return noDataPage('Import file ZSTOCK2 untuk melihat Inventory Overview.');
  const snap=latestSnapshot();
  const all=applyFilters(D.stock);
  if(!all.length)return panel('Tidak Ada Data','Filter aktif tidak menghasilkan data.',empty('Coba ubah atau reset filter.','"'));

  /* Use V3 enrichment - same logic as Stock & Inventory Monitoring for consistency */
  const data=enrichAllV3(all);
  const totalMaterial=new Set(data.map(r=>r.material)).size;
  const total=data.length||1;

  /* â"€â"€ Stock Status counts (V3) â"€â"€ */
  const nAman          = data.filter(r=>r.stockStatus==='HEALTHY').length;
  const nBelowSafety   = data.filter(r=>r.stockStatus==='BELOW SAFETY').length;
  const nFullyReserved = data.filter(r=>r.stockStatus==='FULLY RESERVED').length;
  const nResvExceeds   = data.filter(r=>r.stockStatus==='RESERVATION EXCEEDS STOCK').length;
  const nZero          = data.filter(r=>r.stockStatus==='ZERO STOCK').length;
  const nNegative      = data.filter(r=>r.stockStatus==='NEGATIVE STOCK').length;
  const nIncomplete    = data.filter(r=>r.stockStatus==='DATA INCOMPLETE').length;

  /* â"€â"€ Status Pengadaan counts â"€â"€ */
  const nTidakPerlu  = data.filter(r=>r.statusPengadaan==='TIDAK PERLU PENGADAAN').length;
  const nBelumAda    = data.filter(r=>r.statusPengadaan==='BELUM ADA OPEN ORDER').length;
  const nTidakCukup  = data.filter(r=>r.statusPengadaan==='OPEN ORDER TIDAK CUKUP').length;
  const nMencukupi   = data.filter(r=>r.statusPengadaan==='OPEN ORDER MENCUKUPI').length;
  const nPdtBelum    = data.filter(r=>r.statusPengadaan==='PDT BELUM TERSEDIA').length;
  const nPdtTerlewat = data.filter(r=>r.statusPengadaan==='PDT TERLEWAT').length;
  const nDataOOBelum = data.filter(r=>r.statusPengadaan==='DATA OPEN ORDER BELUM TERSEDIA').length;

  /* â"€â"€ Material requiring attention (needs procurement action) â"€â"€ */
  const nAttention = nBelumAda + nTidakCukup + nPdtBelum + nPdtTerlewat;

  /* â"€â"€ Stock by UoM (never sum cross-UoM) â"€â"€ */
  const stockByUom=new Map();
  for(const r of data){
    if((r.stock||0)!==0){
      stockByUom.set(r.uom,(stockByUom.get(r.uom)||0)+r.stock);
    }
  }
  const uomEntries=[...stockByUom.entries()].sort((a,b)=>b[1]-a[1]);

  /* â"€â"€ SLOC â"€â"€ */
  const slocMats=new Map();
  for(const r of data){
    if(!slocMats.has(r.sloc))slocMats.set(r.sloc,new Set());
    slocMats.get(r.sloc).add(r.material);
  }
  const slocArr=[...slocMats.entries()].sort((a,b)=>b[1].size-a[1].size);

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     1. KPI SUMMARY - 6 cards
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const kpiHtml=`<div class="kpis kpis-overview">
    <div class="kpi kpi-clickable" data-filter="all" data-nav="monitor" style="--c:#2563b9">
      <div class="lab">Total Material</div>
      <strong>${fmt(totalMaterial)}</strong>
      <small>${fmt(total)} material-location records</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="zero" data-nav="monitor" style="--c:#c33443">
      <div class="lab">Zero Stock</div>
      <strong>${fmt(nZero)}</strong>
      <small>Unrestr. = 0   ${(nZero/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="below" data-nav="monitor" style="--c:#d97706">
      <div class="lab">Below Safety Stock</div>
      <strong>${fmt(nBelowSafety)}</strong>
      <small>Available positif tapi &lt; Safety   ${(nBelowSafety/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="reserved" data-nav="monitor" style="--c:#b66b08">
      <div class="lab">Fully Reserved</div>
      <strong>${fmt(nFullyReserved)}</strong>
      <small>Available = 0   ${(nFullyReserved/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="resv-exceeds" data-nav="monitor" style="--c:#ea580c">
      <div class="lab">Reservation Exceeds Stock</div>
      <strong>${fmt(nResvExceeds)}</strong>
      <small>Reservation &gt; Unrestr.   ${(nResvExceeds/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="belum-ada-oo" data-nav="monitor" style="--c:#a71d31">
      <div class="lab">Butuh Tindak Lanjut</div>
      <strong>${fmt(nAttention)}</strong>
      <small>Belum OO: ${fmt(nBelumAda)}   OO kurang: ${fmt(nTidakCukup)}   PDT: ${fmt(nPdtBelum+nPdtTerlewat)}</small>
    </div>
  </div>`;

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     2. INVENTORY HEALTH DISTRIBUTION (donut)
        Uses all 7 V3 stockStatus categories - no record is lost
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const healthData=[
    {label:'Healthy',                    n:nAman,          color:'#07865f'},
    {label:'Below Safety',            n:nBelowSafety,   color:'#d97706'},
    {label:'Fully Reserved',          n:nFullyReserved, color:'#b66b08'},
    {label:'Reservation Exceeds',     n:nResvExceeds,   color:'#ea580c'},
    {label:'Zero Stock',              n:nZero,          color:'#c33443'},
    {label:'Negative Stock',          n:nNegative,      color:'#8b0000'},
    {label:'Data Incomplete',         n:nIncomplete,    color:'#94a3b8'},
  ].filter(x=>x.n>0);

  // Verify totals match (all records accounted for)
  const healthSum=healthData.reduce((s,d)=>s+d.n,0);

  let offset=0;
  const radius=15.915;
  const circ=2*Math.PI*radius; // â‰ˆ 100 for stroke-dasharray % trick
  const donutSlices=healthData.map(d=>{
    const pct=(d.n/total*100);
    const dash=`${pct.toFixed(2)} ${(100-pct).toFixed(2)}`;
    const sl=`<circle cx="21" cy="21" r="${radius}" fill="none" stroke-width="6"
      stroke="${d.color}" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
    offset+=pct;
    return sl;
  }).join('');

  const donutLegend=healthData.map(d=>`
    <div class="donut-item">
      <span class="donut-dot" style="background:${d.color}"></span>
      <span class="donut-label">${esc(d.label)}</span>
      <span class="donut-val">${fmt(d.n)}</span>
      <span class="donut-pct">${(d.n/total*100).toFixed(1)}%</span>
    </div>`).join('');

  const donutChart=`<div class="donut-wrap">
    <div class="donut">
      <svg viewBox="0 0 42 42" transform="rotate(-90)">${donutSlices}</svg>
      <div style="position:absolute;inset:0;display:grid;place-items:center;text-align:center;pointer-events:none">
        <div>
          <div style="font-size:22px;font-weight:800;color:#17283e">${fmt(total)}</div>
          <div style="font-size:9px;color:var(--muted);margin-top:2px">Records</div>
          ${healthSum!==total?`<div style="font-size:9px;color:#c33443">âš  ${fmt(healthSum)}/${fmt(total)}</div>`:''}
        </div>
      </div>
    </div>
    <div class="donut-legend">${donutLegend}</div>
  </div>`;

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     3. MATERIAL DISTRIBUTION BY SLOC
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const maxM=slocArr.length?slocArr[0][1].size:1;
  const slocBars=slocArr.map(([sloc,mats])=>{
    const pct=maxM>0?(mats.size/maxM*100):0;
    const share=(mats.size/totalMaterial*100).toFixed(1);
    return `<div class="barrow-wide">
      <span style="font-weight:650;font-size:12px;min-width:60px">
        <button class="link" data-sloc-filter="${esc(sloc)}">${esc(sloc)}</button>
      </span>
      <div class="track"><div class="fill fill-blue" style="width:${pct.toFixed(1)}%"></div></div>
      <span style="text-align:right;font-size:12px;min-width:70px">
        <b>${fmt(mats.size)}</b> <small style="color:var(--muted)">${share}%</small>
      </span>
    </div>`;
  }).join('');

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     4. STOCK HEALTH COMPARISON BY SLOC
        Stacked horizontal bar - V3 categories
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const slocHealthBars=slocArr.map(([sloc])=>{
    const sd=data.filter(r=>r.sloc===sloc);
    const st=sd.length||1;
    const c={
      aman:    sd.filter(r=>r.stockStatus==='HEALTHY').length,
      below:   sd.filter(r=>r.stockStatus==='BELOW SAFETY').length,
      resv:    sd.filter(r=>r.stockStatus==='FULLY RESERVED').length,
      rexc:    sd.filter(r=>r.stockStatus==='RESERVATION EXCEEDS STOCK').length,
      zero:    sd.filter(r=>r.stockStatus==='ZERO STOCK').length,
      neg:     sd.filter(r=>r.stockStatus==='NEGATIVE STOCK').length,
      inc:     sd.filter(r=>r.stockStatus==='DATA INCOMPLETE').length,
    };
    const bar=`<div class="stacked-bar-h" style="height:18px">
      ${c.aman >0?`<span class="fill-green"   style="width:${(c.aman/st*100).toFixed(1)}%"  title="Aman: ${c.aman}"></span>`:''}
      ${c.below>0?`<span class="fill-yellow"  style="width:${(c.below/st*100).toFixed(1)}%" title="Below Safety: ${c.below}"></span>`:''}
      ${c.resv >0?`<span class="fill-orange"  style="width:${(c.resv/st*100).toFixed(1)}%"  title="Fully Reserved: ${c.resv}"></span>`:''}
      ${c.rexc >0?`<span class="fill-orange2" style="width:${(c.rexc/st*100).toFixed(1)}%"  title="Resv Exceeds: ${c.rexc}"></span>`:''}
      ${c.zero >0?`<span class="fill-red"     style="width:${(c.zero/st*100).toFixed(1)}%"  title="Zero Stock: ${c.zero}"></span>`:''}
      ${c.neg  >0?`<span class="fill-darkred" style="width:${(c.neg/st*100).toFixed(1)}%"   title="Negative: ${c.neg}"></span>`:''}
      ${c.inc  >0?`<span class="fill-gray"    style="width:${(c.inc/st*100).toFixed(1)}%"   title="Incomplete: ${c.inc}"></span>`:''}
    </div>`;
    return `<div class="barrow-stacked">
      <span style="font-weight:650;font-size:12px;min-width:65px">${esc(sloc)}</span>
      ${bar}
      <span style="font-size:11px;color:var(--muted);min-width:55px;text-align:right">${fmt(st)} items</span>
    </div>`;
  }).join('');

  const slocHealthLegend=`<div class="health-badges-inline" style="margin-bottom:10px">
    <div class="health-badge hb-green"><small>Healthy</small></div>
    <div class="health-badge hb-yellow"><small>Below Safety</small></div>
    <div class="health-badge hb-orange"><small>Fully Reserved</small></div>
    <div class="health-badge hb-orange2"><small>Resv Exceeds</small></div>
    <div class="health-badge hb-red"><small>Zero</small></div>
    <div class="health-badge hb-darkred"><small>Negative</small></div>
  </div>`;

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     5. STOCK DISTRIBUTION BY UoM
        Never sum across different units
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const maxUomStock=uomEntries.length?Math.abs(uomEntries[0][1]):1;
  const uomRows=uomEntries.slice(0,12).map(([uom,qty])=>{
    const pct=(Math.abs(qty)/maxUomStock*100).toFixed(1);
    const nMat=data.filter(r=>r.uom===uom&&(r.stock||0)!==0).length;
    return `<div class="barrow-wide">
      <span style="font-weight:700;font-size:12px;min-width:45px">${esc(uom)}</span>
      <div class="track"><div class="fill fill-blue" style="width:${pct}%"></div></div>
      <span style="text-align:right;font-size:12px;min-width:130px">
        <b>${fmt(qty)}</b> <small style="color:var(--muted)">${esc(uom)}   ${fmt(nMat)} material</small>
      </span>
    </div>`;
  }).join('');

  const uomNote=uomEntries.length>12
    ?`<p class="hint" style="margin-top:8px">+${uomEntries.length-12} satuan lainnya tidak ditampilkan.</p>`:'';

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     6. PROCUREMENT MONITORING
        Status Pengadaan breakdown
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  const procItems=[
    {label:'Belum Ada Open Order',           n:nBelumAda,    color:'#c33443', icon:'"´', tip:'Gap > 0, belum ada OO sama sekali'},
    {label:'Open Order Tidak Cukup',         n:nTidakCukup,  color:'#dc2626', icon:'', tip:'OO ada tapi kuantitas < Stock Gap'},
    {label:'PDT Belum Tersedia',             n:nPdtBelum,    color:'#ca8a04', icon:'🟡', tip:'OO mencukupi tapi tanggal PDT kosong'},
    {label:'PDT Terlewat',                   n:nPdtTerlewat, color:'#b91c1c', icon:'🔴', tip:'PDT sudah lewat, barang belum masuk'},
    {label:'Open Order Mencukupi',           n:nMencukupi,   color:'#07865f', icon:'🟢', tip:'OO >= Gap, PDT tersedia dan belum lewat'},
    {label:'Tidak Perlu Pengadaan',          n:nTidakPerlu,  color:'#64748b', icon:'✓', tip:'Stock Gap = 0'},
    {label:'Data OO Belum Tersedia',         n:nDataOOBelum, color:'#94a3b8', icon:'⚫', tip:'Informasi Open Order tidak dapat divalidasi'},
  ];

  const procCards=procItems.filter(p=>p.n>0).map(p=>`
    <div class="proc-card" title="${esc(p.tip)}">
      <div class="proc-icon">${p.icon}</div>
      <div class="proc-body">
        <div class="proc-label">${esc(p.label)}</div>
        <div class="proc-count" style="color:${p.color}">${fmt(p.n)}</div>
        <div class="proc-pct">${(p.n/total*100).toFixed(1)}% material</div>
      </div>
    </div>`).join('');

  const pdtNote=`<div style="background:#fffbea;border:1px solid #f5d76e;border-radius:7px;padding:9px 12px;margin-top:12px;font-size:11px;color:#7a5c00">
    <b>Catatan:</b> Status PDT Terlewat dan Open Order Mencukupi memerlukan kolom PDT pada export SAP ZSTOCK2.
    Saat ini kolom PDT belum tersedia sehingga seluruh OO yang mencukupi masuk kategori <i>PDT Belum Tersedia</i>.
  </div>`;

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     7. MATERIAL REQUIRING ATTENTION
        V3 priority order - no double-count with UoM caveat
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
  // Priority score function (lower = more urgent)
  function attPriority(r){
    const sp=r.statusPengadaan;
    const ss=r.stockStatus;
    if(ss==='NEGATIVE STOCK')                               return 0;
    if(ss==='RESERVATION EXCEEDS STOCK'&&sp==='BELUM ADA OPEN ORDER') return 1;
    if(ss==='RESERVATION EXCEEDS STOCK'&&sp==='OPEN ORDER TIDAK CUKUP') return 2;
    if(ss==='ZERO STOCK'&&sp==='BELUM ADA OPEN ORDER')      return 3;
    if(ss==='ZERO STOCK'&&sp==='OPEN ORDER TIDAK CUKUP')    return 4;
    if(ss==='FULLY RESERVED'&&sp==='BELUM ADA OPEN ORDER')  return 5;
    if(ss==='FULLY RESERVED'&&sp==='OPEN ORDER TIDAK CUKUP')return 6;
    if(ss==='BELOW SAFETY'&&sp==='BELUM ADA OPEN ORDER')    return 7;
    if(ss==='BELOW SAFETY'&&sp==='OPEN ORDER TIDAK CUKUP')  return 8;
    if(sp==='PDT TERLEWAT')                                  return 9;
    if(sp==='PDT BELUM TERSEDIA')                            return 10;
    if(ss==='ZERO STOCK')                                    return 11; // zero but has OO or no need
    if(ss==='FULLY RESERVED')                                return 12;
    if(ss==='RESERVATION EXCEEDS STOCK')                     return 13;
    if(ss==='BELOW SAFETY')                                  return 14;
    return 99;
  }

  // Exclude: AMAN, Tidak Perlu Pengadaan (unless zero/reserved)
  const attData=data
    .filter(r=>{
      if(r.stockStatus==='HEALTHY'&&r.statusPengadaan==='TIDAK PERLU PENGADAAN') return false;
      // Exclude zero stock with no reservation, no safety, no avg_usage (truly idle)
      if(r.stockStatus==='ZERO STOCK'&&!r.reservation&&!r.safety&&!(r.avg_usage>0)) return false;
      return attPriority(r)<99;
    })
    .sort((a,b)=>attPriority(a)-attPriority(b)||(b.gap??0)-(a.gap??0))
    .slice(0,15);

  const attTable=attData.length?table('ov-attention',attData,[
    ['material','Material',matlink],
    ['description','Deskripsi'],
    ['sloc','SLoc'],
    ['uom','UoM'],
    ['available','Avail. Stock',r=>r.available!=null
      ?`<span style="color:${r.available>0?'#07865f':r.available===0?'#b66b08':'#c33443'};font-weight:600">${fmt(r.available)}</span>`
      :'-'],
    ['safety','Safety Stk'],
    ['gap','Stock Gap',r=>r.gap!=null
      ?`<span style="color:${r.gap>0?'#d97706':'#64748b'};font-weight:600">${fmt(r.gap)}</span>`:'-'],
    ['open_order','Open Order'],
    ['stockStatus','Stock Status',r=>stockStatusBadge(r.stockStatus)],
    ['statusPengadaan','Status Pengadaan',r=>statusPengadaanBadge(r)],
  ],{paginate:false,pageSize:15})
  :empty('Tidak ada material yang memerlukan perhatian.');

  const viewAllBtn=`<div class="section-actions" style="margin-top:10px">
    <button data-nav="monitor">Lihat Semua Material -></button>
  </div>`;

  /* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
     ASSEMBLE LAYOUT
     â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */

  /* ── 8. TOP 10 MATERIAL BY AVG USAGE (with SLOC selector) ── */
  const top10Sloc = monSlocFilter||'';
  const top10Source = top10Sloc ? data.filter(r=>r.sloc===top10Sloc) : data;

  const matAvgMap=new Map();
  for(const r of top10Source){
    const avg=r.avg_usage||0;
    if(!matAvgMap.has(r.material)||matAvgMap.get(r.material).avg_usage<avg)
      matAvgMap.set(r.material,r);
  }
  const top10Rows=[...matAvgMap.values()]
    .filter(r=>(r.avg_usage||0)>0)
    .sort((a,b)=>(b.avg_usage||0)-(a.avg_usage||0))
    .slice(0,10);

  const maxAvg=top10Rows.length?top10Rows[0].avg_usage:1;
  const slocOptsTop=unique(data.map(r=>r.sloc))
    .map(s=>`<option value="${esc(s)}" ${s===top10Sloc?'selected':''}>${esc(s)}</option>`).join('');

  const top10AvgUsageHtml=`
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
      <label style="font-size:12px;color:var(--muted);font-weight:600">Filter SLOC:</label>
      <select id="ov-top10-sloc" style="font-size:12px;min-width:130px">
        <option value="" ${!top10Sloc?'selected':''}>Semua SLOC</option>
        ${slocOptsTop}
      </select>
      <span class="hint">${fmt(top10Rows.length)} material &middot; ${esc(top10Sloc||'Semua SLOC')}</span>
    </div>
    ${top10Rows.length?`<div class="top10-grid">${top10Rows.map((r,i)=>{
      const pct=((r.avg_usage||0)/maxAvg*100).toFixed(1);
      const rankBg = i===0?'linear-gradient(135deg, #fbbf24 0%, #f59e0b 100%)':
                     i===1?'linear-gradient(135deg, #94a3b8 0%, #64748b 100%)':
                     i===2?'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)':
                     'linear-gradient(135deg, #2563b9 0%, #1d4ed8 100%)';
      return `<div class="top10-card">
        <div class="top10-rank" style="background:${rankBg}">#${i+1}</div>
        <div class="top10-content">
          <div class="top10-header">
            <button class="link top10-material" data-material="${esc(r.material)}">${esc(r.material)}</button>
            <span class="top10-sloc">SLOC ${esc(r.sloc)}</span>
          </div>
          <div class="top10-desc">${esc(r.description||'No description')}</div>
          <div class="top10-bar-container">
            <div class="top10-bar">
              <div class="top10-bar-fill" style="width:${pct}%"></div>
            </div>
            <span class="top10-value">${fmt(r.avg_usage)} <span class="top10-unit">${esc(r.uom)}/periode</span></span>
          </div>
        </div>
      </div>`;
    }).join('')}</div>`:`<div class="empty" style="padding:16px 0"><div class="empty-icon">📊</div>Tidak ada avg usage > 0 pada filter ini.</div>`}`;

  return kpiHtml+`
    <div class="grid2">
      ${panel('Inventory Health Distribution',
        `Total ${fmt(total)} material-location records   Snapshot: ${snap}`,
        donutChart)}
      ${panel('Material Distribution by Storage Location',
        'Jumlah material unik per gudang. Klik nama SLOC untuk filter.',
        slocBars||empty('Belum ada data SLOC.'))}
    </div>

    ${panel('Stock Health Comparison by SLOC',
      'Distribusi kondisi stok per gudang. Hover untuk detail.',
      slocHealthLegend+slocHealthBars)}

    ${panel('Top 10 Material Tertinggi Avg Usage',
      '10 material dengan rata-rata pemakaian tertinggi berdasarkan Avg Usg Qt. Gunakan selector SLOC untuk membandingkan antar gudang.',
      top10AvgUsageHtml)}

        ${panel('Material Requiring Attention',
      `Top ${attData.length} material berdasarkan prioritas pengadaan. Material Healthy dan tidak ada kebutuhan tidak ditampilkan.`,
      attTable+viewAllBtn)}`;
}
/* ══════════════════════════════════════════
   B. STOCK & INVENTORY MONITORING - COMPLETE WITH ALL SAP COLUMNS (V3)
   ══════════════════════════════════════════ */
function stockMonitoringPage(){
  if(!D.stock.length)return noDataPage('Import file ZSTOCK2 untuk melihat Stock & Inventory Monitoring.');
  const snap=latestSnapshot();
  const all=applyFilters(D.stock);
  if(!all.length)return panel('Tidak Ada Data','Filter aktif tidak menghasilkan data.',empty('Coba ubah atau reset filter.','"'));

  const data=enrichAllV3(all);
  const totalMaterial=new Set(data.map(r=>r.material)).size;
  const total=data.length||1;

  /* â"€â"€ Stock Status counts (dari seluruh data) â"€â"€ */
  const ssCounts={
    'HEALTHY':                      data.filter(r=>r.stockStatus==='HEALTHY').length,
    'BELOW SAFETY':              data.filter(r=>r.stockStatus==='BELOW SAFETY').length,
    'FULLY RESERVED':            data.filter(r=>r.stockStatus==='FULLY RESERVED').length,
    'RESERVATION EXCEEDS STOCK': data.filter(r=>r.stockStatus==='RESERVATION EXCEEDS STOCK').length,
    'ZERO STOCK':                data.filter(r=>r.stockStatus==='ZERO STOCK').length,
    'NEGATIVE STOCK':            data.filter(r=>r.stockStatus==='NEGATIVE STOCK').length,
    'DATA INCOMPLETE':           data.filter(r=>r.stockStatus==='DATA INCOMPLETE').length,
  };

  /* â"€â"€ Subset setelah filter Stock Status diterapkan (untuk hitung SP counts) â"€â"€ */
  const afterSS = monStatusFilter ? data.filter(r=>r.stockStatus===monStatusFilter) : data;

  /* â"€â"€ Status Pengadaan counts (dari afterSS - dependent) â"€â"€ */
  function spCount(val){ 
    let subset = monStatusFilter ? data.filter(r=>r.stockStatus===monStatusFilter) : data;
    if(monSlocFilter) subset = subset.filter(r=>r.sloc===monSlocFilter);
    return subset.filter(r=>r.statusPengadaan===val).length; 
  }
  const spCounts={
    'TIDAK PERLU PENGADAAN':          spCount('TIDAK PERLU PENGADAAN'),
    'BELUM ADA OPEN ORDER':           spCount('BELUM ADA OPEN ORDER'),
    'OPEN ORDER TIDAK CUKUP':         spCount('OPEN ORDER TIDAK CUKUP'),
    'OPEN ORDER MENCUKUPI':           spCount('OPEN ORDER MENCUKUPI'),
    'PDT BELUM TERSEDIA':             spCount('PDT BELUM TERSEDIA'),
    'PDT TERLEWAT':                   spCount('PDT TERLEWAT'),
    'DATA OPEN ORDER BELUM TERSEDIA': spCount('DATA OPEN ORDER BELUM TERSEDIA'),
  };

  /* â"€â"€ KPIs (selalu dari seluruh data, tidak terpengaruh filter lokal) â"€â"€ */
  const nAman=ssCounts['HEALTHY'], nBelowSafety=ssCounts['BELOW SAFETY'],
        nFullyReserved=ssCounts['FULLY RESERVED'], nResvExceeds=ssCounts['RESERVATION EXCEEDS STOCK'],
        nZero=ssCounts['ZERO STOCK'], nNegative=ssCounts['NEGATIVE STOCK'],
        nIncomplete=ssCounts['DATA INCOMPLETE'];
  const nBelumAda=data.filter(r=>r.statusPengadaan==='BELUM ADA OPEN ORDER').length;
  const nTidakCukup=data.filter(r=>r.statusPengadaan==='OPEN ORDER TIDAK CUKUP').length;
  const nPdtBelum=data.filter(r=>r.statusPengadaan==='PDT BELUM TERSEDIA').length;

  const kpiHtml=`<div class="kpis kpis-monitoring">
    <div class="kpi kpi-clickable" data-filter="all" style="--c:#2563b9">
      <div class="lab">Total Material</div><strong>${fmt(totalMaterial)}</strong>
      <small>${fmt(data.length)} records</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="aman" style="--c:#07865f">
      <div class="lab">Healthy</div><strong>${fmt(nAman)}</strong>
      <small>${(nAman/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="below" style="--c:#d97706">
      <div class="lab">Below Safety</div><strong>${fmt(nBelowSafety)}</strong>
      <small>${(nBelowSafety/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="reserved" style="--c:#b66b08">
      <div class="lab">Fully Reserved</div><strong>${fmt(nFullyReserved)}</strong>
      <small>${(nFullyReserved/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="zero" style="--c:#c33443">
      <div class="lab">Zero Stock</div><strong>${fmt(nZero)}</strong>
      <small>${(nZero/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="belum-ada-oo" style="--c:#a71d31">
      <div class="lab">Belum Ada OO</div><strong>${fmt(nBelumAda)}</strong>
      <small>${(nBelumAda/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="oo-tidak-cukup" style="--c:#dc2626">
      <div class="lab">OO Tidak Cukup</div><strong>${fmt(nTidakCukup)}</strong>
      <small>${(nTidakCukup/total*100).toFixed(1)}%</small>
    </div>
    <div class="kpi kpi-clickable" data-filter="pdt-belum" style="--c:#ca8a04">
      <div class="lab">PDT Belum Tersedia</div><strong>${fmt(nPdtBelum)}</strong>
      <small>${(nPdtBelum/total*100).toFixed(1)}%</small>
    </div>
  </div>`;

  /* â"€â"€ Status Bar â"€â"€ */
  const statusBar=`<div class="status-overview">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <h3 style="margin:0">Stock Status Distribution</h3>
      <button class="btn-secondary btn-sm" data-show-formula style="font-size:11px;padding:5px 10px">
        <span style="margin-right:4px">â„¹ï¸</span> Formula Guide
      </button>
    </div>
    <div class="stacked-bar-h" style="height:32px;border-radius:8px">
      ${nAman>0?`<span class="fill-green"   style="width:${(nAman/total*100).toFixed(1)}%"         title="Aman: ${nAman}"></span>`:''}
      ${nBelowSafety>0?`<span class="fill-yellow"  style="width:${(nBelowSafety/total*100).toFixed(1)}%"   title="Below Safety: ${nBelowSafety}"></span>`:''}
      ${nFullyReserved>0?`<span class="fill-orange"  style="width:${(nFullyReserved/total*100).toFixed(1)}%" title="Fully Reserved: ${nFullyReserved}"></span>`:''}
      ${nResvExceeds>0?`<span class="fill-orange2" style="width:${(nResvExceeds/total*100).toFixed(1)}%"  title="Resv Exceeds: ${nResvExceeds}"></span>`:''}
      ${nZero>0?`<span class="fill-red"     style="width:${(nZero/total*100).toFixed(1)}%"          title="Zero Stock: ${nZero}"></span>`:''}
      ${nNegative>0?`<span class="fill-darkred" style="width:${(nNegative/total*100).toFixed(1)}%"      title="Negative: ${nNegative}"></span>`:''}
      ${nIncomplete>0?`<span class="fill-gray"    style="width:${(nIncomplete/total*100).toFixed(1)}%"    title="Incomplete: ${nIncomplete}"></span>`:''}
    </div>
    <div class="status-legend">
      <span class="legend-item"><span class="dot" style="background:#07865f"></span>Healthy (${nAman})</span>
      <span class="legend-item"><span class="dot" style="background:#d97706"></span>Below Safety (${nBelowSafety})</span>
      <span class="legend-item"><span class="dot" style="background:#b66b08"></span>Fully Reserved (${nFullyReserved})</span>
      ${nResvExceeds>0?`<span class="legend-item"><span class="dot" style="background:#ea580c"></span>Resv Exceeds (${nResvExceeds})</span>`:''}
      <span class="legend-item"><span class="dot" style="background:#c33443"></span>Zero Stock (${nZero})</span>
      ${nNegative>0?`<span class="legend-item"><span class="dot" style="background:#8b0000"></span>Negative (${nNegative})</span>`:''}
      ${nIncomplete>0?`<span class="legend-item"><span class="dot" style="background:#94a3b8"></span>Incomplete (${nIncomplete})</span>`:''}
    </div>
  </div>`;

  /* â"€â"€ Apply both filters (AND logic) â"€â"€ */
  const filtered=data.filter(r=>{
    if(monStatusFilter    && r.stockStatus     !==monStatusFilter)    return false;
    if(monPengadaanFilter && r.statusPengadaan !==monPengadaanFilter) return false;
    if(monSlocFilter      && r.sloc            !==monSlocFilter)      return false;
    return true;
  });

  /* â"€â"€ Active filter chips â"€â"€ */
  const chips=[];
  if(monStatusFilter)    chips.push(`<span class="filter-chip">${esc(monStatusFilter)} <button onclick="monStatusFilter='';monPengadaanFilter='';tables={};go('monitor')" title="Hapus filter Stock Status">Ã-</button></span>`);
  if(monPengadaanFilter) chips.push(`<span class="filter-chip">${esc(monPengadaanFilter)} <button onclick="monPengadaanFilter='';tables={};go('monitor')" title="Hapus filter Status Pengadaan">Ã-</button></span>`);
  if(monSlocFilter)      chips.push(`<span class="filter-chip">SLOC: ${esc(monSlocFilter)} <button onclick="monSlocFilter='';tables={};go('monitor')" title="Hapus filter SLOC">Ã-</button></span>`);
  const chipBar=chips.length
    ?`<div class="filter-chips">
        <span style="font-size:11px;color:#64748b">Filter aktif:</span>
        ${chips.join('')}
        <button class="filter-chip-reset" onclick="monStatusFilter='';monPengadaanFilter='';monSlocFilter='';tables={};go('monitor')">â†º Reset semua</button>
      </div>`
    :'';

  /* â"€â"€ Helper: option with count - only emit if n > 0 â"€â"€ */
  const opt=(val,label,n,sel)=>n>0?`<option value="${esc(val)}" ${sel?'selected':''}>${esc(label)} (${fmt(n)})</option>`:'';

  /* â"€â"€ Dependent SP dropdown: build options from afterSS counts only â"€â"€ */
  // Auto-reset pengadaan filter if it no longer appears in dependent list
  const spAvailable=Object.keys(spCounts).filter(k=>spCounts[k]>0);
  const spSel=spAvailable.includes(monPengadaanFilter)?monPengadaanFilter:'';
  
  // Calculate total for "Semua Status Pengadaan" dropdown
  let totalAfterSSandSLOC = monStatusFilter ? data.filter(r=>r.stockStatus===monStatusFilter) : data;
  if(monSlocFilter) totalAfterSSandSLOC = totalAfterSSandSLOC.filter(r=>r.sloc===monSlocFilter);

  /* â"€â"€ Toolbar â"€â"€ */
  const spLabel=monStatusFilter
    ?`Status Pengadaan -> ${esc(monStatusFilter)}`
    :'Status Pengadaan';

  const toolbar=`<div class="toolbar toolbar-expanded">
    <div class="filter-row">
      <input type="text" id="mon-search" placeholder="Cari nomor atau deskripsi material..." value="">
      <div class="filter-group">
        <label class="filter-label">Stock Status</label>
        <select id="mon-stock-status" title="Filter kondisi persediaan fisik">
          <option value="" ${!monStatusFilter?'selected':''}>Semua Stock Status (${fmt(data.length)})</option>
          ${opt('HEALTHY',                    'Healthy',                   ssCounts['HEALTHY'],       monStatusFilter==='HEALTHY')}
          ${opt('BELOW SAFETY',              'Below Safety Stock',         ssCounts['BELOW SAFETY'],  monStatusFilter==='BELOW SAFETY')}
          ${opt('FULLY RESERVED',            'Fully Reserved',             ssCounts['FULLY RESERVED'],monStatusFilter==='FULLY RESERVED')}
          ${opt('RESERVATION EXCEEDS STOCK', 'Reservation Exceeds Stock',  ssCounts['RESERVATION EXCEEDS STOCK'],monStatusFilter==='RESERVATION EXCEEDS STOCK')}
          ${opt('ZERO STOCK',                'Zero Stock',                 ssCounts['ZERO STOCK'],    monStatusFilter==='ZERO STOCK')}
          ${opt('NEGATIVE STOCK',            'Negative Stock',             ssCounts['NEGATIVE STOCK'],monStatusFilter==='NEGATIVE STOCK')}
          ${opt('DATA INCOMPLETE',           'Data Incomplete',            ssCounts['DATA INCOMPLETE'],monStatusFilter==='DATA INCOMPLETE')}
        </select>
      </div>
      <div class="filter-group">
        <label class="filter-label">${spLabel}</label>
        <select id="mon-pengadaan-status" title="Filter kondisi pesanan - mengikuti Stock Status yang dipilih"
          ${!monStatusFilter&&spAvailable.length===0?'disabled':''}>
          <option value="" ${!spSel?'selected':''}>Semua Status Pengadaan (${fmt(totalAfterSSandSLOC.length)})</option>
          ${opt('TIDAK PERLU PENGADAAN',          'Tidak Perlu Pengadaan',       spCounts['TIDAK PERLU PENGADAAN'],          spSel==='TIDAK PERLU PENGADAAN')}
          ${opt('BELUM ADA OPEN ORDER',           'Belum Ada Open Order',        spCounts['BELUM ADA OPEN ORDER'],           spSel==='BELUM ADA OPEN ORDER')}
          ${opt('OPEN ORDER TIDAK CUKUP',         'Open Order Tidak Cukup',      spCounts['OPEN ORDER TIDAK CUKUP'],         spSel==='OPEN ORDER TIDAK CUKUP')}
          ${opt('OPEN ORDER MENCUKUPI',           'Open Order Mencukupi',        spCounts['OPEN ORDER MENCUKUPI'],           spSel==='OPEN ORDER MENCUKUPI')}
          ${opt('PDT BELUM TERSEDIA',             'PDT Belum Tersedia',          spCounts['PDT BELUM TERSEDIA'],             spSel==='PDT BELUM TERSEDIA')}
          ${opt('PDT TERLEWAT',                   'PDT Terlewat',                spCounts['PDT TERLEWAT'],                   spSel==='PDT TERLEWAT')}
          ${opt('DATA OPEN ORDER BELUM TERSEDIA', 'Data OO Belum Tersedia',      spCounts['DATA OPEN ORDER BELUM TERSEDIA'], spSel==='DATA OPEN ORDER BELUM TERSEDIA')}
        </select>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px">
      <span class="hint">${fmt(filtered.length)} dari ${fmt(data.length)} records ditampilkan${chips.length?`   <span style="color:#1d4ed8;font-weight:600">${chips.length} filter aktif</span>`:''}</span>
    </div>
  </div>${chipBar}`;

  /* â"€â"€ Table columns â"€â"€ */
  const cols=[
    ['material','Material',matlink],
    ['description','Material Description'],
    ['sloc','SLoc'],
    ['uom','BUn'],
    ['stock','Unrestr.'],
    ['reservation','Res.qty.'],
    ['resv_trans','Resv.Trans'],
    ['open_order','Open Order'],
    ['safety','Safety Stk'],
    ['avg_usage','Avg Usq Qt'],
    ['mtype','MTyp'],
    ['matl_group','Matl Group'],
    ['mrpc','MRPC'],
    ['pgr','PGr'],
    ['available','Available Stock',r=>r.available!=null
      ?`<span style="color:${r.available>0?'#07865f':r.available===0?'#b66b08':'#c33443'};font-weight:600">${fmt(r.available)}</span>`
      :'-'],
    ['gap','Stock Gap',r=>r.gap!=null
      ?`<span style="color:${r.gap>0?'#d97706':'#64748b'};font-weight:600">${fmt(r.gap)}</span>`
      :'-'],
    ['stockStatus','Stock Status',r=>stockStatusBadge(r.stockStatus)],
    ['statusPengadaan','Status Pengadaan',r=>statusPengadaanBadge(r)],
  ];

  const noteHtml=`<div style="background:#fffbea;border:1px solid #f5d76e;border-radius:7px;padding:10px 12px;margin-top:12px;font-size:11px;color:#7a5c00">
    <b>Note:</b> Kolom yang tidak tersedia dalam ZSTOCK2: Blocked, Sisa PR, PR Qty, PO Qty, Prod Orde, PDT, Clt, SL, Vendor, Kurang Or, Amount, Strength.
    Untuk informasi lengkap, pastikan export SAP ZSTOCK2 menyertakan kolom-kolom tersebut.
  </div>`;

  return kpiHtml+statusBar+panel('Material Stock Details - Complete SAP Data',
    `Snapshot: ${snap}   Menampilkan seluruh kolom SAP yang tersedia plus 4 kolom analisis`,
    toolbar+table('stockmon',filtered,cols)+noteHtml);
}

/* Stock Status Badge */
function stockStatusBadge(status){
  const map={
    'HEALTHY':                    {cls:'green',      title:'Available Stock mencukupi atau melebihi Safety Stock'},
    'BELOW SAFETY':               {cls:'yellow',     title:'Available Stock di bawah Safety Stock'},
    'FULLY RESERVED':             {cls:'orange',     title:'Physical Stock > 0 tetapi Available Stock = 0'},
    'RESERVATION EXCEEDS STOCK':  {cls:'orange2',    title:'Reservation melebihi Physical Stock (Available Stock negatif)'},
    'ZERO STOCK':                 {cls:'red',        title:'Physical Stock = 0'},
    'NEGATIVE STOCK':             {cls:'darkred',    title:'Physical Stock < 0 - Periksa pencatatan SAP'},
    'DATA INCOMPLETE':            {cls:'gray',       title:'Data penting tidak tersedia'},
  };
  const info=map[status]||{cls:'gray',title:status};
  return `<span class="pill ${info.cls}" title="${esc(info.title)}">${esc(status)}</span>`;
}

/* Status Pengadaan Badge - receives full row to allow context-aware tooltip */
function statusPengadaanBadge(r){
  const status = typeof r === 'string' ? r : r.statusPengadaan;
  const stockSt = typeof r === 'object' ? r.stockStatus : '';
  const map={
    'TIDAK PERLU PENGADAAN':          {cls:'green',  title:'Stock Gap = 0, tidak perlu pengadaan'},
    'BELUM ADA OPEN ORDER':           {cls:'red',    title:'Stock Gap > 0 tetapi belum ada Open Order'},
    'OPEN ORDER TIDAK CUKUP':         {cls:'red',    title:'Open Order < Stock Gap, perlu tambahan pengadaan'},
    'OPEN ORDER MENCUKUPI':           {cls:'yellow', title:'Open Order ≥ Gap, PDT tersedia dan belum lewat'},
    'PDT BELUM TERSEDIA':             {cls:'orange', title:'Open Order mencukupi tetapi tanggal PDT belum tersedia'},
    'PDT TERLEWAT':                   {cls:'red',    title:'PDT sudah terlewat, barang belum diterima'},
    'DATA OPEN ORDER BELUM TERSEDIA': {cls:'gray',   title:'Informasi Open Order tidak tersedia'},
  };
  const info=map[status]||{cls:'gray',title:status};
  // Context-aware tooltip for Fully Reserved with zero gap
  let title=info.title;
  if(status==='TIDAK PERLU PENGADAAN'&&(stockSt==='FULLY RESERVED'||stockSt==='RESERVATION EXCEEDS STOCK')){
    title='Gap = 0 berdasarkan parameter Safety Stock. Namun tidak ada stok bebas - semua stok sudah direservasi.';
  }
  return `<span class="pill ${info.cls}" title="${esc(title)}">${esc(status)}</span>`;
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   C. STOCK ALERT & URGENCY
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function stockUrgencyPage(){
  if(!D.stock.length)return noDataPage();
  const snap=latestSnapshot();
  const all=applyFilters(D.stock);
  if(!all.length)return panel('Tidak Ada Data','',empty('Reset filter.','"'));

  const data=enrichAll(all);

  /* KPI */
  const nMendesak  =data.filter(r=>r.urgency==='MENDESAK').length;
  const nFollowUp  =data.filter(r=>r.urgency.startsWith('FOLLOW UP')).length;
  const nAman      =data.filter(r=>r.urgency==='AMAN').length;
  const nZero      =data.filter(r=>r.urgency==='ZERO STOCK').length;
  const nInc       =data.filter(r=>r.urgency==='DATA BELUM LENGKAP').length;
  // Total Stock Gap per UoM (sum gap where gap > 0)
  const gapByUom=new Map();
  for(const r of data) if(r.gap>0) gapByUom.set(r.uom,(gapByUom.get(r.uom)||0)+r.gap);
  const topGap=[...gapByUom.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3);

  const kpiHtml=`<div class="kpis">
    <div class="kpi" style="--c:#c33443">
      <div class="lab">Mendesak</div><strong>${fmt(nMendesak)}</strong>
      <small>Open Order ≤ Stock Gap</small>
    </div>
    <div class="kpi" style="--c:#b66b08">
      <div class="lab">Follow Up</div><strong>${fmt(nFollowUp)}</strong>
      <small>Open Order ada - cek tanggal</small>
    </div>
    <div class="kpi" style="--c:#07865f">
      <div class="lab">Aman</div><strong>${fmt(nAman)}</strong>
      <small>Available ≥ Safety Stock</small>
    </div>
    <div class="kpi" style="--c:#c33443">
      <div class="lab">Stock Kosong</div><strong>${fmt(nZero)}</strong>
      <small>Stok ≤ 0 atau Available ≤ 0</small>
    </div>
    <div class="kpi" style="--c:#2563b9">
      <div class="lab">Total Stock Gap</div>
      <strong>${topGap.length?fmt(topGap[0][1]):'0'}</strong>
      <div class="kpi-sub">${topGap.map(([u,v])=>`<span>${fmt(v)} <b>${esc(u)}</b></span>`).join('')||'<span>Tidak ada gap</span>'}</div>
    </div>
    <div class="kpi" style="--c:#64748b">
      <div class="lab">Incomplete Data</div><strong>${fmt(nInc)}</strong>
      <small>Safety Stock tidak tersedia</small>
    </div>
  </div>`;

  /* Priority sort: 0=ZERO STOCK, 1=MENDESAK, 2=FOLLOW UP, 3=DATA BELUM LENGKAP, 4=AMAN */
  const urgOrd={'ZERO STOCK':0,'MENDESAK':1,'FOLLOW UP - CEK TANGGAL':2,'DATA BELUM LENGKAP':3,'AMAN':4};
  const sorted=data
    .filter(r=>r.urgency!=='AMAN')   // hide AMAN from priority table by default
    .sort((a,b)=>(urgOrd[a.urgency]??5)-(urgOrd[b.urgency]??5)||(a.available??0)-(b.available??0));

  const filtered=sorted.filter(r=>
    (!urgStatusFilter||r.urgency===urgStatusFilter)&&
    (!urgSlocFilter||r.sloc===urgSlocFilter));

  const toolbar=`<div class="toolbar">
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <select id="urg-status">
        <option value="">Semua Status (non-Aman)</option>
        ${unique(sorted.map(r=>r.urgency)).map(s=>`<option value="${esc(s)}" ${s===urgStatusFilter?'selected':''}>${esc(s)}</option>`).join('')}
      </select>
      <select id="urg-sloc">
        <option value="">Semua SLOC</option>
        ${unique(sorted.map(r=>r.sloc)).map(s=>`<option value="${esc(s)}" ${s===urgSlocFilter?'selected':''}>${esc(s)}</option>`).join('')}
      </select>
    </div>
    <span class="hint">${fmt(filtered.length)} material memerlukan perhatian</span>
  </div>`;

  const cols=[
    ['material','Material',matlink],
    ['description','Description'],
    ['sloc','SLOC'],
    ['uom','UoM'],
    ['stock','Current Stock'],
    ['reservation','Reservation'],
    ['available','Available Stock'],
    ['safety','Safety Stock'],
    ['gap','Stock Gap'],
    ['open_order','Open Order (ZSTOCK2)'],
    ['urgency','Status Urgensi',r=>statusPill(r.urgency)],
  ];

  const noteHtml=`<div style="background:#fffbea;border:1px solid #f5d76e;border-radius:8px;padding:12px 16px;margin-bottom:12px;font-size:12px;color:#7a5c00">
    <b>âš  Catatan definisi:</b>
    Available Stock = Unrestr. Stock âˆ' Reservation (Res.qty. dari ZSTOCK2)  
    Stock Gap = MAX(0, Reservation + Safety Stock âˆ' Unrestr. Stock)  
    Open Order diambil dari kolom "Open Order" ZSTOCK2 (bukan dari tabel PO, untuk menghindari perhitungan ganda)  
    Status <b>FOLLOW UP - CEK TANGGAL</b>: Open Order mencukupi secara kuantitas namun tanggal kedatangan PO belum diverifikasi.
  </div>`;

  return kpiHtml+panel('Stock Alert & Urgency',
    `Snapshot ${snap}   Prioritas: Stock Kosong -> Mendesak -> Follow Up -> Incomplete. Material AMAN disembunyikan dari daftar ini.`,
    noteHtml+toolbar+table('stockurg',filtered,cols));
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   D. OPEN PO MONITORING
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function openPoPage(){
  const psnap=latestPoSnapshot();
  const stockSnap=latestSnapshot();
  const po=D.po||[];

  if(!po.length){
    return panel('Open PO Monitoring','',
      empty('Belum ada data Open PO. Import file ME2M/ME2N melalui Data Management.','"¦')+
      `<div class="section-actions">
        <button data-nav="data">Import Open PO -></button>
      </div>`)+
      panel('Hubungan dengan Stock Alert',
        'Setelah data PO diimport, tabel ini akan menampilkan status delivery dan keterkaitannya dengan material yang membutuhkan perhatian.',
        empty('Data PO belum tersedia.','"­'));
  }

  // Filter PO snapshot terbaru + search material
  const q=$('search')?.value.toLowerCase().trim()||'';
  const sloc=$('f-sloc')?.value||'';
  const poData=po.filter(r=>
    (!psnap||r.snapshot===psnap)&&
    (!q||`${r.material} ${r.description}`.toLowerCase().includes(q))&&
    (!sloc||r.sloc===sloc)
  );

  // Enrich PO status
  const ref=today();
  const enrichPo=poData.map(r=>{
    const diff=r.delivery?daydiff(r.delivery,ref):null;
    let status;
    if(r.open_qty==null||r.open_qty<=0){
      status='COMPLETED';
    } else if(diff===null){
      status='UNKNOWN';
    } else if(diff<0){
      status='OVERDUE';
    } else if(diff===0){
      status='DUE TODAY';
    } else if(diff<=7){
      status='DUE SOON';
    } else {
      status='ON SCHEDULE';
    }
    return {...r, po_status:status, days_overdue:diff!=null&&diff<0?Math.abs(diff):null};
  });

  // Link ke stock: material yang ada di PO dan perlu perhatian
  const stockAll=applyFilters(D.stock);
  const stockEnr=enrichAll(stockAll);
  const needMap=new Map();
  for(const r of stockEnr) if(r.urgency!=='AMAN') needMap.set(r.material, r.urgency);

  const enrichedWithStock=enrichPo.map(r=>({
    ...r,
    stock_urgency: needMap.get(r.material)||'AMAN',
  }));

  /* KPI */
  const nOpen=enrichedWithStock.filter(r=>r.po_status!=='COMPLETED').length;
  const nOverdue=enrichedWithStock.filter(r=>r.po_status==='OVERDUE').length;
  const nDueToday=enrichedWithStock.filter(r=>r.po_status==='DUE TODAY').length;
  const nDueSoon=enrichedWithStock.filter(r=>r.po_status==='DUE SOON').length;
  const nLinkedUrgent=enrichedWithStock.filter(r=>r.stock_urgency==='MENDESAK'||r.stock_urgency==='ZERO STOCK').length;

  const kpiHtml=kpiBar([
    ['Open PO',nOpen,`Snapshot PO ${psnap||'-'}`,'#2563b9'],
    ['Overdue',nOverdue,'Melewati delivery date','#c33443'],
    ['Due Today',nDueToday,'Jatuh tempo hari ini','#c33443'],
    ['Due Soon',nDueSoon,'7 hari ke depan','#b66b08'],
    ['Linked - Urgent Stock',nLinkedUrgent,'Material butuh tindakan','#b66b08'],
    ['Completed / Closed',enrichedWithStock.filter(r=>r.po_status==='COMPLETED').length,'Open Qty = 0','#07865f'],
  ]);

  /* Filter toolbar */
  const filtered=enrichedWithStock.filter(r=>
    (!poStatusFilter||r.po_status===poStatusFilter));

  const toolbar=`<div class="toolbar">
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <select id="po-status-filter">
        <option value="">Semua PO Status</option>
        ${['OVERDUE','DUE TODAY','DUE SOON','ON SCHEDULE','COMPLETED','UNKNOWN'].map(s=>
          `<option value="${s}" ${s===poStatusFilter?'selected':''}>${s}</option>`).join('')}
      </select>
    </div>
    <span class="hint">${fmt(filtered.length)} baris PO   Tanggal acuan: ${today()}</span>
  </div>`;

  const cols=[
    ['material','Material',matlink],
    ['description','Description'],
    ['sloc','SLOC'],
    ['uom','UoM'],
    ['po','PO Number'],
    ['po_item','Item'],
    ['vendor','Vendor'],
    ['delivery','Delivery Date'],
    ['ordered','PO Qty'],
    ['received','Received'],
    ['open_qty','Open Qty'],
    ['po_status','PO Status',r=>poStatusPill(r.po_status)],
    ['stock_urgency','Stock Status',r=>r.stock_urgency==='AMAN'
      ?`<span class="pill green">AMAN</span>`
      :statusPill(r.stock_urgency)],
  ];

  const noteHtml=`<div style="background:#e8f4fd;border:1px solid #90c9f9;border-radius:8px;padding:12px 16px;margin-bottom:12px;font-size:12px;color:#0d47a1">
    <b>â„¹ Catatan:</b>
    Kolom "Stock Status" menghubungkan PO dengan kondisi stock (snapshot ${stockSnap||'-'}) berdasarkan Material Number.
    Open Order di ZSTOCK2 dan data PO ini bersumber berbeda - jangan menjumlahkannya.
    Status <b>FOLLOW UP - CEK TANGGAL</b> pada Stock Urgency berarti material tersebut sudah ada Open Order di ZSTOCK2
    namun tanggal kedatangan PO yang bersumber dari halaman ini perlu diverifikasi.
  </div>`;

  return kpiHtml+panel('Open PO Monitoring',
    `Snapshot PO: ${psnap||'-'}   Tanggal acuan: ${today()}. Kolom Stock Status merujuk snapshot ZSTOCK2.`,
    noteHtml+toolbar+table('openpo',filtered,cols));
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   E. MATERIAL SEARCH
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function materialPage(){
  const snap=latestSnapshot();
  const all=applyFilters(D.stock);
  const uniqMap=new Map();
  for(const r of all) if(!uniqMap.has(r.material)) uniqMap.set(r.material,r);
  const matList=[...uniqMap.values()];

  const intro=panel('Cari Material',
    'Gunakan filter di atas atau klik nomor material untuk melihat detail stok dan PO.',
    table('materials',matList,[
      ['material','Material',matlink],
      ['description','Description'],
      ['mtype','Tipe'],
      ['matl_group','Matl Group'],
      ['mrpc','MRPC'],
    ]));

  if(!currentMaterial)return intro;

  const rows=all.filter(r=>r.material===currentMaterial);
  const enriched=enrichAll(rows);
  const ref=rows[0];
  if(!ref)return intro;

  return panel(`Detail Material   ${currentMaterial}`,ref.description,`
    <div class="detail">
      <div><small>Material Number</small><b>${esc(currentMaterial)}</b></div>
      <div><small>Description</small>${esc(ref.description)}</div>
      <div><small>Material Type</small>${esc(ref.mtype||'-')}</div>
      <div><small>Material Group</small>${esc(ref.matl_group||'-')}</div>
      <div><small>MRP Controller</small>${esc(ref.mrpc||'-')}</div>
      <div><small>Purch. Group</small>${esc(ref.pgr||'-')}</div>
    </div>`)+
  panel('Stock per Storage Location',`Snapshot ${snap}`,
    table('matstock',enriched,[
      ['sloc','SLOC'],['uom','UoM'],
      ['stock','Unrestr. Stock'],['reservation','Reservation'],
      ['available','Available Stock'],['safety','Safety Stock'],
      ['gap','Stock Gap'],['open_order','Open Order'],
      ['avg_usage','Avg Usage'],
      ['urgency','Status',r=>statusPill(r.urgency)],
    ],{paginate:false}))+
  intro;
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   F. DATA MANAGEMENT
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function dataPage(){
  const snap=latestSnapshot();
  return panel('Data Management',
    'Upload file ZSTOCK2 (.xlsx). Folder incoming/ dipindai otomatis setiap 30 detik.',
    `<div class="upload">
        <h2>ZSTOCK2 / Stock Snapshot</h2>
        <p class="hint">Export dari SAP report ZSTOCK2 (multi-sheet per SLOC). Snapshot date = tanggal import.</p>
        <input type="file" accept=".xlsx,.csv" id="file-stock">
        <button data-upload="stock">↑ Import ZSTOCK2</button>
        <p class="hint" style="margin-top:8px">${fmt(D.stock.length)} rows   Snapshot aktif: ${snap||'-'}</p>
      </div>
    <div style="background:#fffbea;border:1px solid #f5d76e;border-radius:8px;padding:11px 14px;margin-top:12px;font-size:12px;color:#7a5c00">
      <b>Catatan:</b> Open Order pada dashboard diambil langsung dari kolom "Open Order" di ZSTOCK2.
    </div>`)+
  panel('Import History','100 aktivitas terakhir.',
    table('imports',D.imports,[
      ['stamp','Waktu'],['kind','Jenis'],['name','File'],['status','Status'],
      ['inserted','Baru'],['updated','Update'],['skipped','Duplikat'],['message','Pesan'],
    ]));
}

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   RENDER ROUTER
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
function render(){
  exportSets={};

  // Build sidebar nav dengan grup "Stock & MRP"
  let navHtml='';
  for(const [key,sym,label,isGroup,isSub] of menus){
    if(isGroup){
      // Group header - not clickable, just label
      navHtml+=`<div class="navgroup-label">${esc(label)}</div>`;
    } else {
      const active=page===key?'active':'';
      const cls=isSub?'subnav':'';
      navHtml+=`<button data-nav="${key}" class="${active} ${cls}"><span class="sym">${sym}</span>${esc(label)}</button>`;
    }
  }
  $('nav').innerHTML=navHtml;

  const titles={
    overview:'Inventory Overview',
    monitor:'Stock & Inventory Monitoring',
    material:'Material Search',
    data:'Data Management',
  };
  const subs={
    overview:'Real-time Inventory Control & Monitoring Based on SAP Data',
    monitor:'Monitor material stock, reservation, availability, and inventory urgency',
    material:'Cari material dan lihat snapshot stok serta Open PO terkait.',
    data:'Kelola import file ZSTOCK2 dan riwayat sinkronisasi data.',
  };
  const eyebrows={
    overview:'INVENTORY / SAP MONITORING',
    monitor:'STOCK & MRP / INVENTORY MONITORING',
    material:'INVENTORY / MATERIAL SEARCH',
    data:'SYSTEM / DATA MANAGEMENT',
  };

  // Update header eyebrow dynamically
  const eyebrowEl=document.querySelector('.eyebrow');
  if(eyebrowEl)eyebrowEl.textContent=eyebrows[page]||'INVENTORY / SAP MONITORING';

  $('title').textContent=titles[page]||page;
  $('subtitle').textContent=subs[page]||'';
  $('filters').hidden=(page==='data');

  let html='';
  try {
    if     (page==='overview') html=overviewPage();
    else if(page==='monitor')  html=stockMonitoringPage();
    else if(page==='material') html=materialPage();
    else                       html=dataPage();
  } catch(err) {
    console.error('❌ Render error:', err);
    html = `<div class="panel"><h2>Error</h2><p style="color:red">${err.message}</p><pre>${err.stack}</pre></div>`;
  }

  $('content').innerHTML=html;
}

function go(p){page=p;tables={};render();window.scrollTo(0,0);}


/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   EVENT: CLICKS
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-nav],[data-table],[data-sort],[data-material],[data-upload],[data-filter],[data-sloc-filter],[data-show-formula]');
  if(!b)return;
  const d=b.dataset;

  // KPI filter (must run before d.nav, because filter KPIs use both data-filter + data-nav)
  if(d.filter){
    monStatusFilter=''; monPengadaanFilter='';
    if(d.filter==='aman')           monStatusFilter='HEALTHY';
    if(d.filter==='below')          monStatusFilter='BELOW SAFETY';
    if(d.filter==='reserved')       monStatusFilter='FULLY RESERVED';
    if(d.filter==='resv-exceeds')   monStatusFilter='RESERVATION EXCEEDS STOCK';
    if(d.filter==='zero')           monStatusFilter='ZERO STOCK';
    if(d.filter==='negative')       monStatusFilter='NEGATIVE STOCK';
    if(d.filter==='incomplete')     monStatusFilter='DATA INCOMPLETE';
    if(d.filter==='belum-ada-oo')   monPengadaanFilter='BELUM ADA OPEN ORDER';
    if(d.filter==='oo-tidak-cukup') monPengadaanFilter='OPEN ORDER TIDAK CUKUP';
    if(d.filter==='oo-mencukupi')   monPengadaanFilter='OPEN ORDER MENCUKUPI';
    if(d.filter==='pdt-belum')      monPengadaanFilter='PDT BELUM TERSEDIA';
    if(d.filter==='pdt-terlewat')   monPengadaanFilter='PDT TERLEWAT';
    tables={};
    return go('monitor');
  }

  if(d.nav)return go(d.nav);
  if(d.table){tables[d.table].p=Number(d.page);return render();}
  if(d.sort){
    const st=tables[d.sort];if(!st)return;
    st.dir=st.sort===d.key?-st.dir:1;st.sort=d.key;st.p=1;return render();
  }
  if(d.material){currentMaterial=d.material;return go('material');}
  
  // Formula Guide Modal
  if(d.showFormula){
    const html = `<div class="modal-overlay" id="formula-modal" onclick="if(event.target===this)this.remove()">
      <div class="modal-content">
        <div class="modal-header">
          <h2>Formula Guide</h2>
          <button class="modal-close" onclick="document.getElementById('formula-modal').remove()">Ã-</button>
        </div>
        <div class="modal-body">
          <table class="formula-table">
            <thead>
              <tr>
                <th style="width:20%">Indikator</th>
                <th style="width:35%">Keterangan</th>
                <th style="width:45%">Rumus</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>Available Stock</b></td>
                <td>Stok yang masih tersedia setelah dikurangi Reservation</td>
                <td><code>Physical Stock - Reservation</code></td>
              </tr>
              <tr>
                <td><b>Stock Gap</b></td>
                <td>Kekurangan stok untuk memenuhi Reservation dan mempertahankan Safety Stock</td>
                <td><code>MAX(0, Reservation + Safety Stock - Physical Stock)</code></td>
              </tr>
              <tr>
                <td><b>Stock Status</b></td>
                <td>Kondisi persediaan material berdasarkan Physical Stock dan Safety Stock</td>
                <td>
                  <div style="font-size:11px;line-height:1.6">
                    • <b>AMAN:</b> Available Stock ≥ Safety Stock<br>
                    • <b>BELOW SAFETY:</b> Available > 0 dan &lt; Safety Stock<br>
                    • <b>FULLY RESERVED:</b> Physical > 0, Available = 0<br>
                    • <b>RESERVATION EXCEEDS STOCK:</b> Physical > 0, Available &lt; 0<br>
                    • <b>ZERO STOCK:</b> Physical Stock = 0<br>
                    • <b>NEGATIVE STOCK:</b> Physical Stock &lt; 0<br>
                    • <b>DATA INCOMPLETE:</b> Data penting tidak tersedia
                  </div>
                </td>
              </tr>
              <tr>
                <td><b>Status Pengadaan</b></td>
                <td>Kondisi pesanan untuk menutup kekurangan stok berdasarkan Stock Gap dan Open Order</td>
                <td>
                  <div style="font-size:11px;line-height:1.6">
                    • <b>TIDAK PERLU PENGADAAN:</b> Stock Gap = 0<br>
                    • <b>TIDAK PERLU PENGADAAN:</b> Gap = 0 tetapi stok Fully Reserved<br>
                    • <b>BELUM ADA OPEN ORDER:</b> Gap &gt; 0 dan Open Order = 0<br>
                    • <b>OPEN ORDER TIDAK CUKUP:</b> Gap &gt; 0 dan 0 &lt; OO &lt; Gap<br>
                    • <b>PDT BELUM TERSEDIA:</b> OO ≥ Gap tetapi tanggal PDT kosong<br>
                    • <b>OPEN ORDER MENCUKUPI:</b> OO ≥ Gap dan PDT tersedia dan belum lewat<br>
                    • <b>PDT TERLEWAT:</b> PDT sudah lewat tanggal hari ini<br>
                    • <b>DATA OPEN ORDER BELUM TERSEDIA:</b> Data OO tidak tersedia
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <div style="background:#f0f9ff;border:1px solid #0ea5e9;border-radius:7px;padding:12px;margin-top:16px;font-size:12px">
            <b>Catatan Penting:</b>
            <ul style="margin:8px 0;padding-left:20px">
              <li>Stock Status dan Status Pengadaan adalah dua indikator yang dihitung secara terpisah</li>
              <li>FULLY RESERVED dan RESERVATION EXCEEDS STOCK adalah kondisi berbeda - jangan digabung</li>
              <li>Open Order tidak ditambahkan ke Physical Stock karena barang belum diterima</li>
              <li>Jangan menjumlahkan kuantitas dengan UoM berbeda (PCS + KG + L)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
    return;
  }
  
  // SLOC click filter
  if(d.slocFilter){
    monSlocFilter=d.slocFilter;
    tables={};
    return go('monitor');
  }
  
  if(d.upload){
    const f=$('file-'+d.upload)?.files[0];
    if(!f)return notice('Pilih file dahulu.');
    b.disabled=true;notice('Mengimpor '+f.name+' ...');
    try{
      const x=await request('/api/import',{method:'POST',
        headers:{'X-Data-Kind':d.upload,'X-File-Name':encodeURIComponent(f.name),'Content-Type':'application/octet-stream'},
        body:f});
      await load();
      notice(`${x.message}: ${x.inserted} baru, ${x.updated} update, ${x.skipped} duplikat.`);
    }catch(err){notice('Import gagal: '+err.message);}
    finally{b.disabled=false;}
  }
});

/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
   EVENT: FILTER CHANGES (dropdown / select inside content)
   â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */
document.addEventListener('change',e=>{
  const id=e.target.id;
  const val=e.target.value;

  // Global filters -> re-render current page
  if(['f-sloc','f-mtype','f-mgroup','f-mrpc','f-snapshot'].includes(id)){
    tables={};render();return;
  }

  // Overview top10 SLOC selector
  if(id==='ov-top10-sloc'){monSlocFilter=val;render();return;}

  // Overview attention table filters
  if(id==='ov-att-status'){ovAttStatusFilter=val;tables['ov-attention']={p:1,sort:'',dir:1};render();return;}
  if(id==='ov-att-sloc'  ){ovAttSlocFilter=val;  tables['ov-attention']={p:1,sort:'',dir:1};render();return;}

  // Stock Monitoring filters - two separate dropdowns
  if(id==='mon-stock-status'){
    monStatusFilter=val;
    // Auto-reset pengadaan filter - render will recalculate availability
    monPengadaanFilter='';
    tables['stockmon']={p:1,sort:'',dir:1};render();return;
  }
  if(id==='mon-pengadaan-status'){monPengadaanFilter=val; tables['stockmon']={p:1,sort:'',dir:1};render();return;}
  if(id==='mon-sloc'            ){monSlocFilter=val;      tables['stockmon']={p:1,sort:'',dir:1};render();return;}

  // Alert & Urgency filters
  if(id==='urg-status'){urgStatusFilter=val;tables['stockurg']={p:1,sort:'',dir:1};render();return;}
  if(id==='urg-sloc'  ){urgSlocFilter=val;  tables['stockurg']={p:1,sort:'',dir:1};render();return;}

  // Open PO filter
  if(id==='po-status-filter'){poStatusFilter=val;tables['openpo']={p:1,sort:'',dir:1};render();return;}
});

/* â"€â"€ Search (debounced) â"€â"€ */
let searchTimer;
$('search').addEventListener('input',()=>{
  clearTimeout(searchTimer);
  searchTimer=setTimeout(()=>{tables={};currentMaterial='';render();},220);
});

/* â"€â"€ Reset â"€â"€ */
$('reset').onclick=()=>{
  ['f-sloc','f-mtype','f-mgroup','f-mrpc'].forEach(id=>{const el=$(id);if(el)el.value='';});
  $('search').value='';
  ovAttStatusFilter='';ovAttSlocFilter='';
  monStatusFilter=''; monPengadaanFilter=''; monSlocFilter='';
  urgStatusFilter=''; urgSlocFilter='';
  poStatusFilter='';
  tables={};render();
};

/* â"€â"€ Sync â"€â"€ */
$('sync').onclick=async()=>{
  try{
    notice('Memindai folder ...');
    const x=await request('/api/sync',{method:'POST'});
    await load();
    notice(x.results.length?x.results.map(r=>r.message).join(' | '):'Tidak ada file baru.');
  }catch(err){notice(err.message);}
};

/* â"€â"€ Auto-reload â"€â"€ */
load().catch(e=>notice('Gagal membaca backend: '+e.message));
setInterval(async()=>{
  try{
    const v=await request('/api/version');
    if(v.version!==D.version)await load();
  }catch(e){$('syncinfo').textContent='Backend tidak terhubung';}
},15000);
