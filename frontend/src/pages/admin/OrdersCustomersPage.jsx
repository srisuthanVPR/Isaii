import React, { useEffect, useState } from 'react';
import { Plus, FileText, GitBranch, Search } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button, EmptyState } from '../../components/ui/Primitives';

const STATUSES = [
  'Pending',
  'Confirmed',
  'Material Procurement',
  'In Production',
  'Quality Inspection',
  'Ready for Dispatch',
  'Delivered',
  'Cancelled',
];

export function OrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [feasibility, setFeasibility] = useState(null);
  const [form, setForm] = useState({ productId: '', customerId: '', quantity: 100, priority: 'medium', deliveryDeadline: '' });

  const load = async () => {
    try {
      const [ordRes, prodRes, custRes] = await Promise.all([
        api.get('/orders', { params: { status: statusFilter || undefined, search: search || undefined, limit: 50 } }),
        api.get('/products'),
        api.get('/customers'),
      ]);
      setOrders(ordRes.data.data || []);
      setProducts(prodRes.data.data || []);
      setCustomers(custRes.data.data || []);
    } catch {
      toast('Failed to load orders', 'error');
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const checkFeasibility = async () => {
    if (!form.productId || !form.deliveryDeadline) {
      toast('Select a product and delivery deadline first', 'warning');
      return;
    }
    try {
      const res = await api.post('/orders/feasibility', {
        productId: form.productId,
        quantity: Number(form.quantity),
        deliveryDeadline: form.deliveryDeadline,
      });
      setFeasibility(res.data.data);
      toast(`Feasibility: ${res.data.data.feasibilityStatus}`, 'info');
    } catch (err) {
      toast(err.response?.data?.message || 'Feasibility check failed', 'error');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/orders', form);
      toast('Order created with AI delivery estimate', 'success');
      setShowCreate(false);
      setFeasibility(null);
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not create order', 'error');
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await api.patch(`/orders/${id}/status`, { status });
      toast(`Order moved to ${status}`, 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Status transition failed', 'error');
    }
  };

  const handleGenerateInvoice = async (orderId) => {
    try {
      const res = await api.post('/invoices', { orderId });
      toast(`Invoice ${res.data.data.invoiceNumber} ready`, 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Invoice error', 'error');
    }
  };

  const handleRecommendCollab = async (orderId) => {
    try {
      const res = await api.post('/collaboration/recommend', { orderId });
      toast(res.data.message || 'Collaboration checked', 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Collaboration error', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Order Management</h1>
          <p className="text-xs text-slate-500">Full lifecycle tracking with AI estimated completion & inter-cluster overflow detection.</p>
        </div>
        <Button onClick={() => setShowCreate((s) => !s)}>
          <Plus className="w-4 h-4" /> New Order
        </Button>
      </div>

      {showCreate && (
        <Card>
          <form onSubmit={handleCreate} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium mb-1">Customer</label>
              <select required value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Product</label>
              <select required value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p._id} value={p._id}>{p.name} (₹{p.unitPrice})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantity</label>
              <input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Deadline</label>
              <input type="date" required value={form.deliveryDeadline} onChange={(e) => setForm({ ...form, deliveryDeadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={checkFeasibility}>Check Feasibility</Button>
              <Button type="submit" className="w-full">Create</Button>
            </div>
          </form>
          {feasibility && (
            <div className="mt-4 p-4 rounded-xl bg-[#faf8f4] dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="font-bold text-sm">Order Feasibility Analysis: {feasibility.productName} ({feasibility.quantity} units)</div>
                <Badge variant={feasibility.feasibilityStatus === 'Feasible' ? 'emerald' : feasibility.feasibilityStatus === 'Not currently feasible' ? 'rose' : 'amber'}>
                  {feasibility.feasibilityStatus}
                </Badge>
              </div>
              <p className="text-slate-600 dark:text-zinc-300">{feasibility.explanation}</p>
              <div className="grid sm:grid-cols-4 gap-2">
                <div>Est. Completion: <strong>{feasibility.estimatedCompletionDays}d</strong> (vs {feasibility.requestedDeadlineDays}d)</div>
                <div>Artisan Hours Req: <strong>{feasibility.requiredArtisanHours}h</strong></div>
                <div>Est. Cost: <strong>₹{feasibility.financials?.totalManufacturingCostInr?.toLocaleString('en-IN')}</strong></div>
                <div>Expected Profit: <strong>₹{feasibility.financials?.expectedProfitInr?.toLocaleString('en-IN')} ({feasibility.financials?.profitMarginPercent}%)</strong></div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left">
                  <thead className="border-b border-stone-200 dark:border-zinc-700 text-slate-500">
                    <tr><th className="py-1">BOM Material</th><th>Required</th><th>Available</th><th>Shortage</th><th>Lead Time</th></tr>
                  </thead>
                  <tbody>
                    {(feasibility.bomAnalysis || []).map((b, i) => (
                      <tr key={i} className="border-b border-stone-100 dark:border-zinc-800">
                        <td className="py-1 font-medium">{b.materialName}</td>
                        <td>{b.requiredQuantity} {b.unit}</td>
                        <td>{b.availableQuantity} {b.unit}</td>
                        <td className={b.shortageQuantity > 0 ? 'text-rose-600 font-bold' : 'text-emerald-700'}>{b.shortageQuantity} {b.unit}</td>
                        <td>{b.supplierLeadTimeDays}d</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search order # or product..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <Button size="sm" variant="outline" onClick={load}>Filter</Button>
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-xs">
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </Card>

      <Card>
        {orders.length === 0 ? (
          <EmptyState title="No orders found" description="Create a new order or adjust your filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Order #</th>
                  <th className="py-2 pr-3">Customer</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Qty</th>
                  <th className="py-2 pr-3">Total (₹)</th>
                  <th className="py-2 pr-3">AI Est. Date</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {orders.map((o) => (
                  <tr key={o._id}>
                    <td className="py-2.5 pr-3 font-semibold">{o.orderNumber}</td>
                    <td className="py-2.5 pr-3">{o.customerId?.name || 'Customer'}</td>
                    <td className="py-2.5 pr-3">{o.productName}</td>
                    <td className="py-2.5 pr-3">{o.completedQuantity}/{o.quantity}</td>
                    <td className="py-2.5 pr-3">₹{(o.totalAmount || 0).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-3">{o.aiEstimatedCompletionDate ? new Date(o.aiEstimatedCompletionDate).toLocaleDateString('en-IN') : '-'}</td>
                    <td className="py-2.5 pr-3">
                      <select
                        value={o.status}
                        onChange={(e) => handleStatusChange(o._id, e.target.value)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-xs"
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-3 flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => handleGenerateInvoice(o._id)} title="Generate Invoice">
                        <FileText className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleRecommendCollab(o._id)} title="Check Inter-Cluster Collaboration">
                        <GitBranch className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  useEffect(() => {
    api.get('/customers').then((r) => setCustomers(r.data.data || []));
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Customers</h1>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Orders</th>
                <th className="py-2 pr-4">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {customers.map((c) => (
                <tr key={c._id}>
                  <td className="py-2.5 pr-4 font-semibold">{c.customerCode}</td>
                  <td className="py-2.5 pr-4">{c.name}</td>
                  <td className="py-2.5 pr-4"><Badge>{c.customerType}</Badge></td>
                  <td className="py-2.5 pr-4">{c.email}</td>
                  <td className="py-2.5 pr-4">{c.totalOrders}</td>
                  <td className="py-2.5 pr-4">₹{(c.totalSpent || 0).toLocaleString('en-IN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function ClustersAdminPage() {
  const { toast } = useToast();
  const [clusters, setClusters] = useState([]);
  const [showNew, setShowNew] = useState(false);
  const [configCluster, setConfigCluster] = useState(null);
  const [newForm, setNewForm] = useState({
    name: '',
    village: '',
    district: '',
    state: 'Tamil Nadu',
    dailyCapacityUnits: 120,
    avgManufacturingCostPerUnit: 190,
  });
  const [configForm, setConfigForm] = useState({
    wageCalculationMethod: 'piece_rate',
    workingDaysPerWeek: 6,
    defaultMaterialUnit: 'meters',
    qualityStandard: 'Cooperative Grade-A Inspection',
  });

  const load = () => api.get('/clusters').then((r) => setClusters(r.data.data || []));
  useEffect(() => { load(); }, []);

  const updateApproval = async (id, approvalStatus) => {
    try {
      await api.patch(`/clusters/${id}/approval`, { approvalStatus });
      toast(`Cluster ${approvalStatus}`, 'success');
      load();
    } catch {
      toast('Failed to update cluster', 'error');
    }
  };

  const createCluster = async (e) => {
    e.preventDefault();
    try {
      await api.post('/clusters', { ...newForm, dailyCapacityUnits: Number(newForm.dailyCapacityUnits), avgManufacturingCostPerUnit: Number(newForm.avgManufacturingCostPerUnit) });
      toast('Cluster registered for onboarding', 'success');
      setShowNew(false);
      setNewForm({ name: '', village: '', district: '', state: 'Tamil Nadu', dailyCapacityUnits: 120, avgManufacturingCostPerUnit: 190 });
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not create cluster', 'error');
    }
  };

  const openConfig = (c) => {
    setConfigCluster(c);
    setConfigForm({
      wageCalculationMethod: c.onboardingConfig?.wageCalculationMethod || 'piece_rate',
      workingDaysPerWeek: c.onboardingConfig?.workingDaysPerWeek || 6,
      defaultMaterialUnit: c.onboardingConfig?.defaultMaterialUnit || 'meters',
      qualityStandard: c.onboardingConfig?.qualityStandard || 'Cooperative Grade-A Inspection',
    });
  };

  const saveConfig = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/clusters/${configCluster._id}/config`, {
        onboardingConfig: {
          ...configForm,
          workingDaysPerWeek: Number(configForm.workingDaysPerWeek),
        },
      });
      toast('Cluster onboarding configuration saved', 'success');
      setConfigCluster(null);
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to save configuration', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Manufacturing Clusters & Onboarding</h1>
          <p className="text-xs text-slate-500">Register regional village clusters, configure wage rules, and track onboarding readiness.</p>
        </div>
        <Button onClick={() => setShowNew((s) => !s)}>
          <Plus className="w-4 h-4" /> Register Cluster
        </Button>
      </div>

      {showNew && (
        <Card>
          <form onSubmit={createCluster} className="grid sm:grid-cols-3 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium mb-1">Cluster Name</label>
              <input required value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} placeholder="e.g. Salem Handloom Co-op" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Village</label>
              <input required value={newForm.village} onChange={(e) => setNewForm({ ...newForm, village: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">District</label>
              <input required value={newForm.district} onChange={(e) => setNewForm({ ...newForm, district: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Daily Capacity (units)</label>
              <input type="number" min={10} value={newForm.dailyCapacityUnits} onChange={(e) => setNewForm({ ...newForm, dailyCapacityUnits: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Avg Mfg Cost / Unit (₹)</label>
              <input type="number" min={10} value={newForm.avgManufacturingCostPerUnit} onChange={(e) => setNewForm({ ...newForm, avgManufacturingCostPerUnit: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <Button type="submit">Create & Onboard</Button>
          </form>
        </Card>
      )}

      {configCluster && (
        <Card className="space-y-3 border-emerald-300 dark:border-emerald-800">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-sm">Configure Onboarding Rules: {configCluster.name}</h2>
            <button onClick={() => setConfigCluster(null)} className="text-xs text-slate-500">Close</button>
          </div>
          <form onSubmit={saveConfig} className="grid sm:grid-cols-4 gap-3 text-xs items-end">
            <div>
              <label className="block font-medium mb-1">Default Wage Rule</label>
              <select value={configForm.wageCalculationMethod} onChange={(e) => setConfigForm({ ...configForm, wageCalculationMethod: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900">
                <option value="piece_rate">Piece Rate</option>
                <option value="daily">Daily Rate</option>
                <option value="hourly">Hourly Rate</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Working Days / Week</label>
              <input type="number" min={1} max={7} value={configForm.workingDaysPerWeek} onChange={(e) => setConfigForm({ ...configForm, workingDaysPerWeek: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Primary Material Unit</label>
              <input value={configForm.defaultMaterialUnit} onChange={(e) => setConfigForm({ ...configForm, defaultMaterialUnit: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Quality Standard</label>
              <input value={configForm.qualityStandard} onChange={(e) => setConfigForm({ ...configForm, qualityStandard: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <Button type="submit">Save Configuration</Button>
          </form>
        </Card>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        {clusters.map((c) => {
          const chk = c.onboardingChecklist || {};
          const doneCount = [chk.profileCompleted ?? true, chk.wageRulesConfigured, chk.materialsConfigured, chk.qualityStandardSet].filter(Boolean).length;
          return (
            <Card key={c._id} className="space-y-3">
              <div className="flex justify-between items-start">
                <div>
                  <div className="text-xs font-semibold text-emerald-600">{c.code}</div>
                  <h3 className="font-bold">{c.name}</h3>
                  <div className="text-xs text-slate-500">{c.village}, {c.district}</div>
                </div>
                <Badge variant={c.approvalStatus === 'approved' ? 'emerald' : 'amber'}>{c.approvalStatus}</Badge>
              </div>
              <div className="text-xs space-y-1">
                <div>Daily Capacity: <strong>{c.dailyCapacityUnits}</strong> units • Avg Cost: <strong>₹{c.avgManufacturingCostPerUnit}</strong></div>
                <div>Wage Rule: <strong>{c.onboardingConfig?.wageCalculationMethod || 'piece_rate'}</strong> • {c.onboardingConfig?.workingDaysPerWeek || 6}d/wk</div>
                <div>Onboarding Checklist: <strong>{doneCount}/4 complete</strong></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => openConfig(c)}>Configure Onboarding</Button>
                {c.approvalStatus !== 'approved' && (
                  <>
                    <Button size="sm" onClick={() => updateApproval(c._id, 'approved')}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => updateApproval(c._id, 'rejected')}>Reject</Button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
