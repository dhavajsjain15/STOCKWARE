-- =============================================================================
-- StockWare Full-Stack SaaS Database Schema & Initial Seed Data
-- Database Engine: PostgreSQL 14+ / Compatible with SQLite 3
-- Module: Enterprise Multi-Tier Inventory, Procurement & Predictive Forecasting
-- =============================================================================

DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS purchase_orders CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;
DROP TABLE IF EXISTS sales_history CASCADE;
DROP TABLE IF EXISTS inventory CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- -----------------------------------------------------------------------------
-- 1. USERS & RBAC TABLE
-- -----------------------------------------------------------------------------
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    full_name VARCHAR(100) NOT NULL DEFAULT 'System User',
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'manager', 'staff')),
    tenant_name VARCHAR(100) NOT NULL DEFAULT 'StockWare Global Logistics',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 2. PRODUCTS MASTER CATALOG
-- -----------------------------------------------------------------------------
CREATE TABLE products (
    id SERIAL PRIMARY KEY,
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    category VARCHAR(100) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price > 0),
    cost_price NUMERIC(10, 2) NOT NULL DEFAULT 15.00 CHECK (cost_price > 0),
    reorder_level INTEGER NOT NULL DEFAULT 15 CHECK (reorder_level >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 3. INVENTORY STORAGE POSITIONS
-- -----------------------------------------------------------------------------
CREATE TABLE inventory (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_location VARCHAR(100) NOT NULL,
    current_stock INTEGER NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_product_warehouse UNIQUE (product_id, warehouse_location)
);

-- -----------------------------------------------------------------------------
-- 4. SALES TRANSACTION HISTORY (Time-Series for Random Forest Training)
-- -----------------------------------------------------------------------------
CREATE TABLE sales_history (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity_sold INTEGER NOT NULL CHECK (quantity_sold >= 0),
    sale_date DATE NOT NULL,
    seasonality_flag INTEGER NOT NULL DEFAULT 0 CHECK (seasonality_flag IN (0, 1))
);

-- -----------------------------------------------------------------------------
-- 5. SUPPLIERS & PROCUREMENT DIRECTORY
-- -----------------------------------------------------------------------------
CREATE TABLE suppliers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    contact_email VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    lead_time_days INTEGER NOT NULL DEFAULT 3,
    reliability_score NUMERIC(5, 2) NOT NULL DEFAULT 95.00,
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
);

-- -----------------------------------------------------------------------------
-- 6. PURCHASE ORDERS WORKFLOW
-- -----------------------------------------------------------------------------
CREATE TABLE purchase_orders (
    id SERIAL PRIMARY KEY,
    po_number VARCHAR(50) UNIQUE NOT NULL,
    supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost NUMERIC(10, 2) NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'IN_TRANSIT', 'FULFILLED')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expected_delivery DATE NOT NULL
);

-- -----------------------------------------------------------------------------
-- 7. AUDIT LOGS & SYSTEM ACTIVITY TRAIL
-- -----------------------------------------------------------------------------
CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(50) NOT NULL,
    actor VARCHAR(50) NOT NULL DEFAULT 'admin_user',
    details VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indices
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_inventory_product_id ON inventory(product_id);
CREATE INDEX idx_sales_prod_date ON sales_history(product_id, sale_date);
CREATE INDEX idx_po_status ON purchase_orders(status);
CREATE INDEX idx_audit_time ON audit_logs(timestamp);
