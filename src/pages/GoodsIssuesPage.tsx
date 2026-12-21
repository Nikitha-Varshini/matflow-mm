import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { GoodsIssue, Material, User } from '../types.ts';
import {
  PageHeader,
  Modal,
  EmptyState,
  TableSkeleton,
  formatCurrency,
  formatNumber,
  formatDate,
} from '../components/UI.tsx';

const DEPARTMENTS = [
  'Production Line A',
  'Assembly Line B',
  'Switchgear Shop',
  'Molding Division',
  'Dispatch & Packing',
  'Maintenance',
  'Quality Assurance',
];

export function GoodsIssuesPage({
  user,
  notify,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const canIssue = user.role === 'Administrator' || user.role === 'Store Manager';

  const [issues, setIssues] = useState<GoodsIssue[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [purpose, setPurpose] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{ material_id: string; issued_quantity: string }>>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [giRes, mRes] = await Promise.all([
        apiRequest<{ goods_issues: GoodsIssue[] }>('/goods-issues'),
        apiRequest<{ materials: Material[] }>('/materials'),
      ]);
      setIssues(giRes.goods_issues);
      setMaterials(mRes.materials);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load goods issues.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openModal() {
    const firstAvail = materials.find((m) => m.available_quantity > 0);
    setDepartment(DEPARTMENTS[0]);
    setPurpose('');
    setIssueDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setItems([{ material_id: firstAvail ? String(firstAvail.id) : '', issued_quantity: '1' }]);
    setModalOpen(true);
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ goods_issue: { gi_number: string } }>('/goods-issues', {
        method: 'POST',
        body: JSON.stringify({
          destination_department: department,
          purpose,
          issue_date: issueDate,
          notes,
          items: items.map((it) => ({
            material_id: Number(it.material_id),
            issued_quantity: Number(it.issued_quantity),
          })),
        }),
      });
      notify('success', `Posted ${res.goods_issue.gi_number}. Inventory deducted.`);
      setModalOpen(false);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Goods issue rejected.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Goods Issues"
        subtitle="Dispatch materials to production departments with strict negative-stock prevention"
        actions={
          canIssue && (
            <button
              type="button"
              onClick={openModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Post Goods Issue
            </button>
          )
        }
      />

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : issues.length === 0 ? (
        <EmptyState
          title="No goods issues recorded"
          description="Record material consumption by issuing stock to a destination department."
          actionLabel={canIssue ? 'Post Goods Issue' : undefined}
          onAction={canIssue ? openModal : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">GI Number</th>
                  <th className="text-left font-medium px-4 py-3">Destination &amp; Purpose</th>
                  <th className="text-left font-medium px-4 py-3">Issued Materials</th>
                  <th className="text-right font-medium px-4 py-3">Issue Value</th>
                  <th className="text-left font-medium px-4 py-3">Issue Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {issues.map((gi) => (
                  <tr key={gi.id} className="hover:bg-[#FAFAFB] align-top">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#1D2D3E]">{gi.gi_number}</div>
                      <div className="text-[#556B82]">{gi.issued_by_name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1D2D3E]">{gi.destination_department}</div>
                      <div className="text-xs text-[#556B82]">{gi.purpose}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#354A5F] space-y-0.5">
                      {gi.items.map((it) => (
                        <div key={it.id} className="whitespace-nowrap">
                          {it.material_name}:{' '}
                          <span className="font-mono tabular-nums text-[#BB0000] font-medium">
                            -{formatNumber(it.issued_quantity)} {it.unit_of_measure}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-medium whitespace-nowrap">
                      {formatCurrency(gi.issue_value)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      {formatDate(gi.issue_date)}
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
        title="Post Goods Issue"
        subtitle="Issuing more than available stock is strictly blocked by database and API validation."
        onClose={() => setModalOpen(false)}
        size="lg"
      >
        <form onSubmit={handlePost} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Destination Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Issue Date</label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Purpose / Production Order Ref</label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Assembly batch #409"
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#354A5F]">Materials to Issue</label>
              <button
                type="button"
                onClick={() => setItems([...items, { material_id: '', issued_quantity: '1' }])}
                className="text-xs font-medium text-[#0A6ED1] hover:underline"
              >
                + Add Line
              </button>
            </div>
            <div className="space-y-2">
              {items.map((it, idx) => {
                const mat = materials.find((m) => String(m.id) === it.material_id);
                const overdrawn = mat ? Number(it.issued_quantity) > mat.available_quantity : false;
                return (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      required
                      value={it.material_id}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].material_id = e.target.value;
                        setItems(next);
                      }}
                      className="col-span-7 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
                    >
                      <option value="">Select material...</option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.material_code} — {m.material_name} (Avail: {formatNumber(m.available_quantity)} {m.unit_of_measure})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      value={it.issued_quantity}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].issued_quantity = e.target.value;
                        setItems(next);
                      }}
                      className={`col-span-4 px-2.5 py-2 text-sm border rounded font-mono tabular-nums ${
                        overdrawn ? 'border-[#BB0000] text-[#BB0000] bg-[#FEF2F2]' : 'border-[#D9DEE3]'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}
                      className="col-span-1 p-1.5 text-[#556B82] hover:text-[#BB0000] disabled:opacity-30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Remarks</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              {saving ? 'Issuing...' : 'Post Issue & Deduct Stock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
