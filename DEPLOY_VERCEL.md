# Deploy ke Vercel

## ⚠️ PENTING: Keterbatasan Vercel

Vercel menggunakan **serverless functions** yang bersifat **stateless**, artinya:
- ❌ SQLite database akan **hilang setiap kali function restart**
- ❌ File upload **tidak persistent**
- ❌ Data yang di-import akan **hilang** setelah beberapa waktu

**Solusi:**
1. **Gunakan external database** (PostgreSQL, MySQL) - memerlukan refactoring besar
2. **Deploy ke platform lain** yang support persistent storage (Railway, Render, Heroku)

## Cara Deploy ke Vercel

### 1. Install Vercel CLI
```bash
npm install -g vercel
```

### 2. Login ke Vercel
```bash
vercel login
```

### 3. Deploy
Dari root folder project:
```bash
vercel
```

Atau langsung production:
```bash
vercel --prod
```

### 4. Connect ke GitHub (Recommended)
1. Push code ke GitHub repository
2. Buka https://vercel.com/dashboard
3. Click "New Project"
4. Import dari GitHub
5. Vercel akan auto-detect configuration dari `vercel.json`

## Struktur Project untuk Vercel

```
warehouse_monitoring_v2/
├── api/
│   └── index.py          # Serverless function (Flask app)
├── static/
│   ├── index.html
│   ├── app.js
│   └── style.css
├── vercel.json           # Vercel configuration
├── requirements.txt      # Python dependencies
└── .vercelignore        # Files to ignore
```

## Environment Variables

Jika menggunakan external database, set di Vercel dashboard:
- `DATABASE_URL` - Connection string untuk database

## Testing Local dengan Vercel Dev

```bash
vercel dev
```

## Catatan

- Database SQLite **TIDAK PERSISTENT** di Vercel
- Upload file akan **HILANG** setelah function restart
- Untuk production, gunakan:
  - **Database:** PostgreSQL (Supabase, Neon, Railway)
  - **File Storage:** S3, Cloudinary, atau Vercel Blob
  - **Atau:** Deploy ke Railway/Render yang support persistent storage
