import express, { type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, generateCode, logAudit, withTransaction } from '../db.ts';
import { requireAuth, requireRole, signToken, type UserRole } from '../auth.ts';

const router = express.Router();

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function handleError(res: Response, err: unknown, fallback = 'Internal server error'): void {
  const message = err instanceof Error ? err.message : fallback;
  if (message.includes('UNIQUE constraint failed')) {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  if (message.includes('CHECK constraint failed')) {
    res.status(400).json({ error: 'Validation rule violated (for example, negative stock is not allowed).' });
    return;
  }
  if (message.includes('FOREIGN KEY constraint failed')) {
    res.status(409).json({ error: 'This record is referenced by other transactions and cannot be deleted.' });
    return;
  }
  res.status(500).json({ error: fallback });
}

// ---------------------------------------------------------------------------
// Health & Demo Info
// ---------------------------------------------------------------------------
router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', database: 'sqlite-relational', time: new Date().toISOString() });
});

router.get('/auth/demo-accounts', (_req: Request, res: Response) => {
  const enabled = process.env.ENABLE_DEMO_ACCOUNTS !== 'false';
  if (!enabled) {
    res.json({ enabled: false, accounts: [] });
    return;
  }
  res.json({
    enabled: true,
    note: 'Demonstration accounts for internship review prototype only.',
    accounts: [
      { role: 'Administrator', email: 'admin@matflow-demo.local', label: 'Ananya Kulkarni — Plant Admin' },
      { role: 'Purchase Manager', email: 'buyer@matflow-demo.local', label: 'Rohan Deshmukh — Procurement' },
      { role: 'Store Manager', email: 'stores@matflow-demo.local', label: 'Meera Nair — Central Stores' },
    ],
  });
});

// ---------------------------------------------------------------------------
// Authentication & User Management
// ---------------------------------------------------------------------------
const registerSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(6).max(100),
  role: z.enum(['Purchase Manager', 'Store Manager']).default('Store Manager'),
  department: z.string().trim().min(2).max(80).default('Central Stores'),
  phone: z.string().trim().max(30).optional().default(''),
});

