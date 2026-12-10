import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/axiosClient';
import {
  AdminSidebarItem,
  PermissionMeta,
  RoleDefinition,
  SmtpConfig,
  UserRoleSummary,
} from '../types';

export const AdminSidebarManagerPanel: React.FC<{
  items: AdminSidebarItem[];
  onUpdated: (items: AdminSidebarItem[]) => void;
}> = ({ items, onUpdated }) => {
  const [draft, setDraft] = useState<AdminSidebarItem[]>(items);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setDraft(items);
  }, [items]);

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    setDraft(next.map((item, i) => ({ ...item, sortOrder: i + 1 })));
  };

  const toggleVisible = (tabKey: string) => {
    if (tabKey === 'sidebar') return;
    setDraft((prev) =>
      prev.map((item) =>
        item.tabKey === tabKey ? { ...item, visible: !item.visible } : item
      )
    );
  };

  const renameItem = (tabKey: string, label: string) => {
    setDraft((prev) =>
      prev.map((item) => (item.tabKey === tabKey ? { ...item, label } : item))
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const payload = draft.map((item, idx) => ({
        tabKey: item.tabKey,
        label: item.label.trim() || item.tabKey,
        visible: item.tabKey === 'sidebar' ? true : item.visible,
        sortOrder: idx + 1,
      }));
      const res = await api.put<AdminSidebarItem[]>('/admin/sidebar', payload);
      onUpdated(res.data);
      setMsg('Admin sidebar layout saved.');
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not save sidebar layout';
      setErr(m);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.post<AdminSidebarItem[]>('/admin/sidebar/reset');
      onUpdated(res.data);
      setMsg('Sidebar reset to default order and labels.');
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not reset sidebar';
      setErr(m);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
              Admin Sidebar Manager
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Reorder, rename, or hide Admin Console sidebar items. Changes apply immediately to the left menu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] hover:bg-slate-200 text-xs font-semibold text-slate-800 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Layout'}
            </button>
          </div>
        </div>

        {msg && (
          <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700">
            {msg}
          </div>
        )}
        {err && (
          <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {err}
          </div>
        )}

        <div className="space-y-2.5">
          {draft.map((item, idx) => {
            const locked = item.tabKey === 'sidebar';
            return (
              <div
                key={item.tabKey}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] px-4 py-3"
              >
                <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                  <span className="w-6 h-6 rounded-lg bg-indigo-600/10 text-indigo-700 text-xs font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => renameItem(item.tabKey, e.target.value)}
                    className="flex-1 max-w-xs rounded-lg border border-[#CBD7EA] bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <span className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#DCE5F2] text-slate-500">
                    {item.permissionKey}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    title="Move Up"
                    className="p-1.5 rounded-lg border border-[#CBD7EA] bg-white hover:bg-[#EEF3FB] disabled:opacity-40 text-slate-700"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === draft.length - 1}
                    title="Move Down"
                    className="p-1.5 rounded-lg border border-[#CBD7EA] bg-white hover:bg-[#EEF3FB] disabled:opacity-40 text-slate-700"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleVisible(item.tabKey)}
                    disabled={locked}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                      item.visible
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700'
                        : 'bg-slate-200 border-slate-300 text-slate-600'
                    } ${locked ? 'opacity-60 cursor-not-allowed' : ''}`}
                  >
                    {item.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {locked ? 'Always On' : item.visible ? 'Visible' : 'Hidden'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const AdminRolesPermissionsPanel: React.FC = () => {
  const [permissions, setPermissions] = useState<PermissionMeta[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [users, setUsers] = useState<UserRoleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // New role form
  const [newName, setNewName] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPerms, setNewPerms] = useState<string[]>(['MANAGE_BOOKINGS']);

  // User search
  const [userQuery, setUserQuery] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<{
        permissions: PermissionMeta[];
        roles: RoleDefinition[];
        users: UserRoleSummary[];
      }>('/admin/roles');
      setPermissions(res.data.permissions);
      setRoles(res.data.roles);
      setUsers(res.data.users);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not load roles and permissions';
      setErr(m);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleRolePermission = async (role: RoleDefinition, permKey: string) => {
    if (role.name === 'ADMIN' || role.name === 'PLAYER') return;
    const exists = role.permissions.includes(permKey);
    const nextPerms = exists
      ? role.permissions.filter((p) => p !== permKey)
      : [...role.permissions, permKey];
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.put<RoleDefinition>(`/admin/roles/${role.id}`, {
        label: role.label,
        description: role.description,
        permissions: nextPerms,
      });
      setRoles((prev) => prev.map((r) => (r.id === role.id ? res.data : r)));
      setMsg(`Updated permissions for ${role.label}.`);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not update role';
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.post<RoleDefinition>('/admin/roles', {
        name: newName,
        label: newLabel,
        description: newDesc,
        permissions: newPerms,
      });
      setRoles((prev) => [...prev, res.data]);
      setNewName('');
      setNewLabel('');
      setNewDesc('');
      setNewPerms(['MANAGE_BOOKINGS']);
      setMsg(`Created role ${res.data.label}.`);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not create role';
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRole = async (role: RoleDefinition) => {
    if (role.systemRole) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      await api.delete(`/admin/roles/${role.id}`);
      await loadData();
      setMsg(`Deleted role ${role.label}. Affected staff accounts were reverted to PLAYER.`);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not delete role';
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const handleAssignUserRole = async (userId: number, roleName: string) => {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.post<UserRoleSummary>('/admin/roles/assign', {
        userId,
        roleName,
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data : u)));
      setMsg(`Updated role for ${res.data.username} to ${res.data.staffRole}.`);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not assign user role';
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.staffRole.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 text-sm text-slate-600">
        Loading roles &amp; permissions...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {err}
        </div>
      )}

      {/* Create Custom Staff Role */}
      <form
        onSubmit={handleCreateRole}
        className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl space-y-4"
      >
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Plus className="w-5 h-5 text-indigo-600" />
          Create Custom Staff Role
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Role Slug (e.g. NIGHT_SUPERVISOR)"
            className="rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            required
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Display Name (e.g. Night Supervisor)"
            className="rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short description"
            className="rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {permissions.map((p) => {
            const checked = newPerms.includes(p.key);
            return (
              <button
                type="button"
                key={p.key}
                onClick={() =>
                  setNewPerms((prev) =>
                    checked ? prev.filter((k) => k !== p.key) : [...prev, p.key]
                  )
                }
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  checked
                    ? 'bg-indigo-600 border-indigo-500 text-white'
                    : 'bg-[#F4F7FC] border-[#DCE5F2] text-slate-700 hover:bg-[#EEF3FB]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
        >
          <Plus className="w-4 h-4" />
          Create Role
        </button>
      </form>

      {/* Role Permission Matrix */}
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl space-y-4">
        <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          Roles &amp; Permissions Matrix
        </h2>
        <div className="space-y-3">
          {roles.map((role) => {
            const locked = role.name === 'ADMIN' || role.name === 'PLAYER';
            return (
              <div
                key={role.id}
                className="rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{role.label}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-[#DCE5F2] text-indigo-700">
                        {role.name}
                      </span>
                      {role.systemRole && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                          System
                        </span>
                      )}
                    </div>
                    {role.description && (
                      <p className="text-xs text-slate-600 mt-0.5">{role.description}</p>
                    )}
                  </div>
                  {!role.systemRole && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(role)}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 border border-rose-200 text-xs font-semibold text-rose-700 hover:text-white transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </div>

                {role.name === 'PLAYER' ? (
                  <p className="text-xs text-slate-500">
                    Standard player account — no Admin Console permissions.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {permissions.map((p) => {
                      const active = role.permissions.includes(p.key);
                      return (
                        <button
                          type="button"
                          key={p.key}
                          disabled={locked || busy}
                          onClick={() => toggleRolePermission(role, p.key)}
                          title={p.description}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                            active
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-white border-[#CBD7EA] text-slate-600 hover:bg-[#EEF3FB]'
                          } ${locked ? 'opacity-75 cursor-not-allowed' : ''}`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Assign Roles to Users */}
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-indigo-600" />
            Assign Roles to Users
          </h2>
          <input
            type="text"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder="Search username, email, or role..."
            className="w-full sm:w-64 rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE5F2] text-slate-500 uppercase">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Current Role</th>
                <th className="py-2">Assign Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3FB]">
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">{u.username}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 font-semibold">
                      {u.staffRole}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <select
                      value={u.staffRole}
                      disabled={busy}
                      onChange={(e) => handleAssignUserRole(u.id, e.target.value)}
                      className="rounded-lg border border-[#CBD7EA] bg-[#EEF3FB] px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    >
                      {roles.map((r) => (
                        <option key={r.name} value={r.name}>
                          {r.label} ({r.name})
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const AdminSmtpPanel: React.FC = () => {
  const [cfg, setCfg] = useState<SmtpConfig>({
    enabled: false,
    provider: 'SMTP2GO',
    host: 'mail.smtp2go.com',
    port: 2525,
    username: '',
    hasPassword: false,
    fromEmail: '',
    fromName: 'NexusPlay Arena',
    useTls: true,
  });
  const [password, setPassword] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<SmtpConfig>('/admin/smtp')
      .then((res) => setCfg(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const applySmtp2GoPreset = () => {
    setCfg((prev) => ({
      ...prev,
      provider: 'SMTP2GO',
      host: 'mail.smtp2go.com',
      port: 2525,
      useTls: true,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.put<SmtpConfig>('/admin/smtp', {
        enabled: cfg.enabled,
        provider: cfg.provider,
        host: cfg.host,
        port: Number(cfg.port),
        username: cfg.username,
        password: password || undefined,
        fromEmail: cfg.fromEmail,
        fromName: cfg.fromName,
        useTls: cfg.useTls,
      });
      setCfg(res.data);
      setPassword('');
      setMsg(
        res.data.enabled
          ? 'SMTP settings saved & enabled. OTP and system emails will send via SMTP.'
          : 'SMTP settings saved (currently disabled — using Dev OTP fallback).'
      );
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not save SMTP settings';
      setErr(m);
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await api.post<{ sent: boolean; toEmail: string }>('/admin/smtp/test', {
        toEmail: testEmail,
      });
      setMsg(`Test email sent successfully to ${res.data.toEmail}!`);
    } catch (e: unknown) {
      const m =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'SMTP test email failed';
      setErr(m);
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE5F2] bg-white p-6 text-sm text-slate-600">
        Loading SMTP settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {err}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-5 h-5 text-indigo-600" />
              SMTP2GO / Email Delivery Settings
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Connect your SMTP2GO account (or any SMTP server) to send real OTP &amp; password-reset emails.
            </p>
          </div>
          <button
            type="button"
            onClick={applySmtp2GoPreset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-xs font-semibold text-indigo-700 transition"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Use SMTP2GO Preset (mail.smtp2go.com:2525)
          </button>
        </div>

        <label className="flex items-center gap-3 rounded-xl border border-[#DCE5F2] bg-[#F4F7FC] px-4 py-3 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => setCfg((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="w-4 h-4 accent-indigo-600"
          />
          <div>
            <div className="text-sm font-bold text-slate-900">
              Enable Live SMTP Email Delivery
            </div>
            <div className="text-xs text-slate-600">
              When disabled, NexusPlay uses local Dev OTP preview without sending external emails.
            </div>
          </div>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Host</label>
            <input
              type="text"
              required
              value={cfg.host}
              onChange={(e) => setCfg((prev) => ({ ...prev, host: e.target.value }))}
              placeholder="mail.smtp2go.com"
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              SMTP Port (SMTP2GO: 2525, 587, or 465)
            </label>
            <input
              type="number"
              required
              min={1}
              max={65535}
              value={cfg.port}
              onChange={(e) => setCfg((prev) => ({ ...prev, port: Number(e.target.value) }))}
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Username</label>
            <input
              type="text"
              value={cfg.username}
              onChange={(e) => setCfg((prev) => ({ ...prev, username: e.target.value }))}
              placeholder="your-smtp2go-username"
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              SMTP Password {cfg.hasPassword ? '(saved — leave blank to keep)' : ''}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={cfg.hasPassword ? '••••••••••••' : 'Enter SMTP password'}
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">From Email</label>
            <input
              type="email"
              value={cfg.fromEmail}
              onChange={(e) => setCfg((prev) => ({ ...prev, fromEmail: e.target.value }))}
              placeholder="noreply@yourdomain.com"
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">From Name</label>
            <input
              type="text"
              value={cfg.fromName}
              onChange={(e) => setCfg((prev) => ({ ...prev, fromName: e.target.value }))}
              placeholder="NexusPlay Arena"
              className="w-full rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={cfg.useTls}
            onChange={(e) => setCfg((prev) => ({ ...prev, useTls: e.target.checked }))}
            className="w-4 h-4 accent-indigo-600"
          />
          Use STARTTLS encryption
        </label>

        <div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white transition"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save SMTP Settings'}
          </button>
        </div>
      </form>

      {/* Send Test Email */}
      <form
        onSubmit={handleSendTest}
        className="rounded-2xl border border-[#DCE5F2] bg-white p-6 shadow-xl space-y-3"
      >
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-emerald-600" />
          Send Test Email
        </h3>
        <p className="text-xs text-slate-600">
          Save your SMTP2GO credentials above first, then send a test email to verify delivery.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            required
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            placeholder="recipient@gmail.com"
            className="flex-1 min-w-[220px] rounded-xl border border-[#CBD7EA] bg-[#EEF3FB] px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white transition"
          >
            <Send className="w-3.5 h-3.5" />
            {testing ? 'Sending...' : 'Send Test Email'}
          </button>
        </div>
      </form>
    </div>
  );
};
