"""
StockWare Full-Stack SaaS Database Engine & ORM Layer
=====================================================
Module: backend/database.py
Description: Production-ready SQLAlchemy ORM models, session management, and auto-seeding logic.
Supports multi-tenant SaaS capabilities:
  - Users & RBAC (Admin, Operations Manager, Warehouse Staff)
  - Products & Inventory Racks (15 SKUs across 3 Aisles)
  - Granular Sales History (900 records for ML training)
  - Suppliers & Procurement Management
  - Purchase Orders Workflow (Pending, In Transit, Fulfilled)
  - Enterprise Audit Trail & Activity Logs
"""

import os
from datetime import datetime, date, timedelta, timezone
import random
from typing import List, Dict, Any, Optional

from sqlalchemy import (
    create_engine, Column, Integer, String, Float, Date, DateTime, ForeignKey, Index, text, desc
)
from sqlalchemy.orm import declarative_base, sessionmaker, relationship, Session

Base = declarative_base()

# Resolve Database Path (PostgreSQL via DATABASE_URL or SQLite zero-config)
DB_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "database"))
os.makedirs(DB_DIR, exist_ok=True)
SQLITE_PATH = os.path.join(DB_DIR, "stockware.db")

DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{SQLITE_PATH}")

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    echo=False
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


# ------------------------------------------------------------------------------
# 1. ORM ENTITIES
# ------------------------------------------------------------------------------
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    full_name = Column(String(100), nullable=False, default="System User")
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="staff")  # admin, manager, staff
    tenant_name = Column(String(100), nullable=False, default="StockWare Global Hub")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    sku = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)
    category = Column(String(100), nullable=False)
    unit_price = Column(Float, nullable=False)
    cost_price = Column(Float, nullable=False, default=15.0)
    reorder_level = Column(Integer, nullable=False, default=15)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    inventory_records = relationship("Inventory", back_populates="product", cascade="all, delete-orphan")
    sales_records = relationship("SalesHistory", back_populates="product", cascade="all, delete-orphan")
    purchase_orders = relationship("PurchaseOrder", back_populates="product", cascade="all, delete-orphan")


class Inventory(Base):
    __tablename__ = "inventory"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    warehouse_location = Column(String(100), nullable=False)
    current_stock = Column(Integer, nullable=False, default=0)
    last_updated = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    product = relationship("Product", back_populates="inventory_records")


class SalesHistory(Base):
    __tablename__ = "sales_history"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    quantity_sold = Column(Integer, nullable=False)
    sale_date = Column(Date, nullable=False, index=True)
    seasonality_flag = Column(Integer, nullable=False, default=0)

    product = relationship("Product", back_populates="sales_records")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    contact_email = Column(String(100), nullable=False)
    category = Column(String(100), nullable=False)
    lead_time_days = Column(Integer, nullable=False, default=3)
    reliability_score = Column(Float, nullable=False, default=95.0)
    status = Column(String(20), nullable=False, default="Active")

    purchase_orders = relationship("PurchaseOrder", back_populates="supplier")


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    po_number = Column(String(50), unique=True, nullable=False, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_cost = Column(Float, nullable=False)
    total_amount = Column(Float, nullable=False)
    status = Column(String(20), nullable=False, default="PENDING")  # PENDING, APPROVED, IN_TRANSIT, FULFILLED
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    expected_delivery = Column(Date, nullable=False)

    supplier = relationship("Supplier", back_populates="purchase_orders")
    product = relationship("Product", back_populates="purchase_orders")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    action = Column(String(100), nullable=False)  # RESTOCK, PREDICTION_RUN, PO_CREATED, SETTINGS_UPDATE
    entity_type = Column(String(50), nullable=False)  # INVENTORY, PURCHASE_ORDER, ML_MODEL
    entity_id = Column(String(50), nullable=False)
    actor = Column(String(50), nullable=False, default="admin_user")
    details = Column(String(255), nullable=False)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)


