import React, { useState } from 'react';
import {
  LayoutDashboard,
  Package,
  Building2,
  ClipboardList,
  ShoppingCart,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  BarChart3,
  FileText,
  Users,
  UserCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { PageRoute, User } from '../types.ts';

interface NavGroup {
  label: string;
  items: Array<{
    route: PageRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { route: 'analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Master Data',
    items: [
      { route: 'materials', label: 'Material Master', icon: Package },
      { route: 'vendors', label: 'Vendors', icon: Building2 },
    ],
  },
  {
    label: 'Procurement',
    items: [
      { route: 'requisitions', label: 'Requisitions', icon: ClipboardList },
      { route: 'purchase-orders', label: 'Purchase Orders', icon: ShoppingCart },
    ],
  },
  {
    label: 'Inventory Control',
    items: [
      { route: 'goods-receipts', label: 'Goods Receipts', icon: ArrowDownToLine },
      { route: 'goods-issues', label: 'Goods Issues', icon: ArrowUpFromLine },
      { route: 'inventory', label: 'Stock Ledger', icon: Boxes },
    ],
  },
  {
    label: 'Administration',
    items: [
      { route: 'reports', label: 'Reports', icon: FileText },
      { route: 'users', label: 'Users & Audit', icon: Users, adminOnly: true },
      { route: 'profile', label: 'My Profile', icon: UserCircle },
    ],
  },
];

const ROUTE_LABELS: Record<PageRoute, string> = {
  dashboard: 'Dashboard',
  materials: 'Material Master',
  vendors: 'Vendors',
  requisitions: 'Purchase Requisitions',
  'purchase-orders': 'Purchase Orders',
  'goods-receipts': 'Goods Receipts',
  'goods-issues': 'Goods Issues',
  inventory: 'Inventory & Stock Ledger',
  analytics: 'Inventory Analytics',
  reports: 'Reports & Export',
  users: 'Users & Audit Log',
  profile: 'My Profile',
};

export function AppLayout({
  user,
  activeRoute,
  onNavigate,
  onLogout,
  children,
}: {
  user: User;
  activeRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSelect = (route: PageRoute) => {
    onNavigate(route);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F5F6F7] text-[#1D2D3E]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#1D2D3E]/40 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-[#1D2D3E] text-[#CBD5E1] flex flex-col transition-transform duration-200 lg:translate-x-0 lg:static lg:shrink-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 text-white font-semibold text-base tracking-tight whitespace-nowrap"
          >
            <svg width="22" height="22" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
              <rect x="2" y="2" width="11" height="11" rx="2" fill="#0A6ED1" />
              <rect x="15" y="2" width="11" height="11" rx="2" fill="#4DA3FF" />
              <rect x="2" y="15" width="11" height="11" rx="2" fill="#354A5F" />
              <rect x="15" y="15" width="11" height="11" rx="2" fill="#0A6ED1" />
            </svg>
            MatFlow MM
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-[#CBD5E1] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.adminOnly || user.role === 'Administrator'
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.label}>
                <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#94A3B8]">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeRoute === item.route;
                    return (
                      <button
                        key={item.route}
                        type="button"
                        onClick={() => handleSelect(item.route)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-sm transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#0A6ED1] text-white font-medium'
                            : 'text-[#CBD5E1] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0 opacity-90" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 shrink-0">
          <div className="px-2.5 py-1.5 text-xs text-[#94A3B8]">
            <div className="text-white font-medium truncate">{user.full_name}</div>
            <div className="truncate">{user.role}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-1.5 w-full flex items-center gap-2 px-2.5 py-2 text-sm text-[#CBD5E1] hover:text-white hover:bg-white/10 rounded transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-[#E7EBEF] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 -ml-1.5 text-[#354A5F] hover:bg-[#F5F6F7] rounded"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[#556B82] hidden sm:inline">Workspace</span>
              <span className="text-[#CBD5E1] hidden sm:inline">/</span>
              <span className="font-semibold text-[#1D2D3E] truncate">
                {ROUTE_LABELS[activeRoute]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="hidden sm:flex items-center gap-2 text-sm text-[#354A5F] hover:text-[#1D2D3E] whitespace-nowrap shrink-0"
            >
              <span className="font-medium">{user.full_name}</span>
              <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
              <span className="text-xs text-[#556B82]">{user.role}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-medium text-[#354A5F] border border-[#D9DEE3] rounded hover:bg-[#F5F6F7] transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
