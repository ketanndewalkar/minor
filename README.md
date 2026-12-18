# 🎓 ScholarMetrics - Google Scholar Citation Analyzer & Excel Exporter

A modern, full-stack academic research analytics application built with **React 19** and **Node.js/Express**. Search any scholar worldwide, inspect citation statistics (total citations, h-index, i10-index), view yearly citation trajectories with interactive charts, customize indexing and publication classifications (Scopus, SCIE, Conference vs General Paper, Notes), and export rich multi-sheet Excel (`.xlsx`) workbooks and CSV files.

---

## 📁 Project Architecture

The project is cleanly decoupled into standalone `Frontend` and `Backend` directories, each equipped with dedicated `.env` configuration files:

```
minor project1/
├── Backend/                    # Node.js + Express API & Scraping Service
│   ├── services/               # Scraper, Search, Presets, and Excel exporter
│   ├── .env                    # Backend environment config (PORT, CORS_ORIGIN)
│   ├── .env.example            # Backend environment example
│   ├── server.js               # Express API entrypoint
│   └── package.json            # Backend dependencies
│
├── Frontend/                   # React 19 + Vite Single Page Application
│   ├── src/
│   │   ├── components/         # Modular React UI components
│   │   │   ├── Navbar.jsx
│   │   │   ├── HeroSearch.jsx
│   │   │   ├── ProfileCard.jsx
│   │   │   ├── MetricsCards.jsx
│   │   │   ├── CitationChart.jsx
│   │   │   ├── PublicationsTable.jsx
│   │   │   ├── DisambiguationResults.jsx
│   │   │   ├── LoadingSkeleton.jsx
│   │   │   └── Toast.jsx
│   │   ├── services/api.js     # Frontend API client
│   │   ├── App.jsx             # Main application state & views
│   │   ├── main.jsx            # React 19 root
│   │   └── index.css           # Modern glassmorphism dark/light design system
│   ├── .env                    # Frontend environment config (VITE_API_BASE_URL)
│   ├── .env.example            # Frontend environment example
│   ├── vite.config.js          # Vite config with dev API proxy
│   ├── index.html              # HTML shell with Google Fonts & FontAwesome
│   └── package.json            # React 19 dependencies
│
├── package.json                # Root package for workspace-wide scripts
└── README.md
```

---

## ⚙️ Environment Variables

### Backend (`Backend/.env`)

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173,http://localhost:3000
```

### Frontend (`Frontend/.env`)

```env
VITE_API_BASE_URL=http://localhost:5000
```

---

## 🚀 Getting Started

### 1. Prerequisites

Ensure you have **Node.js** (v18 or higher, v22 recommended) installed on your machine.

### 2. Install Dependencies

You can install dependencies for both services with a single command from the project root:

```bash
npm run install:all
```

_(Or navigate into `Backend` and `Frontend` separately and run `npm install` in each)._

### 3. Start Development Servers

#### Running Backend:

```bash
# From root:
npm run start:backend

# Or from Backend directory:
cd Backend
npm start
```

The Backend API will run on **http://localhost:5000**.

#### Running Frontend (React 19):

```bash
# From root:
npm run start:frontend

# Or from Frontend directory:
cd Frontend
npm run dev
```

The React 19 Frontend will run on **http://localhost:5173**.

---

## 🌟 Key Features

- **React 19 Modern Architecture**: Ultra-responsive component architecture, state management, and real-time reactive editing.
- **Hero Explorer**: Search author names or paste full Google Scholar profile URLs.
- **Quick Demo Scholar Hints**: Fast 1-click exploration for prominent researchers (_Andrew Ng, Geoffrey Hinton, Yann LeCun, Fei-Fei Li_).
- **Citation & Impact Metrics**:
  - Total Citations (All-time vs Recent)
  - h-index (Overall vs Recent)
  - i10-index (Overall vs Recent)
  - Total Articles Analyzed & Average Citations per Paper
- **Interactive Yearly Trajectory Bar Chart**: Visualizes yearly citations using Chart.js with theme-adaptive styling and tooltips.
- **Interactive Publications Management Table**:
  - Real-time text filter and dynamic sorting.
  - Interactive **Scopus** and **SCIE** toggle badges (Yes / No).
  - Conference vs General Paper selector.
  - Editable Notes / Others column.
  - Updates in memory so exported Excel and CSV reports include all user edits.
  - Configurable pagination (10, 25, 50, 100 rows per page).
- **Automated Excel & CSV Reports**:
  - Generates multi-sheet `.xlsx` files with styled headers, zebra striping, and formula totals via ExcelJS.
  - Quick CSV export for lightweight tabular processing.
- **Adaptive Dark / Light Themes**: Stored in `localStorage` for continuous preferences.

---

## ☁️ Deploying to Render

This repository is ready for single-service deployment on [Render](https://render.com) (using the included `render.yaml` Blueprint or manual Web Service setup):

1. Push your code to GitHub / GitLab.
2. In Render, either:
   - Click **New + → Blueprint** and select this repository (`render.yaml` configures everything automatically), **or**
   - Click **New + → Web Service**, connect the repository, and use:
     - **Runtime**: `Node`
     - **Build Command**: `npm run build`
     - **Start Command**: `npm start`
     - **Health Check Path**: `/api/health`
3. Optionally add `SERPAPI_KEY`, `ELSEVIER_API_KEY`, or `OPENALEX_API_KEY` in the Render **Environment** tab. Leave `VITE_API_BASE_URL` unset so the frontend uses relative `/api/...` requests against the same service.
