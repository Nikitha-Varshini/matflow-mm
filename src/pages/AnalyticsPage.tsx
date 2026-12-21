import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiRequest } from '../services/api.ts';
import {
  PageHeader,
  TableSkeleton,
  formatCurrency,
  formatCompactCurrency,
  formatNumber,
} from '../components/UI.tsx';

interface VelocityItem {
  id: number;
  material_code: string;
  material_name: string;
  category: string;
  unit_of_measure: string;
  available_quantity: number;
  minimum_stock_level: number;
  unit_price: number;
  stock_value: number;
  total_issued: number;
  total_received: number;
  movement_count: number;
}

interface AnalyticsPayload {
  metrics: {
    total_inventory_value: number;
    avg_sku_value: number;
    total_skus: number;
    low_stock_skus: number;
    total_issued_units: number;
    total_received_units: number;
  };
  fast_moving: VelocityItem[];
  slow_moving: VelocityItem[];
  gr_trend: Array<{ month: string; receipt_docs: number; total_value: number }>;
  gi_trend: Array<{ month: string; issue_docs: number; total_value: number }>;
  material_matrix: VelocityItem[];
}

export function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiRequest<AnalyticsPayload>('/analytics/inventory')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div>
        <PageHeader title="Inventory Analytics" subtitle="Velocity analysis and material flow statistics computed live from database records" />
        <TableSkeleton rows={6} cols={5} />
      </div>
    );
  }

  const combinedTrendMap = new Map<string, { month: string; receipt_value: number; issue_value: number }>();
  for (const r of data.gr_trend) {
    combinedTrendMap.set(r.month, {
      month: r.month,
      receipt_value: r.total_value,
      issue_value: combinedTrendMap.get(r.month)?.issue_value ?? 0,
    });
  }
  for (const i of data.gi_trend) {
    const prev = combinedTrendMap.get(i.month);
    combinedTrendMap.set(i.month, {
      month: i.month,
      receipt_value: prev?.receipt_value ?? 0,
      issue_value: i.total_value,
    });
  }
  const combinedTrends = Array.from(combinedTrendMap.values()).sort((a, b) => a.month.localeCompare(b.month));

  return (
    <div>
      <PageHeader
        title="Inventory Analytics"
        subtitle="Real-time stock velocity, fast/slow movers, and receipt vs. issue valuation trends (aligned with analytics/inventory_analysis.py)"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white border border-[#E7EBEF] rounded">
          <div className="text-xs font-medium text-[#556B82]">Total Stock Value</div>
          <div className="mt-2 text-xl font-semibold font-mono tabular-nums text-[#1D2D3E]">
            {formatCurrency(data.metrics.total_inventory_value)}
          </div>
          <div className="text-xs text-[#556B82] mt-1">{data.metrics.total_skus} SKUs evaluated</div>
        </div>
        <div className="p-4 bg-white border border-[#E7EBEF] rounded">
          <div className="text-xs font-medium text-[#556B82]">Average Value / SKU</div>
          <div className="mt-2 text-xl font-semibold font-mono tabular-nums text-[#1D2D3E]">
            {formatCurrency(data.metrics.avg_sku_value)}
          </div>
          <div className="text-xs text-[#556B82] mt-1">Weighted across active catalog</div>
        </div>
        <div className="p-4 bg-white border border-[#E7EBEF] rounded">
          <div className="text-xs font-medium text-[#556B82]">Cumulative Receipts</div>
          <div className="mt-2 text-xl font-semibold font-mono tabular-nums text-[#107E3E]">
            {formatNumber(data.metrics.total_received_units)}
          </div>
          <div className="text-xs text-[#556B82] mt-1">Total inbound units recorded</div>
        </div>
        <div className="p-4 bg-white border border-[#E7EBEF] rounded">
          <div className="text-xs font-medium text-[#556B82]">Cumulative Issues</div>
          <div className="mt-2 text-xl font-semibold font-mono tabular-nums text-[#B45309]">
            {formatNumber(data.metrics.total_issued_units)}
          </div>
          <div className="text-xs text-[#556B82] mt-1">Total outbound units consumed</div>
        </div>
      </div>

      {/* Value Flow Comparison Chart */}
      <section className="bg-white border border-[#E7EBEF] rounded p-5 mb-6">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#1D2D3E]">Monthly Goods Receipt vs. Goods Issue Value</h2>
          <p className="text-xs text-[#556B82]">Financial value comparison of inbound deliveries and internal consumption</p>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={combinedTrends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E7EBEF" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#556B82' }} axisLine={{ stroke: '#D9DEE3' }} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompactCurrency(Number(v))} tick={{ fontSize: 11, fill: '#556B82' }} axisLine={false} tickLine={false} width={64} />
              <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ border: '1px solid #D9DEE3', borderRadius: 4, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receipt_value" name="Goods Receipt Value" fill="#107E3E" radius={[3, 3, 0, 0]} maxBarSize={36} />
              <Bar dataKey="issue_value" name="Goods Issue Value" fill="#0A6ED1" radius={[3, 3, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        {/* Fast Moving */}
        <section className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7EBEF]">
            <h2 className="text-sm font-semibold text-[#1D2D3E]">Fast-Moving Materials</h2>
            <p className="text-xs text-[#556B82]">Ranked by total units issued to production</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Material</th>
                  <th className="text-right font-medium px-4 py-2.5">Issued</th>
                  <th className="text-right font-medium px-4 py-2.5">Received</th>
                  <th className="text-right font-medium px-4 py-2.5">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {data.fast_moving.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#1D2D3E]">{m.material_name}</div>
                      <div className="text-xs font-mono text-[#556B82]">{m.material_code} · {m.category}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#0A6ED1] font-medium">
                      {formatNumber(m.total_issued)} {m.unit_of_measure}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#556B82]">
                      {formatNumber(m.total_received)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1D2D3E]">
                      {formatCurrency(m.stock_value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Slow Moving */}
        <section className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E7EBEF]">
            <h2 className="text-sm font-semibold text-[#1D2D3E]">Slow-Moving Materials</h2>
            <p className="text-xs text-[#556B82]">Lowest outbound consumption across recorded history</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Material</th>
                  <th className="text-right font-medium px-4 py-2.5">Issued</th>
                  <th className="text-right font-medium px-4 py-2.5">On Hand</th>
                  <th className="text-right font-medium px-4 py-2.5">Tied Capital</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {data.slow_moving.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#1D2D3E]">{m.material_name}</div>
                      <div className="text-xs font-mono text-[#556B82]">{m.material_code} · {m.category}</div>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#556B82]">
                      {formatNumber(m.total_issued)} {m.unit_of_measure}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1D2D3E]">
                      {formatNumber(m.available_quantity)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1D2D3E]">
                      {formatCurrency(m.stock_value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Offline Python Script Info */}
      <section className="bg-white border border-[#E7EBEF] rounded p-5 text-sm text-[#354A5F]">
        <h3 className="font-semibold text-[#1D2D3E]">Offline Python Analytics Pipeline</h3>
        <p className="mt-1 text-xs text-[#556B82] leading-relaxed">
          The standalone Pandas, NumPy, and Matplotlib batch analysis script is included in{' '}
          <span className="font-mono text-[#1D2D3E]">analytics/inventory_analysis.py</span>. It
          connects directly to your local MySQL or SQLite database to compute these same metrics
          and export publication-ready PNG charts to <span className="font-mono text-[#1D2D3E]">analytics/reports/</span>.
        </p>
      </section>
    </div>
  );
}
