import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { apiRequest } from '../services/api.ts';
import type { PageRoute } from '../types.ts';
import {
  PageHeader,
  TableSkeleton,
  formatCurrency,
  formatCompactCurrency,
  formatNumber,
  formatDate,
  StatusText,
} from '../components/UI.tsx';

interface DashboardData {
  kpis: {
    total_materials: number;
    total_vendors: number;
    active_vendors: number;
    total_inventory_value: number;
    total_purchase_orders: number;
    pending_requisitions: number;
    low_stock_materials: number;
    out_of_stock_materials: number;
    monthly_procurement_expenditure: number;
    total_po_value: number;
    goods_received: number;
    goods_issued: number;
  };
  charts: {
    monthly_spend: Array<{ month: string; spend: number; orders: number }>;
    category_distribution: Array<{ category: string; sku_count: number; value: number }>;
    stock_trends: Array<{ month: string; received_qty: number; issued_qty: number }>;
    vendor_spend: Array<{ vendor: string; total_spend: number; order_count: number }>;
  };
  low_stock_list: Array<{
    id: number;
    material_code: string;
    material_name: string;
    category: string;
    available_quantity: number;
    minimum_stock_level: number;
    unit_of_measure: string;
    unit_price: number;
  }>;
  recent_movements: Array<{
    id: number;
    movement_type: string;
    reference_number: string;
    quantity_change: number;
    movement_date: string;
    material_code: string;
    material_name: string;
    unit_of_measure: string;
  }>;
}

const CHART_COLORS = ['#0A6ED1', '#354A5F', '#107E3E', '#D97706', '#5A7B9C', '#6B7280', '#94A3B8'];

