import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Printer, Trash2, Eye } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Material, PurchaseOrder, Requisition, User, Vendor } from '../types.ts';
import {
  PageHeader,
  Modal,
  EmptyState,
  TableSkeleton,
  StatusText,
  formatCurrency,
  formatNumber,
  formatDate,
} from '../components/UI.tsx';

export function PurchaseOrdersPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canManage = user.role === 'Administrator' || user.role === 'Purchase Manager';

  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [approvedPRs, setApprovedPRs] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);

  const [vendorId, setVendorId] = useState('');
  const [reqId, setReqId] = useState('');
  const [expectedDate, setExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [taxRate, setTaxRate] = useState('18');
  const [notes, setNotes] = useState('');
  const [poStatus, setPoStatus] = useState<'Approved' | 'Pending' | 'Created'>('Approved');
  const [lines, setLines] = useState<Array<{ material_id: string; ordered_quantity: string; unit_price: string }>>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'All') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const [poRes, vRes, mRes, prRes] = await Promise.all([
        apiRequest<{ purchase_orders: PurchaseOrder[] }>(`/purchase-orders?${qs.toString()}`),
        apiRequest<{ vendors: Vendor[] }>('/vendors?status=Active'),
        apiRequest<{ materials: Material[] }>('/materials'),
        apiRequest<{ requisitions: Requisition[] }>('/requisitions?status=Approved'),
      ]);
      setOrders(poRes.purchase_orders);
      setVendors(vRes.vendors);
      setMaterials(mRes.materials);
      setApprovedPRs(prRes.requisitions);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load purchase orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, notify]);

  useEffect(() => {
    const t = setTimeout(loadData, 160);
    return () => clearTimeout(t);
  }, [loadData]);

  function openCreate() {
    setVendorId(vendors[0] ? String(vendors[0].id) : '');
    setReqId('');
    setTaxRate('18');
    setNotes('');
    setPoStatus('Approved');
    setLines([
      {
        material_id: materials[0] ? String(materials[0].id) : '',
        ordered_quantity: '100',
        unit_price: materials[0] ? String(materials[0].unit_price) : '0',
      },
    ]);
    setCreateOpen(true);
  }

  function applyRequisition(prIdStr: string) {
    setReqId(prIdStr);
    const pr = approvedPRs.find((p) => String(p.id) === prIdStr);
    if (!pr) return;
    setNotes(`Converted from ${pr.requisition_number}: ${pr.description || ''}`);
    setLines(
      pr.items.map((it) => ({
        material_id: String(it.material_id),
        ordered_quantity: String(it.requested_quantity),
        unit_price: String(it.estimated_unit_price),
      }))
    );
  }

  const subtotal = lines.reduce(
    (s, l) => s + (Number(l.ordered_quantity) || 0) * (Number(l.unit_price) || 0),
    0
  );
  const taxAmount = subtotal * ((Number(taxRate) || 0) / 100);
  const grandTotal = subtotal + taxAmount;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          vendor_id: Number(vendorId),
          requisition_id: reqId ? Number(reqId) : null,
          expected_delivery_date: expectedDate,
          tax_rate: Number(taxRate),
          notes,
          status: poStatus,
          items: lines.map((l) => ({
            material_id: Number(l.material_id),
            ordered_quantity: Number(l.ordered_quantity),
            unit_price: Number(l.unit_price),
          })),
        }),
      });
      notify('success', 'Purchase order created.');
      setCreateOpen(false);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to create purchase order.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(po: PurchaseOrder, nextStatus: string) {
    try {
      await apiRequest(`/purchase-orders/${po.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify('success', `${po.po_number} updated to ${nextStatus}.`);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to update PO status.');
    }
  }

  // If viewing printable PO document
  if (selectedPO) {
    return (
      <div>
        <div className="flex items-center justify-between gap-4 mb-5 no-print">
          <button
            type="button"
            onClick={() => setSelectedPO(null)}
            className="px-3.5 py-2 text-sm font-medium border border-[#D9DEE3] bg-white rounded hover:bg-[#F5F6F7]"
          >
            Back to Purchase Orders
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0]"
          >
            <Printer className="w-4 h-4" />
            Print Purchase Order
          </button>
        </div>

        <article className="bg-white border border-[#D9DEE3] rounded p-8 max-w-4xl mx-auto print-surface">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#1D2D3E]">
            <div>
              <h1 className="text-2xl font-semibold text-[#1D2D3E]">Purchase Order</h1>
              <p className="text-sm text-[#556B82] mt-1">MatFlow MM Manufacturing Prototype</p>
              <p className="text-xs text-[#556B82]">Independent SAP MM-inspired academic demonstration document</p>
            </div>
            <div className="text-sm sm:text-right font-mono tabular-nums">
              <div className="text-lg font-semibold text-[#0A6ED1]">{selectedPO.po_number}</div>
              <div className="text-xs text-[#556B82] mt-1">Order Date: {formatDate(selectedPO.order_date)}</div>
              <div className="text-xs text-[#556B82]">Expected: {formatDate(selectedPO.expected_delivery_date)}</div>
              {selectedPO.requisition_number && (
                <div className="text-xs text-[#556B82]">Ref PR: {selectedPO.requisition_number}</div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 text-sm border-b border-[#E7EBEF]">
            <div>
              <div className="text-xs font-semibold text-[#556B82] mb-1">Supplier</div>
              <div className="font-semibold text-[#1D2D3E]">{selectedPO.vendor_company}</div>
              <div className="text-[#354A5F]">Attn: {selectedPO.vendor_name}</div>
              {selectedPO.vendor_address && <div className="text-[#556B82] mt-0.5">{selectedPO.vendor_address}</div>}
              <div className="text-[#556B82] font-mono text-xs mt-1">
                {selectedPO.vendor_email} · {selectedPO.vendor_phone}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-xs font-semibold text-[#556B82] mb-1">Order Status</div>
              <StatusText status={selectedPO.status} />
              <div className="text-xs text-[#556B82] mt-2">Prepared by: {selectedPO.created_by_name}</div>
            </div>
          </div>

          <table className="w-full text-sm mt-6 border-collapse">
            <thead>
              <tr className="border-b border-[#1D2D3E] text-xs text-[#354A5F]">
                <th className="text-left font-semibold py-2.5">Code</th>
                <th className="text-left font-semibold py-2.5">Material Description</th>
                <th className="text-right font-semibold py-2.5">Ordered</th>
                <th className="text-right font-semibold py-2.5">Received</th>
                <th className="text-right font-semibold py-2.5">Unit Price</th>
                <th className="text-right font-semibold py-2.5">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7EBEF]">
              {selectedPO.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-3 font-mono text-xs">{it.material_code}</td>
                  <td className="py-3">{it.material_name}</td>
                  <td className="py-3 text-right font-mono tabular-nums">
                    {formatNumber(it.ordered_quantity)} {it.unit_of_measure}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums text-[#556B82]">
                    {formatNumber(it.received_quantity)}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums">{formatCurrency(it.unit_price)}</td>
                  <td className="py-3 text-right font-mono tabular-nums font-medium">
                    {formatCurrency(it.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 flex justify-end">
            <dl className="w-full max-w-xs space-y-2 text-sm border-t border-[#E7EBEF] pt-4">
              <div className="flex justify-between">
                <dt className="text-[#556B82]">Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(selectedPO.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#556B82]">Tax / GST ({selectedPO.tax_rate}%)</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(selectedPO.tax_amount)}</dd>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#1D2D3E] border-t border-[#1D2D3E] pt-2">
                <dt>Total Amount</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(selectedPO.total_amount)}</dd>
              </div>
            </dl>
          </div>

          {selectedPO.notes && (
            <div className="mt-8 pt-4 border-t border-[#E7EBEF] text-xs text-[#556B82]">
              <strong className="text-[#1D2D3E]">Notes &amp; Terms:</strong> {selectedPO.notes}
            </div>
          )}

          <div className="mt-12 grid grid-cols-2 gap-12 text-xs text-[#556B82]">
            <div className="border-t border-[#94A3B8] pt-2">Authorized Buyer Signature</div>
            <div className="border-t border-[#94A3B8] pt-2">Vendor Acknowledgment</div>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Purchase Orders"
        subtitle="Convert approved requisitions into vendor purchase orders with tax calculation and printable documents"
        actions={
          canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Create PO
            </button>
          )
        }
      />

      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#556B82] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by PO number or vendor..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded"
        >
          {['All', 'Created', 'Pending', 'Approved', 'Partially Received', 'Fully Received', 'Cancelled'].map((s) => (
            <option key={s} value={s}>
              {s === 'All' ? 'All Statuses' : s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={7} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No purchase orders found"
          description="Issue a purchase order directly or from an approved purchase requisition."
          actionLabel={canManage ? 'Create PO' : undefined}
          onAction={canManage ? openCreate : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">PO Number</th>
                  <th className="text-left font-medium px-4 py-3">Vendor</th>
                  <th className="text-left font-medium px-4 py-3">Order / Expected</th>
                  <th className="text-right font-medium px-4 py-3">Subtotal</th>
                  <th className="text-right font-medium px-4 py-3">Tax</th>
                  <th className="text-right font-medium px-4 py-3">Total</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {orders.map((po) => (
                  <tr key={po.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#1D2D3E]">{po.po_number}</div>
                      {po.requisition_number && (
                        <div className="text-[#556B82]">from {po.requisition_number}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1D2D3E]">{po.vendor_company}</div>
                      <div className="text-xs text-[#556B82]">{po.items.length} line item(s)</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      <div>{formatDate(po.order_date)}</div>
                      <div>Due {formatDate(po.expected_delivery_date)}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCurrency(po.subtotal)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-xs text-[#556B82] whitespace-nowrap">
                      {formatCurrency(po.tax_amount)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatCurrency(po.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={po.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedPO(po)}
                          title="View & print PO"
                          className="p-1.5 text-[#556B82] hover:text-[#0A6ED1] hover:bg-[#F0F4F8] rounded"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && ['Created', 'Pending'].includes(po.status) && (
                          <button
                            type="button"
                            onClick={() => updateStatus(po, 'Approved')}
                            className="px-2 py-1 text-xs font-medium text-[#107E3E] border border-[#107E3E]/40 rounded hover:bg-[#ECFDF5]"
                          >
                            Approve
                          </button>
                        )}
                        {canManage && ['Created', 'Pending', 'Approved'].includes(po.status) && (
                          <button
                            type="button"
                            onClick={() => updateStatus(po, 'Cancelled')}
                            className="px-2 py-1 text-xs font-medium text-[#BB0000] border border-[#BB0000]/40 rounded hover:bg-[#FEF2F2]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create PO Modal */}
      <Modal
        open={createOpen}
        title="Create Purchase Order"
        subtitle="Select an active vendor and optionally import line items from an approved requisition"
        onClose={() => setCreateOpen(false)}
        size="xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Approved Requisition (optional)</label>
              <select
                value={reqId}
                onChange={(e) => applyRequisition(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                <option value="">Direct Purchase Order</option>
                {approvedPRs.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.requisition_number} — {pr.department}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Vendor</label>
              <select
                required
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                <option value="">Select vendor...</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.company_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Expected Delivery</label>
              <input
                type="date"
                required
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#354A5F]">Order Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setLines([
                    ...lines,
                    {
                      material_id: materials[0] ? String(materials[0].id) : '',
                      ordered_quantity: '50',
                      unit_price: materials[0] ? String(materials[0].unit_price) : '0',
                    },
                  ])
                }
                className="text-xs font-medium text-[#0A6ED1] hover:underline"
              >
                + Add Item
              </button>
            </div>
            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    required
                    value={l.material_id}
                    onChange={(e) => {
                      const mat = materials.find((m) => String(m.id) === e.target.value);
                      const next = [...lines];
                      next[idx].material_id = e.target.value;
                      if (mat) next[idx].unit_price = String(mat.unit_price);
                      setLines(next);
                    }}
                    className="col-span-5 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
                  >
                    <option value="">Select material...</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.material_code} — {m.material_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="Qty"
                    value={l.ordered_quantity}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].ordered_quantity = e.target.value;
                      setLines(next);
                    }}
                    className="col-span-2 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    placeholder="Price"
                    value={l.unit_price}
                    onChange={(e) => {
                      const next = [...lines];
                      next[idx].unit_price = e.target.value;
                      setLines(next);
                    }}
                    className="col-span-2 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
                  />
                  <div className="col-span-2 text-right text-xs font-mono tabular-nums text-[#354A5F]">
                    {formatCurrency((Number(l.ordered_quantity) || 0) * (Number(l.unit_price) || 0))}
                  </div>
                  <button
                    type="button"
                    disabled={lines.length <= 1}
                    onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                    className="col-span-1 p-1.5 text-[#556B82] hover:text-[#BB0000] disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#E7EBEF]">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#354A5F] mb-1">Initial Status</label>
                <select
                  value={poStatus}
                  onChange={(e) => setPoStatus(e.target.value as 'Approved' | 'Pending' | 'Created')}
                  className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
                >
                  <option value="Approved">Approved (ready for Goods Receipt)</option>
                  <option value="Pending">Pending Approval</option>
                  <option value="Created">Created (Draft)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#354A5F] mb-1">Notes / Delivery Terms</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
                />
              </div>
            </div>
            <dl className="space-y-1.5 text-sm bg-[#FAFAFB] p-4 rounded border border-[#E7EBEF]">
              <div className="flex justify-between">
                <dt className="text-[#556B82]">Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#556B82]">Tax ({taxRate || 0}%)</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(taxAmount)}</dd>
              </div>
              <div className="flex justify-between font-semibold text-base text-[#1D2D3E] border-t border-[#D9DEE3] pt-2 mt-2">
                <dt>Total Payable</dt>
                <dd className="font-mono tabular-nums">{formatCurrency(grandTotal)}</dd>
              </div>
            </dl>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E7EBEF]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60"
            >
              {saving ? 'Issuing PO...' : 'Issue Purchase Order'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
