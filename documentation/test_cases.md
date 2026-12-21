# Test Cases — MatFlow MM (Smart Inventory & Procurement Management System)

| ID | Module | Scenario | Expected Result | Status |
|---|---|---|---|---|
| TC-01 | Authentication | Sign in with valid email & password | Returns JWT token and user profile (HTTP 200) | Verified |
| TC-02 | Authentication | Sign in with wrong password | Rejected with HTTP 401 and generic error message | Verified |
| TC-03 | RBAC | Store Manager attempts to delete material | Rejected with HTTP 403 Forbidden | Verified |
| TC-04 | RBAC | Store Manager attempts to approve Purchase Requisition | Rejected with HTTP 403 Forbidden | Verified |
| TC-05 | Material Master | Create new material with opening stock | Unique `MAT-XXXX` generated; `OPENING` movement logged | Verified |
| TC-06 | Material Master | Attempt to delete material referenced in PO | Blocked with HTTP 409 conflict | Verified |
| TC-07 | Vendor Management | Register vendor and toggle Active/Inactive | Vendor status persisted; inactive vendor blocked from new POs | Verified |
| TC-08 | Requisitions | Use Auto-Suggest for low-stock items | Prefills items where `available_quantity <= minimum_stock_level` | Verified |
| TC-09 | Purchase Orders | Convert Approved PR to PO with 18% tax | Subtotal, tax, total computed; PR transitions to Converted | Verified |
| TC-10 | Purchase Orders | Print PO view | Renders clean print-ready layout via `@media print` | Verified |
| TC-11 | Goods Receipt | Post partial receipt (e.g., 50 of 100 remaining) | Stock incremented; PO moves to `Partially Received`; ledger updated | Verified |
| TC-12 | Goods Receipt | Post receipt exceeding remaining PO qty | Transaction rolled back with HTTP 400 error | Verified |
| TC-13 | Goods Issue | Issue quantity exceeding available stock | Rejected with HTTP 400; negative stock prevented | Verified |
| TC-14 | Inventory Adjustment | Admin posts `ADJ_OUT` reducing stock below 0 | Rolled back with HTTP 400 error | Verified |
| TC-15 | Reports & Analytics | Load dashboard & export CSV | Live SQL aggregations match DB totals; valid CSV downloads | Verified |
