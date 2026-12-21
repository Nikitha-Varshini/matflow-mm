# Internship Project Report
## Smart Inventory and Procurement Management System (MatFlow MM)
### An Independent SAP MM-Inspired Web Application

## 1. Title Page
- **Project Title:** Smart Inventory and Procurement Management System (MatFlow MM)
- **Domain:** Enterprise Resource Planning (Materials Management / Procure-to-Pay)
- **Stack:** React 19, Vite, Tailwind CSS, Recharts, Node.js, Express, Relational SQL (SQLite / MySQL 8.0), Python (Pandas, NumPy, Matplotlib)
- **Disclaimer:** Independent academic prototype inspired by SAP MM; not connected to SAP ERP or SAP S/4HANA.

## 2. Abstract
MatFlow MM demonstrates a complete manufacturing inventory control and procurement workflow modeled on SAP Materials Management (MM). Built entirely with free and open-source technologies, the system manages Material Master data, Approved Vendor lists, Purchase Requisitions with automatic reorder suggestions, Purchase Orders with tax calculation and printable output, transactional Partial/Full Goods Receipts, non-negative Goods Issues, Stock Movement Ledgers, Audit Logging, and live analytics dashboards.

## 3. Introduction
Manufacturing organizations rely on accurate material balances and structured procurement approvals to prevent production stoppages and excess carrying cost. Traditional spreadsheets introduce version conflicts, accidental negative stock, and missing audit trails.

## 4. Problem Statement
Small and mid-sized manufacturing teams need an accessible, role-controlled procurement and warehouse platform that enforces referential integrity, blocks over-receipts and negative stock, flags reorder points automatically, and surfaces real-time spending analytics without costly commercial ERP licenses.

## 5. Objectives
1. Implement the full Procure-to-Pay lifecycle (PR -> PO -> GR -> Stock Ledger -> GI).
2. Enforce role-based access control across Administrator, Purchase Manager, and Store Manager roles.
3. Guarantee data consistency using ACID SQL transactions and database constraints.
4. Provide live KPI dashboards, downloadable CSV reports, printable POs, and Python analytics scripts.

## 6. Existing System
Spreadsheet-based or disconnected manual registers lack role authorization, atomic stock updates, cross-document validation (such as matching GR quantities to PO remaining balances), and live procurement expenditure dashboards.

## 7. Proposed System
A unified full-stack web application featuring a clean SAP Fiori-inspired interface, a JWT-secured REST API, a normalized 13-table relational database schema, strict transactional validation, and an offline Python analytics pipeline.

## 8. Software Requirements
- Node.js v22 LTS or newer
- Web browser (Chrome, Edge, Firefox)
- Optional: MySQL Community Edition 8.0 & MySQL Workbench
- Optional: Python 3.10+ with Pandas, NumPy, Matplotlib
- VS Code, Git, Postman

## 9. Hardware Requirements
- Dual-core CPU (Intel i3 / Ryzen 3 or higher)
- 4 GB RAM minimum (8 GB recommended)
- 1 GB free disk space

## 10. System Architecture
```mermaid
flowchart LR
  UI[React + Vite Fiori UI] -->|REST + Bearer JWT| API[Express.js API + Zod]
  API --> AUTH[JWT + bcrypt + RBAC]
  API --> DB[(Relational SQL DB<br/>SQLite / MySQL 8.0)]
  PY[Python Pandas/Matplotlib] --> DB
```

## 11. Module Descriptions
1. **Authentication & RBAC:** Login, staff registration, bcrypt hashing, JWT sessions held in memory, admin user status management.
2. **Dashboard:** Live KPIs, monthly procurement bar chart, stock movement line chart, category pie chart, vendor spend bar chart.
3. **Material Master:** CRUD, auto-generated `MAT-XXXX` codes, stock status evaluation, history drawer.
4. **Vendor Management:** Supplier directory, activation toggling, purchase history.
5. **Purchase Requisitions:** Draft/Pending/Approved/Rejected/Converted states and low-stock auto-suggestions.
6. **Purchase Orders:** PR conversion, tax calculation, status updates, printable PO document.
7. **Goods Receipts:** Partial/full delivery posting, over-receipt validation, auto PO status transition.
8. **Goods Issues:** Department dispatch with strict non-negative balance enforcement.
9. **Inventory & Ledger:** Unrestricted/reserved stock tracking, movement ledger, admin adjustments.
10. **Reports & Analytics:** 8 CSV/printable reports + live velocity metrics + standalone Python script.

