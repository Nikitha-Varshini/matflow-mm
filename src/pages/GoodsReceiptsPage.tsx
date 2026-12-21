import React, { useEffect, useState, useCallback } from 'react';
import { Plus } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { GoodsReceipt, PurchaseOrder, User } from '../types.ts';
import {
  PageHeader,
  Modal,
  EmptyState,
  TableSkeleton,
  formatCurrency,
  formatNumber,
  formatDate,
} from '../components/UI.tsx';

export function GoodsReceiptsPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canPost = user.role === 'Administrator' || user.role === 'Store Manager';

  const [receipts, setReceipts] = useState<GoodsReceipt[]>([]);
  const [openPOs, setOpenPOs] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [challan, setChallan] = useState('');
  const [notes, setNotes] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<number, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [grRes, poRes] = await Promise.all([
        apiRequest<{ goods_receipts: GoodsReceipt[] }>('/goods-receipts'),
        apiRequest<{ purchase_orders: PurchaseOrder[] }>('/purchase-orders'),
      ]);
      setReceipts(grRes.goods_receipts);
      setOpenPOs(
        poRes.purchase_orders.filter((po) =>
          ['Approved', 'Partially Received'].includes(po.status)
        )
      );
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load goods receipts.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openModal() {
    const firstPo = openPOs[0];
    setSelectedPoId(firstPo ? String(firstPo.id) : '');
    setDeliveryDate(new Date().toISOString().slice(0, 10));
    setChallan('');
    setNotes('');
    const map: Record<number, string> = {};
    if (firstPo) {
      for (const it of firstPo.items) {
        map[it.id] = it.remaining_quantity > 0 ? String(it.remaining_quantity) : '0';
      }
    }
    setQtyMap(map);
    setModalOpen(true);
  }

  function handleSelectPO(poIdStr: string) {
    setSelectedPoId(poIdStr);
    const po = openPOs.find((p) => String(p.id) === poIdStr);
    const map: Record<number, string> = {};
    if (po) {
      for (const it of po.items) {
        map[it.id] = it.remaining_quantity > 0 ? String(it.remaining_quantity) : '0';
      }
    }
    setQtyMap(map);
  }

  const activePO = openPOs.find((p) => String(p.id) === selectedPoId);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!activePO) return;
    const items = activePO.items
      .map((it) => ({
        purchase_order_item_id: it.id,
        received_quantity: Number(qtyMap[it.id] || 0),
      }))
      .filter((i) => i.received_quantity > 0);

    if (items.length === 0) {
      notify('error', 'Enter a positive received quantity for at least one item.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ goods_receipt: { gr_number: string; po_status: string } }>(
        '/goods-receipts',
        {
          method: 'POST',
          body: JSON.stringify({
            purchase_order_id: activePO.id,
            delivery_date: deliveryDate,
            delivery_challan: challan,
            notes,
            items,
          }),
        }
      );
      notify(
        'success',
        `Posted ${res.goods_receipt.gr_number}. PO status updated to ${res.goods_receipt.po_status}.`
      );
      setModalOpen(false);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to post goods receipt.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Goods Receipts"
        subtitle="Record partial or full inbound deliveries against approved purchase orders using atomic stock transactions"
        actions={
          canPost && (
            <button
              type="button"
              disabled={openPOs.length === 0}
              onClick={openModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Post Goods Receipt
            </button>
          )
        }
      />

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : receipts.length === 0 ? (
        <EmptyState
          title="No goods receipts recorded"
          description="Post an inbound receipt against an approved purchase order to increment stock."
          actionLabel={canPost && openPOs.length > 0 ? 'Post Goods Receipt' : undefined}
          onAction={canPost && openPOs.length > 0 ? openModal : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">GR Number</th>
                  <th className="text-left font-medium px-4 py-3">PO &amp; Vendor</th>
                  <th className="text-left font-medium px-4 py-3">Received Materials</th>
                  <th className="text-left font-medium px-4 py-3">Delivery Challan</th>
                  <th className="text-right font-medium px-4 py-3">Receipt Value</th>
                  <th className="text-left font-medium px-4 py-3">Delivery Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {receipts.map((gr) => (
                  <tr key={gr.id} className="hover:bg-[#FAFAFB] align-top">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#1D2D3E]">{gr.gr_number}</div>
                      <div className="text-[#556B82]">{gr.received_by_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-[#0A6ED1]">{gr.po_number}</div>
                      <div className="text-xs text-[#354A5F]">{gr.vendor_company}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#354A5F] space-y-0.5">
                      {gr.items.map((it) => (
                        <div key={it.id} className="whitespace-nowrap">
                          {it.material_name}:{' '}
                          <span className="font-mono tabular-nums text-[#107E3E] font-medium">
                            +{formatNumber(it.received_quantity)} {it.unit_of_measure}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-[#556B82]">
                      {gr.delivery_challan || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatCurrency(gr.receipt_value)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      {formatDate(gr.delivery_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Post Goods Receipt"
        subtitle="Over-receipt above the remaining purchase order quantity is blocked automatically."
        onClose={() => setModalOpen(false)}
        size="lg"
      >
        <form onSubmit={handlePost} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Purchase Order</label>
              <select
                required
                value={selectedPoId}
                onChange={(e) => handleSelectPO(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                {openPOs.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.vendor_company}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Delivery Date</label>
              <input
                type="date"
                required
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Delivery Challan / Invoice</label>
              <input
                type="text"
                placeholder="DC-..."
                value={challan}
                onChange={(e) => setChallan(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
          </div>

          {activePO && (
            <div className="border border-[#E7EBEF] rounded overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-[#556B82]">
                  <tr>
                    <th className="text-left font-medium px-3 py-2">Material</th>
                    <th className="text-right font-medium px-3 py-2">Ordered</th>
                    <th className="text-right font-medium px-3 py-2">Received</th>
                    <th className="text-right font-medium px-3 py-2">Remaining</th>
                    <th className="text-right font-medium px-3 py-2 w-32">Receive Now</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EBEF]">
                  {activePO.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[#1D2D3E]">{it.material_name}</div>
                        <div className="font-mono text-[#556B82]">{it.material_code}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {formatNumber(it.ordered_quantity)} {it.unit_of_measure}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#556B82]">
                        {formatNumber(it.received_quantity)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatNumber(it.remaining_quantity)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          max={it.remaining_quantity}
                          step="0.01"
                          disabled={it.remaining_quantity <= 0}
                          value={qtyMap[it.id] ?? '0'}
                          onChange={(e) => setQtyMap({ ...qtyMap, [it.id]: e.target.value })}
                          className="w-24 px-2 py-1 text-right font-mono tabular-nums border border-[#D9DEE3] rounded disabled:bg-[#F5F6F7]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Inspection / Receipt Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Quality inspection notes..."
              className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E7EBEF]">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60"
            >
              {saving ? 'Posting...' : 'Post Receipt & Update Stock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
