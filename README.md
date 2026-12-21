# MatFlow MM — Smart Inventory & Procurement Management System

An independent **SAP Materials Management (SAP MM)-inspired** web application built as a full-stack academic/internship review prototype using open-source technologies.

> **Disclaimer:** This project is an independent prototype inspired by SAP MM workflows. It is not affiliated with, connected to, or licensed as SAP ERP or SAP S/4HANA.

## Key Features
- **Authentication & RBAC:** Secure JWT authentication (`Authorization: Bearer` held in memory), bcrypt password hashing, and three role profiles (`Administrator`, `Purchase Manager`, `Store Manager`).
- **Operations Dashboard:** Live KPI metrics and 4 interactive Recharts visualizations computed directly from database records.
- **Material Master:** Full CRUD, unique auto-generated material codes (`MAT-XXXX`), stock status indicators, bin locations, and movement history.
- **Vendor Management:** Approved vendor directory, category mapping, activation toggle, and purchase history.
- **Purchase Requisitions:** Draft/Pending/Approved/Rejected/Converted workflows plus automatic low-stock reorder suggestions.
- **Purchase Orders:** Convert approved requisitions to POs, live tax/GST calculation, status workflow, and printable PO documents.
- **Goods Receipts:** Transactional partial and full receipt posting with automatic over-receipt prevention and PO status updates.
- **Goods Issues:** Department dispatch tracking with strict non-negative stock enforcement.
- **Inventory & Stock Ledger:** Real-time balance view (On Hand, Reserved, Unrestricted), full movement audit ledger, and authorized Administrator stock adjustments.
- **Reports & Export:** 8 live reports with one-click CSV download and print-ready formatting.
- **Python Analytics:** Standalone Pandas/NumPy/Matplotlib pipeline in `analytics/inventory_analysis.py`.

## Project Structure
- `src/` — React 19 + Vite + Tailwind CSS v4 frontend (SAP Fiori-inspired)
- `server/` & `server.ts` — Express REST API with relational SQLite (`node:sqlite`, WAL mode, foreign keys, ACID transactions)
- `database/` — MySQL Community Edition 8.0 `schema.sql` & `seed.sql` for local Windows MySQL Workbench setups
- `analytics/` — Python Pandas, NumPy & Matplotlib analytics script
- `documentation/` — Complete 23-section internship project report and test cases

## Running Locally (Windows / Linux / macOS)
1. Install Node.js 22+ (free) and clone/extract the project.
2. Copy `.env.example` to `.env` and optionally set `JWT_SECRET`.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the full-stack server (initializes schema and seeds demonstration data automatically):
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` and use the quick demonstration sign-in buttons or register a staff account.

### Optional: MySQL Community Edition Setup
1. Open MySQL Workbench and execute `database/schema.sql`, then `database/seed.sql`.
2. Configure `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in `.env`.

### Optional: Running Python Analytics
```bash
cd analytics
pip install -r requirements.txt
python inventory_analysis.py
```
Generated charts and JSON summaries are written to `analytics/reports/`.
