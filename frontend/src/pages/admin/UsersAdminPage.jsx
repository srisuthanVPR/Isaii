import React, { useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Skeleton } from '../../components/ui/Primitives';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';

const roles = {
  super_admin: 'Super Admin',
  cluster_admin: 'Cluster Admin',
  artisan: 'Artisan',
  customer: 'Customer',
  supplier: 'Supplier',
};

export default function UsersAdminPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setResult(null);
      setError('');
      try {
        const { data } = await api.get('/users', {
          params: { page, limit: 15, search: query.trim(), role },
          signal: controller.signal,
        });
        setResult(data);
      } catch (err) {
        if (!controller.signal.aborted) setError(err.response?.data?.message || 'User accounts could not be loaded.');
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, role, page, refresh]);

  const update = async () => {
    if (!pending || saving) return;
    setSaving(true);
    try {
      await api.patch('/users/' + pending._id, { isActive: !pending.isActive });
      toast(pending.isActive ? 'Account deactivated' : 'Account reactivated', 'success');
      setPending(null);
      setRefresh((value) => value + 1);
    } catch (err) {
      toast(err.response?.data?.message || 'Account status could not be updated.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil((result?.meta?.total || 0) / 15));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage account access across clusters.</p>
      </header>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-48 flex-1 text-xs font-medium">
            Search accounts
            <span className="relative mt-1 block">
              <Search aria-hidden="true" className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm" value={query}
                onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Name or email" />
            </span>
          </label>
          <label className="text-xs font-medium">
            Role
            <select value={role} className="mt-1 block rounded-lg border px-3 py-2 text-sm"
              onChange={(event) => { setRole(event.target.value); setPage(1); }}>
              <option value="">All roles</option>
              {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        {error ? (
          <div className="flex items-center gap-3 text-sm" role="alert">
            {error}<Button variant="outline" size="sm" onClick={() => setRefresh((value) => value + 1)}>Retry</Button>
          </div>
        ) : !result ? (
          <div role="status" aria-label="Loading accounts"><Skeleton className="h-52" /></div>
        ) : result.data.length === 0 ? (
          <EmptyState icon={Users} title="No matching accounts" description="Try another name, email or role." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[580px] text-left text-sm">
                <thead className="text-xs">
                  <tr>{['Account', 'Role', 'Cluster', 'Status', 'Action'].map((label) => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {result.data.map((account) => (
                    <tr key={account._id}>
                      <td className="p-3"><div className="font-medium">{account.name}</div><div className="text-xs text-slate-500">{account.email}</div></td>
                      <td className="p-3">{roles[account.role]}</td>
                      <td className="p-3">{account.clusterId?.name || '—'}</td>
                      <td className="p-3"><Badge variant={account.isActive ? 'emerald' : 'default'}>{account.isActive ? 'Active' : 'Inactive'}</Badge></td>
                      <td className="p-3">{account._id !== user._id && account.role !== 'super_admin' && (
                        <Button variant="outline" size="sm" onClick={() => setPending(account)}>{account.isActive ? 'Deactivate' : 'Reactivate'}</Button>
                      )}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
              <p>Page {page} of {totalPages}</p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>
      <ConfirmDialog open={Boolean(pending)} title={pending?.isActive ? 'Deactivate account?' : 'Reactivate account?'}
        message={pending?.isActive ? pending.name + ' will lose workspace access.' : pending?.name + ' will regain workspace access.'}
        onCancel={() => { if (!saving) setPending(null); }} onConfirm={update}
        confirmLabel={saving ? 'Saving…' : pending?.isActive ? 'Deactivate' : 'Reactivate'} />
    </div>
  );
}
