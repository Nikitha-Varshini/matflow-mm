import React, { useEffect, useState, useCallback } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest, ApiError, exportToCsv } from '../services/api.ts';
import { PageHeader, TableSkeleton, formatCurrency, formatNumber } from '../components/UI.tsx';

const REPORT_TYPES = [
  { key: 'inventory', label: 'Inventory Summary' },
  { key: 'low-stock', label: 'Low-Stock Report' },
  { key: 'vendors', label: 'Vendor Performance' },
  { key: 'requisitions', label: 'Purchase Requisitions' },
  { key: 'procurement', label: 'Purchase Orders' },
  { key: 'goods-receipts', label: 'Goods Receipts' },
  { key: 'goods-issues', label: 'Goods Issues' },
  { key: 'monthly', label: 'Monthly Procurement' },
];

export function ReportsPage({
  notify,
}: {
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [selected, setSelected] = useState('inventory');
  const [report, setReport] = useState<{
    title: string;
    generated_at: string;
    rows: Array<Record<string, unknown>>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        title: string;
        generated_at: string;
        rows: Array<Record<string, unknown>>;
      }>(`/reports/${selected}`);
      setReport(res);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to load report.');
    } finally {
      setLoading(false);
    }
  }, [selected, notify]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function formatHeader(key: string): string {
    return key
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function formatCell(key: string, val: unknown): string {
    if (val === null || val === undefined || val === '') return '—';
    if (typeof val === 'number') {
      if (/(price|value|amount|spend|subtotal|tax_amount|expenditure)/i.test(key)) {
        return formatCurrency(val);
      }
      return formatNumber(val);
    }
    return String(val);
  }

  const columns = report?.rows[0] ? Object.keys(report.rows[0]) : [];

  return (
    <div>
      <PageHeader
        title="Reports & Export"
        subtitle="Generate printable enterprise views and download CSV datasets directly from live records"
        actions={
          <>
            <button
              type="button"
              disabled={!report || report.rows.length === 0}
              onClick={() => {
                if (report) {
                  exportToCsv(`${selected}-report-${new Date().toISOString().slice(0, 10)}.csv`, report.rows);
                  notify('success', `Exported ${report.title} to CSV.`);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#354A5F] bg-white border border-[#D9DEE3] rounded hover:bg-[#F5F6F7] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              Print Report
            </button>
          </>
        }
      />

      {/* Report selector tabs */}
      <div className="flex flex-wrap gap-1.5 mb-5 no-print">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.key}
            type="button"
            onClick={() => setSelected(rt.key)}
            className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              selected === rt.key
                ? 'bg-[#0A6ED1] text-white border-[#0A6ED1]'
                : 'bg-white text-[#354A5F] border-[#D9DEE3] hover:bg-[#F5F6F7]'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      {loading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : !report ? null : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden print-surface">
          <div className="px-5 py-4 border-b border-[#E7EBEF] flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#1D2D3E]">{report.title}</h2>
              <p className="text-xs text-[#556B82] mt-0.5">
                Generated {new Date(report.generated_at).toLocaleString('en-IN')} · {report.rows.length} record(s)
              </p>
            </div>
            <div className="text-xs text-[#556B82] print-only">MatFlow MM Demonstration Report</div>
          </div>

          {report.rows.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#556B82]">
              No records available for this report.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-[#556B82]">
                  <tr>
                    {columns.map((col) => (
                      <th
                        key={col}
                        className={`font-medium px-4 py-3 whitespace-nowrap ${
                          typeof report.rows[0][col] === 'number' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {formatHeader(col)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7EBEF]">
                  {report.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#FAFAFB]">
                      {columns.map((col) => {
                        const isNum = typeof row[col] === 'number';
                        return (
                          <td
                            key={col}
                            className={`px-4 py-2.5 whitespace-nowrap ${
                              isNum ? 'text-right font-mono tabular-nums' : 'text-left text-[#1D2D3E]'
                            }`}
                          >
                            {formatCell(col, row[col])}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
