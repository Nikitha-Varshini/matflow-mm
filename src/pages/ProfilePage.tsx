import React, { useState } from 'react';
import { apiRequest, ApiError } from '../services/api.ts';
import type { User } from '../types.ts';
import { PageHeader } from '../components/UI.tsx';

export function ProfilePage({
  user,
  onUserUpdated,
  notify,
}: {
  user: User;
  onUserUpdated: (user: User) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [fullName, setFullName] = useState(user.full_name);
  const [department, setDepartment] = useState(user.department);
  const [phone, setPhone] = useState(user.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, string> = {
        full_name: fullName,
        department,
        phone,
      };
      if (newPassword) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }
      const res = await apiRequest<{ user: User }>('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      notify('success', 'Profile updated.');
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader title="My Profile" subtitle="Manage your staff account details and security password" />
      <div className="max-w-xl bg-white border border-[#E7EBEF] rounded p-6">
        <dl className="grid grid-cols-2 gap-4 text-sm pb-5 mb-5 border-b border-[#E7EBEF]">
          <div>
            <dt className="text-xs text-[#556B82]">Email</dt>
            <dd className="font-mono text-xs text-[#1D2D3E] mt-1">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#556B82]">Assigned Role</dt>
            <dd className="font-semibold text-[#0A6ED1] mt-1">{user.role}</dd>
          </div>
        </dl>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#354A5F] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
              <label className="block text-xs font-medium text-[#354A5F] mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7EBEF]">
            <h3 className="text-xs font-semibold text-[#354A5F] mb-3">Change Password (optional)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#354A5F] mb-1">Current Password</label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#354A5F] mb-1">New Password</label>
                <input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full px-3 py-2 text-sm border border-[#D9DEE3] rounded"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-[#0A6ED1] rounded hover:bg-[#0854A0] disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
