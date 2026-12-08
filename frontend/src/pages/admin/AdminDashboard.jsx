import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  RefreshCw,
  Bot,
  CheckCircle2,
  Coins,
  Factory,
  HandCoins,
  PackageCheck,
  ShoppingCart,
  Users,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { AnimatedNumber, Card, Badge, Button, Skeleton } from '../../components/ui/Primitives';

const PIE_COLORS = ['var(--primary)', 'var(--secondary)', '#38bdf8', 'var(--warning)', '#6366f1', '#ec4899', 'var(--muted)'];

export default function AdminDashboard() {
  const { socket } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [alerts, setAlerts] = useState(null);
  const [alertError, setAlertError] = useState(false);
  const invalidDates = startDate && endDate && startDate > endDate;

  useEffect(() => {
    if (invalidDates) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    api.get('/analytics/dashboard', {
      params: { startDate: startDate || undefined, endDate: endDate || undefined },
      signal: controller.signal,
    }).then(({ data: response }) => {
      setData(response.data);
    }).catch((err) => {
      if (!controller.signal.aborted) {
        setError(err.response?.data?.message || 'Unable to load dashboard metrics.');
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [startDate, endDate, invalidDates, revision]);

  useEffect(() => {
    const controller = new AbortController();
    setAlertError(false);
    api.get('/analytics/action-centre', { signal: controller.signal })
      .then(({ data: response }) => setAlerts(response.data.actions))
      .catch(() => {
        if (!controller.signal.aborted) setAlertError(true);
      });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => setRevision((value) => value + 1);
    const events = ['order:updated', 'production:updated', 'agent:activity'];
    events.forEach((event) => socket.on(event, refresh));
    return () => events.forEach((event) => socket.off(event, refresh));
  }, [socket]);

  const handleRecAction = async (id, status) => {
    try {
      await api.patch(`/agents/recommendations/${id}`, { status });
      toast(`Recommendation ${status}`, 'success');
      setRevision((value) => value + 1);
    } catch {
      toast('Failed to update recommendation', 'error');
    }
  };

  const k = data?.kpis || {};
  const charts = data?.charts || {};

  const dailyCapacity = (charts.clusterPerformance || []).reduce((total, cluster) => total + (cluster.dailyCapacity || 0), 0);
  const kpiCards = [
    { label: 'Total Orders', value: k.totalOrders ?? 0, sub: `${k.activeOrders ?? 0} active • ${k.completedOrders ?? 0} done • ${k.pendingOrders ?? 0} pending`, icon: ShoppingCart, to: '/admin/orders' },
    { label: 'Artisans (Active / Total)', value: `${k.activeArtisans ?? 0} / ${k.totalArtisans ?? 0}`, sub: `Efficiency: ${k.productionEfficiency ?? 0}%`, icon: Users, to: '/admin/artisans' },
    { label: 'Revenue', value: `₹${(k.monthlyRevenue ?? 0).toLocaleString('en-IN')}`, sub: `Expenses: ₹${(k.monthlyExpenses ?? 0).toLocaleString('en-IN')}`, icon: Coins, to: '/admin/reports' },
    { label: 'Estimated Profit', value: `₹${(k.estimatedProfit ?? 0).toLocaleString('en-IN')}`, sub: `Pending Wages: ₹${(k.pendingArtisanPayments ?? 0).toLocaleString('en-IN')}`, icon: HandCoins, to: '/admin/payments' },
    { label: 'Inventory Alerts', value: k.inventoryAlerts ?? 0, sub: 'Materials below threshold', icon: AlertTriangle, to: '/admin/inventory', warn: (k.inventoryAlerts ?? 0) > 0 },
    { label: 'Production Capacity', value: dailyCapacity, sub: `Units per day. Collaborations: ${k.activeCollaborations ?? 0}`, icon: Factory, to: '/admin/production' },
    { label: 'Quality Rejection Rate', value: `${k.qualityRejectionRate ?? 0}%`, sub: 'From QC inspections', icon: PackageCheck, to: '/admin/quality' },
    { label: 'Reusable Scrap', value: `${k.reusableWasteKg ?? 0} kg`, sub: 'Waste-to-Wealth eligible', icon: CheckCircle2, to: '/admin/waste' },
  ];

  return (
    <div className="space-y-6">
      <header className="overflow-hidden rounded-2xl app-sidebar px-5 py-6 text-white shadow-sm sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-sm font-medium text-emerald-200">GramaForge workspace</p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Operations overview</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-emerald-100">
              Review orders, production capacity, inventory and artisan payments.
            </p>
          </div>
          <Link to="/admin/production" className="inline-flex items-center gap-2 rounded-lg bg-emerald-100 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-50">
            Open production planning <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2 card-surface p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2">From
            <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="rounded-md border border-stone-300 bg-transparent p-2 dark:border-zinc-700" />
          </label>
          <label className="flex items-center gap-2">To
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="rounded-md border border-stone-300 bg-transparent p-2 dark:border-zinc-700" />
          </label>
          {(startDate || endDate) && <Button size="sm" variant="outline" onClick={() => { setStartDate(''); setEndDate(''); }}>Clear dates</Button>}
        </div>
        <Button size="sm" variant="outline" onClick={() => setRevision((value) => value + 1)}>
          <RefreshCw className="mr-1 h-4 w-4" /> Refresh overview
        </Button>
      </div>
      {invalidDates && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">The end date must be on or after the start date.</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error} Use Refresh overview to try again.</p>}
      {loading && !data && <Skeleton className="h-28" />}

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold"><Bell className="h-4 w-4 text-amber-700 dark:text-amber-300" /> Open operational alerts</h2>
          <Link className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-300" to="/admin/action-centre">View action centre</Link>
        </div>
        {alertError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Unable to refresh operational alerts.</p>}
        {!alerts && !alertError && <Skeleton className="h-16" />}
        {alerts?.length === 0 && <p className="text-sm text-slate-600 dark:text-zinc-300">No open alerts.</p>}
        <div className="grid gap-2 md:grid-cols-3">
          {alerts?.slice(0, 3).map((alert) => {
            const action = alert.recommendedActions?.[0];
            return (
              <Link key={alert.id} to={action?.to || '/admin/action-centre'} className="rounded-xl border border-stone-200 app-canvas p-3 hover:border-emerald-700 dark:border-zinc-700">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant={alert.urgency === 'critical' ? 'rose' : 'amber'}>{alert.urgency}</Badge>
                  <span className="text-xs text-slate-600 dark:text-zinc-300">{alert.category}</span>
                </div>
                <p className="text-sm font-semibold">{alert.title}</p>
                <p className="mt-2 flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">{action?.label || 'Review alert'} <ArrowUpRight className="h-3 w-3" /></p>
              </Link>
            );
          })}
        </div>
      </Card>

      {data && <>
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} to={c.to} className="card-surface flex items-start justify-between gap-3 p-4 transition-colors hover:border-emerald-700">
              <div>
                <div className="text-xs text-slate-500 dark:text-zinc-400 font-medium">{c.label}</div>
                <div className={`text-2xl font-bold mt-1 ${c.warn ? 'text-amber-600' : ''}`}>{typeof c.value === 'number' ? <AnimatedNumber value={c.value} /> : c.value}</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">{c.sub}</div>
              </div>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid xl:grid-cols-3 gap-5">
        <Card className="xl:col-span-2">
          <h2 className="font-semibold text-sm mb-4">Revenue, Expenses & Profit Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.financialTrend || []}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="revenue" stroke="var(--primary)" strokeWidth={2} name="Revenue (₹)" />
                <Line type="monotone" dataKey="expenses" stroke="var(--muted)" strokeWidth={2} name="Expenses (₹)" />
                <Line type="monotone" dataKey="profit" stroke="var(--secondary)" strokeWidth={2} name="Profit (₹)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold text-sm mb-4">Orders by Lifecycle Status</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={charts.orderStatusDistribution || []} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={78} label>
                  {(charts.orderStatusDistribution || []).map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Cluster Capacity Bar Chart & AI Recommendations */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <h2 className="font-semibold text-sm mb-4">Village Cluster Capacity vs Order Load</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.clusterPerformance || []}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="dailyCapacity" fill="var(--primary)" name="Daily Capacity" radius={[4, 4, 0, 0]} />
                <Bar dataKey="orderUnits" fill="var(--secondary)" name="Order Units" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Bot className="w-4 h-4 text-emerald-600" /> AI-Generated Recommendations
            </h2>
            <Badge variant="emerald">Multi-Agent</Badge>
          </div>
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {(data?.aiRecommendations || []).map((rec) => (
              <div key={rec._id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs">{rec.title}</span>
                  <Badge variant={rec.priority === 'critical' ? 'rose' : 'amber'}>{rec.priority}</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400">{rec.description}</p>
                <div className="flex gap-2 pt-1">
                  <Button size="sm" onClick={() => handleRecAction(rec._id, 'accepted')}>
                    Accept
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleRecAction(rec._id, 'dismissed')}>
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
            {(!data?.aiRecommendations || data.aiRecommendations.length === 0) && (
              <p className="text-xs text-slate-500">No active recommendations.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Order Fulfilment Funnel Chart */}
      <Card>
        <h2 className="font-semibold text-sm mb-4">Order fulfilment</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={charts.orderFulfilmentFunnel || []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="stage" width={130} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="var(--primary-hover)" name="Orders" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Recent Orders Table */}
      <Card>
        <h2 className="font-semibold text-sm mb-3">Recent Production Orders</h2>
        {!data.recentOrders?.length && <p className="mb-2 text-sm text-slate-600 dark:text-zinc-300">No orders for this date range.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Order #</th>
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Qty</th>
                <th className="py-2 pr-4">Progress</th>
                <th className="py-2 pr-4">Total (₹)</th>
                <th className="py-2 pr-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {(data?.recentOrders || []).map((o) => {
                const pct = o.quantity > 0 ? Math.min(100, Math.round((o.completedQuantity / o.quantity) * 100)) : 0;
                return (
                  <tr key={o._id}>
                    <td className="py-2.5 pr-4 font-semibold">{o.orderNumber}</td>
                    <td className="py-2.5 pr-4">{o.productName}</td>
                    <td className="py-2.5 pr-4">{o.quantity}</td>
                    <td className="py-2.5 pr-4 w-36">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-slate-200 dark:bg-zinc-800 rounded-full">
                          <div className="h-1.5 bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span>{pct}%</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">₹{(o.totalAmount || 0).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={o.status === 'Delivered' ? 'emerald' : 'sky'}>{o.status}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      </>}
    </div>
  );
}
