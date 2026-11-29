-- ============================================================================
-- AURA ERP - Dynamic Stock Movement Ledger v2 Migration
-- ============================================================================
-- Single Source of Truth: aura_stock_movement
-- Materialized Dimensional Buckets: aura_stock_balances
-- Controls: Warehouse, Variant (option_id), Rack/Bin (rack_id), Batch/Lot (batch_no),
--           Expiry Date (expiry / FEFO), Serial/IMEI (serial_no), Multi-Unit, Negative Overselling.
--
-- Note: For idempotent execution on MySQL 8.0 / 9.1+, run:
--   node API/scripts/migrate_stock_ledger_v2.js
-- ============================================================================

-- 1. Upgrade aura_stock_movement precision & dimensional tracking columns
ALTER TABLE aura_stock_movement
  MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  MODIFY COLUMN unit_quantity DECIMAL(18,4) NOT NULL DEFAULT 1.0000,
  MODIFY COLUMN real_unit_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  MODIFY COLUMN weight DECIMAL(18,4) NULL DEFAULT 0.0000;

-- Additional dimensional & audit columns (applied idempotently by runner script):
-- biller_id INT NULL
-- rack_id INT NULL
-- rack_code VARCHAR(55) NULL
-- batch_no VARCHAR(100) NULL
-- mfg_date DATE NULL
-- unit_factor DECIMAL(18,6) NOT NULL DEFAULT 1.000000
-- transaction_item_id INT NULL
-- avg_cost_snapshot DECIMAL(18,4) NOT NULL DEFAULT 0.0000
-- balance_after DECIMAL(18,4) NULL

-- 2. Upgrade summary tables to DECIMAL(18,4) (allows negative oversell balances without overflow)
ALTER TABLE aura_products
  MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE aura_warehouses_products
  MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE aura_warehouses_products_variants
  MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

ALTER TABLE aura_product_variants
  MODIFY COLUMN quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000;

-- 3. Create Materialized Dimensional Stock Balances Table
CREATE TABLE IF NOT EXISTS aura_stock_balances (
  id BIGINT NOT NULL AUTO_INCREMENT,
  bucket_key VARCHAR(255) NOT NULL,
  product_id INT NOT NULL,
  warehouse_id INT NOT NULL,
  option_id INT NULL DEFAULT NULL,
  rack_id INT NULL DEFAULT NULL,
  rack_code VARCHAR(55) NULL DEFAULT NULL,
  batch_no VARCHAR(100) NULL DEFAULT NULL,
  mfg_date DATE NULL DEFAULT NULL,
  expiry DATE NULL DEFAULT NULL,
  serial_no VARCHAR(100) NULL DEFAULT NULL,
  quantity DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  weight DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  avg_cost DECIMAL(18,4) NOT NULL DEFAULT 0.0000,
  first_in_date DATETIME NULL DEFAULT NULL,
  last_movement_id INT NULL DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_stock_bucket (bucket_key),
  KEY idx_sb_prod_wh (product_id, warehouse_id, quantity),
  KEY idx_sb_wh_expiry (warehouse_id, expiry, quantity),
  KEY idx_sb_wh_batch (warehouse_id, batch_no, product_id),
  KEY idx_sb_wh_rack (warehouse_id, rack_id, product_id),
  KEY idx_sb_prod_opt (product_id, warehouse_id, option_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
