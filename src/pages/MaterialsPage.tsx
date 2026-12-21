import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Pencil, Trash2, Eye } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Material, StockMovement, User } from '../types.ts';
import {
  PageHeader,
  Modal,
  ConfirmDialog,
  EmptyState,
  TableSkeleton,
  Pagination,
  StatusText,
  formatCurrency,
  formatNumber,
  formatDate,
} from '../components/UI.tsx';

const CATEGORIES = [
  'Steel',
  'Aluminium',
  'Copper',
  'Plastic',
  'Rubber',
  'Electrical Components',
  'Packaging Materials',
  'Fasteners',
  'Lubricants',
];

const UOMS = ['KG', 'PCS', 'MTR', 'LTR', 'ROLL', 'BOX', 'SET'];

export function MaterialsPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canEdit = user.role === 'Administrator' || user.role === 'Store Manager';
  const canDelete = user.role === 'Administrator';

  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<{ material: Material; movements: StockMovement[] } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);

  const [form, setForm] = useState({
    material_name: '',
    category: 'Steel',
    description: '',
    unit_of_measure: 'KG',
    available_quantity: '0',
    reserved_quantity: '0',
    minimum_stock_level: '100',
    unit_price: '0',
    storage_location: 'WH-A / Rack 01',
  });
  const [saving, setSaving] = useState(false);

  const loadMaterials = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter !== 'All') qs.set('category', categoryFilter);
      if (statusFilter !== 'All') qs.set('status', statusFilter);
      const res = await apiRequest<{ materials: Material[]; categories: string[] }>(
        `/materials?${qs.toString()}`
      );
      setMaterials(res.materials);
      setCategories(res.categories);
      setPage(1);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load materials.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter, notify]);

  useEffect(() => {
    const t = setTimeout(loadMaterials, 180);
    return () => clearTimeout(t);
  }, [loadMaterials]);

  function openCreate() {
    setEditing(null);
    setForm({
      material_name: '',
      category: 'Steel',
      description: '',
      unit_of_measure: 'KG',
      available_quantity: '0',
      reserved_quantity: '0',
      minimum_stock_level: '100',
      unit_price: '0',
      storage_location: 'WH-A / Rack 01',
    });
    setFormOpen(true);
  }

  function openEdit(m: Material) {
    setEditing(m);
    setForm({
      material_name: m.material_name,
      category: m.category,
      description: m.description || '',
      unit_of_measure: m.unit_of_measure,
      available_quantity: String(m.available_quantity),
      reserved_quantity: String(m.reserved_quantity),
      minimum_stock_level: String(m.minimum_stock_level),
      unit_price: String(m.unit_price),
      storage_location: m.storage_location,
    });
    setFormOpen(true);
  }

  async function openDetails(m: Material) {
    try {
      const res = await apiRequest<{ material: Material; movements: StockMovement[] }>(
        `/materials/${m.id}`
      );
      setDetailData(res);
      setDetailOpen(true);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to fetch material details.');
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        available_quantity: Number(form.available_quantity),
        reserved_quantity: Number(form.reserved_quantity),
        minimum_stock_level: Number(form.minimum_stock_level),
        unit_price: Number(form.unit_price),
      };
      if (editing) {
        await apiRequest(`/materials/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', `Updated ${form.material_name}.`);
      } else {
        await apiRequest('/materials', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', `Created material ${form.material_name}.`);
      }
      setFormOpen(false);
      loadMaterials();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to save material.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/materials/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', `Deleted ${deleteTarget.material_code}.`);
      setDeleteTarget(null);
      loadMaterials();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to delete material.');
      setDeleteTarget(null);
    }
  }

  const paged = materials.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <PageHeader
        title="Material Master"
        subtitle="Manage raw materials, unit pricing, reorder points, and warehouse storage bins"
        actions={
          canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Material
            </button>
          )
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#556B82] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, or location..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded"
        >
          <option value="All">All Categories</option>
          {Array.from(new Set([...CATEGORIES, ...categories])).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1 p-1 bg-[#E7EBEF] rounded shrink-0">
          {['All', 'In Stock', 'Low Stock', 'Out of Stock'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-[#1D2D3E] shadow-xs'
                  : 'text-[#556B82] hover:text-[#1D2D3E]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : materials.length === 0 ? (
        <EmptyState
          title="No materials found"
          description="Try adjusting your search or add a new material to the master catalog."
          actionLabel={canEdit ? 'Add Material' : undefined}
          onAction={canEdit ? openCreate : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Code</th>
                  <th className="text-left font-medium px-4 py-3">Material</th>
                  <th className="text-left font-medium px-4 py-3">Location</th>
                  <th className="text-right font-medium px-4 py-3">Available</th>
                  <th className="text-right font-medium px-4 py-3">Reorder</th>
                  <th className="text-right font-medium px-4 py-3">Unit Price</th>
                  <th className="text-right font-medium px-4 py-3">Stock Value</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {paged.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-mono text-xs text-[#354A5F] whitespace-nowrap">
                      {m.material_code}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1D2D3E]">{m.material_name}</div>
                      <div className="text-xs text-[#556B82]">{m.category}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      {m.storage_location}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatNumber(m.available_quantity)} {m.unit_of_measure}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#556B82] whitespace-nowrap">
                      {formatNumber(m.minimum_stock_level)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCurrency(m.unit_price)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatCurrency(m.stock_value)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={m.stock_status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetails(m)}
                          title="View details"
                          className="p-1.5 text-[#556B82] hover:text-[#0A6ED1] hover:bg-[#F0F4F8] rounded"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            title="Edit material"
                            className="p-1.5 text-[#556B82] hover:text-[#0A6ED1] hover:bg-[#F0F4F8] rounded"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            title="Delete material"
                            className="p-1.5 text-[#556B82] hover:text-[#BB0000] hover:bg-[#FEF2F2] rounded"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={materials.length} onChange={setPage} />
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        title={editing ? `Edit ${editing.material_code}` : 'Add New Material'}
        subtitle={
          editing
            ? 'Stock quantities are changed via Goods Receipt, Goods Issue, or authorized Stock Adjustment.'
            : 'Unique material code is generated automatically on save.'
        }
        onClose={() => setFormOpen(false)}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Material Name</label>
              <input
                type="text"
                required
                value={form.material_name}
                onChange={(e) => setForm({ ...form, material_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Unit of Measure</label>
              <select
                value={form.unit_of_measure}
                onChange={(e) => setForm({ ...form, unit_of_measure: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                {UOMS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">
                {editing ? 'Available Quantity (read-only)' : 'Opening Quantity'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={Boolean(editing)}
                required
                value={form.available_quantity}
                onChange={(e) => setForm({ ...form, available_quantity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums disabled:bg-[#F5F6F7] disabled:text-[#556B82]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Reserved Quantity</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.reserved_quantity}
                onChange={(e) => setForm({ ...form, reserved_quantity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Minimum Reorder Level</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.minimum_stock_level}
                onChange={(e) => setForm({ ...form, minimum_stock_level: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Standard Unit Price (INR)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={form.unit_price}
                onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Storage Location / Bin</label>
              <input
                type="text"
                required
                value={form.storage_location}
                onChange={(e) => setForm({ ...form, storage_location: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Material'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Details Modal */}
      <Modal
        open={detailOpen}
        title={detailData ? `${detailData.material.material_code} — ${detailData.material.material_name}` : 'Material Details'}
        onClose={() => setDetailOpen(false)}
        size="lg"
      >
        {detailData && (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm border-b border-[#E7EBEF] pb-4">
              <div>
                <dt className="text-xs text-[#556B82]">Category</dt>
                <dd className="font-medium text-[#1D2D3E] mt-0.5">{detailData.material.category}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#556B82]">Storage Location</dt>
                <dd className="font-medium text-[#1D2D3E] mt-0.5">{detailData.material.storage_location}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#556B82]">Status</dt>
                <dd className="mt-0.5">
                  <StatusText status={detailData.material.stock_status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#556B82]">Available Stock</dt>
                <dd className="font-mono tabular-nums font-medium mt-0.5">
                  {formatNumber(detailData.material.available_quantity)} {detailData.material.unit_of_measure}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#556B82]">Unit Price</dt>
                <dd className="font-mono tabular-nums font-medium mt-0.5">
                  {formatCurrency(detailData.material.unit_price)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#556B82]">Valuation</dt>
                <dd className="font-mono tabular-nums font-semibold mt-0.5">
                  {formatCurrency(detailData.material.stock_value)}
                </dd>
              </div>
            </dl>
            {detailData.material.description && (
              <p className="text-sm text-[#354A5F]">{detailData.material.description}</p>
            )}
            <div>
              <h3 className="text-xs font-semibold text-[#556B82] mb-2">Recent Movement History</h3>
              <div className="border border-[#E7EBEF] rounded overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-[#556B82]">
                    <tr>
                      <th className="text-left font-medium px-3 py-2">Date</th>
                      <th className="text-left font-medium px-3 py-2">Type</th>
                      <th className="text-left font-medium px-3 py-2">Reference</th>
                      <th className="text-right font-medium px-3 py-2">Change</th>
                      <th className="text-right font-medium px-3 py-2">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7EBEF]">
                    {detailData.movements.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-4 text-center text-[#556B82]">
                          No stock movements logged yet.
                        </td>
                      </tr>
                    ) : (
                      detailData.movements.map((mv) => (
                        <tr key={mv.id}>
                          <td className="px-3 py-2 whitespace-nowrap">{formatDate(mv.movement_date)}</td>
                          <td className="px-3 py-2 font-mono">{mv.movement_type}</td>
                          <td className="px-3 py-2 font-mono">{mv.reference_number}</td>
                          <td
                            className={`px-3 py-2 text-right font-mono tabular-nums ${
                              mv.quantity_change >= 0 ? 'text-[#107E3E]' : 'text-[#BB0000]'
                            }`}
                          >
                            {mv.quantity_change >= 0 ? '+' : ''}
                            {formatNumber(mv.quantity_change)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {formatNumber(mv.balance_after)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Material"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.material_code} (${deleteTarget.material_name})? Deletion is blocked if any procurement or stock transaction references it.`
            : ''
        }
        confirmLabel="Delete Material"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
