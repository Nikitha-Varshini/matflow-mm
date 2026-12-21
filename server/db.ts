import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.join(DATA_DIR, 'smart_inventory_mm.sqlite');

export const db = new DatabaseSync(DB_PATH);

// Enforce foreign keys and WAL durability for reliable multi-table transactions
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback failure if already rolled back
    }
    throw err;
  }
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Administrator', 'Purchase Manager', 'Store Manager')),
      department TEXT NOT NULL DEFAULT 'Operations',
      phone TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_code TEXT NOT NULL UNIQUE,
      material_name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT DEFAULT '',
      unit_of_measure TEXT NOT NULL,
      available_quantity REAL NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
      reserved_quantity REAL NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
      minimum_stock_level REAL NOT NULL DEFAULT 0 CHECK (minimum_stock_level >= 0),
      unit_price REAL NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
      storage_location TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_code TEXT NOT NULL UNIQUE,
      vendor_name TEXT NOT NULL,
      company_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      supplied_categories TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS requisitions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_number TEXT NOT NULL UNIQUE,
      requested_by INTEGER NOT NULL,
      department TEXT NOT NULL,
      required_date TEXT NOT NULL,
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Draft', 'Pending', 'Approved', 'Rejected', 'Converted to Purchase Order')),
      approved_by INTEGER,
      decision_notes TEXT DEFAULT '',
      decided_at TEXT,
      is_auto_suggested INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (requested_by) REFERENCES users(id),
      FOREIGN KEY (approved_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS requisition_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      requisition_id INTEGER NOT NULL,
      material_id INTEGER NOT NULL,
      requested_quantity REAL NOT NULL CHECK (requested_quantity > 0),
      estimated_unit_price REAL NOT NULL DEFAULT 0 CHECK (estimated_unit_price >= 0),
      notes TEXT DEFAULT '',
      FOREIGN KEY (requisition_id) REFERENCES requisitions(id) ON DELETE CASCADE,
      FOREIGN KEY (material_id) REFERENCES materials(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT NOT NULL UNIQUE,
      requisition_id INTEGER,
      vendor_id INTEGER NOT NULL,
      created_by INTEGER NOT NULL,
      order_date TEXT NOT NULL,
      expected_delivery_date TEXT NOT NULL,
      tax_rate REAL NOT NULL DEFAULT 18.0 CHECK (tax_rate >= 0),
      subtotal REAL NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
      tax_amount REAL NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
      total_amount REAL NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Created' CHECK (status IN ('Created', 'Pending', 'Approved', 'Partially Received', 'Fully Received', 'Cancelled')),
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (requisition_id) REFERENCES requisitions(id),
      FOREIGN KEY (vendor_id) REFERENCES vendors(id),
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_order_id INTEGER NOT NULL,
      material_id INTEGER NOT NULL,
      ordered_quantity REAL NOT NULL CHECK (ordered_quantity > 0),
      received_quantity REAL NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      line_total REAL NOT NULL CHECK (line_total >= 0),
      FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
      FOREIGN KEY (material_id) REFERENCES materials(id)
    );

    CREATE TABLE IF NOT EXISTS goods_receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gr_number TEXT NOT NULL UNIQUE,
      purchase_order_id INTEGER NOT NULL,
      received_by INTEGER NOT NULL,
      delivery_date TEXT NOT NULL,
      delivery_challan TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders(id),
      FOREIGN KEY (received_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS goods_receipt_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goods_receipt_id INTEGER NOT NULL,
      purchase_order_item_id INTEGER NOT NULL,
      material_id INTEGER NOT NULL,
      received_quantity REAL NOT NULL CHECK (received_quantity > 0),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts(id) ON DELETE CASCADE,
      FOREIGN KEY (purchase_order_item_id) REFERENCES purchase_order_items(id),
      FOREIGN KEY (material_id) REFERENCES materials(id)
    );

    CREATE TABLE IF NOT EXISTS goods_issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gi_number TEXT NOT NULL UNIQUE,
      issued_by INTEGER NOT NULL,
      destination_department TEXT NOT NULL,
      purpose TEXT NOT NULL,
      issue_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (issued_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS goods_issue_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goods_issue_id INTEGER NOT NULL,
      material_id INTEGER NOT NULL,
      issued_quantity REAL NOT NULL CHECK (issued_quantity > 0),
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      FOREIGN KEY (goods_issue_id) REFERENCES goods_issues(id) ON DELETE CASCADE,
      FOREIGN KEY (material_id) REFERENCES materials(id)
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      material_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL CHECK (movement_type IN ('GR', 'GI', 'ADJ_IN', 'ADJ_OUT', 'OPENING')),
      reference_number TEXT NOT NULL,
      quantity_change REAL NOT NULL,
      balance_after REAL NOT NULL CHECK (balance_after >= 0),
      unit_price REAL NOT NULL DEFAULT 0,
      performed_by INTEGER NOT NULL,
      remarks TEXT DEFAULT '',
      movement_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (material_id) REFERENCES materials(id),
      FOREIGN KEY (performed_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT DEFAULT '',
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_materials_category ON materials(category);
    CREATE INDEX IF NOT EXISTS idx_materials_code ON materials(material_code);
    CREATE INDEX IF NOT EXISTS idx_po_status ON purchase_orders(status);
    CREATE INDEX IF NOT EXISTS idx_po_vendor ON purchase_orders(vendor_id);
    CREATE INDEX IF NOT EXISTS idx_po_date ON purchase_orders(order_date);
    CREATE INDEX IF NOT EXISTS idx_pr_status ON requisitions(status);
    CREATE INDEX IF NOT EXISTS idx_sm_material ON stock_movements(material_id);
    CREATE INDEX IF NOT EXISTS idx_sm_date ON stock_movements(movement_date);
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  `);
}

export function generateCode(prefix: string, table: string, column: string): string {
  const allowedTables: Record<string, string> = {
    materials: 'material_code',
    vendors: 'vendor_code',
    requisitions: 'requisition_number',
    purchase_orders: 'po_number',
    goods_receipts: 'gr_number',
    goods_issues: 'gi_number',
  };
  if (allowedTables[table] !== column) {
    throw new Error('Invalid code generator target');
  }
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM ${table}`)
    .get() as { cnt: number };
  let nextNum = (row?.cnt ?? 0) + 1;
  while (true) {
    const candidate = `${prefix}-${String(nextNum).padStart(4, '0')}`;
    const exists = db
      .prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`)
      .get(candidate);
    if (!exists) return candidate;
    nextNum++;
  }
}

export function logAudit(
  userId: number | null,
  userName: string,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string
): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, details)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, userName, action, entityType, String(entityId), details);
}
