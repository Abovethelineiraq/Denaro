# Denaro Restaurant — Event Night Food Evaluation & Owner Analytics

Repository: [Abovethelineiraq/denarorestaurant](https://github.com/Abovethelineiraq/denarorestaurant)

Bilingual (English / Arabic RTL) post-dining evaluation platform built for **Denaro Restaurant** (World Trade Centre, Gulan St, Erbil) with a discreet password-protected **Owner Analytics Console** (`/owner`), **Live Google Sheets Auto-Sync** (pre-linked to Denaro's Google Apps Script Web App), **Google Maps & Online Reviews Grounding**, and styled multi-sheet **Excel (`.xlsx`)** export.

## Features



- **Guest Event Dish Evaluation (`/`, EN / العربية)**
  - Clean, distraction-free menu card interface (no stock/AI food photos) dedicated to rating the 8 curated dishes guests just tasted:
    1. Fattoush / فتوش
    2. Tabbouleh / تبولة
    3. Potatoes with Coriander / بطاطا بالكزبرة
    4. Chicken Liver / كبد دجاج
    5. Lamb Sausages / نقانق اللحم
    6. Cheese Rolls / برك جبنة
    7. Che Kofta / شي كوفتا
    8. Main Dish (Rice with Chicken & Pistachio Sauce) / الطبق الرئيسي (رز مع دجاج وصلصة الفستق)
  - 1–5 star ratings per dish + optional chef tasting notes
  - Overall Restaurant Rating (Taste, Service, Ambiance, Presentation), recommendation toggle & guest suggestions
  - Owner Dashboard link is intentionally kept discreet (`/owner` route or subtle footer Staff link)
- **Password-Protected Owner Console (`/owner`)**
  - Server-side `scrypt` password hashing & signed Bearer session tokens
  - KPI strip, 8-Dish Performance Matrix, Hospitality Pillars, & Star Distribution
  - Filters: search, dish, course, rating range, table, suggestions-only, sort order
  - **Online Reviews Tab**: pulls live Denaro Restaurant ratings, review quotes, and source links from **Google Maps** and web platforms (`@google/genai` server-side Maps & Search Grounding)
  - **Pre-linked Google Sheets Auto-Sync**: defaults to the Denaro Apps Script Web App (`GOOGLE_SHEETS_WEBHOOK_URL`) and supports one-click `.xlsx` / `.csv` downloads

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:3000` for Guests and `http://localhost:3000/owner` for the Owner Dashboard.

## GitHub Pages Deployment

A GitHub Actions workflow (`.github/workflows/deploy.yml`) is included so GitHub builds and publishes `dist/` automatically:

1. Push all files (including `.github/workflows/deploy.yml` and `vite.config.ts`) to your `main` branch.
2. Open your repository **Settings -> Pages**.
3. Under **Build and deployment -> Source**, select **GitHub Actions** (instead of *Deploy from a branch*).
4. Wait ~1 minute for the **Deploy Denaro to GitHub Pages** action to finish, then open your `github.io` URL.

