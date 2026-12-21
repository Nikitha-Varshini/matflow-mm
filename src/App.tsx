import React, { useState, useCallback, useEffect } from 'react';
import { setAuthToken, setUnauthorizedHandler } from './services/api.ts';
import type { PageRoute, ToastItem, User } from './types.ts';
import { ToastContainer } from './components/UI.tsx';
import { AppLayout } from './layouts/AppLayout.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { MaterialsPage } from './pages/MaterialsPage.tsx';
import { VendorsPage } from './pages/VendorsPage.tsx';
import { RequisitionsPage } from './pages/RequisitionsPage.tsx';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage.tsx';
import { GoodsReceiptsPage } from './pages/GoodsReceiptsPage.tsx';
import { GoodsIssuesPage } from './pages/GoodsIssuesPage.tsx';
import { InventoryPage } from './pages/InventoryPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { UsersAuditPage } from './pages/UsersAuditPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [route, setRoute] = useState<PageRoute>('dashboard');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setRoute('dashboard');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuthToken(null);
      setUser(null);
      notify('error', 'Your session has expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  const handleAuthenticated = useCallback(
    (token: string, nextUser: User) => {
      setAuthToken(token);
      setUser(nextUser);
      setRoute('dashboard');
      notify('success', `Welcome back, ${nextUser.full_name}.`);
    },
    [notify]
  );

  if (!user) {
    return (
      <>
        <AuthPage onAuthenticated={handleAuthenticated} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage onNavigate={setRoute} />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'materials':
        return <MaterialsPage user={user} notify={notify} />;
      case 'vendors':
        return <VendorsPage user={user} notify={notify} />;
      case 'requisitions':
        return <RequisitionsPage user={user} notify={notify} onNavigate={setRoute} />;
      case 'purchase-orders':
        return <PurchaseOrdersPage user={user} notify={notify} />;
      case 'goods-receipts':
        return <GoodsReceiptsPage user={user} notify={notify} />;
      case 'goods-issues':
        return <GoodsIssuesPage user={user} notify={notify} />;
      case 'inventory':
        return <InventoryPage user={user} notify={notify} />;
      case 'reports':
        return <ReportsPage notify={notify} />;
      case 'users':
        return user.role === 'Administrator' ? (
          <UsersAuditPage currentUser={user} notify={notify} />
        ) : (
          <DashboardPage onNavigate={setRoute} />
        );
      case 'profile':
        return <ProfilePage user={user} onUserUpdated={setUser} notify={notify} />;
    }
  };

  return (
    <AppLayout
      user={user}
      activeRoute={route}
      onNavigate={setRoute}
      onLogout={handleLogout}
    >
      {renderPage()}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppLayout>
  );
}
