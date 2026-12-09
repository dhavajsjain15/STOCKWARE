# StockWare: Three-Tier Predictive Inventory Management System

StockWare is a full-stack, three-tier enterprise inventory management and demand forecasting platform. It bridges historical transaction records with machine learning to automate stock replenishment and prevent inventory stockouts.

---

## 🏗️ System Architecture

StockWare is organized as a clean monorepo divided into four core subsystems:

```
StockWare/
├── database/          # PostgreSQL schema migrations and seed datasets
│   └── schema.sql     # DDL definitions (users, products, inventory, sales_history) + seeds
├── ml_engine/         # Machine learning training & feature engineering pipeline
│   ├── forecaster.py  # Data loading, feature extraction, Random Forest training, evaluation, & export
│   └── random_forest_demand_model.pkl # Exported ML model artifact
├── backend/           # FastAPI REST API serving real-time predictions and inventory data
│   ├── main.py        # API endpoints (/api/inventory, /api/predict), CORS, model loading
│   └── requirements.txt
├── frontend/          # React.js SPA with Tailwind CSS
│   ├── src/
│   │   ├── App.jsx    # Analytics dashboard, inventory table, ML forecast drawer, KPI cards
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
└── README.md          # Architecture specification & local spin-up guide
```

---

## 🔄 Three-Tier Interaction Flow

```
┌─────────────────────────────────────────────────────────────┐
│                       PRESENTATION TIER                     │
│               React.js + Tailwind CSS Dashboard             │
│   • Displays real-time stock levels & reorder alerts        │
│   • Fetches /api/inventory on component mount               │
│   • Triggers /api/predict for on-demand ML scenario tests   │
└──────────────────────────────▲──────────────────────────────┘
                               │ HTTP / JSON (REST + CORS)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      APPLICATION & ML TIER                  │
│                     FastAPI (Python Backend)                │
│   • Exposes RESTful endpoints:                              │
│       - GET  /api/inventory  -> Aggregates stock & products│
│       - POST /api/predict    -> Feeds features to RF model  │
│   • Loads pre-trained Random Forest Regressor artifact      │
│   • Evaluates Predicted Demand vs Reorder Level thresholds │
│   • Issues Restock Recommendations ("Restock" / "Stable")   │
└──────────────▲───────────────────────────────▲──────────────┘
               │ SQLAlchemy / psycopg2         │ joblib.load()
               ▼                               │
┌──────────────────────────────┐ ┌─────────────┴──────────────┐
│        DATABASE TIER         │ │       OFFLINE ML ENGINE    │
│      PostgreSQL Instance     │ │    scikit-learn & pandas   │
│  • users                     │ │  • Historical time-series  │
│  • products                  │ │  • Feature engineering:    │
│  • inventory                 │ │    (month, day_of_week,    │
│  • sales_history             │ │     lag_1, rolling_avg,    │
│                              │ │     price elasticity)      │
│                              │ │  • Random Forest Regressor │
│                              │ │  • Serializes .pkl artifact│
└──────────────────────────────┘ └────────────────────────────┘
```

### 1. Database Tier (`database/`)
- Relational schema hosted in **PostgreSQL**.
- Normalizes core domain entities:
  - `users`: Role-based access control (`admin`, `staff`).
  - `products`: Catalog metadata, SKUs, retail prices, and safety reorder thresholds.
  - `inventory`: Physical warehouse locations, bin balances, and live quantities on hand.
  - `sales_history`: Daily transactional records capturing units sold and promotional/holiday seasonality flags.

### 2. Machine Learning Engine (`ml_engine/`)
- Implements an automated demand forecasting pipeline in Python.
- Extracts time-series and financial signals:
  - Calendar cyclicality: `month`, `day_of_week`.
  - Autoregressive signals: `lag_1_sales` (previous day's sales velocity).
  - Trend momentum: `rolling_avg_3m` (recent multi-period moving average).
  - Economic elasticity: `price` (product unit pricing).
- Fits an ensemble `RandomForestRegressor` with 100 decision trees to capture non-linear demand interactions.
- Evaluates regression performance using **Root Mean Squared Error (RMSE)** and **$R^2$ Score**.
- Serializes the optimized estimator to `random_forest_demand_model.pkl` using `joblib`.

### 3. Application Tier (`backend/`)
- High-performance, asynchronous REST API powered by **FastAPI**.
- Loads the pre-trained `random_forest_demand_model.pkl` on application boot.
- Endpoints:
  - `GET /api/inventory`: Fetches combined inventory positions, warehouse locations, and baseline metrics.
  - `POST /api/predict`: Validates feature payloads using Pydantic, passes inputs to the Random Forest model, and runs automated replenishment rules to emit recommendations:
    - `"Restock Immediately"` (`REORDER_NEEDED`) when available stock is below predicted demand or minimum safety thresholds.
    - `"Stock is Stable"` (`OPTIMAL`) when current supply safely covers projected consumption.
- Configured with `CORSMiddleware` to permit cross-origin requests from the React single-page application.

### 4. Presentation Tier (`frontend/`)
- Built with **React 18** and styled using **Tailwind CSS**.
- Automatically synchronizes with `GET /api/inventory` on initial render.
- Features:
  - Header telemetry and backend connectivity status.
  - Metric summary cards (Total Inventory Units, Critical Reorder Alerts, Monitored SKUs).
  - Responsive data table highlighting current stock, predicted demand, and status badges (Green for Optimal, Red for Critical Reorder).
  - Interactive "What-If" Scenario Simulator allowing users to tune feature parameters (`month`, `day_of_week`, `lag_1_sales`, `rolling_avg_3m`, `price`) and view model predictions in real time.

---

## ⚡ Quick Start Guide

### Step 1: Initialize Database
```bash
# In PostgreSQL (psql or pgAdmin)
psql -U postgres -d stockware_db -f database/schema.sql
```

### Step 2: Train Machine Learning Model
```bash
cd ml_engine
python forecaster.py
# Produces random_forest_demand_model.pkl and displays evaluation metrics
```

### Step 3: Run FastAPI Backend
```bash
cd ../backend
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
# API docs available at http://localhost:8000/docs
```

### Step 4: Run React Frontend
```bash
cd ../frontend
npm install
npm run dev
# Dashboard available at http://localhost:5173
```
