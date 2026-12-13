# UDYAN VIGYAN — By Harsh Kumar

**Tagline:** *Learn Horticulture, Grow Your Future.*

A full-stack Horticulture EdTech web application built for students preparing for **ICAR AIEEA PG Horticulture**, **ICAR JRF**, **M.Sc. Horticulture** entrance examinations, and competitive agriculture exams.

---

## Features Implemented

1. **Custom Branding & Responsive EdTech UI**
   - Custom SVG logo (`public/js/logo.js`) combining an open book, growing stem, and botanical leaves.
   - Dark green (`#14532d`) and warm cream (`#faf8f2`) palette with responsive layout across desktop, tablet, and mobile.
2. **Homepage (Hero + 9 Sections)**
   - Hero heading *"Your Complete Guide to Horticulture Success"* with 4 action buttons (`Explore Study Materials`, `Practice MCQs`, `Previous Year Questions`, `Student Login`).
   - 1. Popular Study Materials
   - 2. Latest Uploaded Notes
   - 3. Subject-Wise Learning (**A. POMOLOGY**, **B. OLERICULTURE**, **C. FLORICULTURE AND LANDSCAPING**, **D. SPICES AND PLANTATION CROPS**)
   - 4. Previous Year Questions (PYQs)
   - 5. Daily Practice MCQs (instant answer verification & scientific explanations)
   - 6. Mock Test Series (timed CBT simulator with ICAR +4 / -1 negative marking)
   - 7. Important Announcements
   - 8. About Udyan Vigyan
   - 9. Contact & Social Media (backed by SQLite contact inbox)
3. **Full Backend, Database & File Management**
   - **Express.js** REST API (`server/index.js`, `server/routes/*`)
   - **SQLite (`sql.js`)** persisted to `data/udyan_vigyan.sqlite` (`users`, `subjects`, `resources`, `mcqs`, `mock_tests`, `mock_test_questions`, `test_attempts`, `announcements`, `bookmarks`, `contact_messages`)
   - **JWT Authentication & RBAC** (`bcryptjs` + `jsonwebtoken`) for Students and Admin
   - **Real File Upload & Download (`multer`)** supporting PDF, DOC, DOCX, PPT, PPTX, TXT, PNG, JPG up to 25 MB, plus an in-app PDF Preview modal
   - **Zero C++ build tool requirement**: Uses pure JS/WebAssembly packages so `npm install` works cleanly on Windows without Visual Studio Build Tools or Python.

---

## Setup & Running Locally

### 1. Install Node.js (if not installed)
Download **Node.js LTS** from https://nodejs.org/ and run the installer (keep **"Add to PATH"** checked). Then open a **new** PowerShell window and verify:

```powershell
node -v
npm -v
```

### 2. Install Dependencies & Start the Server

```powershell
cd "c:\Users\RAVI\Downloads\Telegram Desktop\udyan-vigyan"
npm install
npm start
```

Open **http://localhost:4000** in your browser.

---

## Default Demo Credentials (Seeded on First Start)

- **Admin (Harsh Kumar):** `harsh@udyanvigyan.in` / `UdyanAdmin@2026`
- **Demo Student:** `student@udyanvigyan.in` / `Student@123`

> Change `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` via environment variables (see `.env.example`) before deploying to production.
