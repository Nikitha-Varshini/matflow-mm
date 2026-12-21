import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil, Eye, Power } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { PurchaseOrder, User, Vendor } from '../types.ts';
import {
  PageHeader,
  Modal,
  EmptyState,
  TableSkeleton,
  Pagination,
  StatusText,
  formatCurrency,
  formatDate,
} from '../components/UI.tsx';

export function VendorsPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canEdit = user.role === 'Administrator' || user.role === 'Purchase Manager';

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<{ vendor: Vendor; orders: PurchaseOrder[] } | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    vendor_name: '',
    company_name: '',
    email: '',
    phone: '',
    address: '',
    supplied_categories: '',
    status: 'Active' as 'Active' | 'Inactive',
  });

  const loadVendors = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'All') qs.set('status', statusFilter);
      const res = await apiRequest<{ vendors: Vendor[] }>(`/vendors?${qs.toString()}`);
      setVendors(res.vendors);
      setPage(1);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load vendors.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, notify]);

  useEffect(() => {
    const t = setTimeout(loadVendors, 180);
    return () => clearTimeout(t);
  }, [loadVendors]);

  function openCreate() {
    setEditing(null);
    setForm({
      vendor_name: '',
      company_name: '',
      email: '',
      phone: '',
      address: '',
      supplied_categories: '',
      status: 'Active',
    });
    setFormOpen(true);
  }

  function openEdit(v: Vendor) {
    setEditing(v);
    setForm({
      vendor_name: v.vendor_name,
      company_name: v.company_name,
      email: v.email,
      phone: v.phone,
      address: v.address,
      supplied_categories: v.supplied_categories,
      status: v.status,
    });
    setFormOpen(true);
  }

  async function openHistory(v: Vendor) {
    try {
      const res = await apiRequest<{ vendor: Vendor; orders: PurchaseOrder[] }>(`/vendors/${v.id}`);
      setHistory(res);
      setHistoryOpen(true);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load purchase history.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/vendors/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('success', `Updated ${form.company_name}.`);
      } else {
        await apiRequest('/vendors', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('success', `Registered vendor ${form.company_name}.`);
      }
      setFormOpen(false);
      loadVendors();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to save vendor.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(v: Vendor) {
    const nextStatus = v.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiRequest(`/vendors/${v.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      notify('success', `${v.company_name} marked as ${nextStatus}.`);
      loadVendors();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to change vendor status.');
    }
  }

  const paged = vendors.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <PageHeader
        title="Vendor Management"
        subtitle="Maintain approved manufacturing suppliers, categories, and purchase history"
        actions={
          canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Register Vendor
            </button>
          )
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#556B82] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by vendor code, company, contact, or category..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#E7EBEF] rounded shrink-0">
          {['All', 'Active', 'Inactive'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                statusFilter === st ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82] hover:text-[#1D2D3E]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={7} />
      ) : vendors.length === 0 ? (
        <EmptyState
          title="No vendors found"
          description="Register suppliers to start issuing purchase orders."
          actionLabel={canEdit ? 'Register Vendor' : undefined}
          onAction={canEdit ? openCreate : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Code</th>
                  <th className="text-left font-medium px-4 py-3">Company</th>
                  <th className="text-left font-medium px-4 py-3">Contact</th>
                  <th className="text-left font-medium px-4 py-3">Categories</th>
                  <th className="text-right font-medium px-4 py-3">Orders</th>
                  <th className="text-right font-medium px-4 py-3">Total Spend</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {paged.map((v) => (
                  <tr key={v.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-mono text-xs text-[#354A5F] whitespace-nowrap">
                      {v.vendor_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1D2D3E]">{v.company_name}</div>
                      <div className="text-xs text-[#556B82]">{v.vendor_name}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82]">
                      <div>{v.email}</div>
                      <div className="font-mono">{v.phone}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#354A5F]">{v.supplied_categories}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{v.total_orders ?? 0}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">
                      {formatCurrency(v.total_spend ?? 0)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={v.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openHistory(v)}
                          title="Purchase history"
                          className="p-1.5 text-[#556B82] hover:text-[#0A6ED1] hover:bg-[#F0F4F8] rounded"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(v)}
                              title="Edit vendor"
                              className="p-1.5 text-[#556B82] hover:text-[#0A6ED1] hover:bg-[#F0F4F8] rounded"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleStatus(v)}
                              title={v.status === 'Active' ? 'Deactivate vendor' : 'Activate vendor'}
                              className={`p-1.5 rounded ${
                                v.status === 'Active'
                                  ? 'text-[#556B82] hover:text-[#BB0000] hover:bg-[#FEF2F2]'
                                  : 'text-[#556B82] hover:text-[#107E3E] hover:bg-[#ECFDF5]'
                              }`}
                            >
                              <Power className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={vendors.length} onChange={setPage} />
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? `Edit ${editing.vendor_code}` : 'Register New Vendor'}
        onClose={() => setFormOpen(false)}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Company Name</label>
              <input
                type="text"
                required
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Primary Contact Person</label>
              <input
                type="text"
                required
                value={form.vendor_name}
                onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Phone</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Supplied Material Categories</label>
              <input
                type="text"
                required
                placeholder="e.g. Steel, Aluminium, Fasteners"
                value={form.supplied_categories}
                onChange={(e) => setForm({ ...form, supplied_categories: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Address</label>
              <textarea
                rows={2}
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E7EBEF]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Vendor'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={historyOpen}
        title={history ? `${history.vendor.company_name} — Purchase History` : 'Purchase History'}
        onClose={() => setHistoryOpen(false)}
        size="lg"
      >
        {history && (
          <div className="space-y-4">
            <div className="text-xs text-[#556B82]">
              {history.vendor.vendor_code} · {history.vendor.email} · {history.vendor.phone}
            </div>
            <div className="border border-[#E7EBEF] rounded overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                  <tr>
                    <th className="text-left font-medium px-3 py-2">PO Number</th>
                    <th className="text-left font-medium px-3 py-2">Order Date</th>
                    <th className="text-left font-medium px-3 py-2">Expected</th>
                    <th className="text-right font-medium px-3 py-2">Total</th>
                    <th className="text-left font-medium px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EBEF]">
                  {history.orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-xs text-[#556B82]">
                        No purchase orders issued to this vendor yet.
                      </td>
                    </tr>
                  ) : (
                    history.orders.map((po) => (
                      <tr key={po.id}>
                        <td className="px-3 py-2.5 font-mono text-xs">{po.po_number}</td>
                        <td className="px-3 py-2.5 text-xs">{formatDate(po.order_date)}</td>
                        <td className="px-3 py-2.5 text-xs">{formatDate(po.expected_delivery_date)}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatCurrency(po.total_amount)}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusText status={po.status} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
