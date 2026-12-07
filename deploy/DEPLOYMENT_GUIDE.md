# ECC EduManage — Production Deployment Guide (InfinityFree)

This document provides exact, step-by-step instructions for deploying ECC EduManage to InfinityFree shared hosting using FileZilla FTP.

---

## 1. Hosting Architecture Overview

On the InfinityFree server, files must be placed inside `/htdocs/` as follows:

```text
/htdocs/
├── .htaccess                       <-- Root router & security (from deploy/htdocs-root/.htaccess)
├── index.php                       <-- Root entry gateway (from deploy/htdocs-root/index.php)
├── edumanage/                      <-- Frontend production build (upload contents of frontend/dist/)
│   ├── .htaccess                   <-- SPA fallback for /edumanage/* (automatically included in dist/)
│   ├── index.html                  <-- Production HTML entry
│   ├── assets/                     <-- Consolidated Vite JS/CSS bundles
│   ├── fonts/                      <-- Khmer & English webfonts
│   ├── favicon.svg
│   └── icons.svg
└── edumanage-api/                  <-- Backend PHP REST API (upload contents of backend/)
    ├── .htaccess                   <-- FastCGI Authorization & API routing (from backend/.htaccess)
    ├── index.php                   <-- Central API Gateway
    ├── api/                        <-- API endpoints (classes.php, students.php, auth/, etc.)
    ├── config/                     <-- app.php, cors.php, database.php, institution.php
    │   └── credentials.local.php   <-- Production DB credentials (keep secure on host)
    ├── controllers/                <-- AuthController, etc.
    ├── middleware/                 <-- RoleMiddleware, AuthMiddleware, CsrfMiddleware
    ├── models/                     <-- User, etc.
    ├── services/                   <-- EvaluationPdfService, AssessmentTemplateService
    └── utils/                      <-- Response, Validator, Helpers
```

---

## 2. Pre-Upload Local Build

Run the production build command locally in PowerShell:

```bash
cd c:\xampp1\htdocs\ECCProjec\frontend
npm run build
```

Verify that `frontend/dist/` contains:
- `index.html`
- `.htaccess`
- `assets/` (bundled `.js` and `.css` files)
- `fonts/`
- `favicon.svg` and `icons.svg`

---

## 3. FileZilla FTP Deployment Steps

> [!IMPORTANT]
> To prevent rate-limiting errors (`429 Too Many Requests`) from InfinityFree, configure FileZilla:
> 1. In FileZilla, go to **Edit** → **Settings** → **Transfers**.
> 2. Set **Maximum simultaneous transfers** to `2` (or `1`).
> 3. Go to **Connection** → **Timeout** and set to `60` seconds.

### Step 3.1: Deploy Root Files
In FileZilla, navigate to `/htdocs/` on the remote server:
1. Upload `deploy/htdocs-root/.htaccess` to `/htdocs/.htaccess`.
2. Upload `deploy/htdocs-root/index.php` to `/htdocs/index.php`.

### Step 3.2: Deploy Backend (`/htdocs/edumanage-api/`)
1. On the remote server, open `/htdocs/edumanage-api/`.
2. Upload the contents of your local `backend/` folder into `/htdocs/edumanage-api/`.
   - Ensure `backend/.htaccess` is uploaded as `/htdocs/edumanage-api/.htaccess`.
   - **DO NOT delete or overwrite** `/htdocs/edumanage-api/config/credentials.local.php` if it already exists on the server!

### Step 3.3: Deploy Frontend (`/htdocs/edumanage/`)
1. On the remote server, open `/htdocs/edumanage/`.
2. **First**, upload the new files from `frontend/dist/assets/` into `/htdocs/edumanage/assets/`.
3. Upload `frontend/dist/fonts/`, `favicon.svg`, and `icons.svg`.
4. Upload `frontend/dist/.htaccess` to `/htdocs/edumanage/.htaccess`.
5. **Finally**, upload `frontend/dist/index.html` to `/htdocs/edumanage/index.html`.
   *(Uploading `index.html` last ensures all referenced assets already exist before users load the page, preventing blank screen 404s!)*

### Step 3.4: Verify FileZilla Transfer Queue
1. Check the **Failed transfers** tab at the bottom of FileZilla.
2. If any files failed to upload, right-click and choose **Reset and requeue all**, then process the queue.

---

## 4. Verification Checklist

After deployment, test across multiple browsers (Chrome, Edge, Firefox, Safari/Mobile):

1. **Domain Root**: Open `https://englishforcommunicationcentre.ct.ws/` — Home page loads cleanly with HTTP 200.
2. **Subdirectory URL**: Open `https://englishforcommunicationcentre.ct.ws/edumanage/` — Loads cleanly.
3. **Clean Route Refresh**: Navigate to `https://englishforcommunicationcentre.ct.ws/login` and press `Ctrl+F5` (Hard Refresh) — Renders login page, no 404.
4. **Subdirectory Route Refresh**: Navigate to `https://englishforcommunicationcentre.ct.ws/edumanage/about` and refresh — Renders about page, no 404.
5. **No Localhost Calls**: Open Chrome DevTools (`F12`), go to the **Network** tab, filter by `Fetch/XHR`:
   - All API requests must go to `https://englishforcommunicationcentre.ct.ws/edumanage-api/api/...`
   - ZERO requests to `http://localhost/...`.
6. **API Gateway Status**: Open `https://englishforcommunicationcentre.ct.ws/edumanage-api/index.php` in a new tab:
   - Returns JSON: `{"success": true, "message": "ECC EduManage API Gateway is fully operational", ...}`
7. **Authentication & Protected Dashboard**:
   - Log in using Admin credentials (`sophea.admin` / `admin`).
   - Verifies session, stores token, and redirects to `/admin/dashboard`.
   - Refresh `/admin/dashboard` — session restores cleanly without returning 401/403 or redirecting away.

---

## 5. Production Database & Cloudinary Troubleshooting

If the API Gateway reports a database connection error:

1. **Check Gateway Diagnostic**: Open `https://englishforcommunicationcentre.ct.ws/edumanage-api/index.php` in your browser.
   - Look at `credentials_source`: verifies if `credentials.local.php` was loaded or if defaults were used.
   - Look at `attempted_host`, `attempted_database`, and `attempted_user`.
2. **File Placement**:
   - `credentials.local.php` can be placed either at `/htdocs/edumanage-api/config/credentials.local.php` OR directly at `/htdocs/edumanage-api/credentials.local.php`.
3. **Verify Database Host**:
   - InfinityFree databases are hosted on remote cluster hosts like `sql102.infinityfree.com` (not `localhost`).
4. **Cloudinary Configuration**:
   - Cloudinary credentials are included in `credentials.local.php` (`cloudinary_cloud_name`, `cloudinary_api_key`, `cloudinary_api_secret`, `cloudinary_folder`).
   - The server signs uploads directly without exposing the secret to the frontend.
