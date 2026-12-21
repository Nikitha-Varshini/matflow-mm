import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { User } from '../types.ts';
import { PageHeader, TableSkeleton, StatusText } from '../components/UI.tsx';

interface AuditRow {
  id: number;
  user_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export function UsersAuditPage({
  currentUser,
  notify,
}: {
  currentUser: User;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tab, setTab] = useState<'users' | 'audit'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [uRes, aRes] = await Promise.all([
        apiRequest<{ users: User[] }>('/auth/users'),
        apiRequest<{ logs: AuditRow[] }>('/audit-logs'),
      ]);
      setUsers(uRes.users);
      setLogs(aRes.logs);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to load administration data.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleUser(u: User) {
    const next = u.is_active ? false : true;
    try {
      await apiRequest(`/auth/users/${u.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: next }),
      });
      notify('success', `${u.full_name} ${next ? 'activated' : 'deactivated'}.`);
      loadData();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to update user.');
    }
  }

  return (
    <div>
      <PageHeader
        title="Users & Audit Log"
        subtitle="Manage role-based user accounts and inspect system transaction history"
      />

      <div className="flex items-center gap-1 p-1 bg-[#E7EBEF] rounded w-fit mb-4">
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded ${
            tab === 'users' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82]'
          }`}
        >
          User Accounts ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded ${
            tab === 'audit' ? 'bg-white text-[#1D2D3E] shadow-xs' : 'text-[#556B82]'
          }`}
        >
          Audit Trail ({logs.length})
        </button>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : tab === 'users' ? (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-xs text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Name</th>
                  <th className="text-left font-medium px-4 py-3">Email</th>
                  <th className="text-left font-medium px-4 py-3">Role</th>
                  <th className="text-left font-medium px-4 py-3">Department</th>
                  <th className="text-left font-medium px-4 py-3">Status</th>
                  <th className="text-right font-medium px-4 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-3 font-medium text-[#1D2D3E]">
                      {u.full_name}
                      {u.is_demo === 1 && (
                        <span className="ml-2 text-[11px] font-normal text-[#556B82]">(Demo)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-[#556B82]">{u.email}</td>
                    <td className="px-4 py-3 text-xs text-[#354A5F]">{u.role}</td>
                    <td className="px-4 py-3 text-xs text-[#556B82]">{u.department}</td>
                    <td className="px-4 py-3">
                      <StatusText status={u.is_active ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => toggleUser(u)}
                          className="px-2.5 py-1 text-xs font-medium border border-[#D9DEE3] rounded hover:bg-[#F5F6F7]"
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E7EBEF] rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#FAFAFB] border-b border-[#E7EBEF] text-[#556B82]">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Timestamp</th>
                  <th className="text-left font-medium px-4 py-3">User</th>
                  <th className="text-left font-medium px-4 py-3">Action</th>
                  <th className="text-left font-medium px-4 py-3">Entity</th>
                  <th className="text-left font-medium px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7EBEF]">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#FAFAFB]">
                    <td className="px-4 py-2.5 font-mono text-[#556B82] whitespace-nowrap">
                      {l.created_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-[#1D2D3E] whitespace-nowrap">{l.user_name}</td>
                    <td className="px-4 py-2.5 font-mono text-[#0A6ED1] whitespace-nowrap">{l.action}</td>
                    <td className="px-4 py-2.5 font-mono text-[#354A5F] whitespace-nowrap">
                      {l.entity_type} {l.entity_id ? `(${l.entity_id})` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-[#556B82]">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
