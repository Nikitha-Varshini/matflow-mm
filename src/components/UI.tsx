import React, { useEffect } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ToastItem } from '../types.ts';

export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCompactCurrency(value: number): string {
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(2)}Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(2)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(1)}K`;
  return `₹${value.toFixed(0)}`;
}

export function formatNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(num);
}

export function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—';
  const datePart = raw.slice(0, 10);
  const parsed = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Unboxed semantic status text — no rounded pill boxes, pairing explicit label + contrast color
export function StatusText({ status }: { status: string }) {
  let colorClass = 'text-[#556B82]';
  switch (status) {
    case 'In Stock':
    case 'Active':
    case 'Approved':
    case 'Fully Received':
    case 'Converted to Purchase Order':
      colorClass = 'text-[#107E3E]';
      break;
    case 'Low Stock':
    case 'Pending':
    case 'Partially Received':
    case 'Created':
    case 'Draft':
      colorClass = 'text-[#B45309]';
      break;
    case 'Out of Stock':
    case 'Inactive':
    case 'Rejected':
    case 'Cancelled':
      colorClass = 'text-[#BB0000]';
      break;
  }
  return <span className={`text-xs font-semibold whitespace-nowrap ${colorClass}`}>{status}</span>;
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E7EBEF] mb-6 no-print">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-[#1D2D3E]">{title}</h1>
        {subtitle && <p className="text-sm text-[#556B82] mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  size = 'md',
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1D2D3E]/45 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${widths[size]} max-h-[90vh] flex flex-col bg-white border border-[#D9DEE3] rounded-md shadow-xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E7EBEF] shrink-0">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-[#1D2D3E]">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-[#556B82] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-[#556B82] hover:text-[#1D2D3E] hover:bg-[#F5F6F7] rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} size="sm">
      <div className="space-y-5">
        <p className="text-sm text-[#354A5F] leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E7EBEF]">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-[#354A5F] bg-white border border-[#D9DEE3] rounded hover:bg-[#F5F6F7] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium text-white rounded transition-colors whitespace-nowrap shrink-0 ${
              danger ? 'bg-[#BB0000] hover:bg-[#990000]' : 'bg-[#0A6ED1] hover:bg-[#0854A0]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 bg-white border rounded shadow-lg text-sm ${
            t.type === 'error'
              ? 'border-[#BB0000]/40 text-[#7A0000]'
              : t.type === 'success'
              ? 'border-[#107E3E]/40 text-[#0B5A2C]'
              : 'border-[#0A6ED1]/40 text-[#1D2D3E]'
          }`}
        >
          {t.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#BB0000]" />
          ) : t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#107E3E]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0A6ED1]" />
          )}
          <span className="flex-1 leading-snug">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
            className="text-[#556B82] hover:text-[#1D2D3E]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-12 px-6 text-center bg-white border border-[#E7EBEF] rounded">
      <h3 className="text-base font-semibold text-[#1D2D3E]">{title}</h3>
      <p className="text-sm text-[#556B82] mt-1 max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
      <div className="divide-y divide-[#E7EBEF]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid gap-4 px-4 py-3.5 animate-pulse" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }).map((__, c) => (
              <div key={c} className="h-3.5 bg-[#E7EBEF] rounded w-3/4" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-[#E7EBEF] bg-[#FAFAFB] text-xs text-[#556B82] no-print">
      <span className="tabular-nums">
        Showing {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="Previous page"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D9DEE3] rounded bg-white text-[#354A5F] hover:bg-[#F5F6F7] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2 tabular-nums text-[#1D2D3E] font-medium">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          aria-label="Next page"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D9DEE3] rounded bg-white text-[#354A5F] hover:bg-[#F5F6F7] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
