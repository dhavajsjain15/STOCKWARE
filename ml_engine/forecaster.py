"""
StockWare Machine Learning Demand Forecaster
============================================
Module: ml_engine/forecaster.py
Description: End-to-end predictive demand forecasting pipeline using Random Forest Regressor.
Responsibilities:
  1. Data Ingestion: Ingests sales data from SQLite database (database/stockware.db) or CSV.
  2. Feature Engineering: Constructs temporal and autoregressive signals:
     - month: Seasonal macro patterns (1-12)
     - day_of_week: Intra-week shopping cyclicality (0=Monday, 6=Sunday)
     - lag_1_sales: Immediate prior-day sales velocity (autoregressive baseline)
     - rolling_avg_3m: Multi-period rolling average baseline (trend momentum)
     - price: Product retail price point (demand elasticity)
  3. Model Training: Trains an ensemble RandomForestRegressor to capture non-linear demand interactions.
  4. Model Validation: Evaluates out-of-sample Root Mean Squared Error (RMSE) and R^2 score.
  5. Artifact Serialization: Exports the trained estimator via joblib as 'random_forest_demand_model.pkl'.
"""

import os
import sqlite3
import shutil
from datetime import datetime, timedelta
import numpy as np
import pandas as pd
import joblib

from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_squared_error, r2_score


# ------------------------------------------------------------------------------
# 1. DATA INGESTION (SQLITE & FALLBACK SYNTHESIS)
# ------------------------------------------------------------------------------
def get_or_generate_sales_data(filepath: str = "data/sales_history.csv") -> pd.DataFrame:
    """
    Ingests sales history directly from the database (database/stockware.db),
    or falls back to CSV or dynamic synthesis if the database is absent.
    """
    db_candidates = [
        os.path.join(os.path.dirname(__file__), "..", "database", "stockware.db"),
        os.path.join("database", "stockware.db"),
        "stockware.db"
    ]

    for db_path in db_candidates:
        if os.path.exists(db_path):
            try:
                print(f"[Forecaster] Ingesting sales history directly from SQLite database: '{db_path}'...")
                conn = sqlite3.connect(db_path)
                query = """
                SELECT 
                    p.id AS product_id,
                    p.sku,
                    p.name,
                    p.unit_price AS price,
                    p.category,
                    s.sale_date,
                    s.seasonality_flag,
                    s.quantity_sold
                FROM sales_history s
                JOIN products p ON s.product_id = p.id
                ORDER BY p.id ASC, s.sale_date ASC;
                """
                df = pd.read_sql_query(query, conn)
                conn.close()

                if len(df) > 0:
                    df["sale_date"] = pd.to_datetime(df["sale_date"])
                    print(f"[Forecaster] Ingested {len(df)} sales records across {df['product_id'].nunique()} products from database.")
                    # Cache to CSV
                    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
                    df.to_csv(filepath, index=False)
                    return df
            except Exception as e:
                print(f"[Forecaster] Database read failed ({e}), falling back to file...")

    if os.path.exists(filepath):
        print(f"[Forecaster] Loading existing sales dataset from '{filepath}'...")
        df = pd.read_csv(filepath)
        df["sale_date"] = pd.to_datetime(df["sale_date"])
        return df

    # Fallback simulation
    print("[Forecaster] Synthesizing sales history...")
    products = [
        {"product_id": 1, "sku": "SKU-WM01", "name": "Wireless Ergonomic Mouse", "price": 29.99, "base_demand": 18},
        {"product_id": 2, "sku": "SKU-KB02", "name": "Mechanical RGB Keyboard", "price": 79.50, "base_demand": 9},
        {"product_id": 3, "sku": "SKU-HB03", "name": "7-in-1 USB-C Multiport Hub", "price": 42.00, "base_demand": 15},
        {"product_id": 4, "sku": "SKU-MN04", "name": "27-inch 4K UHD Pro Display", "price": 349.99, "base_demand": 6},
        {"product_id": 5, "sku": "SKU-SD05", "name": "Portable NVMe SSD 1TB", "price": 109.99, "base_demand": 12},
    ]
    np.random.seed(42)
    start_date = datetime(2026, 9, 20)
    records = []
    for p in products:
        for day in range(60):
            cur = start_date + timedelta(days=day)
            is_wknd = 1 if cur.weekday() in (4, 5, 6) else 0
            qty = max(1, int(round(p["base_demand"] * (1.45 if is_wknd else 1.0) + np.random.normal(0, 1.5))))
            records.append({
                "product_id": p["product_id"],
                "sku": p["sku"],
                "name": p["name"],
                "price": p["price"],
                "sale_date": cur,
                "seasonality_flag": is_wknd,
                "quantity_sold": qty
            })
    df = pd.DataFrame(records)
    return df


