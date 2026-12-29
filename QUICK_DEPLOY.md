# Quick Deploy to Vercel

## Step-by-Step Instructions

### 1. Prepare Git Repository

```bash
# Initialize git (if not already done)
git init

# Add all files
git add .

# Commit
git commit -m "Add Vercel configuration"

# Create GitHub repo and push
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
git branch -M main
git push -u origin main
```

### 2. Deploy to Vercel (via Website - EASIEST)

1. Go to **https://vercel.com**
2. Sign in with GitHub
3. Click **"New Project"**
4. Click **"Import"** next to your repository
5. Keep all default settings
6. Click **"Deploy"**
7. Wait for deployment to complete
8. Visit your URL: `https://your-project.vercel.app`

### 3. Deploy to Vercel (via CLI)

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy to production
vercel --prod
```

## Troubleshooting

### "Module not found" Error
Make sure `requirements.txt` contains:
```
Flask==2.3.3
openpyxl==3.1.2
Werkzeug==2.3.7
```

### Database Empty
**This is EXPECTED on Vercel!** 
- Vercel is serverless and stateless
- Database file is not persistent
- You need to:
  1. Use PostgreSQL instead of SQLite, OR
  2. Deploy to Railway/Render instead

### Static Files Not Loading
Check `vercel.json` routes are correct.

## Important Notes

⚠️ **Data uploaded to Vercel will be LOST after ~15 minutes**

This is because:
- Vercel serverless functions are stateless
- SQLite database file is ephemeral
- No persistent file storage

**For persistent data, use:**
- Railway.app (recommended)
- Render.com
- Heroku
- Or run locally: `python app.py`
