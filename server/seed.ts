import bcrypt from 'bcryptjs';
import { db, withTransaction } from './db.ts';

function monthsAgoDate(monthsAgo: number, day: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(Math.min(day, 28));
  return d.toISOString().slice(0, 10);
}

export function seedDatabase(): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const enableDemo = process.env.ENABLE_DEMO_ACCOUNTS !== 'false';
  if (!enableDemo) return;

  withTransaction(() => {
    const adminPass = process.env.DEMO_ADMIN_PASSWORD || 'Admin@123';
    const buyerPass = process.env.DEMO_PURCHASE_PASSWORD || 'Purchase@123';
    const storePass = process.env.DEMO_STORE_PASSWORD || 'Store@123';

    const insertUser = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, phone, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 1, 1)
    `);

    const adminId = Number(
      insertUser.run(
        'Ananya Kulkarni',
        'admin@matflow-demo.local',
        bcrypt.hashSync(adminPass, 10),
        'Administrator',
        'Plant Administration',
        '+91-98201-11001'
      ).lastInsertRowid
    );

    const buyerId = Number(
      insertUser.run(
        'Rohan Deshmukh',
        'buyer@matflow-demo.local',
        bcrypt.hashSync(buyerPass, 10),
        'Purchase Manager',
        'Procurement',
        '+91-98201-11002'
      ).lastInsertRowid
    );

    const storeId = Number(
      insertUser.run(
        'Meera Nair',
        'stores@matflow-demo.local',
        bcrypt.hashSync(storePass, 10),
        'Store Manager',
        'Central Stores',
        '+91-98201-11003'
      ).lastInsertRowid
    );

    const insertVendor = db.prepare(`
      INSERT INTO vendors (vendor_code, vendor_name, company_name, email, phone, address, supplied_categories, status, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const v1 = Number(insertVendor.run('VND-0001', 'Rajesh Mehta', 'Bharat Metals & Alloys Ltd', 'sales@bharatmetals.example', '+91-22-4012-8801', 'Plot 14, MIDC Taloja, Navi Mumbai', 'Steel, Aluminium', 'Active').lastInsertRowid);
    const v2 = Number(insertVendor.run('VND-0002', 'Kavita Sharma', 'Deccan Copper Works Pvt Ltd', 'orders@deccancopper.example', '+91-20-2645-3120', 'Sector 8, Chakan Industrial Area, Pune', 'Copper, Electrical Components', 'Active').lastInsertRowid);
    const v3 = Number(insertVendor.run('VND-0003', 'Vikram Iyer', 'Apex Polymer Industries', 'procurement@apexpolymer.example', '+91-44-2250-9011', '32 Guindy Industrial Estate, Chennai', 'Plastic, Rubber', 'Active').lastInsertRowid);
    const v4 = Number(insertVendor.run('VND-0004', 'Suresh Patel', 'Kaveri Industrial Fasteners', 'dispatch@kaverifasteners.example', '+91-79-2589-4412', 'GIDC Vatva Phase II, Ahmedabad', 'Fasteners, Steel', 'Active').lastInsertRowid);
    const v5 = Number(insertVendor.run('VND-0005', 'Deepa Menon', 'Horizon Packaging Solutions', 'care@horizonpack.example', '+91-80-4118-7734', 'Peenya Industrial Area, Bengaluru', 'Packaging Materials', 'Active').lastInsertRowid);
    const v6 = Number(insertVendor.run('VND-0006', 'Nikhil Rao', 'Trident Electro-Systems', 'info@tridentelectro.example', '+91-40-2377-6620', 'Balanagar Industrial Park, Hyderabad', 'Electrical Components', 'Inactive').lastInsertRowid);

    const insertMaterial = db.prepare(`
      INSERT INTO materials (material_code, material_name, category, description, unit_of_measure, available_quantity, reserved_quantity, minimum_stock_level, unit_price, storage_location, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const m1 = Number(insertMaterial.run('MAT-1001', 'Cold Rolled Steel Sheet (2mm)', 'Steel', 'IS 513 grade CR steel sheets for chassis fabrication', 'KG', 1850, 200, 600, 78.50, 'WH-A / Rack 01').lastInsertRowid);
    const m2 = Number(insertMaterial.run('MAT-1002', 'Mild Steel Rod (16mm)', 'Steel', 'EN8 mild steel round bars for shaft machining', 'KG', 420, 80, 500, 64.00, 'WH-A / Rack 02').lastInsertRowid);
    const m3 = Number(insertMaterial.run('MAT-1003', 'Aluminium Extrusion Profile 6061', 'Aluminium', 'Anodized T6 structural aluminium profiles', 'MTR', 640, 60, 200, 315.00, 'WH-A / Rack 05').lastInsertRowid);
    const m4 = Number(insertMaterial.run('MAT-1004', 'Electrolytic Copper Busbar', 'Copper', '99.9% pure copper flat bars for switchgear panels', 'KG', 110, 25, 180, 825.00, 'WH-B / Vault 01').lastInsertRowid);
    const m5 = Number(insertMaterial.run('MAT-1005', 'Copper Winding Wire (1.2mm)', 'Copper', 'Enamelled magnet wire for motor coils', 'KG', 290, 30, 120, 890.00, 'WH-B / Vault 02').lastInsertRowid);
    const m6 = Number(insertMaterial.run('MAT-1006', 'ABS Injection Resin Pellets', 'Plastic', 'Natural high-impact ABS granules for housings', 'KG', 1120, 150, 400, 148.00, 'WH-C / Bay 01').lastInsertRowid);
    const m7 = Number(insertMaterial.run('MAT-1007', 'EPDM Rubber Sealing Gasket', 'Rubber', 'Heat-resistant molded enclosure sealing strips', 'PCS', 95, 20, 250, 42.00, 'WH-C / Bay 04').lastInsertRowid);
    const m8 = Number(insertMaterial.run('MAT-1008', 'Industrial MCB 32A 3-Pole', 'Electrical Components', 'IEC 60898 miniature circuit breakers', 'PCS', 0, 0, 80, 540.00, 'WH-B / Bin E12').lastInsertRowid);
    const m9 = Number(insertMaterial.run('MAT-1009', 'Shielded Control Cable 4-Core', 'Electrical Components', '1.5 sq.mm flame-retardant PVC armoured cable', 'MTR', 1450, 100, 400, 118.00, 'WH-B / Reel 03').lastInsertRowid);
    const m10 = Number(insertMaterial.run('MAT-1010', 'Corrugated Export Carton (5-Ply)', 'Packaging Materials', 'Heavy duty 600x400x400mm shipping cartons', 'PCS', 2400, 300, 750, 68.00, 'WH-D / Floor 01').lastInsertRowid);
    const m11 = Number(insertMaterial.run('MAT-1011', 'Stainless Hex Bolt M10x40', 'Fasteners', 'A2-70 SS304 hex head machine bolts', 'PCS', 5600, 400, 1500, 11.50, 'WH-C / Bin F08').lastInsertRowid);
    const m12 = Number(insertMaterial.run('MAT-1012', 'Shrink Wrap Stretch Film (500mm)', 'Packaging Materials', '23-micron LLDPE pallet stretch film rolls', 'ROLL', 34, 6, 60, 410.00, 'WH-D / Rack 02').lastInsertRowid);

    const insertPR = db.prepare(`
      INSERT INTO requisitions (requisition_number, requested_by, department, required_date, description, status, approved_by, decision_notes, decided_at, is_auto_suggested, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertPRItem = db.prepare(`
      INSERT INTO requisition_items (requisition_id, material_id, requested_quantity, estimated_unit_price, notes)
      VALUES (?, ?, ?, ?, ?)
    `);

    const pr1 = Number(insertPR.run('PR-0001', storeId, 'Production Line A', monthsAgoDate(2, 10), 'Quarterly cold rolled steel replenishment', 'Converted to Purchase Order', buyerId, 'Approved per production schedule', monthsAgoDate(2, 11), 0, monthsAgoDate(2, 8)).lastInsertRowid);
    insertPRItem.run(pr1, m1, 1000, 78.50, 'Urgent chassis lot');
    insertPRItem.run(pr1, m11, 2000, 11.50, 'Assembly fasteners');

    const pr2 = Number(insertPR.run('PR-0002', storeId, 'Switchgear Shop', monthsAgoDate(1, 5), 'Copper busbar and control cable requirement', 'Converted to Purchase Order', buyerId, 'Approved for Q4 panel orders', monthsAgoDate(1, 7), 0, monthsAgoDate(1, 3)).lastInsertRowid);
    insertPRItem.run(pr2, m4, 200, 825.00, 'Pure electrolytic grade');
    insertPRItem.run(pr2, m9, 600, 118.00, 'Panel internal wiring');

    const pr3 = Number(insertPR.run('PR-0003', storeId, 'Central Stores', monthsAgoDate(0, 6), 'Auto-flagged low stock on MCB 32A circuit breakers', 'Approved', buyerId, 'Vendor quotation requested', monthsAgoDate(0, 7), 1, monthsAgoDate(0, 5)).lastInsertRowid);
    insertPRItem.run(pr3, m8, 160, 540.00, 'Stockout recovery order');

    const pr4 = Number(insertPR.run('PR-0004', storeId, 'Assembly Line B', monthsAgoDate(0, 12), 'Low stock alert: Mild steel rod & EPDM gaskets', 'Pending', null, '', null, 1, monthsAgoDate(0, 10)).lastInsertRowid);
    insertPRItem.run(pr4, m2, 600, 64.00, 'Reorder point crossed');
    insertPRItem.run(pr4, m7, 400, 42.00, 'Enclosure sealing batch');

    const pr5 = Number(insertPR.run('PR-0005', buyerId, 'Dispatch & Packing', monthsAgoDate(0, 14), 'Stretch film rolls for export shipment', 'Draft', null, '', null, 0, monthsAgoDate(0, 14)).lastInsertRowid);
    insertPRItem.run(pr5, m12, 80, 410.00, 'Pallet wrapping');

    const pr6 = Number(insertPR.run('PR-0006', storeId, 'Maintenance', monthsAgoDate(1, 18), 'Duplicate carton request — already covered in PO-0004', 'Rejected', buyerId, 'Sufficient stock available in WH-D', monthsAgoDate(1, 20), 0, monthsAgoDate(1, 16)).lastInsertRowid);
    insertPRItem.run(pr6, m10, 500, 68.00, 'Cancelled requirement');

    const insertPO = db.prepare(`
      INSERT INTO purchase_orders (po_number, requisition_id, vendor_id, created_by, order_date, expected_delivery_date, tax_rate, subtotal, tax_amount, total_amount, notes, status, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertPOItem = db.prepare(`
      INSERT INTO purchase_order_items (purchase_order_id, material_id, ordered_quantity, received_quantity, unit_price, line_total)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const makePO = (
      num: string,
      reqId: number | null,
      vendorId: number,
      orderDate: string,
      expDate: string,
      status: string,
      notes: string,
      items: Array<[number, number, number, number]>
    ) => {
      const subtotal = items.reduce((s, [, qty, , price]) => s + qty * price, 0);
      const taxRate = 18;
      const taxAmount = Math.round(subtotal * (taxRate / 100) * 100) / 100;
      const total = Math.round((subtotal + taxAmount) * 100) / 100;
      const poId = Number(insertPO.run(num, reqId, vendorId, buyerId, orderDate, expDate, taxRate, subtotal, taxAmount, total, notes, status, orderDate).lastInsertRowid);
      const itemIds: number[] = [];
      for (const [matId, qty, rcv, price] of items) {
        const id = Number(insertPOItem.run(poId, matId, qty, rcv, price, qty * price).lastInsertRowid);
        itemIds.push(id);
      }
      return { poId, itemIds };
    };

    const po1 = makePO('PO-0001', null, v1, monthsAgoDate(5, 10), monthsAgoDate(5, 25), 'Fully Received', 'Aluminium and CR steel supply', [[m1, 1200, 1200, 76.0], [m3, 400, 400, 310.0]]);
    const po2 = makePO('PO-0002', null, v3, monthsAgoDate(4, 14), monthsAgoDate(4, 28), 'Fully Received', 'ABS resin bulk lot', [[m6, 1000, 1000, 145.0], [m7, 300, 300, 40.0]]);
    const po3 = makePO('PO-0003', pr1, v1, monthsAgoDate(2, 12), monthsAgoDate(2, 26), 'Fully Received', 'Linked to PR-0001 chassis steel', [[m1, 1000, 1000, 78.5], [m2, 500, 500, 64.0]]);
    const po4 = makePO('PO-0004', null, v5, monthsAgoDate(3, 6), monthsAgoDate(3, 20), 'Fully Received', 'Export carton stock', [[m10, 2000, 2000, 68.0], [m12, 60, 60, 410.0]]);
    const po5 = makePO('PO-0005', pr2, v2, monthsAgoDate(1, 9), monthsAgoDate(0, 22), 'Partially Received', 'Switchgear copper & cable — batch 2 pending', [[m4, 200, 100, 825.0], [m9, 600, 300, 118.0]]);
    makePO('PO-0006', null, v4, monthsAgoDate(0, 11), monthsAgoDate(0, 25), 'Approved', 'Fasteners replenishment scheduled', [[m11, 4000, 0, 11.5]]);

    const insertGR = db.prepare(`
      INSERT INTO goods_receipts (gr_number, purchase_order_id, received_by, delivery_date, delivery_challan, notes, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertGRItem = db.prepare(`
      INSERT INTO goods_receipt_items (goods_receipt_id, purchase_order_item_id, material_id, received_quantity, unit_price)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertGI = db.prepare(`
      INSERT INTO goods_issues (gi_number, issued_by, destination_department, purpose, issue_date, notes, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    const insertGIItem = db.prepare(`
      INSERT INTO goods_issue_items (goods_issue_id, material_id, issued_quantity, unit_price)
      VALUES (?, ?, ?, ?)
    `);

    const insertMove = db.prepare(`
      INSERT INTO stock_movements (material_id, movement_type, reference_number, quantity_change, balance_after, unit_price, performed_by, remarks, movement_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // GR history matching POs
    const gr1 = Number(insertGR.run('GR-0001', po1.poId, storeId, monthsAgoDate(5, 22), 'DC-BM-4410', 'Complete delivery inspected OK', monthsAgoDate(5, 22)).lastInsertRowid);
    insertGRItem.run(gr1, po1.itemIds[0], m1, 1200, 76.0);
    insertGRItem.run(gr1, po1.itemIds[1], m3, 400, 310.0);

    const gr2 = Number(insertGR.run('GR-0002', po2.poId, storeId, monthsAgoDate(4, 24), 'DC-AP-9912', 'Moisture check passed', monthsAgoDate(4, 24)).lastInsertRowid);
    insertGRItem.run(gr2, po2.itemIds[0], m6, 1000, 145.0);
    insertGRItem.run(gr2, po2.itemIds[1], m7, 300, 40.0);

    const gr3 = Number(insertGR.run('GR-0003', po4.poId, storeId, monthsAgoDate(3, 18), 'DC-HP-2104', 'Cartons dry and undamaged', monthsAgoDate(3, 18)).lastInsertRowid);
    insertGRItem.run(gr3, po4.itemIds[0], m10, 2000, 68.0);
    insertGRItem.run(gr3, po4.itemIds[1], m12, 60, 410.0);

    const gr4 = Number(insertGR.run('GR-0004', po3.poId, storeId, monthsAgoDate(2, 23), 'DC-BM-4890', 'Full delivery against PR-0001', monthsAgoDate(2, 23)).lastInsertRowid);
    insertGRItem.run(gr4, po3.itemIds[0], m1, 1000, 78.5);
    insertGRItem.run(gr4, po3.itemIds[1], m2, 500, 64.0);

    const gr5 = Number(insertGR.run('GR-0005', po5.poId, storeId, monthsAgoDate(1, 19), 'DC-DC-7315', 'Partial delivery (50%) received', monthsAgoDate(1, 19)).lastInsertRowid);
    insertGRItem.run(gr5, po5.itemIds[0], m4, 100, 825.0);
    insertGRItem.run(gr5, po5.itemIds[1], m9, 300, 118.0);

    // GI history
    const gi1 = Number(insertGI.run('GI-0001', storeId, 'Production Line A', 'Chassis sheet cutting batch #402', monthsAgoDate(4, 12), 'Issued to floor supervisor', monthsAgoDate(4, 12)).lastInsertRowid);
    insertGIItem.run(gi1, m1, 350, 78.5);
    insertGIItem.run(gi1, m11, 800, 11.5);

    const gi2 = Number(insertGI.run('GI-0002', storeId, 'Switchgear Shop', 'Control panel assembly #18', monthsAgoDate(2, 16), 'Batch allocation', monthsAgoDate(2, 16)).lastInsertRowid);
    insertGIItem.run(gi2, m4, 80, 825.0);
    insertGIItem.run(gi2, m9, 250, 118.0);
    insertGIItem.run(gi2, m8, 45, 540.0);

    const gi3 = Number(insertGI.run('GI-0003', storeId, 'Molding Division', 'Enclosure housing run', monthsAgoDate(1, 22), 'ABS resin & gasket draw', monthsAgoDate(1, 22)).lastInsertRowid);
    insertGIItem.run(gi3, m6, 280, 148.0);
    insertGIItem.run(gi3, m7, 140, 42.0);

    const gi4 = Number(insertGI.run('GI-0004', storeId, 'Dispatch & Packing', 'Export shipment packing lot', monthsAgoDate(0, 9), 'Cartons and stretch film', monthsAgoDate(0, 9)).lastInsertRowid);
    insertGIItem.run(gi4, m10, 450, 68.0);
    insertGIItem.run(gi4, m12, 26, 410.0);

    // Stock movement ledger entries for trends & fast/slow analytics
    const movements: Array<[number, string, string, number, number, number, string, string]> = [
      [m1, 'GR', 'GR-0001', 1200, 1200, 76.0, 'Received from Bharat Metals', monthsAgoDate(5, 22)],
      [m3, 'GR', 'GR-0001', 400, 640, 310.0, 'Received from Bharat Metals', monthsAgoDate(5, 22)],
      [m6, 'GR', 'GR-0002', 1000, 1400, 145.0, 'Received from Apex Polymer', monthsAgoDate(4, 24)],
      [m7, 'GR', 'GR-0002', 300, 235, 40.0, 'Received from Apex Polymer', monthsAgoDate(4, 24)],
      [m1, 'GI', 'GI-0001', -350, 850, 78.5, 'Issued to Production Line A', monthsAgoDate(4, 12)],
      [m11, 'GI', 'GI-0001', -800, 5600, 11.5, 'Issued to Production Line A', monthsAgoDate(4, 12)],
      [m10, 'GR', 'GR-0003', 2000, 2850, 68.0, 'Received from Horizon Packaging', monthsAgoDate(3, 18)],
      [m12, 'GR', 'GR-0003', 60, 60, 410.0, 'Received from Horizon Packaging', monthsAgoDate(3, 18)],
      [m1, 'GR', 'GR-0004', 1000, 1850, 78.5, 'Received against PO-0003', monthsAgoDate(2, 23)],
      [m2, 'GR', 'GR-0004', 500, 420, 64.0, 'Received against PO-0003', monthsAgoDate(2, 23)],
      [m4, 'GI', 'GI-0002', -80, 10, 825.0, 'Issued to Switchgear Shop', monthsAgoDate(2, 16)],
      [m9, 'GI', 'GI-0002', -250, 1150, 118.0, 'Issued to Switchgear Shop', monthsAgoDate(2, 16)],
      [m8, 'GI', 'GI-0002', -45, 0, 540.0, 'Issued to Switchgear Shop (stock depleted)', monthsAgoDate(2, 16)],
      [m4, 'GR', 'GR-0005', 100, 110, 825.0, 'Partial receipt against PO-0005', monthsAgoDate(1, 19)],
      [m9, 'GR', 'GR-0005', 300, 1450, 118.0, 'Partial receipt against PO-0005', monthsAgoDate(1, 19)],
      [m6, 'GI', 'GI-0003', -280, 1120, 148.0, 'Issued to Molding Division', monthsAgoDate(1, 22)],
      [m7, 'GI', 'GI-0003', -140, 95, 42.0, 'Issued to Molding Division', monthsAgoDate(1, 22)],
      [m10, 'GI', 'GI-0004', -450, 2400, 68.0, 'Issued to Dispatch & Packing', monthsAgoDate(0, 9)],
      [m12, 'GI', 'GI-0004', -26, 34, 410.0, 'Issued to Dispatch & Packing', monthsAgoDate(0, 9)],
      [m5, 'OPENING', 'OPEN-2026', 290, 290, 890.0, 'Opening physical stock count', monthsAgoDate(5, 1)],
    ];

    for (const [matId, type, ref, chg, bal, price, rem, dt] of movements) {
      insertMove.run(matId, type, ref, chg, bal, price, storeId, rem, dt, dt);
    }

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (user_id, user_name, action, entity_type, entity_id, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run(adminId, 'Ananya Kulkarni', 'SEED_DATABASE', 'SYSTEM', 'DEMO', 'Initialized demonstration dataset for manufacturing plant prototype', monthsAgoDate(5, 1));
    insertAudit.run(buyerId, 'Rohan Deshmukh', 'CREATE_PO', 'PURCHASE_ORDER', 'PO-0005', 'Issued PO-0005 to Deccan Copper Works Pvt Ltd (50% received)', monthsAgoDate(1, 9));
    insertAudit.run(storeId, 'Meera Nair', 'POST_GR', 'GOODS_RECEIPT', 'GR-0005', 'Posted partial goods receipt GR-0005 against PO-0005', monthsAgoDate(1, 19));
    insertAudit.run(storeId, 'Meera Nair', 'POST_GI', 'GOODS_ISSUE', 'GI-0004', 'Issued cartons and stretch film to Dispatch & Packing', monthsAgoDate(0, 9));
  });
}
