import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Check, X, Send, Sparkles } from 'lucide-react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { Material, PageRoute, Requisition, User } from '../types.ts';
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

export function RequisitionsPage({
  user,
  notify,
  onNavigate,
}: {
  user: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
  onNavigate: (route: PageRoute) => void;
}) {
  const canDecide = user.role === 'Administrator' || user.role === 'Purchase Manager';

  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [suggestions, setSuggestions] = useState<Material[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [department, setDepartment] = useState(user.department || 'Production Line A');
  const [requiredDate, setRequiredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().slice(0, 10);
  });
  const [description, setDescription] = useState('');
  const [submitMode, setSubmitMode] = useState<'Pending' | 'Draft'>('Pending');
  const [isAutoSuggested, setIsAutoSuggested] = useState(false);
  const [lineItems, setLineItems] = useState<Array<{ material_id: string; requested_quantity: string; notes: string }>>([
    { material_id: '', requested_quantity: '100', notes: '' },
  ]);

  const [decisionModal, setDecisionModal] = useState<{
    req: Requisition;
    action: 'approve' | 'reject';
  } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const [prRes, matRes] = await Promise.all([
        apiRequest<{ requisitions: Requisition[]; low_stock_suggestions: Material[] }>(`/requisitions${qs}`),
        apiRequest<{ materials: Material[] }>('/materials'),
      ]);
      setRequisitions(prRes.requisitions);
      setSuggestions(prRes.low_stock_suggestions);
      setMaterials(matRes.materials);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to load requisitions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openNew(prefillSuggestions = false) {
    setDepartment(user.department || 'Central Stores');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setRequiredDate(d.toISOString().slice(0, 10));
    setSubmitMode('Pending');

    if (prefillSuggestions && suggestions.length > 0) {
      setDescription('Replenishment request auto-suggested from low-stock reorder alerts');
      setIsAutoSuggested(true);
      setLineItems(
        suggestions.map((s) => ({
          material_id: String(s.id),
          requested_quantity: String(s.suggested_reorder_qty || Math.max(s.minimum_stock_level, 10)),
          notes: `Below reorder level (${s.available_quantity} ${s.unit_of_measure})`,
        }))
      );
    } else {
      setDescription('');
      setIsAutoSuggested(false);
      setLineItems([
        { material_id: materials[0] ? String(materials[0].id) : '', requested_quantity: '100', notes: '' },
      ]);
    }
    setCreateOpen(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          department,
          required_date: requiredDate,
          description,
          status: submitMode,
          is_auto_suggested: isAutoSuggested,
          items: lineItems.map((l) => ({
            material_id: Number(l.material_id),
            requested_quantity: Number(l.requested_quantity),
            notes: l.notes,
          })),
        }),
      });
      notify('success', `Purchase requisition created (${submitMode}).`);
      setCreateOpen(false);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to create requisition.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitDraft(pr: Requisition) {
    try {
      await apiRequest(`/requisitions/${pr.id}/submit`, { method: 'PUT' });
      notify('success', `${pr.requisition_number} submitted for approval.`);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to submit requisition.');
    }
  }

  async function handleDecision() {
    if (!decisionModal) return;
    try {
      await apiRequest(`/requisitions/${decisionModal.req.id}/${decisionModal.action}`, {
        method: 'PUT',
        body: JSON.stringify({ decision_notes: decisionNotes }),
      });
      notify(
        'success',
        `${decisionModal.req.requisition_number} ${decisionModal.action === 'approve' ? 'approved' : 'rejected'}.`
      );
      setDecisionModal(null);
      setDecisionNotes('');
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Decision failed.');
    }
  }

  return (
    <div>
      <PageHeader
        title="Purchase Requisitions"
        subtitle="Create, submit, and approve internal material requests before converting to purchase orders"
        actions={
          <>
            {suggestions.length > 0 && (
              <button
                type="button"
                onClick={() => openNew(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded hover:bg-[#FEF3C7] transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                Auto-Suggest ({suggestions.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => openNew(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Requisition
            </button>
          </>
        }
      />

      {/* Low Stock Suggestion Strip */}
      {suggestions.length > 0 && (
        <div className="mb-5 p-4 bg-white border border-[#FDE68A] rounded flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[#1D2D3E]">
              {suggestions.length} material{suggestions.length > 1 ? 's' : ''} below minimum reorder level
            </div>
            <p className="text-xs text-[#556B82] mt-0.5">
              {suggestions.slice(0, 4).map((s) => `${s.material_name} (${formatNumber(s.available_quantity)}/${formatNumber(s.minimum_stock_level)} ${s.unit_of_measure})`).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openNew(true)}
            className="text-xs font-semibold text-[#0A6ED1] hover:underline whitespace-nowrap shrink-0"
          >
            Draft Replenishment PR
          </button>
        </div>
      )}

      {/* Status Filter */}
      <div className="flex items-center gap-1 p-1 bg-[#E7EBEF] rounded w-fit max-w-full overflow-x-auto mb-4">
        {['All', 'Draft', 'Pending', 'Approved', 'Rejected', 'Converted to Purchase Order'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === st ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82] hover:text-[#1D2D3E]'
            }`}
          >
            {st === 'Converted to Purchase Order' ? 'Converted' : st}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : requisitions.length === 0 ? (
        <EmptyState
          title="No purchase requisitions"
          description="Create a requisition manually or from low-stock reorder alerts."
          actionLabel="New Requisition"
          onAction={() => openNew(false)}
        />
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">PR Number</th>
                  <th className="text-left font-medium px-4 py-3">Department &amp; Notes</th>
                  <th className="text-left font-medium px-4 py-3">Requested Items</th>
                  <th className="text-right font-medium px-4 py-3">Est. Value</th>
                  <th className="text-left font-medium px-4 py-3">Required By</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {requisitions.map((pr) => (
                  <tr key={pr.id} className="hover:bg-[#FAFAFB] align-top">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-[#1D2D3E]">{pr.requisition_number}</div>
                      <div className="text-[#556B82]">{pr.requested_by_name}</div>
                    </td>
                    <td className="px-4 py-3 max-w-[260px]">
                      <div className="font-medium text-[#1D2D3E]">{pr.department}</div>
                      <div className="text-xs text-[#556B82] mt-0.5 line-clamp-2">
                        {pr.description || '—'}
                      </div>
                      {pr.is_auto_suggested === 1 && (
                        <div className="text-[11px] text-[#B45309] mt-0.5">Auto-suggested reorder</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#354A5F] space-y-0.5">
                      {pr.items.map((it) => (
                        <div key={it.id} className="whitespace-nowrap">
                          {it.material_name}:{' '}
                          <span className="font-mono tabular-nums">
                            {formatNumber(it.requested_quantity)} {it.unit_of_measure}
                          </span>
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatCurrency(pr.estimated_total)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#556B82] whitespace-nowrap">
                      {formatDate(pr.required_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={pr.status} />
                      {pr.approved_by_name && (
                        <div className="text-[11px] text-[#556B82] mt-0.5">by {pr.approved_by_name}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {pr.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => handleSubmitDraft(pr)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0A6ED1] border border-[#0A6ED1]/40 rounded hover:bg-[#F0F4F8]"
                          >
                            <Send className="w-3 h-3" />
                            Submit
                          </button>
                        )}
                        {pr.status === 'Pending' && canDecide && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionModal({ req: pr, action: 'approve' });
                                setDecisionNotes('');
                              }}
                              title="Approve"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#107E3E] border border-[#107E3E]/40 rounded hover:bg-[#ECFDF5]"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionModal({ req: pr, action: 'reject' });
                                setDecisionNotes('');
                              }}
                              title="Reject"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#BB0000] border border-[#BB0000]/40 rounded hover:bg-[#FEF2F2]"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        {pr.status === 'Approved' && canDecide && (
                          <button
                            type="button"
                            onClick={() => onNavigate('purchase-orders')}
                            className="px-2.5 py-1 text-xs font-medium text-[#0A6ED1] border border-[#0A6ED1]/40 rounded hover:bg-[#F0F4F8]"
                          >
                            Convert to PO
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

      {/* Create Requisition Modal */}
      <Modal
        open={createOpen}
        title="New Purchase Requisition"
        subtitle="Select required materials and delivery target date"
        onClose={() => setCreateOpen(false)}
        size="lg"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Department</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Required Date</label>
              <input
                type="date"
                required
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Initial Status</label>
              <select
                value={submitMode}
                onChange={(e) => setSubmitMode(e.target.value as 'Pending' | 'Draft')}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
              >
                <option value="Pending">Submit for Approval</option>
                <option value="Draft">Save as Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Justification / Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain production or stock need..."
              className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-[#354A5F]">Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setLineItems([
                    ...lineItems,
                    { material_id: materials[0] ? String(materials[0].id) : '', requested_quantity: '50', notes: '' },
                  ])
                }
                className="text-xs font-medium text-[#0A6ED1] hover:underline"
              >
                + Add Line
              </button>
            </div>
            <div className="space-y-2">
              {lineItems.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    required
                    value={line.material_id}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx].material_id = e.target.value;
                      setLineItems(next);
                    }}
                    className="col-span-6 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded bg-white"
                  >
                    <option value="">Select material...</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.material_code} — {m.material_name} ({m.unit_of_measure})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="Qty"
                    value={line.requested_quantity}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx].requested_quantity = e.target.value;
                      setLineItems(next);
                    }}
                    className="col-span-3 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded font-mono tabular-nums"
                  />
                  <input
                    type="text"
                    placeholder="Note"
                    value={line.notes}
                    onChange={(e) => {
                      const next = [...lineItems];
                      next[idx].notes = e.target.value;
                      setLineItems(next);
                    }}
                    className="col-span-2 px-2.5 py-2 text-sm border border-[#D9DEE3] rounded"
                  />
                  <button
                    type="button"
                    disabled={lineItems.length <= 1}
                    onClick={() => setLineItems(lineItems.filter((_, i) => i !== idx))}
                    className="col-span-1 p-2 text-[#556B82] hover:text-[#BB0000] disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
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
              {saving ? 'Saving...' : 'Save Requisition'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Approve / Reject Modal */}
      <Modal
        open={Boolean(decisionModal)}
        title={
          decisionModal
            ? `${decisionModal.action === 'approve' ? 'Approve' : 'Reject'} ${decisionModal.req.requisition_number}`
            : ''
        }
        onClose={() => setDecisionModal(null)}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#354A5F]">
            Add optional review remarks before finalizing this requisition.
          </p>
          <textarea
            rows={3}
            value={decisionNotes}
            onChange={(e) => setDecisionNotes(e.target.value)}
            placeholder="Decision remarks..."
            className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[#E7EBEF]">
            <button
              type="button"
              onClick={() => setDecisionModal(null)}
              className="px-4 py-2 text-sm font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDecision}
              className={`px-4 py-2 text-sm font-medium text-white rounded ${
                decisionModal?.action === 'approve'
                  ? 'bg-[#107E3E] hover:bg-[#0B5A2C]'
                  : 'bg-[#BB0000] hover:bg-[#990000]'
              }`}
            >
              {decisionModal?.action === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
