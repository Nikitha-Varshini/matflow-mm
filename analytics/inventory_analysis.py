"""
Smart Inventory & Procurement Analytics (MatFlow MM)
Reads live data directly from the relational database (SQLite default or MySQL via DB_ENGINE=mysql)
and exports summary JSON + Matplotlib PNG charts to analytics/reports/.
"""

import json
import os
import sqlite3
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from dotenv import load_dotenv

load_dotenv()

REPORT_DIR = Path(__file__).parent / "reports"
REPORT_DIR.mkdir(parents=True, exist_ok=True)


def get_connection():
    engine = os.getenv("DB_ENGINE", "sqlite").lower()
    if engine == "mysql":
        import pymysql

        return pymysql.connect(
            host=os.getenv("DB_HOST", "localhost"),
            port=int(os.getenv("DB_PORT", "3306")),
            user=os.getenv("DB_USER", "root"),
            password=os.getenv("DB_PASSWORD", ""),
            database=os.getenv("DB_NAME", "smart_inventory_mm"),
        )
    sqlite_path = os.getenv(
        "SQLITE_DB_PATH",
        str(Path(__file__).resolve().parent.parent / "data" / "smart_inventory_mm.sqlite"),
    )
    return sqlite3.connect(sqlite_path)


def run_analysis():
    conn = get_connection()
    try:
        materials = pd.read_sql_query("SELECT * FROM materials", conn)
        purchase_orders = pd.read_sql_query(
            "SELECT * FROM purchase_orders WHERE status != 'Cancelled'", conn
        )
        vendors = pd.read_sql_query("SELECT * FROM vendors", conn)
        movements = pd.read_sql_query("SELECT * FROM stock_movements", conn)
    finally:
        conn.close()

    materials["stock_value"] = materials["available_quantity"] * materials["unit_price"]
    total_inventory_value = float(np.round(materials["stock_value"].sum(), 2))
    low_stock_df = materials[materials["available_quantity"] <= materials["minimum_stock_level"]]

    purchase_orders["order_month"] = pd.to_datetime(purchase_orders["order_date"]).dt.strftime("%Y-%m")
    monthly_spend = (
        purchase_orders.groupby("order_month", as_index=False)["total_amount"]
        .sum()
        .rename(columns={"total_amount": "expenditure"})
        .sort_values("order_month")
    )

    vendor_stats = (
        purchase_orders.merge(vendors[["id", "company_name"]], left_on="vendor_id", right_on="id", how="left")
        .groupby("company_name", as_index=False)["total_amount"]
        .agg(["sum", "count"])
        .reset_index()
        .rename(columns={"company_name": "vendor", "sum": "total_spend", "count": "po_count"})
        .sort_values("total_spend", ascending=False)
    )

    gi_moves = movements[movements["movement_type"] == "GI"].copy()
    gi_moves["abs_qty"] = gi_moves["quantity_change"].abs()
    velocity = (
        gi_moves.groupby("material_id", as_index=False)["abs_qty"]
        .sum()
        .merge(materials[["id", "material_code", "material_name"]], left_on="material_id", right_on="id", how="right")
        .fillna({"abs_qty": 0})
        .rename(columns={"abs_qty": "total_issued"})
    )

    fast_moving = velocity.sort_values("total_issued", ascending=False).head(5)
    slow_moving = velocity.sort_values("total_issued", ascending=True).head(5)

    # Save charts
    plt.style.use("seaborn-v0_8-whitegrid")

    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.bar(monthly_spend["order_month"], monthly_spend["expenditure"], color="#0A6ED1")
    ax.set_title("Monthly Procurement Expenditure")
    ax.set_ylabel("Amount (INR)")
    ax.set_xlabel("Month")
    plt.tight_layout()
    fig.savefig(REPORT_DIR / "monthly_expenditure.png", dpi=150)
    plt.close(fig)

    cat_val = materials.groupby("category")["stock_value"].sum().sort_values(ascending=True)
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.barh(cat_val.index, cat_val.values, color="#354A5F")
    ax.set_title("Inventory Valuation by Category")
    ax.set_xlabel("Valuation (INR)")
    plt.tight_layout()
    fig.savefig(REPORT_DIR / "category_valuation.png", dpi=150)
    plt.close(fig)

    summary = {
        "total_inventory_value": total_inventory_value,
        "total_materials": int(len(materials)),
        "low_stock_count": int(len(low_stock_df)),
        "monthly_procurement": monthly_spend.to_dict(orient="records"),
        "vendor_spend": vendor_stats.to_dict(orient="records"),
        "fast_moving": fast_moving[["material_code", "material_name", "total_issued"]].to_dict(orient="records"),
        "slow_moving": slow_moving[["material_code", "material_name", "total_issued"]].to_dict(orient="records"),
    }

    (REPORT_DIR / "analytics_summary.json").write_text(json.dumps(summary, indent=2))
    print(f"Analytics generated successfully in {REPORT_DIR}")


if __name__ == "__main__":
    run_analysis()
