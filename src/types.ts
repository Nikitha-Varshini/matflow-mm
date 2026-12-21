export type UserRole = 'Administrator' | 'Purchase Manager' | 'Store Manager';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  department: string;
  phone?: string;
  is_active?: number;
  is_demo?: number;
  created_at?: string;
}

export interface Material {
  id: number;
  material_code: string;
  material_name: string;
  category: string;
  description: string;
  unit_of_measure: string;
  available_quantity: number;
  reserved_quantity: number;
  unrestricted_quantity?: number;
  minimum_stock_level: number;
  unit_price: number;
  storage_location: string;
  stock_value: number;
  stock_status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  suggested_reorder_qty?: number;
  created_at: string;
  updated_at: string;
}

export interface Vendor {
  id: number;
  vendor_code: string;
  vendor_name: string;
  company_name: string;
  email: string;
  phone: string;
  address: string;
  supplied_categories: string;
  status: 'Active' | 'Inactive';
  total_orders?: number;
  total_spend?: number;
  created_at: string;
}

export interface RequisitionItem {
  id: number;
  material_id: number;
  material_code: string;
  material_name: string;
  unit_of_measure: string;
  requested_quantity: number;
  estimated_unit_price: number;
  available_quantity?: number;
  minimum_stock_level?: number;
  notes?: string;
}

export interface Requisition {
  id: number;
  requisition_number: string;
  requested_by: number;
  requested_by_name: string;
  approved_by_name?: string | null;
  department: string;
  required_date: string;
  description: string;
  status: 'Draft' | 'Pending' | 'Approved' | 'Rejected' | 'Converted to Purchase Order';
  decision_notes?: string;
  decided_at?: string | null;
  is_auto_suggested: number;
  estimated_total: number;
  items: RequisitionItem[];
  created_at: string;
}

export interface PurchaseOrderItem {
  id: number;
  material_id: number;
  material_code: string;
  material_name: string;
  unit_of_measure: string;
  ordered_quantity: number;
  received_quantity: number;
  remaining_quantity: number;
  unit_price: number;
  line_total: number;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  requisition_id: number | null;
  requisition_number?: string | null;
  vendor_id: number;
  vendor_code: string;
  vendor_company: string;
  vendor_name: string;
  vendor_email?: string;
  vendor_phone?: string;
  vendor_address?: string;
  created_by_name: string;
  order_date: string;
  expected_delivery_date: string;
  tax_rate: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  notes: string;
  status: 'Created' | 'Pending' | 'Approved' | 'Partially Received' | 'Fully Received' | 'Cancelled';
  items: PurchaseOrderItem[];
}

export interface GoodsReceipt {
  id: number;
  gr_number: string;
  purchase_order_id: number;
  po_number: string;
  vendor_company: string;
  received_by_name: string;
  delivery_date: string;
  delivery_challan: string;
  notes: string;
  receipt_value: number;
  items: Array<{
    id: number;
    material_code: string;
    material_name: string;
    unit_of_measure: string;
    received_quantity: number;
    unit_price: number;
  }>;
}

export interface GoodsIssue {
  id: number;
  gi_number: string;
  issued_by_name: string;
  destination_department: string;
  purpose: string;
  issue_date: string;
  notes: string;
  issue_value: number;
  items: Array<{
    id: number;
    material_code: string;
    material_name: string;
    unit_of_measure: string;
    issued_quantity: number;
    unit_price: number;
  }>;
}

export interface StockMovement {
  id: number;
  material_id: number;
  material_code: string;
  material_name: string;
  unit_of_measure: string;
  movement_type: 'GR' | 'GI' | 'ADJ_IN' | 'ADJ_OUT' | 'OPENING';
  reference_number: string;
  quantity_change: number;
  balance_after: number;
  unit_price: number;
  performed_by_name?: string;
  remarks: string;
  movement_date: string;
}

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export type PageRoute =
  | 'dashboard'
  | 'materials'
  | 'vendors'
  | 'requisitions'
  | 'purchase-orders'
  | 'goods-receipts'
  | 'goods-issues'
  | 'inventory'
  | 'analytics'
  | 'reports'
  | 'users'
  | 'profile';