export function DashboardPage({
  onNavigate,
}: {
  onNavigate: (route: PageRoute) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiRequest<DashboardData>('/analytics/dashboard')
      .then((res) => {
        setData(res);
        setError('');
      })
      .catch((err) => setError(err.message || 'Unable to load dashboard metrics.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div>
        <PageHeader title="Operations Dashboard" subtitle="Live inventory valuation and procurement activity" />
        <TableSkeleton rows={6} cols={4} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <PageHeader title="Operations Dashboard" />
        <div className="p-6 bg-white border border-[#FECACA] rounded text-sm text-[#BB0000]">
          {error || 'Dashboard data could not be loaded.'}
        </div>
      </div>
    );
  }

  const { kpis, charts, low_stock_list, recent_movements } = data;

  const kpiCards = [
    { label: 'Total Inventory Value', value: formatCurrency(kpis.total_inventory_value), meta: `${kpis.total_materials} active SKUs`, route: 'inventory' as PageRoute },
    { label: 'Monthly Procurement Spend', value: formatCurrency(kpis.monthly_procurement_expenditure), meta: `${kpis.total_purchase_orders} total POs`, route: 'purchase-orders' as PageRoute },
    { label: 'Pending Requisitions', value: String(kpis.pending_requisitions), meta: 'Awaiting review', route: 'requisitions' as PageRoute },
    { label: 'Low-Stock Materials', value: String(kpis.low_stock_materials), meta: `${kpis.out_of_stock_materials} out of stock`, route: 'inventory' as PageRoute, alert: kpis.low_stock_materials > 0 },
    { label: 'Total Materials', value: String(kpis.total_materials), meta: 'Catalogued items', route: 'materials' as PageRoute },
    { label: 'Registered Vendors', value: String(kpis.total_vendors), meta: `${kpis.active_vendors} active suppliers`, route: 'vendors' as PageRoute },
    { label: 'Goods Received Docs', value: String(kpis.goods_received), meta: 'Inbound deliveries', route: 'goods-receipts' as PageRoute },
    { label: 'Goods Issued Docs', value: String(kpis.goods_issued), meta: 'Production dispatches', route: 'goods-issues' as PageRoute },
  ];

  return (
    <div>
      <PageHeader
        title="Operations Dashboard"
        subtitle="Demonstration manufacturing plant metrics computed live from the relational database"
        actions={
          <button
            type="button"
            onClick={() => onNavigate('requisitions')}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] transition-colors whitespace-nowrap shrink-0"
          >
            New Requisition
          </button>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.route)}
            className="text-left p-4 bg-white border border-[#E7EBEF] rounded hover:border-[#0A6ED1]/60 transition-colors"
          >
            <div className="text-xs font-medium text-[#556B82]">{card.label}</div>
            <div
              className={`mt-2 text-xl font-semibold tabular-nums font-mono truncate ${
                card.alert ? 'text-[#BB0000]' : 'text-[#1D2D3E]'
              }`}
            >
              {card.value}
            </div>
            <div className="mt-1 text-xs text-[#556B82]">{card.meta}</div>
          </button>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
        {/* Monthly Procurement Spend */}
        <section className="bg-white border border-[#E7EBEF] rounded p-5">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1D2D3E]">Monthly Purchase Expenditure</h2>
              <p className="text-xs text-[#556B82]">Non-cancelled purchase order totals by month</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#556B82]">
              {formatCompactCurrency(kpis.total_po_value)} total
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthly_spend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EBEF" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#556B82' }} axisLine={{ stroke: '#D9DEE3' }} tickLine={false} />
                <YAxis tickFormatter={(v) => formatCompactCurrency(Number(v))} tick={{ fontSize: 11, fill: '#556B82' }} axisLine={false} tickLine={false} width={64} />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v)), 'Spend']}
                  contentStyle={{ border: '1px solid #D9DEE3', borderRadius: 4, fontSize: 12 }}
                />
                <Bar dataKey="spend" fill="#0A6ED1" radius={[3, 3, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Stock Movement Trends */}
        <section className="bg-white border border-[#E7EBEF] rounded p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#1D2D3E]">Stock Movement Trends</h2>
            <p className="text-xs text-[#556B82]">Units received vs. units issued across months</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.stock_trends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EBEF" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#556B82' }} axisLine={{ stroke: '#D9DEE3' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#556B82' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip contentStyle={{ border: '1px solid #D9DEE3', borderRadius: 4, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="received_qty" name="Goods Received" stroke="#107E3E" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="issued_qty" name="Goods Issued" stroke="#D97706" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Inventory Category Distribution */}
        <section className="bg-white border border-[#E7EBEF] rounded p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#1D2D3E]">Inventory Value by Category</h2>
            <p className="text-xs text-[#556B82]">Valuation share of current stock on hand</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.category_distribution}
                  dataKey="value"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {charts.category_distribution.map((entry, idx) => (
                    <Cell key={entry.category} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatCurrency(Number(v))} contentStyle={{ border: '1px solid #D9DEE3', borderRadius: 4, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Vendor-wise Purchases */}
        <section className="bg-white border border-[#E7EBEF] rounded p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#1D2D3E]">Vendor-wise Purchases</h2>
            <p className="text-xs text-[#556B82]">Cumulative purchase value by active supplier</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.vendor_spend}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E7EBEF" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatCompactCurrency(Number(v))} tick={{ fontSize: 11, fill: '#556B82' }} axisLine={{ stroke: '#D9DEE3' }} tickLine={false} />
                <YAxis type="category" dataKey="vendor" width={145} tick={{ fontSize: 11, fill: '#354A5F' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => [formatCurrency(Number(v)), 'Total Spend']} contentStyle={{ border: '1px solid #D9DEE3', borderRadius: 4, fontSize: 12 }} />
                <Bar dataKey="total_spend" fill="#354A5F" radius={[0, 3, 3, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Operational Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E7EBEF]">
            <h2 className="text-sm font-semibold text-[#1D2D3E]">Low-Stock Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('requisitions')}
              className="text-xs font-medium text-[#0A6ED1] hover:underline whitespace-nowrap"
            >
              Create Requisition
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Material</th>
                  <th className="text-right font-medium px-4 py-2.5">On Hand</th>
                  <th className="text-right font-medium px-4 py-2.5">Reorder</th>
                  <th className="text-left font-medium px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {low_stock_list.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-xs text-[#556B82]">
                      All materials are above minimum reorder thresholds.
                    </td>
                  </tr>
                ) : (
                  low_stock_list.map((m) => (
                    <tr key={m.id} className="hover:bg-[#FAFAFB]">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[#1D2D3E]">{m.material_name}</div>
                        <div className="text-xs font-mono text-[#556B82]">{m.material_code}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1D2D3E]">
                        {formatNumber(m.available_quantity)} {m.unit_of_measure}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#556B82]">
                        {formatNumber(m.minimum_stock_level)} {m.unit_of_measure}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusText status={m.available_quantity <= 0 ? 'Out of Stock' : 'Low Stock'} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E7EBEF]">
            <h2 className="text-sm font-semibold text-[#1D2D3E]">Recent Stock Movements</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#0A6ED1] hover:underline whitespace-nowrap"
            >
              View Ledger
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5">Reference</th>
                  <th className="text-left font-medium px-4 py-2.5">Material</th>
                  <th className="text-right font-medium px-4 py-2.5">Qty Change</th>
                  <th className="text-left font-medium px-4 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {recent_movements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-2.5 font-mono text-xs text-[#1D2D3E]">
                      <div>{mv.reference_number}</div>
                      <div className="text-[#556B82]">{mv.movement_type}</div>
                    </td>
                    <td className="px-4 py-2.5 text-[#1D2D3E] truncate max-w-[180px]">{mv.material_name}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono tabular-nums font-medium ${
                        mv.quantity_change >= 0 ? 'text-[#107E3E]' : 'text-[#BB0000]'
                      }`}
                    >
                      {mv.quantity_change >= 0 ? '+' : ''}
                      {formatNumber(mv.quantity_change)} {mv.unit_of_measure}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[#556B82] whitespace-nowrap">
                      {formatDate(mv.movement_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
