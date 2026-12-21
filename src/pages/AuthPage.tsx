import React, { useState, useEffect } from 'react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { User, UserRole } from '../types.ts';

interface DemoAccount {
  role: UserRole;
  email: string;
  label: string;
}

export function AuthPage({
  onAuthenticated,
}: {
  onAuthenticated: (token: string, user: User) => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Central Stores');
  const [role, setRole] = useState<'Purchase Manager' | 'Store Manager'>('Store Manager');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    apiRequest<{ enabled: boolean; accounts: DemoAccount[] }>('/auth/demo-accounts')
      .then((res) => {
        if (res.enabled) setDemoAccounts(res.accounts);
      })
      .catch(() => {
        // Ignore if disabled
      });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: User }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{ token: string; user: User }>('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            full_name: fullName,
            email,
            password,
            role,
            department,
            phone,
          }),
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(targetRole: UserRole) {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role: targetRole }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo sign-in unavailable.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F6F7] flex flex-col lg:flex-row">
      {/* Left Structural Panel */}
      <div className="lg:w-[44%] bg-[#1D2D3E] text-white p-8 lg:p-14 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" className="shrink-0">
              <rect x="2" y="2" width="11" height="11" rx="2" fill="#0A6ED1" />
              <rect x="15" y="2" width="11" height="11" rx="2" fill="#4DA3FF" />
              <rect x="2" y="15" width="11" height="11" rx="2" fill="#354A5F" />
              <rect x="15" y="15" width="11" height="11" rx="2" fill="#0A6ED1" />
            </svg>
            <span className="text-lg font-semibold tracking-tight">MatFlow MM</span>
          </div>

          <h1 className="text-3xl lg:text-4xl font-semibold leading-tight mt-10 max-w-md text-balance">
            Smart Inventory and Procurement Management
          </h1>
          <p className="text-sm text-[#CBD5E1] mt-4 max-w-md leading-relaxed">
            An independent SAP MM-inspired manufacturing prototype covering the full Procure-to-Pay
            and Inventory Control lifecycle with transactional stock integrity and live analytics.
          </p>

          <dl className="mt-10 space-y-5 max-w-md border-t border-white/15 pt-8 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#94A3B8]">Master Data</dt>
              <dd className="text-white font-medium">Materials &amp; Approved Vendors</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#94A3B8]">Procurement</dt>
              <dd className="text-white font-medium">Requisitions to Purchase Orders</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#94A3B8]">Warehouse Control</dt>
              <dd className="text-white font-medium">Partial GR, Goods Issue &amp; Ledger</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-[#94A3B8]">Analytics &amp; Export</dt>
              <dd className="text-white font-medium">Live Metrics, CSV &amp; Print Reports</dd>
            </div>
          </dl>
        </div>

        <p className="text-xs text-[#94A3B8] mt-10 leading-relaxed max-w-md">
          Independent academic prototype — not affiliated with, connected to, or licensed as SAP ERP or SAP S/4HANA.
        </p>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md bg-white border border-[#D9DEE3] rounded-md p-8">
          <div className="flex items-center gap-1 p-1 bg-[#F5F6F7] rounded mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded transition-colors ${
                mode === 'login' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82] hover:text-[#1D2D3E]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex-1 py-2 text-sm font-medium rounded transition-colors ${
                mode === 'register' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82] hover:text-[#1D2D3E]'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="text-xl font-semibold text-[#1D2D3E]">
            {mode === 'login' ? 'Sign in to workspace' : 'Register a staff account'}
          </h2>
          <p className="text-sm text-[#556B82] mt-1">
            {mode === 'login'
              ? 'Use your account credentials or choose a demonstration role below.'
              : 'New accounts receive Purchase Manager or Store Manager permissions.'}
          </p>

          {error && (
            <div className="mt-4 px-3.5 py-2.5 text-sm text-[#BB0000] bg-[#FEF2F2] border border-[#FECACA] rounded">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#354A5F] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
              />
            </div>

            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#354A5F] mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'Purchase Manager' | 'Store Manager')}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
                  >
                    <option value="Store Manager">Store Manager</option>
                    <option value="Purchase Manager">Purchase Manager</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#354A5F] mb-1">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#354A5F] mb-1">Phone (optional)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-..."
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D9DEE3] rounded focus:border-[#0A6ED1]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60 transition-colors"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          {mode === 'login' && demoAccounts.length > 0 && (
            <div className="mt-7 pt-6 border-t border-[#E7EBEF]">
              <p className="text-xs font-medium text-[#556B82] mb-3">
                Quick access with demonstration data
              </p>
              <div className="space-y-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin(acc.role)}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left border border-[#D9DEE3] rounded bg-[#FAFAFB] hover:bg-[#F0F4F8] hover:border-[#0A6ED1]/50 transition-colors disabled:opacity-60"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1D2D3E] truncate">{acc.role}</div>
                      <div className="text-xs text-[#556B82] truncate">{acc.label}</div>
                    </div>
                    <span className="text-xs font-medium text-[#0A6ED1] whitespace-nowrap shrink-0">
                      Enter
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