# Rapid lookup indices
Index("idx_sales_prod_date", SalesHistory.product_id, SalesHistory.sale_date)
Index("idx_po_status", PurchaseOrder.status)


# ------------------------------------------------------------------------------
# 2. SEED DATA CATALOGS
# ------------------------------------------------------------------------------
EXPANDED_PRODUCTS_CATALOG = [
    # Aisle A: Computing & High-Performance Hardware
    {
        "id": 1, "sku": "SKU-WM01", "name": "Wireless Ergonomic Mouse",
        "category": "Electronics", "unit_price": 29.99, "cost_price": 14.50, "reorder_level": 25,
        "warehouse_location": "Aisle A - Bay 01", "current_stock": 28, "base_demand": 18
    },
    {
        "id": 2, "sku": "SKU-KB02", "name": "Mechanical RGB Keyboard",
        "category": "Electronics", "unit_price": 79.50, "cost_price": 38.00, "reorder_level": 15,
        "warehouse_location": "Aisle A - Bay 02", "current_stock": 45, "base_demand": 9
    },
    {
        "id": 3, "sku": "SKU-HB03", "name": "7-in-1 USB-C Multiport Hub",
        "category": "Accessories", "unit_price": 42.00, "cost_price": 19.50, "reorder_level": 20,
        "warehouse_location": "Aisle A - Bay 03", "current_stock": 14, "base_demand": 15
    },
    {
        "id": 4, "sku": "SKU-MN04", "name": "27-inch 4K UHD Pro Display",
        "category": "Electronics", "unit_price": 349.99, "cost_price": 210.00, "reorder_level": 10,
        "warehouse_location": "Aisle A - Bay 04", "current_stock": 8, "base_demand": 6
    },
    {
        "id": 5, "sku": "SKU-SD05", "name": "Portable NVMe SSD 1TB",
        "category": "Storage", "unit_price": 109.99, "cost_price": 62.00, "reorder_level": 18,
        "warehouse_location": "Aisle A - Bay 05", "current_stock": 35, "base_demand": 12
    },

    # Aisle B: Audio & Smart Wearables
    {
        "id": 6, "sku": "SKU-HP06", "name": "Active Noise-Cancelling Headphones",
        "category": "Audio", "unit_price": 149.99, "cost_price": 74.00, "reorder_level": 12,
        "warehouse_location": "Aisle B - Bay 01", "current_stock": 9, "base_demand": 7
    },
    {
        "id": 7, "sku": "SKU-SW07", "name": "GPS Smart Fitness Tracker Watch",
        "category": "Wearables", "unit_price": 199.95, "cost_price": 95.00, "reorder_level": 15,
        "warehouse_location": "Aisle B - Bay 02", "current_stock": 30, "base_demand": 11
    },
    {
        "id": 8, "sku": "SKU-MC08", "name": "Studio USB Condenser Microphone",
        "category": "Audio", "unit_price": 69.99, "cost_price": 32.50, "reorder_level": 16,
        "warehouse_location": "Aisle B - Bay 03", "current_stock": 22, "base_demand": 10
    },
    {
        "id": 9, "sku": "SKU-EB09", "name": "True Wireless Spatial Earbuds",
        "category": "Audio", "unit_price": 89.00, "cost_price": 41.00, "reorder_level": 20,
        "warehouse_location": "Aisle B - Bay 04", "current_stock": 11, "base_demand": 17
    },
    {
        "id": 10, "sku": "SKU-SP10", "name": "Rugged Waterproof Bluetooth Speaker",
        "category": "Audio", "unit_price": 59.99, "cost_price": 28.00, "reorder_level": 18,
        "warehouse_location": "Aisle B - Bay 05", "current_stock": 28, "base_demand": 13
    },

    # Aisle C: Smart Office & Lifestyle
    {
        "id": 11, "sku": "SKU-TM11", "name": "Thermal Insulated Tumbler 32oz",
        "category": "Kitchen", "unit_price": 24.99, "cost_price": 9.50, "reorder_level": 30,
        "warehouse_location": "Aisle C - Bay 01", "current_stock": 85, "base_demand": 24
    },
    {
        "id": 12, "sku": "SKU-LP12", "name": "Aluminum Ergonomic Laptop Riser",
        "category": "Office", "unit_price": 39.99, "cost_price": 16.00, "reorder_level": 20,
        "warehouse_location": "Aisle C - Bay 02", "current_stock": 42, "base_demand": 14
    },
    {
        "id": 13, "sku": "SKU-DL13", "name": "Smart Ambient LED Desk Lamp",
        "category": "Lighting", "unit_price": 49.50, "cost_price": 21.00, "reorder_level": 22,
        "warehouse_location": "Aisle C - Bay 03", "current_stock": 15, "base_demand": 16
    },
    {
        "id": 14, "sku": "SKU-CP14", "name": "Fast Wireless Charging Pad 15W",
        "category": "Accessories", "unit_price": 34.99, "cost_price": 13.00, "reorder_level": 25,
        "warehouse_location": "Aisle C - Bay 04", "current_stock": 16, "base_demand": 18
    },
    {
        "id": 15, "sku": "SKU-MO15", "name": "Smart Desktop Hydroponic Planter",
        "category": "Lifestyle", "unit_price": 54.99, "cost_price": 24.50, "reorder_level": 14,
        "warehouse_location": "Aisle C - Bay 05", "current_stock": 26, "base_demand": 8
    }
]

