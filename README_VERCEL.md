# ⚠️ IMPORTANT: Vercel Limitations

## Critical Issues with Vercel Deployment

### 🚫 SQLite Database is NOT Persistent
Vercel serverless functions are **stateless** and **ephemeral**:
- Database file (`warehouse.db`) will be **DELETED** after each function execution
- All imported data will be **LOST**
- File uploads will **NOT PERSIST**

### ✅ Recommended Solutions

#### Option 1: Use Railway.app (BEST for this project)
- ✅ Python Flask supported
- ✅ Persistent SQLite database
- ✅ Free tier available
- ✅ Easy deployment

**Deploy to Railway:**
```bash
# Install Railway CLI
npm install -g @railway/cli

# Login
railway login

# Initialize
railway init

# Deploy
railway up
```

#### Option 2: Keep Running Locally
Since this is an internal dashboard with local database:
```bash
python app.py
```
Access at: http://localhost:8080

#### Option 3: Migrate to PostgreSQL + Vercel
Requires major refactoring:
1. Replace SQLite with PostgreSQL (Supabase/Neon)
2. Update all database queries
3. Use Vercel Blob for file storage

---

## If You Still Want to Deploy to Vercel

### Quick Deploy

1. **Push to GitHub**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin YOUR_GITHUB_REPO_URL
   git push -u origin main
   ```

2. **Import to Vercel**
   - Go to https://vercel.com/new
   - Import your GitHub repository
   - Vercel will auto-detect configuration
   - Click "Deploy"

### Deploy via CLI

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy
vercel --prod
```

## ⚠️ What Will NOT Work on Vercel

- ❌ File uploads (import XLSX)
- ❌ Database persistence
- ❌ Data management features
- ❌ Background tasks

## ✅ What WILL Work on Vercel

- ✅ Static frontend (dashboard UI)
- ✅ Read-only data display (if data is pre-seeded)

## Final Recommendation

**For production use with persistent data:**
→ Deploy to **Railway.app** or **Render.com**

**For demo/testing only:**
→ Deploy to Vercel (but expect data loss)

**For internal/local use:**
→ Run locally with `python app.py`
