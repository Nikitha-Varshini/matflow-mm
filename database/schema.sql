-- Smart Inventory and Procurement Management System (MatFlow MM)
-- MySQL Community Edition 8.0+ Schema
-- Normalized 13-Table Relational Design (Independent SAP MM-Inspired Prototype)

CREATE DATABASE IF NOT EXISTS smart_inventory_mm
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE smart_inventory_mm;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('Administrator', 'Purchase Manager', 'Store Manager') NOT NULL,
  department VARCHAR(80) NOT NULL DEFAULT 'Operations',
  phone VARCHAR(30) DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE materials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  material_code VARCHAR(30) NOT NULL UNIQUE,
  material_name VARCHAR(120) NOT NULL,
  category VARCHAR(60) NOT NULL,
  description VARCHAR(500) DEFAULT '',
  unit_of_measure VARCHAR(20) NOT NULL,
  available_quantity DECIMAL(12,3) NOT NULL DEFAULT 0,
  reserved_quantity DECIMAL(12,3) NOT NULL DEFAULT 0,
  minimum_stock_level DECIMAL(12,3) NOT NULL DEFAULT 0,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  storage_location VARCHAR(80) NOT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (available_quantity >= 0),
  CHECK (reserved_quantity >= 0),
  CHECK (minimum_stock_level >= 0),
  CHECK (unit_price >= 0),
  INDEX idx_materials_category (category)
) ENGINE=InnoDB;

CREATE TABLE vendors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_code VARCHAR(30) NOT NULL UNIQUE,
  vendor_name VARCHAR(100) NOT NULL,
  company_name VARCHAR(140) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  address VARCHAR(250) NOT NULL,
  supplied_categories VARCHAR(200) NOT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE requisitions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  requisition_number VARCHAR(30) NOT NULL UNIQUE,
  requested_by INT NOT NULL,
  department VARCHAR(100) NOT NULL,
  required_date DATE NOT NULL,
  description VARCHAR(500) DEFAULT '',
  status ENUM('Draft', 'Pending', 'Approved', 'Rejected', 'Converted to Purchase Order') NOT NULL DEFAULT 'Pending',
  approved_by INT NULL,
  decision_notes VARCHAR(300) DEFAULT '',
  decided_at TIMESTAMP NULL,
  is_auto_suggested TINYINT(1) NOT NULL DEFAULT 0,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (requested_by) REFERENCES users(id),
  FOREIGN KEY (approved_by) REFERENCES users(id),
  INDEX idx_pr_status (status)
) ENGINE=InnoDB;

CREATE TABLE requisition_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  requisition_id INT NOT NULL,
  material_id INT NOT NULL,
  requested_quantity DECIMAL(12,3) NOT NULL CHECK (requested_quantity > 0),
  estimated_unit_price DECIMAL(12,2) NOT NULL DEFAULT 0 CHECK (estimated_unit_price >= 0),
  notes VARCHAR(200) DEFAULT '',
  FOREIGN KEY (requisition_id) REFERENCES requisitions(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id)
) ENGINE=InnoDB;

CREATE TABLE purchase_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  po_number VARCHAR(30) NOT NULL UNIQUE,
  requisition_id INT NULL,
  vendor_id INT NOT NULL,
  created_by INT NOT NULL,
  order_date DATE NOT NULL,
  expected_delivery_date DATE NOT NULL,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 18.00 CHECK (tax_rate >= 0),
  subtotal DECIMAL(14,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes VARCHAR(500) DEFAULT '',
  status ENUM('Created', 'Pending', 'Approved', 'Partially Received', 'Fully Received', 'Cancelled') NOT NULL DEFAULT 'Created',
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (requisition_id) REFERENCES requisitions(id),
  FOREIGN KEY (vendor_id) REFERENCES vendors(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_po_status (status),
  INDEX idx_po_vendor (vendor_id),
  INDEX idx_po_date (order_date)
) ENGINE=InnoDB;

CREATE TABLE purchase_order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  purchase_order_id INT NOT NULL,
  material_id INT NOT NULL,
  ordered_quantity DECIMAL(12,3) NOT NULL CHECK (ordered_quantity > 0),
  received_quantity DECIMAL(12,3) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  unit_price DECIMAL(12,2) NOT NULL CHECK (unit_price >= 0),
  line_total DECIMAL(14,2) NOT NULL CHECK (line_total >= 0),
  FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id)
) ENGINE=InnoDB;

CREATE TABLE goods_receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gr_number VARCHAR(30) NOT NULL UNIQUE,
  purchase_order_id INT NOT NULL,
  received_by INT NOT NULL,
  delivery_date DATE NOT NULL,
  delivery_challan VARCHAR(60) DEFAULT '',
  notes VARCHAR(400) DEFAULT '',
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
  FOREIGN KEY (received_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE goods_receipt_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  goods_receipt_id INT NOT NULL,
  purchase_order_item_id INT NOT NULL,
  material_id INT NOT NULL,
  received_quantity DECIMAL(12,3) NOT NULL CHECK (received_quantity > 0),
  unit_price DECIMAL(12,2) NOT NULL CHECK (unit_price >= 0),
  FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts(id) ON DELETE CASCADE,
  FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id),
  FOREIGN KEY (material_id) REFERENCES materials(id)
) ENGINE=InnoDB;

CREATE TABLE goods_issues (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gi_number VARCHAR(30) NOT NULL UNIQUE,
  issued_by INT NOT NULL,
  destination_department VARCHAR(100) NOT NULL,
  purpose VARCHAR(200) NOT NULL,
  issue_date DATE NOT NULL,
  notes VARCHAR(400) DEFAULT '',
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (issued_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE goods_issue_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  goods_issue_id INT NOT NULL,
  material_id INT NOT NULL,
  issued_quantity DECIMAL(12,3) NOT NULL CHECK (issued_quantity > 0),
  unit_price DECIMAL(12,2) NOT NULL CHECK (unit_price >= 0),
  FOREIGN KEY (goods_issue_id) REFERENCES goods_issues(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id)
) ENGINE=InnoDB;

CREATE TABLE stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  material_id INT NOT NULL,
  movement_type ENUM('GR', 'GI', 'ADJ_IN', 'ADJ_OUT', 'OPENING') NOT NULL,
  reference_number VARCHAR(40) NOT NULL,
  quantity_change DECIMAL(12,3) NOT NULL,
  balance_after DECIMAL(12,3) NOT NULL CHECK (balance_after >= 0),
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
  performed_by INT NOT NULL,
  remarks VARCHAR(300) DEFAULT '',
  movement_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (material_id) REFERENCES materials(id),
  FOREIGN KEY (performed_by) REFERENCES users(id),
  INDEX idx_sm_material (material_id),
  INDEX idx_sm_date (movement_date)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  user_name VARCHAR(100) NOT NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(60) DEFAULT '',
  details VARCHAR(500) DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB;