SUPPLIERS_CATALOG = [
    {"id": 1, "name": "Apex Micro-Logistics", "contact_email": "supply@apexlogistics.com", "category": "Electronics & Displays", "lead_time_days": 2, "reliability_score": 99.2},
    {"id": 2, "name": "OmniGear Peripherals", "contact_email": "orders@omnigear.io", "category": "Computer Peripherals & Storage", "lead_time_days": 3, "reliability_score": 97.5},
    {"id": 3, "name": "AcousticCore Audio Labs", "contact_email": "b2b@acousticcore.com", "category": "Audio & Smart Wearables", "lead_time_days": 4, "reliability_score": 96.8},
    {"id": 4, "name": "Nordic SmartHome Co.", "contact_email": "procure@nordicsmarthome.se", "category": "Smart Office & Lifestyle", "lead_time_days": 3, "reliability_score": 98.4}
]


# ------------------------------------------------------------------------------
# 3. DATABASE INITIALIZATION & SEEDING
# ------------------------------------------------------------------------------
def init_db(force_reseed: bool = False):
    """Initializes schema and seeds baseline SaaS data if fresh or requested."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        existing_products = db.query(Product).count()
        if existing_products >= len(EXPANDED_PRODUCTS_CATALOG) and not force_reseed:
            # Check if suppliers exist
            if db.query(Supplier).count() == 0:
                _seed_saas_extensions(db)
            print(f"[StockWare DB] Database active. Products: {existing_products}, Suppliers: {db.query(Supplier).count()}.")
            return

        print(f"[StockWare DB] Seeding full SaaS database...")

        if force_reseed:
            db.query(AuditLog).delete()
            db.query(PurchaseOrder).delete()
            db.query(Supplier).delete()
            db.query(SalesHistory).delete()
            db.query(Inventory).delete()
            db.query(Product).delete()
            db.query(User).delete()
            db.commit()

        # 1. Users
        if db.query(User).count() == 0:
            db.add_all([
                User(username="admin_user", full_name="Sarah Chen (Director of Ops)", password_hash="$2b$12$e8YkZ7cMvXyUu0nZ6J0VnOp1w5Jz0Q5qM.FkYwM.t/aG9R2OaG9R2", role="admin", tenant_name="StockWare Global Logistics"),
                User(username="warehouse_lead", full_name="Marcus Vance (Warehouse Lead)", password_hash="$2b$12$K1dJvL8hY3vUu0nZ6J0VnOp1w5Jz0Q5qM.FkYwM.t/aG9R2OaG9R2", role="manager", tenant_name="StockWare Global Logistics")
            ])
            db.commit()

        # 2. Products & Inventory & Sales
        start_date = date(2026, 9, 20)
        random.seed(42)

        for p_data in EXPANDED_PRODUCTS_CATALOG:
            prod = db.query(Product).filter(Product.sku == p_data["sku"]).first()
            if not prod:
                prod = Product(
                    id=p_data["id"],
                    sku=p_data["sku"],
                    name=p_data["name"],
                    category=p_data["category"],
                    unit_price=p_data["unit_price"],
                    cost_price=p_data["cost_price"],
                    reorder_level=p_data["reorder_level"]
                )
                db.add(prod)
                db.flush()

                inv = Inventory(
                    product_id=prod.id,
                    warehouse_location=p_data["warehouse_location"],
                    current_stock=p_data["current_stock"],
                    last_updated=datetime.now(timezone.utc)
                )
                db.add(inv)

                # 60 Days of Sales History
                for day_offset in range(60):
                    cur_date = start_date + timedelta(days=day_offset)
                    dow = cur_date.weekday()
                    is_weekend = 1 if dow in (4, 5, 6) else 0

                    base = p_data["base_demand"]
                    multiplier = 1.45 if is_weekend else 1.0
                    noise = random.randint(-2, 2)
                    daily_sold = max(1, int(round(base * multiplier + noise)))

                    sale_entry = SalesHistory(
                        product_id=prod.id,
                        quantity_sold=daily_sold,
                        sale_date=cur_date,
                        seasonality_flag=is_weekend
                    )
                    db.add(sale_entry)

        db.commit()

        # 3. Suppliers & Purchase Orders & Audit Logs
        _seed_saas_extensions(db)
        print(f"[StockWare DB] Full-stack SaaS database initialization complete.")
    except Exception as e:
        db.rollback()
        print(f"[StockWare DB] Seed error: {e}")
    finally:
        db.close()


def _seed_saas_extensions(db: Session):
    """Populates Suppliers, Purchase Orders, and Audit Logs."""
    if db.query(Supplier).count() == 0:
        for s in SUPPLIERS_CATALOG:
            db.add(Supplier(
                id=s["id"],
                name=s["name"],
                contact_email=s["contact_email"],
                category=s["category"],
                lead_time_days=s["lead_time_days"],
                reliability_score=s["reliability_score"],
                status="Active"
            ))
        db.commit()

    if db.query(PurchaseOrder).count() == 0:
        today = date.today()
        pos = [
            PurchaseOrder(
                po_number="PO-2026-1048",
                supplier_id=1,
                product_id=4,  # 4K Display (Low stock: 8)
                quantity=20,
                unit_cost=210.00,
                total_amount=4200.00,
                status="IN_TRANSIT",
                created_at=datetime.now(timezone.utc) - timedelta(days=2),
                expected_delivery=today + timedelta(days=1)
            ),
            PurchaseOrder(
                po_number="PO-2026-1049",
                supplier_id=3,
                product_id=6,  # Headphones (Low stock: 9)
                quantity=30,
                unit_cost=74.00,
                total_amount=2220.00,
                status="APPROVED",
                created_at=datetime.now(timezone.utc) - timedelta(days=1),
                expected_delivery=today + timedelta(days=3)
            ),
            PurchaseOrder(
                po_number="PO-2026-1050",
                supplier_id=2,
                product_id=3,  # Multiport Hub (Stock: 14)
                quantity=40,
                unit_cost=19.50,
                total_amount=780.00,
                status="PENDING",
                created_at=datetime.now(timezone.utc),
                expected_delivery=today + timedelta(days=4)
            ),
            PurchaseOrder(
                po_number="PO-2026-1045",
                supplier_id=4,
                product_id=11,  # Tumbler
                quantity=60,
                unit_cost=9.50,
                total_amount=570.00,
                status="FULFILLED",
                created_at=datetime.now(timezone.utc) - timedelta(days=10),
                expected_delivery=today - timedelta(days=7)
            )
        ]
        db.add_all(pos)
        db.commit()

    if db.query(AuditLog).count() == 0:
        logs = [
            AuditLog(action="MODEL_RETRAINED", entity_type="ML_MODEL", entity_id="RF-v2.0", actor="system_daemon", details="Random Forest model trained on 900 records. R² = 93.14%, RMSE = 1.7105"),
            AuditLog(action="RESTOCK", entity_type="INVENTORY", entity_id="SKU-WM01", actor="admin_user", details="Restocked +35 units into Aisle A - Bay 01. New stock: 28"),
            AuditLog(action="PO_CREATED", entity_type="PURCHASE_ORDER", entity_id="PO-2026-1049", actor="admin_user", details="Created Purchase Order for 30x Active Noise-Cancelling Headphones ($2,220.00)"),
            AuditLog(action="PO_STATUS_UPDATE", entity_type="PURCHASE_ORDER", entity_id="PO-2026-1048", actor="warehouse_lead", details="Supplier confirmed dispatch. PO-2026-1048 status shifted to IN_TRANSIT"),
            AuditLog(action="THRESHOLD_ALERT", entity_type="INVENTORY", entity_id="SKU-MN04", actor="system_daemon", details="Stock level (8 units) breached safety threshold (10 units). Auto-replenishment triggered")
        ]
        db.add_all(logs)
        db.commit()


def get_db():
    """Dependency helper yielding a scoped database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_latest_sales_features(db: Session, product_id: int) -> Dict[str, float]:
    """Calculates lag_1_sales and rolling_avg_3m from the latest sales records."""
    recent_sales = (
        db.query(SalesHistory.quantity_sold)
        .filter(SalesHistory.product_id == product_id)
        .order_by(desc(SalesHistory.sale_date))
        .limit(4)
        .all()
    )
    if not recent_sales:
        return {"lag_1_sales": 12.0, "rolling_avg_3m": 12.0}

    values = [row[0] for row in recent_sales]
    lag_1 = float(values[0]) if len(values) >= 1 else 12.0
    rolling_3 = float(sum(values[:3]) / len(values[:3])) if len(values) >= 1 else lag_1

    return {
        "lag_1_sales": lag_1,
        "rolling_avg_3m": round(rolling_3, 2)
    }


def restock_item(db: Session, product_id: int, quantity: int, actor: str = "admin_user") -> Optional[Dict[str, Any]]:
    """Increments stock in database, logs audit record, and updates timestamp."""
    inv = db.query(Inventory).filter(Inventory.product_id == product_id).first()
    if not inv:
        return None

    inv.current_stock += quantity
    inv.last_updated = datetime.now(timezone.utc)

    prod = inv.product

    # Create Audit Log
    log = AuditLog(
        action="RESTOCK",
        entity_type="INVENTORY",
        entity_id=prod.sku,
        actor=actor,
        details=f"Restocked +{quantity} units into {inv.warehouse_location}. Current stock: {inv.current_stock}"
    )
    db.add(log)
    db.commit()
    db.refresh(inv)

    features = get_latest_sales_features(db, product_id)

    return {
        "id": prod.id,
        "sku": prod.sku,
        "name": prod.name,
        "category": prod.category,
        "unit_price": prod.unit_price,
        "reorder_level": prod.reorder_level,
        "warehouse_location": inv.warehouse_location,
        "current_stock": inv.current_stock,
        "last_updated": inv.last_updated.isoformat(),
        "features": features
    }


if __name__ == "__main__":
    init_db(force_reseed=True)
