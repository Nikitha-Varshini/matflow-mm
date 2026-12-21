-- Demonstration Seed Data for MySQL Community Edition 8.0+
-- Clearly labeled demonstration records only.
-- Generate real bcrypt hashes via Node before inserting in production:
--   node -e "console.log(require('bcryptjs').hashSync('YourPassword', 10))"

USE smart_inventory_mm;

INSERT INTO vendors (vendor_code, vendor_name, company_name, email, phone, address, supplied_categories, status, is_demo) VALUES
('VND-0001', 'Rajesh Mehta', 'Bharat Metals & Alloys Ltd', 'sales@bharatmetals.example', '+91-22-4012-8801', 'Plot 14, MIDC Taloja, Navi Mumbai', 'Steel, Aluminium', 'Active', 1),
('VND-0002', 'Kavita Sharma', 'Deccan Copper Works Pvt Ltd', 'orders@deccancopper.example', '+91-20-2645-3120', 'Sector 8, Chakan Industrial Area, Pune', 'Copper, Electrical Components', 'Active', 1),
('VND-0003', 'Vikram Iyer', 'Apex Polymer Industries', 'procurement@apexpolymer.example', '+91-44-2250-9011', '32 Guindy Industrial Estate, Chennai', 'Plastic, Rubber', 'Active', 1),
('VND-0004', 'Suresh Patel', 'Kaveri Industrial Fasteners', 'dispatch@kaverifasteners.example', '+91-79-2589-4412', 'GIDC Vatva Phase II, Ahmedabad', 'Fasteners, Steel', 'Active', 1),
('VND-0005', 'Deepa Menon', 'Horizon Packaging Solutions', 'care@horizonpack.example', '+91-80-4118-7734', 'Peenya Industrial Area, Bengaluru', 'Packaging Materials', 'Active', 1),
('VND-0006', 'Nikhil Rao', 'Trident Electro-Systems', 'info@tridentelectro.example', '+91-40-2377-6620', 'Balanagar Industrial Park, Hyderabad', 'Electrical Components', 'Inactive', 1);

INSERT INTO materials (material_code, material_name, category, description, unit_of_measure, available_quantity, reserved_quantity, minimum_stock_level, unit_price, storage_location, is_demo) VALUES
('MAT-1001', 'Cold Rolled Steel Sheet (2mm)', 'Steel', 'IS 513 grade CR steel sheets for chassis fabrication', 'KG', 1850, 200, 600, 78.50, 'WH-A / Rack 01', 1),
('MAT-1002', 'Mild Steel Rod (16mm)', 'Steel', 'EN8 mild steel round bars for shaft machining', 'KG', 420, 80, 500, 64.00, 'WH-A / Rack 02', 1),
('MAT-1003', 'Aluminium Extrusion Profile 6061', 'Aluminium', 'Anodized T6 structural aluminium profiles', 'MTR', 640, 60, 200, 315.00, 'WH-A / Rack 05', 1),
('MAT-1004', 'Electrolytic Copper Busbar', 'Copper', '99.9% pure copper flat bars for switchgear panels', 'KG', 110, 25, 180, 825.00, 'WH-B / Vault 01', 1),
('MAT-1005', 'Copper Winding Wire (1.2mm)', 'Copper', 'Enamelled magnet wire for motor coils', 'KG', 290, 30, 120, 890.00, 'WH-B / Vault 02', 1),
('MAT-1006', 'ABS Injection Resin Pellets', 'Plastic', 'Natural high-impact ABS granules for housings', 'KG', 1120, 150, 400, 148.00, 'WH-C / Bay 01', 1),
('MAT-1007', 'EPDM Rubber Sealing Gasket', 'Rubber', 'Heat-resistant molded enclosure sealing strips', 'PCS', 95, 20, 250, 42.00, 'WH-C / Bay 04', 1),
('MAT-1008', 'Industrial MCB 32A 3-Pole', 'Electrical Components', 'IEC 60898 miniature circuit breakers', 'PCS', 0, 0, 80, 540.00, 'WH-B / Bin E12', 1),
('MAT-1009', 'Shielded Control Cable 4-Core', 'Electrical Components', '1.5 sq.mm flame-retardant PVC armoured cable', 'MTR', 1450, 100, 400, 118.00, 'WH-B / Reel 03', 1),
('MAT-1010', 'Corrugated Export Carton (5-Ply)', 'Packaging Materials', 'Heavy duty 600x400x400mm shipping cartons', 'PCS', 2400, 300, 750, 68.00, 'WH-D / Floor 01', 1),
('MAT-1011', 'Stainless Hex Bolt M10x40', 'Fasteners', 'A2-70 SS304 hex head machine bolts', 'PCS', 5600, 400, 1500, 11.50, 'WH-C / Bin F08', 1),
('MAT-1012', 'Shrink Wrap Stretch Film (500mm)', 'Packaging Materials', '23-micron LLDPE pallet stretch film rolls', 'ROLL', 34, 6, 60, 410.00, 'WH-D / Rack 02', 1);
