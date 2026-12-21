import React, { useEffect, useState, useCallback } from 'react';
import { SlidersHorizontal, Search } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Material, StockMovement, User } from '../types.ts';
import {
  PageHeader,
  Modal,
  TableSkeleton,
  StatusText,
  formatCurrency,
  formatNumber,
  formatDate,
} from '../components/UI.tsx';

export function InventoryPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canAdjust = user.role === 'Administrator';

  const [tab, setTab] = useState<'balances' | 'movements'>('balances');
  const [summary, setSummary] = useState<{
    total_materials: number;
    total_inventory_value: number;
    out_of_stock_count: number;
    low_stock_count: number;
  } | null>(null);
  const [items, setItems] = useState<Material[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [moveFilter, setMoveFilter] = useState('All');

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjMaterialId, setAdjMaterialId] = useState('');
  const [adjType, setAdjType] = useState<'ADJ_IN' | 'ADJ_OUT'>('ADJ_IN');
  const [adjQty, setAdjQty] = useState('');
  const [adjRemarks, setAdjRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = moveFilter !== 'All' ? `?type=${encodeURIComponent(moveFilter)}` : '';
      const [sumRes, mvRes] = await Promise.all([
        apiRequest<{
          summary: {
            total_materials: number;
            total_inventory_value: number;
            out_of_stock_count: number;
            low_stock_count: number;
          };
          items: Material[];
        }>('/inventory/summary'),
        apiRequest<{ movements: StockMovement[] }>(`/inventory/movements${qs}`),
      ]);
      setSummary(sumRes.summary);
      setItems(sumRes.items);
      setMovements(mvRes.movements);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load inventory data.');
    } finally {
      setLoading(false);
    }
  }, [moveFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleAdjust(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          material_id: Number(adjMaterialId),
          adjustment_type: adjType,
          quantity: Number(adjQty),
          remarks: adjRemarks,
        }),
      });
      notify('success', 'Authorized stock adjustment recorded in ledger.');
      setAdjustOpen(false);
      setAdjQty('');
      setAdjRemarks('');
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Stock adjustment failed.');
    } finally {
      setSaving(false);
    }
  }

  const filteredItems = items.filter((it) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      it.material_code.toLowerCase().includes(q) ||
      it.material_name.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q) ||
      it.storage_location.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <PageHeader
        title="Inventory & Stock Ledger"
        subtitle="Track current, reserved, and unrestricted stock balances alongside complete movement history"
        actions={
          canAdjust && (
            <button
              type="button"
              onClick={() => {
                setAdjMaterialId(items[0] ? String(items[0].id) : '');
                setAdjType('ADJ_IN');
                setAdjQty('');
                setAdjRemarks('');
                setAdjustOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Stock Adjustment
            </button>
          )
        }
      />

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="p-4 bg-white border border-[#E7EBEF] rounded">
            <div className="text-xs text-[#556B82]">Total Valuation</div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums">
              {formatCurrency(summary.total_inventory_value)}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E7EBEF] rounded">
            <div className="text-xs text-[#556B82]">Tracked SKUs</div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums">
              {summary.total_materials}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E7EBEF] rounded">
            <div className="text-xs text-[#556B82]">Low-Stock Alerts</div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#B45309]">
              {summary.low_stock_count}
            </div>
          </div>
          <div className="p-4 bg-white border border-[#E7EBEF] rounded">
            <div className="text-xs text-[#556B82]">Out of Stock</div>
            <div className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-[#BB0000]">
              {summary.out_of_stock_count}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-[#E7EBEF] rounded w-fit">
          <button
            type="button"
            onClick={() => setTab('balances')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'balances' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82]'
            }`}
          >
            Current Balances
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors ${
              tab === 'movements' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82]'
            }`}
          >
            Movement History
          </button>
        </div>

        {tab === 'balances' ? (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#556B82] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter materials or bins..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded"
            />
          </div>
        ) : (
          <select
            value={moveFilter}
            onChange={(e) => setMoveFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded w-fit"
          >
            <option value="All">All Movement Types</option>
            <option value="GR">GR — Goods Receipt</option>
            <option value="GI">GI — Goods Issue</option>
            <option value="ADJ_IN">ADJ_IN — Adjustment (+)</option>
            <option value="ADJ_OUT">ADJ_OUT — Adjustment (-)</option>
            <option value="OPENING">OPENING — Opening Balance</option>
          </select>
        )}
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : tab === 'balances' ? (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Material</th>
                  <th className="text-left font-medium px-4 py-3">Location</th>
                  <th className="text-right font-medium px-4 py-3">On Hand</th>
                  <th className="text-right font-medium px-4 py-3">Reserved</th>
                  <th className="text-right font-medium px-4 py-3">Unrestricted</th>
                  <th className="text-right font-medium px-4 py-3">Reorder</th>
                  <th className="text-right font-medium px-4 py-3">Stock Value</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {filteredItems.map((it) => (
                  <tr key={it.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1D2D3E]">{it.material_name}</div>
                      <div className="text-xs font-mono text-[#556B82]">
                        {it.material_code} · {it.category}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      {it.storage_location}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatNumber(it.available_quantity)} {it.unit_of_measure}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#556B82]">
                      {formatNumber(it.reserved_quantity)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1D2D3E] font-medium">
                      {formatNumber(it.unrestricted_quantity ?? Math.max(it.available_quantity - it.reserved_quantity, 0))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#556B82]">
                      {formatNumber(it.minimum_stock_level)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatCurrency(it.stock_value)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={it.stock_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Date</th>
                  <th className="text-left font-medium px-4 py-3">Type</th>
                  <th className="text-left font-medium px-4 py-3">Reference</th>
                  <th className="text-left font-medium px-4 py-3">Material</th>
                  <th className="text-right font-medium px-4 py-3">Change</th>
                  <th className="text-right font-medium px-4 py-3">Balance After</th>
                  <th className="text-left font-medium px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {movements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-2.5 text-xs text-[#556B82] whitespace-nowrap">
                      {formatDate(mv.movement_date)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#354A5F]">{mv.movement_type}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-[#1D2D3E] whitespace-nowrap">
                      {mv.reference_number}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="text-[#1D2D3E] font-medium">{mv.material_name}</div>
                      <div className="text-[11px] font-mono text-[#556B82]">{mv.material_code}</div>
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                        mv.quantity_change >= 0 ? 'text-[#107E3E]' : 'text-[#BB0000]'
                      }`}
                    >
                      {mv.quantity_change >= 0 ? '+' : ''}
                      {formatNumber(mv.quantity_change)} {mv.unit_of_measure}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatNumber(mv.balance_after)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#556B82] max-w-[260px] truncate">
                      {mv.remarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={adjustOpen}
        title="Authorized Stock Adjustment"
        subtitle="Administrator-only physical inventory reconciliation logged to audit trail."
        onClose={() => setAdjustOpen(false)}
        size="md"
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Material</label>
            <select
              required
              value={adjMaterialId}
              onChange={(e) => setAdjMaterialId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
            >
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.material_code} — {it.material_name} (Current: {formatNumber(it.available_quantity)} {it.unit_of_measure})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Adjustment Direction</label>
              <select
                value={adjType}
                onChange={(e) => setAdjType(e.target.value as 'ADJ_IN' | 'ADJ_OUT')}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                <option value="ADJ_IN">Stock Gain (+)</option>
                <option value="ADJ_OUT">Stock Write-Off / Shrinkage (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Quantity</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={adjQty}
                onChange={(e) => setAdjQty(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Reason / Audit Remarks</label>
            <textarea
              rows={2}
              required
              minLength={3}
              value={adjRemarks}
              onChange={(e) => setAdjRemarks(e.target.value)}
              placeholder="Cycle count reconciliation ref..."
              className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7EBEF]">
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60"
            >
              {saving ? 'Applying...' : 'Apply Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