# ------------------------------------------------------------------------------
# 2. FEATURE ENGINEERING
# ------------------------------------------------------------------------------
def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Engineers predictive features from raw sales data:
      - month: Calendar month (1-12) to capture seasonal demand cycles.
      - day_of_week: Day index (0=Monday, 6=Sunday) reflecting consumer weekly habits.
      - lag_1_sales: Prior-period unit sales (t-1) capturing short-term autoregressive momentum.
      - rolling_avg_3m: Rolling moving average of past sales (t-1, t-2, t-3) capturing localized baseline trend.
      - price: Unit retail price capturing price elasticity of demand.
      - units_demanded: Target label (current period units sold).
    """
    print("[Forecaster] Performing time-series feature engineering...")
    df = df.sort_values(by=["product_id", "sale_date"]).reset_index(drop=True)

    # 1. Temporal calendar features
    df["month"] = df["sale_date"].dt.month
    try:
        df["day_of_week"] = df["sale_date"].dt.day_of_week
    except (AttributeError, TypeError):
        df["day_of_week"] = df["sale_date"].dt.dayofweek

    # 2. Autoregressive Lag feature: sales from the previous day (t-1)
    df["lag_1_sales"] = df.groupby("product_id")["quantity_sold"].shift(1)

    # 3. Rolling Moving Average feature (rolling_avg_3m):
    # Calculated over preceding window (t-1, t-2, t-3)
    df["rolling_avg_3m"] = (
        df.groupby("product_id")["quantity_sold"]
        .shift(1)
        .rolling(window=3, min_periods=1)
        .mean()
    )

    # Target variable: units demanded in current time step
    df["units_demanded"] = df["quantity_sold"]

    # Drop rows where lag features are NaN (e.g. the first entry per product)
    initial_len = len(df)
    df = df.dropna(subset=["lag_1_sales", "rolling_avg_3m"]).reset_index(drop=True)
    print(f"[Forecaster] Filtered boundary rows. Modeling dataset ready with {len(df)} samples across {df['product_id'].nunique()} products.")

    return df


# ------------------------------------------------------------------------------
# 3. MODEL TRAINING & EVALUATION
# ------------------------------------------------------------------------------
def train_demand_model(
    df: pd.DataFrame,
    feature_cols: list = None,
    target_col: str = "units_demanded",
    model_export_path: str = "random_forest_demand_model.pkl"
):
    """
    Trains a scikit-learn RandomForestRegressor and evaluates generalization
    metrics (RMSE, R2) on an independent test split.
    """
    if feature_cols is None:
        feature_cols = ["month", "day_of_week", "lag_1_sales", "rolling_avg_3m", "price"]

    X = df[feature_cols]
    y = df[target_col]

    print(f"[Forecaster] Features matrix: {X.shape}, Target vector: {y.shape}")
    print(f"[Forecaster] Features list: {feature_cols}")

    # Train / Test Split (80% training, 20% testing)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, shuffle=True
    )

    print(f"[Forecaster] Training set: {X_train.shape[0]} rows | Test set: {X_test.shape[0]} rows")

    # Initialize Random Forest Regressor
    rf_model = RandomForestRegressor(
        n_estimators=100,
        max_depth=12,
        min_samples_split=4,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1
    )

    print("[Forecaster] Fitting RandomForestRegressor...")
    rf_model.fit(X_train, y_train)

    # Evaluate on held-out test split
    y_pred = rf_model.predict(X_test)

    # Calculate Root Mean Squared Error (RMSE)
    mse = mean_squared_error(y_test, y_pred)
    rmse = np.sqrt(mse)

    # Calculate Coefficient of Determination (R^2)
    r2 = r2_score(y_test, y_pred)

    print("\n=======================================================")
    print("      STOCKWARE RANDOM FOREST EVALUATION METRICS       ")
    print("=======================================================")
    print(f"  • Root Mean Squared Error (RMSE): {rmse:.4f} units")
    print(f"  • R² Score (Coefficient of Det.):  {r2:.4f}")
    print("-------------------------------------------------------")
    print("  Feature Importances:")
    importances = rf_model.feature_importances_
    for col, imp in sorted(zip(feature_cols, importances), key=lambda x: x[1], reverse=True):
        print(f"    - {col:<16}: {imp * 100:.2f}%")
    print("=======================================================\n")

    # --------------------------------------------------------------------------
    # 4. ARTIFACT PERSISTENCE
    # --------------------------------------------------------------------------
    joblib.dump(rf_model, model_export_path)
    print(f"[Forecaster] Model artifact successfully saved to '{model_export_path}'")

    # Also mirror artifact to backend directory if it exists for immediate serving
    backend_dest = os.path.join(os.path.dirname(model_export_path), "..", "backend", "random_forest_demand_model.pkl")
    if os.path.isdir(os.path.dirname(backend_dest)):
        shutil.copyfile(model_export_path, backend_dest)
        print(f"[Forecaster] Mirrored model artifact to backend path: '{backend_dest}'")

    return rf_model, rmse, r2


# ------------------------------------------------------------------------------
# 5. MAIN EXECUTION PIPELINE
# ------------------------------------------------------------------------------
def main():
    print("=======================================================")
    print("  StockWare ML Pipeline: Predictive Demand Forecasting ")
    print("=======================================================")

    script_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(script_dir, "data")
    os.makedirs(data_dir, exist_ok=True)
    csv_path = os.path.join(data_dir, "sales_history.csv")
    model_output = os.path.join(script_dir, "random_forest_demand_model.pkl")

    # 1. Ingest from SQLite
    raw_df = get_or_generate_sales_data(filepath=csv_path)

    # 2. Engineer features
    feat_df = engineer_features(raw_df)

    # 3. Train, Evaluate & Export Model
    model, rmse, r2 = train_demand_model(
        feat_df,
        feature_cols=["month", "day_of_week", "lag_1_sales", "rolling_avg_3m", "price"],
        target_col="units_demanded",
        model_export_path=model_output
    )

    # 4. Sanity Test Inference
    sample_input = pd.DataFrame([{
        "month": 11,           # November
        "day_of_week": 5,      # Saturday
        "lag_1_sales": 22.0,   # High Friday volume
        "rolling_avg_3m": 19.5,# 3-day average
        "price": 29.99         # Wireless Mouse price
    }])

    test_pred = model.predict(sample_input)[0]
    print(f"[Forecaster] Inference Smoke Test:")
    print(f"  Input Features: {sample_input.to_dict(orient='records')[0]}")
    print(f"  Forecasted Demand: {test_pred:.2f} units (Rounded: {round(test_pred)} units)\n")


if __name__ == "__main__":
    main()