router.post('/auth/register', (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const { full_name, email, password, role, department, phone } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  try {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const passwordHash = bcrypt.hashSync(password, 10);
    const result = db
      .prepare(
        `INSERT INTO users (full_name, email, password_hash, role, department, phone, is_active, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, 1, 0)`
      )
      .run(full_name, normalizedEmail, passwordHash, role, department, phone);

    const userId = Number(result.lastInsertRowid);
    logAudit(userId, full_name, 'REGISTER', 'USER', userId, `Registered account with role ${role}`);
    const user = { id: userId, full_name, email: normalizedEmail, role: role as UserRole, department };
    const token = signToken(user);
    res.status(201).json({ token, user: { ...user, phone, is_active: 1 } });
  } catch (err) {
    handleError(res, err, 'Failed to register account.');
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

router.post('/auth/login', (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const row = db
    .prepare(
      `SELECT id, full_name, email, password_hash, role, department, phone, is_active, is_demo, created_at
       FROM users WHERE email = ?`
    )
    .get(email) as
    | {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        department: string;
        phone: string;
        is_active: number;
        is_demo: number;
        created_at: string;
      }
    | undefined;

  if (!row || !bcrypt.compareSync(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!row.is_active) {
    res.status(403).json({ error: 'This account has been deactivated. Contact an administrator.' });
    return;
  }

  const user = {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    department: row.department,
  };
  const token = signToken(user);
  logAudit(row.id, row.full_name, 'LOGIN', 'USER', row.id, `Signed in as ${row.role}`);
  res.json({
    token,
    user: { ...user, phone: row.phone, is_demo: row.is_demo, created_at: row.created_at },
  });
});

// One-click demo role sign-in for reviewers when ENABLE_DEMO_ACCOUNTS is active
router.post('/auth/demo-login', (req: Request, res: Response) => {
  if (process.env.ENABLE_DEMO_ACCOUNTS === 'false') {
    res.status(403).json({ error: 'Demo sign-in is disabled.' });
    return;
  }
  const schema = z.object({
    role: z.enum(['Administrator', 'Purchase Manager', 'Store Manager']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid demo role.' });
    return;
  }
  const row = db
    .prepare(
      `SELECT id, full_name, email, role, department, phone, is_active, is_demo, created_at
       FROM users WHERE role = ? AND is_demo = 1 AND is_active = 1 LIMIT 1`
    )
    .get(parsed.data.role) as
    | {
        id: number;
        full_name: string;
        email: string;
        role: UserRole;
        department: string;
        phone: string;
        is_demo: number;
        created_at: string;
      }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Demo user not available.' });
    return;
  }
  const user = {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    department: row.department,
  };
  const token = signToken(user);
  logAudit(row.id, row.full_name, 'DEMO_LOGIN', 'USER', row.id, `Demo sign-in as ${row.role}`);
  res.json({
    token,
    user: { ...user, phone: row.phone, is_demo: row.is_demo, created_at: row.created_at },
  });
});

router.get('/auth/profile', requireAuth, (req: Request, res: Response) => {
  const row = db
    .prepare(
      `SELECT id, full_name, email, role, department, phone, is_active, is_demo, created_at, updated_at
       FROM users WHERE id = ?`
    )
    .get(req.user!.id);
  res.json({ user: row });
});

router.put('/auth/profile', requireAuth, (req: Request, res: Response) => {
  const schema = z.object({
    full_name: z.string().trim().min(2).max(100),
    department: z.string().trim().min(2).max(80),
    phone: z.string().trim().max(30).optional().default(''),
    current_password: z.string().optional(),
    new_password: z.string().min(6).max(100).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    return;
  }
  try {
    const { full_name, department, phone, current_password, new_password } = parsed.data;
    if (new_password) {
      const existing = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as {
        password_hash: string;
      };
      if (!current_password || !bcrypt.compareSync(current_password, existing.password_hash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
      const nextHash = bcrypt.hashSync(new_password, 10);
      db.prepare(
        `UPDATE users SET full_name = ?, department = ?, phone = ?, password_hash = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(full_name, department, phone, nextHash, req.user!.id);
    } else {
      db.prepare(
        `UPDATE users SET full_name = ?, department = ?, phone = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(full_name, department, phone, req.user!.id);
    }
    logAudit(req.user!.id, full_name, 'UPDATE_PROFILE', 'USER', req.user!.id, 'Updated user profile');
    const updated = db
      .prepare('SELECT id, full_name, email, role, department, phone, is_demo, created_at FROM users WHERE id = ?')
      .get(req.user!.id);
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update profile.');
  }
});

router.get('/auth/users', requireAuth, requireRole('Administrator'), (_req: Request, res: Response) => {
  const users = db
    .prepare(
      `SELECT id, full_name, email, role, department, phone, is_active, is_demo, created_at
       FROM users ORDER BY id ASC`
    )
    .all();
  res.json({ users });
});

router.put('/auth/users/:id/status', requireAuth, requireRole('Administrator'), (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (id === req.user!.id) {
    res.status(400).json({ error: 'You cannot deactivate your own account.' });
    return;
  }
  const schema = z.object({ is_active: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status value.' });
    return;
  }
  db.prepare(`UPDATE users SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
    parsed.data.is_active ? 1 : 0,
    id
  );
  logAudit(
    req.user!.id,
    req.user!.full_name,
    parsed.data.is_active ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
    'USER',
    id,
    `Set active=${parsed.data.is_active}`
  );
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Material Master Module
// ---------------------------------------------------------------------------
const materialSchema = z.object({
  material_name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).optional().default(''),
  unit_of_measure: z.string().trim().min(1).max(20),
  available_quantity: z.coerce.number().min(0).finite(),
  reserved_quantity: z.coerce.number().min(0).finite().optional().default(0),
  minimum_stock_level: z.coerce.number().min(0).finite(),
  unit_price: z.coerce.number().min(0).finite(),
  storage_location: z.string().trim().min(2).max(80),
});

router.get('/materials', requireAuth, (req: Request, res: Response) => {
  const search = String(req.query.search ?? '').trim();
  const category = String(req.query.category ?? '').trim();
  const status = String(req.query.status ?? '').trim();

  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    clauses.push('(material_code LIKE ? OR material_name LIKE ? OR storage_location LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (category && category !== 'All') {
    clauses.push('category = ?');
    params.push(category);
  }
  if (status === 'Out of Stock') {
    clauses.push('available_quantity = 0');
  } else if (status === 'Low Stock') {
    clauses.push('available_quantity > 0 AND available_quantity <= minimum_stock_level');
  } else if (status === 'In Stock') {
    clauses.push('available_quantity > minimum_stock_level');
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const materials = db
    .prepare(
      `SELECT *,
        ROUND(available_quantity * unit_price, 2) AS stock_value,
        CASE
          WHEN available_quantity <= 0 THEN 'Out of Stock'
          WHEN available_quantity <= minimum_stock_level THEN 'Low Stock'
          ELSE 'In Stock'
        END AS stock_status
       FROM materials ${where} ORDER BY id DESC`
    )
    .all(...params);

  const categories = db
    .prepare('SELECT DISTINCT category FROM materials ORDER BY category ASC')
    .all() as Array<{ category: string }>;

  res.json({ materials, categories: categories.map((c) => c.category) });
});

router.get('/materials/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid material ID.' });
    return;
  }
  const material = db
    .prepare(
      `SELECT *,
        ROUND(available_quantity * unit_price, 2) AS stock_value,
        CASE
          WHEN available_quantity <= 0 THEN 'Out of Stock'
          WHEN available_quantity <= minimum_stock_level THEN 'Low Stock'
          ELSE 'In Stock'
        END AS stock_status
       FROM materials WHERE id = ?`
    )
    .get(id);
  if (!material) {
    res.status(404).json({ error: 'Material not found.' });
    return;
  }
  const movements = db
    .prepare(
      `SELECT sm.*, u.full_name AS performed_by_name
       FROM stock_movements sm
       JOIN users u ON u.id = sm.performed_by
       WHERE sm.material_id = ?
       ORDER BY sm.movement_date DESC, sm.id DESC
       LIMIT 25`
    )
    .all(id);
  res.json({ material, movements });
});

router.post(
  '/materials',
  requireAuth,
  requireRole('Administrator', 'Store Manager'),
  (req: Request, res: Response) => {
    const parsed = materialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material data.' });
      return;
    }
    const d = parsed.data;
    try {
      const created = withTransaction(() => {
        const code = generateCode('MAT', 'materials', 'material_code');
        const info = db
          .prepare(
            `INSERT INTO materials (material_code, material_name, category, description, unit_of_measure, available_quantity, reserved_quantity, minimum_stock_level, unit_price, storage_location, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(
            code,
            d.material_name,
            d.category,
            d.description,
            d.unit_of_measure.toUpperCase(),
            d.available_quantity,
            d.reserved_quantity,
            d.minimum_stock_level,
            d.unit_price,
            d.storage_location
          );
        const id = Number(info.lastInsertRowid);
        if (d.available_quantity > 0) {
          db.prepare(
            `INSERT INTO stock_movements (material_id, movement_type, reference_number, quantity_change, balance_after, unit_price, performed_by, remarks, movement_date)
             VALUES (?, 'OPENING', ?, ?, ?, ?, ?, 'Opening balance at material creation', date('now'))`
          ).run(id, code, d.available_quantity, d.available_quantity, d.unit_price, req.user!.id);
        }
        logAudit(req.user!.id, req.user!.full_name, 'CREATE_MATERIAL', 'MATERIAL', code, `Added ${d.material_name}`);
        return db.prepare('SELECT * FROM materials WHERE id = ?').get(id);
      });
      res.status(201).json({ material: created });
    } catch (err) {
      handleError(res, err, 'Failed to create material.');
    }
  }
);

router.put(
  '/materials/:id',
  requireAuth,
  requireRole('Administrator', 'Store Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    const parsed = materialSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid material data.' });
      return;
    }
    const d = parsed.data;
    try {
      const existing = db.prepare('SELECT * FROM materials WHERE id = ?').get(id) as
        | { id: number; material_code: string; available_quantity: number }
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Material not found.' });
        return;
      }
      // Prevent arbitrary quantity mutation without audit trail; use stock adjustment if quantity changes
      const updated = withTransaction(() => {
        db.prepare(
          `UPDATE materials
           SET material_name = ?, category = ?, description = ?, unit_of_measure = ?,
               reserved_quantity = ?, minimum_stock_level = ?, unit_price = ?, storage_location = ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          d.material_name,
          d.category,
          d.description,
          d.unit_of_measure.toUpperCase(),
          d.reserved_quantity,
          d.minimum_stock_level,
          d.unit_price,
          d.storage_location,
          id
        );
        logAudit(
          req.user!.id,
          req.user!.full_name,
          'UPDATE_MATERIAL',
          'MATERIAL',
          existing.material_code,
          `Updated ${d.material_name}`
        );
        return db.prepare('SELECT * FROM materials WHERE id = ?').get(id);
      });
      res.json({ material: updated });
    } catch (err) {
      handleError(res, err, 'Failed to update material.');
    }
  }
);

router.delete(
  '/materials/:id',
  requireAuth,
  requireRole('Administrator'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid material ID.' });
      return;
    }
    const existing = db.prepare('SELECT material_code, material_name FROM materials WHERE id = ?').get(id) as
      | { material_code: string; material_name: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    const refPo = db.prepare('SELECT COUNT(*) as c FROM purchase_order_items WHERE material_id = ?').get(id) as { c: number };
    const refPr = db.prepare('SELECT COUNT(*) as c FROM requisition_items WHERE material_id = ?').get(id) as { c: number };
    const refGr = db.prepare('SELECT COUNT(*) as c FROM goods_receipt_items WHERE material_id = ?').get(id) as { c: number };
    const refGi = db.prepare('SELECT COUNT(*) as c FROM goods_issue_items WHERE material_id = ?').get(id) as { c: number };

    if (refPo.c + refPr.c + refGr.c + refGi.c > 0) {
      res.status(409).json({
        error: 'Cannot delete material because it is referenced in requisitions, purchase orders, or stock documents.',
      });
      return;
    }
    try {
      withTransaction(() => {
        db.prepare('DELETE FROM stock_movements WHERE material_id = ?').run(id);
        db.prepare('DELETE FROM materials WHERE id = ?').run(id);
        logAudit(req.user!.id, req.user!.full_name, 'DELETE_MATERIAL', 'MATERIAL', existing.material_code, `Deleted ${existing.material_name}`);
      });
      res.json({ ok: true });
    } catch (err) {
      handleError(res, err, 'Failed to delete material.');
    }
  }
);

// ---------------------------------------------------------------------------
// Vendor Management Module
// ---------------------------------------------------------------------------
const vendorSchema = z.object({
  vendor_name: z.string().trim().min(2).max(100),
  company_name: z.string().trim().min(2).max(140),
  email: z.string().trim().email().max(150),
  phone: z.string().trim().min(6).max(30),
  address: z.string().trim().min(4).max(250),
  supplied_categories: z.string().trim().min(2).max(200),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
});

router.get('/vendors', requireAuth, (req: Request, res: Response) => {
  const search = String(req.query.search ?? '').trim();
  const status = String(req.query.status ?? '').trim();

  const clauses: string[] = [];
  const params: string[] = [];

  if (search) {
    clauses.push('(v.vendor_code LIKE ? OR v.vendor_name LIKE ? OR v.company_name LIKE ? OR v.supplied_categories LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (status && status !== 'All') {
    clauses.push('v.status = ?');
    params.push(status);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const vendors = db
    .prepare(
      `SELECT v.*,
        COUNT(DISTINCT po.id) AS total_orders,
        ROUND(COALESCE(SUM(CASE WHEN po.status != 'Cancelled' THEN po.total_amount ELSE 0 END), 0), 2) AS total_spend
       FROM vendors v
       LEFT JOIN purchase_orders po ON po.vendor_id = v.id
       ${where}
       GROUP BY v.id
       ORDER BY v.id DESC`
    )
    .all(...params);
  res.json({ vendors });
});

router.get('/vendors/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid vendor ID.' });
    return;
  }
  const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id);
  if (!vendor) {
    res.status(404).json({ error: 'Vendor not found.' });
    return;
  }
  const orders = db
    .prepare(
      `SELECT id, po_number, order_date, expected_delivery_date, subtotal, tax_amount, total_amount, status
       FROM purchase_orders WHERE vendor_id = ? ORDER BY order_date DESC, id DESC`
    )
    .all(id);
  res.json({ vendor, orders });
});

router.post(
  '/vendors',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const parsed = vendorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vendor data.' });
      return;
    }
    const d = parsed.data;
    try {
      const code = generateCode('VND', 'vendors', 'vendor_code');
      const info = db
        .prepare(
          `INSERT INTO vendors (vendor_code, vendor_name, company_name, email, phone, address, supplied_categories, status, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(code, d.vendor_name, d.company_name, d.email.toLowerCase(), d.phone, d.address, d.supplied_categories, d.status);
      logAudit(req.user!.id, req.user!.full_name, 'CREATE_VENDOR', 'VENDOR', code, `Registered ${d.company_name}`);
      const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(Number(info.lastInsertRowid));
      res.status(201).json({ vendor });
    } catch (err) {
      handleError(res, err, 'Failed to register vendor.');
    }
  }
);

router.put(
  '/vendors/:id',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }
    const parsed = vendorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid vendor data.' });
      return;
    }
    const d = parsed.data;
    const existing = db.prepare('SELECT vendor_code FROM vendors WHERE id = ?').get(id) as
      | { vendor_code: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    try {
      db.prepare(
        `UPDATE vendors
         SET vendor_name = ?, company_name = ?, email = ?, phone = ?, address = ?, supplied_categories = ?, status = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(d.vendor_name, d.company_name, d.email.toLowerCase(), d.phone, d.address, d.supplied_categories, d.status, id);
      logAudit(req.user!.id, req.user!.full_name, 'UPDATE_VENDOR', 'VENDOR', existing.vendor_code, `Updated ${d.company_name}`);
      const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id);
      res.json({ vendor });
    } catch (err) {
      handleError(res, err, 'Failed to update vendor.');
    }
  }
);

router.put(
  '/vendors/:id/status',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }
    const parsed = z.object({ status: z.enum(['Active', 'Inactive']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const existing = db.prepare('SELECT vendor_code FROM vendors WHERE id = ?').get(id) as
      | { vendor_code: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    db.prepare(`UPDATE vendors SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(parsed.data.status, id);
    logAudit(req.user!.id, req.user!.full_name, 'VENDOR_STATUS', 'VENDOR', existing.vendor_code, `Set status to ${parsed.data.status}`);
    res.json({ ok: true });
  }
);

router.delete(
  '/vendors/:id',
  requireAuth,
  requireRole('Administrator'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid vendor ID.' });
      return;
    }
    const ref = db.prepare('SELECT COUNT(*) as c FROM purchase_orders WHERE vendor_id = ?').get(id) as { c: number };
    if (ref.c > 0) {
      res.status(409).json({ error: 'Cannot delete vendor with existing purchase orders. Deactivate instead.' });
      return;
    }
    const existing = db.prepare('SELECT vendor_code, company_name FROM vendors WHERE id = ?').get(id) as
      | { vendor_code: string; company_name: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Vendor not found.' });
      return;
    }
    db.prepare('DELETE FROM vendors WHERE id = ?').run(id);
    logAudit(req.user!.id, req.user!.full_name, 'DELETE_VENDOR', 'VENDOR', existing.vendor_code, `Deleted ${existing.company_name}`);
    res.json({ ok: true });
  }
);

// ---------------------------------------------------------------------------
// Purchase Requisitions Module
// ---------------------------------------------------------------------------
const prSchema = z.object({
  department: z.string().trim().min(2).max(100),
  required_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description: z.string().trim().max(500).optional().default(''),
  status: z.enum(['Draft', 'Pending']).optional().default('Pending'),
  is_auto_suggested: z.boolean().optional().default(false),
  items: z
    .array(
      z.object({
        material_id: z.coerce.number().int().positive(),
        requested_quantity: z.coerce.number().positive().finite(),
        notes: z.string().trim().max(200).optional().default(''),
      })
    )
    .min(1, 'Add at least one material line item.'),
});

function loadRequisitionsWithItems(where = '', params: Array<string | number> = []) {
  const rows = db
    .prepare(
      `SELECT r.*,
        req_u.full_name AS requested_by_name,
        app_u.full_name AS approved_by_name
       FROM requisitions r
       JOIN users req_u ON req_u.id = r.requested_by
       LEFT JOIN users app_u ON app_u.id = r.approved_by
       ${where}
       ORDER BY r.id DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(
    `SELECT ri.*, m.material_code, m.material_name, m.unit_of_measure, m.available_quantity, m.minimum_stock_level
     FROM requisition_items ri
     JOIN materials m ON m.id = ri.material_id
     WHERE ri.requisition_id = ?`
  );

  return rows.map((r) => {
    const items = itemStmt.all(Number(r.id)) as Array<{ requested_quantity: number; estimated_unit_price: number }>;
    const estimated_total = Math.round(items.reduce((sum, i) => sum + i.requested_quantity * i.estimated_unit_price, 0) * 100) / 100;
    return { ...r, items, estimated_total };
  });
}

router.get('/requisitions', requireAuth, (req: Request, res: Response) => {
  const status = String(req.query.status ?? '').trim();
  const clauses: string[] = [];
  const params: string[] = [];
  if (status && status !== 'All') {
    clauses.push('r.status = ?');
    params.push(status);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const requisitions = loadRequisitionsWithItems(where, params);

  const suggestions = db
    .prepare(
      `SELECT id, material_code, material_name, category, unit_of_measure, available_quantity, minimum_stock_level, unit_price,
              MAX(minimum_stock_level * 2 - available_quantity, minimum_stock_level) AS suggested_qty
       FROM materials
       WHERE available_quantity <= minimum_stock_level
       ORDER BY (available_quantity - minimum_stock_level) ASC`
    )
    .all();

  res.json({ requisitions, low_stock_suggestions: suggestions });
});

router.post('/requisitions', requireAuth, (req: Request, res: Response) => {
  const parsed = prSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid requisition data.' });
    return;
  }
  const d = parsed.data;
  try {
    const created = withTransaction(() => {
      const prNum = generateCode('PR', 'requisitions', 'requisition_number');
      const info = db
        .prepare(
          `INSERT INTO requisitions (requisition_number, requested_by, department, required_date, description, status, is_auto_suggested, is_demo)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(prNum, req.user!.id, d.department, d.required_date, d.description, d.status, d.is_auto_suggested ? 1 : 0);
      const prId = Number(info.lastInsertRowid);

      const getMat = db.prepare('SELECT id, unit_price FROM materials WHERE id = ?');
      const insertItem = db.prepare(
        `INSERT INTO requisition_items (requisition_id, material_id, requested_quantity, estimated_unit_price, notes)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const item of d.items) {
        const mat = getMat.get(item.material_id) as { id: number; unit_price: number } | undefined;
        if (!mat) {
          throw new Error(`Material ID ${item.material_id} does not exist.`);
        }
        insertItem.run(prId, mat.id, item.requested_quantity, mat.unit_price, item.notes);
      }
      logAudit(req.user!.id, req.user!.full_name, 'CREATE_PR', 'REQUISITION', prNum, `Created PR with ${d.items.length} item(s)`);
      return loadRequisitionsWithItems('WHERE r.id = ?', [prId])[0];
    });
    res.status(201).json({ requisition: created });
  } catch (err) {
    handleError(res, err, 'Failed to create purchase requisition.');
  }
});

router.put('/requisitions/:id/submit', requireAuth, (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid requisition ID.' });
    return;
  }
  const existing = db.prepare('SELECT requisition_number, status FROM requisitions WHERE id = ?').get(id) as
    | { requisition_number: string; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Requisition not found.' });
    return;
  }
  if (existing.status !== 'Draft') {
    res.status(400).json({ error: 'Only draft requisitions can be submitted.' });
    return;
  }
  db.prepare(`UPDATE requisitions SET status = 'Pending', updated_at = datetime('now') WHERE id = ?`).run(id);
  logAudit(req.user!.id, req.user!.full_name, 'SUBMIT_PR', 'REQUISITION', existing.requisition_number, 'Submitted for approval');
  res.json({ ok: true });
});

router.put(
  '/requisitions/:id/approve',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid requisition ID.' });
      return;
    }
    const notes = String(req.body?.decision_notes ?? '').trim().slice(0, 300);
    const existing = db.prepare('SELECT requisition_number, status FROM requisitions WHERE id = ?').get(id) as
      | { requisition_number: string; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Requisition not found.' });
      return;
    }
    if (existing.status !== 'Pending') {
      res.status(400).json({ error: 'Only pending requisitions can be approved.' });
      return;
    }
    db.prepare(
      `UPDATE requisitions
       SET status = 'Approved', approved_by = ?, decision_notes = ?, decided_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(req.user!.id, notes, id);
    logAudit(req.user!.id, req.user!.full_name, 'APPROVE_PR', 'REQUISITION', existing.requisition_number, notes || 'Approved');
    res.json({ ok: true });
  }
);

router.put(
  '/requisitions/:id/reject',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid requisition ID.' });
      return;
    }
    const notes = String(req.body?.decision_notes ?? '').trim().slice(0, 300);
    const existing = db.prepare('SELECT requisition_number, status FROM requisitions WHERE id = ?').get(id) as
      | { requisition_number: string; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Requisition not found.' });
      return;
    }
    if (existing.status !== 'Pending') {
      res.status(400).json({ error: 'Only pending requisitions can be rejected.' });
      return;
    }
    db.prepare(
      `UPDATE requisitions
       SET status = 'Rejected', approved_by = ?, decision_notes = ?, decided_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(req.user!.id, notes, id);
    logAudit(req.user!.id, req.user!.full_name, 'REJECT_PR', 'REQUISITION', existing.requisition_number, notes || 'Rejected');
    res.json({ ok: true });
  }
);

// ---------------------------------------------------------------------------
// Purchase Order Module
// ---------------------------------------------------------------------------
const poSchema = z.object({
  vendor_id: z.coerce.number().int().positive(),
  requisition_id: z.coerce.number().int().positive().nullable().optional(),
  expected_delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tax_rate: z.coerce.number().min(0).max(50).default(18),
  notes: z.string().trim().max(500).optional().default(''),
  status: z.enum(['Created', 'Pending', 'Approved']).optional().default('Approved'),
  items: z
    .array(
      z.object({
        material_id: z.coerce.number().int().positive(),
        ordered_quantity: z.coerce.number().positive().finite(),
        unit_price: z.coerce.number().min(0).finite(),
      })
    )
    .min(1, 'Add at least one order line item.'),
});

function loadPOs(where = '', params: Array<string | number> = []) {
  const rows = db
    .prepare(
      `SELECT po.*,
        v.vendor_code, v.company_name AS vendor_company, v.vendor_name, v.email AS vendor_email,
        v.phone AS vendor_phone, v.address AS vendor_address,
        u.full_name AS created_by_name,
        r.requisition_number
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = po.created_by
       LEFT JOIN requisitions r ON r.id = po.requisition_id
       ${where}
       ORDER BY po.id DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(
    `SELECT poi.*, m.material_code, m.material_name, m.unit_of_measure,
            ROUND(poi.ordered_quantity - poi.received_quantity, 3) AS remaining_quantity
     FROM purchase_order_items poi
     JOIN materials m ON m.id = poi.material_id
     WHERE poi.purchase_order_id = ?`
  );

  return rows.map((po) => ({
    ...po,
    items: itemStmt.all(Number(po.id)),
  }));
}

router.get('/purchase-orders', requireAuth, (req: Request, res: Response) => {
  const status = String(req.query.status ?? '').trim();
  const search = String(req.query.search ?? '').trim();
  const clauses: string[] = [];
  const params: string[] = [];
  if (status && status !== 'All') {
    clauses.push('po.status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push('(po.po_number LIKE ? OR v.company_name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  res.json({ purchase_orders: loadPOs(where, params) });
});

router.get('/purchase-orders/:id', requireAuth, (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid purchase order ID.' });
    return;
  }
  const po = loadPOs('WHERE po.id = ?', [id])[0];
  if (!po) {
    res.status(404).json({ error: 'Purchase order not found.' });
    return;
  }
  res.json({ purchase_order: po });
});

router.post(
  '/purchase-orders',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const parsed = poSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid purchase order data.' });
      return;
    }
    const d = parsed.data;
    try {
      const created = withTransaction(() => {
        const vendor = db.prepare('SELECT id, status, company_name FROM vendors WHERE id = ?').get(d.vendor_id) as
          | { id: number; status: string; company_name: string }
          | undefined;
        if (!vendor) throw new Error('Selected vendor not found.');
        if (vendor.status !== 'Active') throw new Error('Cannot create a PO for an inactive vendor.');

        if (d.requisition_id) {
          const reqRow = db.prepare('SELECT status FROM requisitions WHERE id = ?').get(d.requisition_id) as
            | { status: string }
            | undefined;
          if (!reqRow || reqRow.status !== 'Approved') {
            throw new Error('Only Approved requisitions can be converted into a Purchase Order.');
          }
        }

        const poNum = generateCode('PO', 'purchase_orders', 'po_number');
        const subtotal = Math.round(d.items.reduce((s, it) => s + it.ordered_quantity * it.unit_price, 0) * 100) / 100;
        const taxAmount = Math.round(subtotal * (d.tax_rate / 100) * 100) / 100;
        const total = Math.round((subtotal + taxAmount) * 100) / 100;

        const info = db
          .prepare(
            `INSERT INTO purchase_orders (po_number, requisition_id, vendor_id, created_by, order_date, expected_delivery_date, tax_rate, subtotal, tax_amount, total_amount, notes, status, is_demo)
             VALUES (?, ?, ?, ?, date('now'), ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(poNum, d.requisition_id ?? null, d.vendor_id, req.user!.id, d.expected_delivery_date, d.tax_rate, subtotal, taxAmount, total, d.notes, d.status);
        const poId = Number(info.lastInsertRowid);

        const insertItem = db.prepare(
          `INSERT INTO purchase_order_items (purchase_order_id, material_id, ordered_quantity, received_quantity, unit_price, line_total)
           VALUES (?, ?, ?, 0, ?, ?)`
        );
        for (const it of d.items) {
          const lineTotal = Math.round(it.ordered_quantity * it.unit_price * 100) / 100;
          insertItem.run(poId, it.material_id, it.ordered_quantity, it.unit_price, lineTotal);
        }

        if (d.requisition_id) {
          db.prepare(
            `UPDATE requisitions SET status = 'Converted to Purchase Order', updated_at = datetime('now') WHERE id = ?`
          ).run(d.requisition_id);
        }

        logAudit(
          req.user!.id,
          req.user!.full_name,
          'CREATE_PO',
          'PURCHASE_ORDER',
          poNum,
          `Issued to ${vendor.company_name} for ${total.toFixed(2)}`
        );
        return loadPOs('WHERE po.id = ?', [poId])[0];
      });
      res.status(201).json({ purchase_order: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create purchase order.';
      res.status(400).json({ error: msg });
    }
  }
);

router.put(
  '/purchase-orders/:id/status',
  requireAuth,
  requireRole('Administrator', 'Purchase Manager'),
  (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid purchase order ID.' });
      return;
    }
    const parsed = z
      .object({ status: z.enum(['Created', 'Pending', 'Approved', 'Cancelled']) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid PO status transition.' });
      return;
    }
    const existing = db.prepare('SELECT po_number, status FROM purchase_orders WHERE id = ?').get(id) as
      | { po_number: string; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    if (existing.status === 'Fully Received' || existing.status === 'Partially Received') {
      res.status(400).json({ error: 'Cannot change status manually once goods have been received.' });
      return;
    }
    db.prepare(`UPDATE purchase_orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
      parsed.data.status,
      id
    );
    logAudit(
      req.user!.id,
      req.user!.full_name,
      'UPDATE_PO_STATUS',
      'PURCHASE_ORDER',
      existing.po_number,
      `${existing.status} -> ${parsed.data.status}`
    );
    res.json({ ok: true });
  }
);

// ---------------------------------------------------------------------------
// Goods Receipt Module (Transactional, partial & full receipt support)
// ---------------------------------------------------------------------------
const grSchema = z.object({
  purchase_order_id: z.coerce.number().int().positive(),
  delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  delivery_challan: z.string().trim().max(60).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        purchase_order_item_id: z.coerce.number().int().positive(),
        received_quantity: z.coerce.number().positive().finite(),
      })
    )
    .min(1, 'Enter at least one received quantity.'),
});

router.get('/goods-receipts', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT gr.*, po.po_number, v.company_name AS vendor_company, u.full_name AS received_by_name
       FROM goods_receipts gr
       JOIN purchase_orders po ON po.id = gr.purchase_order_id
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = gr.received_by
       ORDER BY gr.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(
    `SELECT gri.*, m.material_code, m.material_name, m.unit_of_measure
     FROM goods_receipt_items gri
     JOIN materials m ON m.id = gri.material_id
     WHERE gri.goods_receipt_id = ?`
  );

  const receipts = rows.map((gr) => {
    const items = itemStmt.all(Number(gr.id)) as Array<{ received_quantity: number; unit_price: number }>;
    const receipt_value = Math.round(items.reduce((s, i) => s + i.received_quantity * i.unit_price, 0) * 100) / 100;
    return { ...gr, items, receipt_value };
  });

  res.json({ goods_receipts: receipts });
});

router.post(
  '/goods-receipts',
  requireAuth,
  requireRole('Administrator', 'Store Manager'),
  (req: Request, res: Response) => {
    const parsed = grSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goods receipt data.' });
      return;
    }
    const d = parsed.data;
    try {
      const receipt = withTransaction(() => {
        const po = db
          .prepare('SELECT id, po_number, status FROM purchase_orders WHERE id = ?')
          .get(d.purchase_order_id) as { id: number; po_number: string; status: string } | undefined;
        if (!po) throw new Error('Purchase order not found.');
        if (!['Approved', 'Partially Received'].includes(po.status)) {
          throw new Error(`Cannot post goods receipt for a PO in "${po.status}" status.`);
        }

        const grNum = generateCode('GR', 'goods_receipts', 'gr_number');
        const info = db
          .prepare(
            `INSERT INTO goods_receipts (gr_number, purchase_order_id, received_by, delivery_date, delivery_challan, notes, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, 0)`
          )
          .run(grNum, po.id, req.user!.id, d.delivery_date, d.delivery_challan, d.notes);
        const grId = Number(info.lastInsertRowid);

        for (const item of d.items) {
          const poItem = db
            .prepare(
              `SELECT id, material_id, ordered_quantity, received_quantity, unit_price
               FROM purchase_order_items WHERE id = ? AND purchase_order_id = ?`
            )
            .get(item.purchase_order_item_id, po.id) as
            | { id: number; material_id: number; ordered_quantity: number; received_quantity: number; unit_price: number }
            | undefined;

          if (!poItem) throw new Error('PO line item not found for this purchase order.');
          const remaining = poItem.ordered_quantity - poItem.received_quantity;
          if (item.received_quantity > remaining + 0.0001) {
            throw new Error(
              `Received quantity (${item.received_quantity}) exceeds remaining PO quantity (${remaining}).`
            );
          }

          db.prepare(
            `UPDATE purchase_order_items SET received_quantity = ROUND(received_quantity + ?, 4) WHERE id = ?`
          ).run(item.received_quantity, poItem.id);

          db.prepare(
            `INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, material_id, received_quantity, unit_price)
             VALUES (?, ?, ?, ?, ?)`
          ).run(grId, poItem.id, poItem.material_id, item.received_quantity, poItem.unit_price);

          const mat = db
            .prepare('SELECT available_quantity FROM materials WHERE id = ?')
            .get(poItem.material_id) as { available_quantity: number };
          const newBalance = Math.round((mat.available_quantity + item.received_quantity) * 1000) / 1000;

          db.prepare(
            `UPDATE materials SET available_quantity = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(newBalance, poItem.material_id);

          db.prepare(
            `INSERT INTO stock_movements (material_id, movement_type, reference_number, quantity_change, balance_after, unit_price, performed_by, remarks, movement_date)
             VALUES (?, 'GR', ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            poItem.material_id,
            grNum,
            item.received_quantity,
            newBalance,
            poItem.unit_price,
            req.user!.id,
            `Goods receipt against ${po.po_number}`,
            d.delivery_date
          );
        }

        const pendingItems = db
          .prepare(
            `SELECT COUNT(*) as c FROM purchase_order_items
             WHERE purchase_order_id = ? AND (ordered_quantity - received_quantity) > 0.0001`
          )
          .get(po.id) as { c: number };

        const nextStatus = pendingItems.c === 0 ? 'Fully Received' : 'Partially Received';
        db.prepare(`UPDATE purchase_orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
          nextStatus,
          po.id
        );

        logAudit(
          req.user!.id,
          req.user!.full_name,
          'POST_GR',
          'GOODS_RECEIPT',
          grNum,
          `Posted against ${po.po_number} (${nextStatus})`
        );
        return { gr_number: grNum, po_status: nextStatus };
      });

      res.status(201).json({ goods_receipt: receipt });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to post goods receipt.';
      res.status(400).json({ error: msg });
    }
  }
);

// ---------------------------------------------------------------------------
// Goods Issue Module (Transactional, strict non-negative stock enforcement)
// ---------------------------------------------------------------------------
const giSchema = z.object({
  destination_department: z.string().trim().min(2).max(100),
  purpose: z.string().trim().min(2).max(200),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(400).optional().default(''),
  items: z
    .array(
      z.object({
        material_id: z.coerce.number().int().positive(),
        issued_quantity: z.coerce.number().positive().finite(),
      })
    )
    .min(1, 'Select at least one material to issue.'),
});

router.get('/goods-issues', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT gi.*, u.full_name AS issued_by_name
       FROM goods_issues gi
       JOIN users u ON u.id = gi.issued_by
       ORDER BY gi.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(
    `SELECT gii.*, m.material_code, m.material_name, m.unit_of_measure
     FROM goods_issue_items gii
     JOIN materials m ON m.id = gii.material_id
     WHERE gii.goods_issue_id = ?`
  );

  const issues = rows.map((gi) => {
    const items = itemStmt.all(Number(gi.id)) as Array<{ issued_quantity: number; unit_price: number }>;
    const issue_value = Math.round(items.reduce((s, i) => s + i.issued_quantity * i.unit_price, 0) * 100) / 100;
    return { ...gi, items, issue_value };
  });

  res.json({ goods_issues: issues });
});

router.post(
  '/goods-issues',
  requireAuth,
  requireRole('Administrator', 'Store Manager'),
  (req: Request, res: Response) => {
    const parsed = giSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goods issue data.' });
      return;
    }
    const d = parsed.data;
    try {
      const issue = withTransaction(() => {
        const giNum = generateCode('GI', 'goods_issues', 'gi_number');
        const info = db
          .prepare(
            `INSERT INTO goods_issues (gi_number, issued_by, destination_department, purpose, issue_date, notes, is_demo)
             VALUES (?, ?, ?, ?, ?, ?, 0)`
          )
          .run(giNum, req.user!.id, d.destination_department, d.purpose, d.issue_date, d.notes);
        const giId = Number(info.lastInsertRowid);

        for (const item of d.items) {
          const mat = db
            .prepare('SELECT id, material_code, material_name, available_quantity, unit_price FROM materials WHERE id = ?')
            .get(item.material_id) as
            | { id: number; material_code: string; material_name: string; available_quantity: number; unit_price: number }
            | undefined;

          if (!mat) throw new Error('Selected material does not exist.');
          if (item.issued_quantity > mat.available_quantity) {
            throw new Error(
              `Insufficient stock for ${mat.material_code} (${mat.material_name}). Available: ${mat.available_quantity}, Requested: ${item.issued_quantity}.`
            );
          }

          const newBalance = Math.round((mat.available_quantity - item.issued_quantity) * 1000) / 1000;
          if (newBalance < 0) {
            throw new Error('Negative stock is not permitted.');
          }

          db.prepare(
            `INSERT INTO goods_issue_items (goods_issue_id, material_id, issued_quantity, unit_price)
             VALUES (?, ?, ?, ?)`
          ).run(giId, mat.id, item.issued_quantity, mat.unit_price);

          db.prepare(
            `UPDATE materials SET available_quantity = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(newBalance, mat.id);

          db.prepare(
            `INSERT INTO stock_movements (material_id, movement_type, reference_number, quantity_change, balance_after, unit_price, performed_by, remarks, movement_date)
             VALUES (?, 'GI', ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            mat.id,
            giNum,
            -item.issued_quantity,
            newBalance,
            mat.unit_price,
            req.user!.id,
            `Issued to ${d.destination_department}: ${d.purpose}`,
            d.issue_date
          );
        }

        logAudit(
          req.user!.id,
          req.user!.full_name,
          'POST_GI',
          'GOODS_ISSUE',
          giNum,
          `Issued ${d.items.length} item(s) to ${d.destination_department}`
        );
        return { gi_number: giNum };
      });
      res.status(201).json({ goods_issue: issue });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to post goods issue.';
      res.status(400).json({ error: msg });
    }
  }
);

// ---------------------------------------------------------------------------
// Inventory Management Module
// ---------------------------------------------------------------------------
router.get('/inventory/summary', requireAuth, (_req: Request, res: Response) => {
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) AS total_materials,
        ROUND(COALESCE(SUM(available_quantity * unit_price), 0), 2) AS total_inventory_value,
        SUM(CASE WHEN available_quantity <= 0 THEN 1 ELSE 0 END) AS out_of_stock_count,
        SUM(CASE WHEN available_quantity > 0 AND available_quantity <= minimum_stock_level THEN 1 ELSE 0 END) AS low_stock_count
       FROM materials`
    )
    .get();

  const items = db
    .prepare(
      `SELECT *,
        ROUND(available_quantity * unit_price, 2) AS stock_value,
        ROUND(MAX(available_quantity - reserved_quantity, 0), 2) AS unrestricted_quantity,
        CASE
          WHEN available_quantity <= 0 THEN 'Out of Stock'
          WHEN available_quantity <= minimum_stock_level THEN 'Low Stock'
          ELSE 'In Stock'
        END AS stock_status
       FROM materials
       ORDER BY (CASE WHEN available_quantity <= 0 THEN 0 WHEN available_quantity <= minimum_stock_level THEN 1 ELSE 2 END), material_name ASC`
    )
    .all();

  res.json({ summary: totals, items });
});

router.get('/inventory/low-stock', requireAuth, (_req: Request, res: Response) => {
  const items = db
    .prepare(
      `SELECT *,
        ROUND(available_quantity * unit_price, 2) AS stock_value,
        ROUND(MAX(minimum_stock_level * 2 - available_quantity, minimum_stock_level), 2) AS suggested_reorder_qty,
        CASE WHEN available_quantity <= 0 THEN 'Out of Stock' ELSE 'Low Stock' END AS stock_status
       FROM materials
       WHERE available_quantity <= minimum_stock_level
       ORDER BY available_quantity ASC`
    )
    .all();
  res.json({ items });
});

router.get('/inventory/movements', requireAuth, (req: Request, res: Response) => {
  const type = String(req.query.type ?? '').trim();
  const materialId = req.query.material_id ? parseId(String(req.query.material_id)) : null;

  const clauses: string[] = [];
  const params: Array<string | number> = [];
  if (type && type !== 'All') {
    clauses.push('sm.movement_type = ?');
    params.push(type);
  }
  if (materialId) {
    clauses.push('sm.material_id = ?');
    params.push(materialId);
  }
  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const movements = db
    .prepare(
      `SELECT sm.*, m.material_code, m.material_name, m.unit_of_measure, u.full_name AS performed_by_name
       FROM stock_movements sm
       JOIN materials m ON m.id = sm.material_id
       JOIN users u ON u.id = sm.performed_by
       ${where}
       ORDER BY sm.movement_date DESC, sm.id DESC
       LIMIT 200`
    )
    .all(...params);
  res.json({ movements });
});

router.post(
  '/inventory/adjust',
  requireAuth,
  requireRole('Administrator'),
  (req: Request, res: Response) => {
    const schema = z.object({
      material_id: z.coerce.number().int().positive(),
      adjustment_type: z.enum(['ADJ_IN', 'ADJ_OUT']),
      quantity: z.coerce.number().positive().finite(),
      remarks: z.string().trim().min(3).max(300),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid adjustment request.' });
      return;
    }
    const { material_id, adjustment_type, quantity, remarks } = parsed.data;
    try {
      const result = withTransaction(() => {
        const mat = db
          .prepare('SELECT id, material_code, available_quantity, unit_price FROM materials WHERE id = ?')
          .get(material_id) as
          | { id: number; material_code: string; available_quantity: number; unit_price: number }
          | undefined;
        if (!mat) throw new Error('Material not found.');

        const delta = adjustment_type === 'ADJ_IN' ? quantity : -quantity;
        const newBal = Math.round((mat.available_quantity + delta) * 1000) / 1000;
        if (newBal < 0) {
          throw new Error(`Adjustment rejected: resulting stock (${newBal}) cannot be negative.`);
        }

        const ref = `ADJ-${Date.now().toString().slice(-6)}`;
        db.prepare(`UPDATE materials SET available_quantity = ?, updated_at = datetime('now') WHERE id = ?`).run(
          newBal,
          mat.id
        );
        db.prepare(
          `INSERT INTO stock_movements (material_id, movement_type, reference_number, quantity_change, balance_after, unit_price, performed_by, remarks, movement_date)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, date('now'))`
        ).run(mat.id, adjustment_type, ref, delta, newBal, mat.unit_price, req.user!.id, remarks);

        logAudit(
          req.user!.id,
          req.user!.full_name,
          'STOCK_ADJUSTMENT',
          'MATERIAL',
          mat.material_code,
          `${adjustment_type} ${quantity} (${remarks})`
        );
        return { material_code: mat.material_code, balance_after: newBal, reference: ref };
      });
      res.json({ adjustment: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stock adjustment failed.';
      res.status(400).json({ error: msg });
    }
  }
);

// ---------------------------------------------------------------------------
// Analytics Module (Live SQLite aggregations mirroring analytics/inventory_analysis.py)
// ---------------------------------------------------------------------------
router.get('/analytics/dashboard', requireAuth, (_req: Request, res: Response) => {
  const matStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_materials,
        ROUND(COALESCE(SUM(available_quantity * unit_price), 0), 2) AS total_inventory_value,
        SUM(CASE WHEN available_quantity <= minimum_stock_level THEN 1 ELSE 0 END) AS low_stock_count,
        SUM(CASE WHEN available_quantity <= 0 THEN 1 ELSE 0 END) AS out_of_stock_count
       FROM materials`
    )
    .get() as Record<string, number>;

  const vendorStats = db
    .prepare(`SELECT COUNT(*) AS total_vendors, SUM(CASE WHEN status='Active' THEN 1 ELSE 0 END) AS active_vendors FROM vendors`)
    .get() as Record<string, number>;

  const poStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total_purchase_orders,
        ROUND(COALESCE(SUM(CASE WHEN status != 'Cancelled' AND strftime('%Y-%m', order_date) = strftime('%Y-%m', 'now') THEN total_amount ELSE 0 END), 0), 2) AS monthly_spend,
        ROUND(COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN total_amount ELSE 0 END), 0), 2) AS total_po_value
       FROM purchase_orders`
    )
    .get() as Record<string, number>;

  const prStats = db
    .prepare(`SELECT COUNT(*) AS pending_requisitions FROM requisitions WHERE status = 'Pending'`)
    .get() as Record<string, number>;

  const grStats = db
    .prepare(`SELECT COUNT(*) AS goods_received_count FROM goods_receipts`)
    .get() as Record<string, number>;

  const giStats = db
    .prepare(`SELECT COUNT(*) AS goods_issued_count FROM goods_issues`)
    .get() as Record<string, number>;

  const monthlySpend = db
    .prepare(
      `SELECT strftime('%Y-%m', order_date) AS month,
              ROUND(SUM(total_amount), 2) AS spend,
              COUNT(*) AS orders
       FROM purchase_orders
       WHERE status != 'Cancelled'
       GROUP BY month
       ORDER BY month ASC`
    )
    .all();

  const categoryDistribution = db
    .prepare(
      `SELECT category,
              COUNT(*) AS sku_count,
              ROUND(SUM(available_quantity * unit_price), 2) AS value
       FROM materials
       GROUP BY category
       ORDER BY value DESC`
    )
    .all();

  const stockTrends = db
    .prepare(
      `SELECT strftime('%Y-%m', movement_date) AS month,
              ROUND(SUM(CASE WHEN quantity_change > 0 AND movement_type != 'OPENING' THEN quantity_change ELSE 0 END), 2) AS received_qty,
              ROUND(SUM(CASE WHEN quantity_change < 0 THEN ABS(quantity_change) ELSE 0 END), 2) AS issued_qty
       FROM stock_movements
       GROUP BY month
       ORDER BY month ASC`
    )
    .all();

  const vendorSpend = db
    .prepare(
      `SELECT v.company_name AS vendor,
              ROUND(COALESCE(SUM(CASE WHEN po.status != 'Cancelled' THEN po.total_amount ELSE 0 END), 0), 2) AS total_spend,
              COUNT(po.id) AS order_count
       FROM vendors v
       LEFT JOIN purchase_orders po ON po.vendor_id = v.id
       GROUP BY v.id
       HAVING total_spend > 0
       ORDER BY total_spend DESC
       LIMIT 6`
    )
    .all();

  const lowStockList = db
    .prepare(
      `SELECT id, material_code, material_name, category, available_quantity, minimum_stock_level, unit_of_measure, unit_price
       FROM materials
       WHERE available_quantity <= minimum_stock_level
       ORDER BY available_quantity ASC
       LIMIT 6`
    )
    .all();

  const recentMovements = db
    .prepare(
      `SELECT sm.id, sm.movement_type, sm.reference_number, sm.quantity_change, sm.movement_date,
              m.material_code, m.material_name, m.unit_of_measure
       FROM stock_movements sm
       JOIN materials m ON m.id = sm.material_id
       ORDER BY sm.movement_date DESC, sm.id DESC
       LIMIT 8`
    )
    .all();

  res.json({
    kpis: {
      total_materials: matStats.total_materials ?? 0,
      total_vendors: vendorStats.total_vendors ?? 0,
      active_vendors: vendorStats.active_vendors ?? 0,
      total_inventory_value: matStats.total_inventory_value ?? 0,
      total_purchase_orders: poStats.total_purchase_orders ?? 0,
      pending_requisitions: prStats.pending_requisitions ?? 0,
      low_stock_materials: matStats.low_stock_count ?? 0,
      out_of_stock_materials: matStats.out_of_stock_count ?? 0,
      monthly_procurement_expenditure: poStats.monthly_spend ?? 0,
      total_po_value: poStats.total_po_value ?? 0,
      goods_received: grStats.goods_received_count ?? 0,
      goods_issued: giStats.goods_issued_count ?? 0,
    },
    charts: {
      monthly_spend: monthlySpend,
      category_distribution: categoryDistribution,
      stock_trends: stockTrends,
      vendor_spend: vendorSpend,
    },
    low_stock_list: lowStockList,
    recent_movements: recentMovements,
  });
});

router.get('/analytics/inventory', requireAuth, (_req: Request, res: Response) => {
  const velocity = db
    .prepare(
      `SELECT m.id, m.material_code, m.material_name, m.category, m.unit_of_measure,
              m.available_quantity, m.minimum_stock_level, m.unit_price,
              ROUND(m.available_quantity * m.unit_price, 2) AS stock_value,
              ROUND(COALESCE(SUM(CASE WHEN sm.movement_type = 'GI' THEN ABS(sm.quantity_change) ELSE 0 END), 0), 2) AS total_issued,
              ROUND(COALESCE(SUM(CASE WHEN sm.movement_type = 'GR' THEN sm.quantity_change ELSE 0 END), 0), 2) AS total_received,
              COUNT(sm.id) AS movement_count
       FROM materials m
       LEFT JOIN stock_movements sm ON sm.material_id = m.id
       GROUP BY m.id
       ORDER BY total_issued DESC`
    )
    .all() as Array<{
    id: number;
    material_code: string;
    material_name: string;
    category: string;
    unit_of_measure: string;
    available_quantity: number;
    minimum_stock_level: number;
    unit_price: number;
    stock_value: number;
    total_issued: number;
    total_received: number;
    movement_count: number;
  }>;

  const fastMoving = velocity.filter((v) => v.total_issued > 0).slice(0, 6);
  const slowMoving = [...velocity]
    .sort((a, b) => a.total_issued - b.total_issued)
    .slice(0, 6);

  const grTrend = db
    .prepare(
      `SELECT strftime('%Y-%m', delivery_date) AS month,
              COUNT(*) AS receipt_docs,
              ROUND(COALESCE(SUM(gri.received_quantity * gri.unit_price), 0), 2) AS total_value
       FROM goods_receipts gr
       JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id
       GROUP BY month ORDER BY month ASC`
    )
    .all();

  const giTrend = db
    .prepare(
      `SELECT strftime('%Y-%m', issue_date) AS month,
              COUNT(DISTINCT gi.id) AS issue_docs,
              ROUND(COALESCE(SUM(gii.issued_quantity * gii.unit_price), 0), 2) AS total_value
       FROM goods_issues gi
       JOIN goods_issue_items gii ON gii.goods_issue_id = gi.id
       GROUP BY month ORDER BY month ASC`
    )
    .all();

  const totalValue = velocity.reduce((s, v) => s + v.stock_value, 0);
  const avgStockValue = velocity.length > 0 ? totalValue / velocity.length : 0;

  res.json({
    metrics: {
      total_inventory_value: Math.round(totalValue * 100) / 100,
      avg_sku_value: Math.round(avgStockValue * 100) / 100,
      total_skus: velocity.length,
      low_stock_skus: velocity.filter((v) => v.available_quantity <= v.minimum_stock_level).length,
      total_issued_units: Math.round(velocity.reduce((s, v) => s + v.total_issued, 0) * 100) / 100,
      total_received_units: Math.round(velocity.reduce((s, v) => s + v.total_received, 0) * 100) / 100,
    },
    fast_moving: fastMoving,
    slow_moving: slowMoving,
    gr_trend: grTrend,
    gi_trend: giTrend,
    material_matrix: velocity,
  });
});

// ---------------------------------------------------------------------------
// Reports Module
// ---------------------------------------------------------------------------
router.get('/reports/inventory', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT material_code, material_name, category, unit_of_measure, available_quantity,
              reserved_quantity, minimum_stock_level, unit_price,
              ROUND(available_quantity * unit_price, 2) AS stock_value,
              storage_location,
              CASE WHEN available_quantity <= 0 THEN 'Out of Stock'
                   WHEN available_quantity <= minimum_stock_level THEN 'Low Stock'
                   ELSE 'In Stock' END AS status
       FROM materials ORDER BY category, material_name`
    )
    .all();
  res.json({ title: 'Inventory Summary Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/low-stock', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT material_code, material_name, category, available_quantity, minimum_stock_level,
              ROUND(MAX(minimum_stock_level * 2 - available_quantity, minimum_stock_level), 2) AS suggested_order_qty,
              unit_of_measure, unit_price, storage_location,
              CASE WHEN available_quantity <= 0 THEN 'Out of Stock' ELSE 'Low Stock' END AS status
       FROM materials WHERE available_quantity <= minimum_stock_level
       ORDER BY available_quantity ASC`
    )
    .all();
  res.json({ title: 'Low-Stock & Reorder Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/vendors', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT v.vendor_code, v.company_name, v.vendor_name, v.email, v.phone, v.supplied_categories, v.status,
              COUNT(po.id) AS total_orders,
              ROUND(COALESCE(SUM(CASE WHEN po.status != 'Cancelled' THEN po.total_amount ELSE 0 END), 0), 2) AS total_spend
       FROM vendors v
       LEFT JOIN purchase_orders po ON po.vendor_id = v.id
       GROUP BY v.id
       ORDER BY total_spend DESC`
    )
    .all();
  res.json({ title: 'Vendor Performance Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/procurement', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT po.po_number, po.order_date, po.expected_delivery_date, v.company_name AS vendor,
              po.subtotal, po.tax_rate, po.tax_amount, po.total_amount, po.status
       FROM purchase_orders po
       JOIN vendors v ON v.id = po.vendor_id
       ORDER BY po.order_date DESC`
    )
    .all();
  res.json({ title: 'Purchase Order & Procurement Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/requisitions', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT r.requisition_number, r.department, r.required_date, r.status,
              u.full_name AS requested_by, r.description, r.created_at
       FROM requisitions r
       JOIN users u ON u.id = r.requested_by
       ORDER BY r.id DESC`
    )
    .all();
  res.json({ title: 'Purchase Requisition Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/goods-receipts', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT gr.gr_number, po.po_number, v.company_name AS vendor, gr.delivery_date,
              gr.delivery_challan, u.full_name AS received_by,
              ROUND(SUM(gri.received_quantity * gri.unit_price), 2) AS total_value
       FROM goods_receipts gr
       JOIN purchase_orders po ON po.id = gr.purchase_order_id
       JOIN vendors v ON v.id = po.vendor_id
       JOIN users u ON u.id = gr.received_by
       JOIN goods_receipt_items gri ON gri.goods_receipt_id = gr.id
       GROUP BY gr.id
       ORDER BY gr.delivery_date DESC`
    )
    .all();
  res.json({ title: 'Goods Receipt Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/goods-issues', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT gi.gi_number, gi.issue_date, gi.destination_department, gi.purpose,
              u.full_name AS issued_by,
              ROUND(SUM(gii.issued_quantity * gii.unit_price), 2) AS total_value
       FROM goods_issues gi
       JOIN users u ON u.id = gi.issued_by
       JOIN goods_issue_items gii ON gii.goods_issue_id = gi.id
       GROUP BY gi.id
       ORDER BY gi.issue_date DESC`
    )
    .all();
  res.json({ title: 'Goods Issue Report', generated_at: new Date().toISOString(), rows });
});

router.get('/reports/monthly', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT strftime('%Y-%m', order_date) AS month,
              COUNT(*) AS total_pos,
              ROUND(SUM(subtotal), 2) AS subtotal,
              ROUND(SUM(tax_amount), 2) AS tax_amount,
              ROUND(SUM(total_amount), 2) AS total_expenditure
       FROM purchase_orders
       WHERE status != 'Cancelled'
       GROUP BY month
       ORDER BY month DESC`
    )
    .all();
  res.json({ title: 'Monthly Procurement Expenditure Report', generated_at: new Date().toISOString(), rows });
});

// ---------------------------------------------------------------------------
// Audit Logs
// ---------------------------------------------------------------------------
router.get('/audit-logs', requireAuth, requireRole('Administrator', 'Purchase Manager'), (_req: Request, res: Response) => {
  const logs = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all();
  res.json({ logs });
});

export default router;