## 12. Database Design
13 normalized tables: `users`, `materials`, `vendors`, `requisitions`, `requisition_items`, `purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `goods_issues`, `goods_issue_items`, `stock_movements`, `audit_logs`.

## 13. ER Diagram
```mermaid
erDiagram
  USERS ||--o{ REQUISITIONS : creates
  USERS ||--o{ PURCHASE_ORDERS : issues
  USERS ||--o{ GOODS_RECEIPTS : receives
  USERS ||--o{ GOODS_ISSUES : dispatches
  VENDORS ||--o{ PURCHASE_ORDERS : supplies
  REQUISITIONS ||--|{ REQUISITION_ITEMS : contains
  REQUISITIONS |o--o{ PURCHASE_ORDERS : converts_to
  PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_ITEMS : contains
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : fulfilled_by
  GOODS_RECEIPTS ||--|{ GOODS_RECEIPT_ITEMS : records
  GOODS_ISSUES ||--|{ GOODS_ISSUE_ITEMS : records
  MATERIALS ||--o{ STOCK_MOVEMENTS : tracks
```

## 14. Use Case Diagram
- **Administrator:** Manage users, materials, vendors, requisitions, POs, GRs, GIs, stock adjustments, audit logs, reports.
- **Purchase Manager:** Manage vendors, approve/reject requisitions, create/manage POs, view reports and analytics.
- **Store Manager:** Manage materials, create requisitions, post goods receipts and goods issues, inspect stock ledger.

## 15. Data Flow Diagram
`Department Need -> Purchase Requisition -> Manager Approval -> Purchase Order -> Vendor Delivery -> Goods Receipt (+Stock & Ledger) -> Production Request -> Goods Issue (-Stock & Ledger) -> Analytics & Reports`.

## 16. Implementation Details
All state-changing multi-table operations execute inside explicit `BEGIN IMMEDIATE ... COMMIT` / `ROLLBACK` transactions. Every SQL query uses parameterized placeholders (`?`). Client requests attach JWT tokens via `Authorization: Bearer` headers stored strictly in JS memory.

## 17. Screenshots Checklist
1. Login & Demo Role Selection screen
2. Operations Dashboard (KPIs & 4 charts)
3. Material Master table + Add/Edit modal
4. Vendor directory + Purchase history modal
5. Purchase Requisitions with Low-Stock Auto-Suggest banner
6. Purchase Order printable view
7. Partial Goods Receipt posting modal
8. Goods Issue negative stock validation error
9. Inventory Ledger & Reports CSV export view

## 18. Testing
See `documentation/test_cases.md` for full functional, RBAC, and transactional rollback verification.

## 19. Results
All 13 tables, REST endpoints, transactional workflows, live dashboards, printable documents, and CSV exports operate end-to-end with zero hardcoded dashboard metrics.

## 20. Limitations
- Uses embedded SQLite for zero-config portable execution while providing full MySQL 8.0 scripts for workbench deployment.
- Tax calculation uses a single configurable percentage per PO rather than multi-tier HSN tax codes.
- In-memory JWT sessions require signing in again on full browser refresh (intentional security hardening).

## 21. Future Enhancements
- Three-way Invoice Verification matching (PO vs GR vs Vendor Invoice).
- Multi-plant / warehouse transfer orders and barcode/QR scanning.
- Automated email dispatch for approved Purchase Orders and low-stock digests.

## 22. Conclusion
MatFlow MM delivers a clean, secure, fully functional SAP MM-inspired manufacturing inventory and procurement platform suitable for academic review and local deployment.

## 23. References
- SAP Fiori Design Guidelines (Visual layout inspiration)
- Express.js, React 19, Vite, Recharts, and Tailwind CSS Documentation
- MySQL 8.0 Reference Manual & SQLite Transaction Documentation
- Pandas, NumPy, and Matplotlib Official Guides
