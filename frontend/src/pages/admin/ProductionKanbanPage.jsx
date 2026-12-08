import React, { useEffect, useState } from 'react';
import { Sparkles, Calendar, Plus, ShieldAlert, Cpu } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';
import { SelfHealingCentrePage, CrisisSimulatorPage } from '../innovations/PriorityOnePages';

const KANBAN_COLS = [
  { key: 'queued', label: 'Queued' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'quality_check', label: 'Quality Check' },
  { key: 'rework', label: 'Rework' },
  { key: 'completed', label: 'Completed' },
];

export function ProductionPlanningPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [optimizerClusters, setOptimizerClusters] = useState([]);
  const [optimizerClusterId, setOptimizerClusterId] = useState('');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizerError, setOptimizerError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    const controller = new AbortController();
    api.get('/clusters', { signal: controller.signal })
      .then(({ data }) => setOptimizerClusters(data.data || []))
      .catch(() => { if (!controller.signal.aborted) setOptimizerError('Could not load clusters. Refresh to retry.'); });
    return () => controller.abort();
  }, [isSuperAdmin]);
  const [activeTab, setActiveTab] = useState('schedule');
  const [tasks, setTasks] = useState([]);
  const [artisans, setArtisans] = useState([]);
  const [orders, setOrders] = useState([]);
  const [optResult, setOptResult] = useState(null);
  const [form, setForm] = useState({ orderId: '', artisanId: '', title: '', targetQuantity: 40, deadline: '' });

  const load = async () => {
    const [tRes, aRes, oRes] = await Promise.all([
      api.get('/production/tasks'),
      api.get('/artisans'),
      api.get('/orders'),
    ]);
    setTasks(tRes.data.data || []);
    setArtisans(aRes.data.data || []);
    setOrders(oRes.data.data || []);
  };
  useEffect(() => { load(); }, []);

  const createTask = async (e) => {
    e.preventDefault();
    const ord = orders.find((o) => o._id === form.orderId);
    try {
      await api.post('/production/tasks', {
        orderId: form.orderId,
        productId: ord?.productId?._id || ord?.productId,
        artisanId: form.artisanId || undefined,
        title: form.title || `${ord?.productName} Weaving`,
        targetQuantity: Number(form.targetQuantity),
        deadline: form.deadline || ord?.deliveryDeadline || new Date(Date.now() + 7 * 86400000).toISOString(),
      });
      toast('Production task created', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Task creation failed', 'error');
    }
  };

  const runOptimizer = async () => {
    if (optimizing || (isSuperAdmin && !optimizerClusterId)) return;
    setOptimizing(true);
    try {
      const { data } = await api.post('/production/optimize', isSuperAdmin ? { clusterId: optimizerClusterId } : {});
      setOptResult(data.data);
      toast('Allocation plan ready', 'success');
    } catch (error) {
      toast(error.response?.data?.message || 'Could not generate an allocation plan.', 'error');
    } finally {
      setOptimizing(false);
    }
  };

  const applyAssignment = async (taskId, artisanId) => {
    try {
      await api.patch(`/production/tasks/${taskId}`, { artisanId, status: 'assigned' });
      toast('Task assigned', 'success');
      load();
    } catch {
      toast('Assignment failed', 'error');
    }
  };

  const workloadData = artisans.slice(0, 10).map((a) => {
    const loadUnits = tasks
      .filter((t) => String(t.artisanId?._id || t.artisanId) === String(a._id) && t.status !== 'completed')
      .reduce((s, t) => s + Math.max(0, t.targetQuantity - t.completedQuantity), 0);
    return { name: a.fullName.split(' ')[0], pendingUnits: loadUnits, dailyCapacity: a.dailyCapacityUnits };
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Production Planning & Recovery</h1>
          <p className="text-xs text-slate-500">Stage-dependent scheduling, OR-Tools optimization, disruption recovery, and What-If simulation.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={activeTab === 'schedule' ? 'primary' : 'outline'} onClick={() => setActiveTab('schedule')}>
            <Calendar className="w-3.5 h-3.5" /> Schedule & Allocation
          </Button>
          <Button size="sm" variant={activeTab === 'recovery' ? 'primary' : 'outline'} onClick={() => setActiveTab('recovery')}>
            <ShieldAlert className="w-3.5 h-3.5" /> Disruption Recovery
          </Button>
          <Button size="sm" variant={activeTab === 'whatif' ? 'primary' : 'outline'} onClick={() => setActiveTab('whatif')}>
            <Cpu className="w-3.5 h-3.5" /> What-If Simulation
          </Button>
          {activeTab === 'schedule' && (
            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (
                <label className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  Allocation cluster
                  <select aria-label="Allocation cluster" className="max-w-56 rounded-lg border border-slate-300 px-2 py-1.5 dark:border-slate-700"
                    disabled={optimizing} value={optimizerClusterId} onChange={(event) => {
                      setOptResult(null);
                      setOptimizerClusterId(event.target.value);
                    }}>
                    <option value="">Select a cluster</option>
                    {optimizerClusters.map(({ _id, name }) => <option key={_id} value={_id}>{name}</option>)}
                  </select>
                </label>
              )}
              <Button size="sm" onClick={runOptimizer} disabled={optimizing || (isSuperAdmin && !optimizerClusterId)}>
                <Sparkles className="w-3.5 h-3.5" /> {optimizing ? 'Optimizing...' : 'Optimize Allocation'}
              </Button>
              {optimizerError && <span role="alert" className="text-xs text-red-700">{optimizerError}</span>}
            </div>
          )}
        </div>
      </div>

      {activeTab === 'recovery' && <SelfHealingCentrePage />}
      {activeTab === 'whatif' && <CrisisSimulatorPage />}

      {activeTab === 'schedule' && (
        <>

      <Card>
        <form onSubmit={createTask} className="grid sm:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium mb-1">Order</label>
            <select required value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select order...</option>
              {orders.map((o) => <option key={o._id} value={o._id}>{o.orderNumber} — {o.productName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Artisan (optional)</label>
            <select value={form.artisanId} onChange={(e) => setForm({ ...form, artisanId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Unassigned (Queue)</option>
              {artisans.map((a) => <option key={a._id} value={a._id}>{a.fullName} ({a.dailyCapacityUnits}/d)</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Task Title</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Weaving Batch" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Units</label>
            <input type="number" min={1} value={form.targetQuantity} onChange={(e) => setForm({ ...form, targetQuantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <Button type="submit"><Plus className="w-4 h-4" /> Create Task</Button>
        </form>
      </Card>

      {optResult && (
        <Card className="border-emerald-500/40 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-sm">AI Task Allocation Recommendations</h2>
            <Badge variant="sky">{optResult.solver}</Badge>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {(optResult.assignments || []).slice(0, 8).map((a) => (
              <div key={a.task_id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs flex justify-between items-center gap-2">
                <div>
                  <div className="font-semibold">{a.task_title} → {a.artisan_name}</div>
                  <div className="text-slate-500">{a.reason}</div>
                </div>
                <Button size="sm" onClick={() => applyAssignment(a.task_id, a.artisan_id)}>Assign</Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <h2 className="font-semibold text-sm mb-3">Artisan Pending Workload vs Daily Capacity</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={workloadData}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="pendingUnits" fill="var(--primary)" name="Pending Units" radius={[4, 4, 0, 0]} />
                <Bar dataKey="dailyCapacity" fill="#94a3b8" name="Daily Cap" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-semibold text-sm mb-3 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-emerald-600" /> Production Stage Progress & Timeline
          </h2>
          <div className="h-40 mb-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={tasks.slice(0, 6).map((t) => ({
                  code: `${t.taskCode} (${t.manufacturingStage || 'Prod'})`,
                  completed: t.completedQuantity || 0,
                  remaining: Math.max(0, (t.targetQuantity || 0) - (t.completedQuantity || 0)),
                }))}
                layout="vertical"
              >
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis type="category" dataKey="code" width={130} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="completed" stackId="a" fill="#14532d" name="Completed Units" />
                <Bar dataKey="remaining" stackId="a" fill="var(--warning)" name="Remaining Units" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5 max-h-36 overflow-y-auto">
            {tasks.slice(0, 12).map((t) => (
              <div key={t._id} className="flex items-center justify-between text-xs p-2 rounded bg-slate-50 dark:bg-zinc-800/60">
                <div>
                  <span className="font-semibold">{t.taskCode}</span> — {t.title} ({t.completedQuantity}/{t.targetQuantity})
                </div>
                <div className="flex items-center gap-2">
                  <span>{new Date(t.deadline).toLocaleDateString('en-IN')}</span>
                  <Badge variant={t.isRework ? 'rose' : 'emerald'}>{t.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
        </>
      )}
    </div>
  );
}

export function KanbanBoardPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState([]);
  const load = () => api.get('/production/tasks').then((r) => setTasks(r.data.data || []));
  useEffect(() => { load(); }, []);

  const moveTask = async (taskId, status) => {
    try {
      await api.patch(`/production/tasks/${taskId}`, { status });
      toast(`Task moved to ${status.replace('_', ' ')}`, 'success');
      load();
    } catch {
      toast('Could not move task', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Production Kanban Board</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {KANBAN_COLS.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);
          return (
            <div key={col.key} className="bg-slate-100 dark:bg-zinc-900/70 rounded-xl p-3 space-y-2.5 min-h-[340px]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">{col.label}</span>
                <Badge>{colTasks.length}</Badge>
              </div>
              {colTasks.map((t) => (
                <Card key={t._id} className="p-3 space-y-2">
                  <div className="text-xs font-bold">{t.taskCode}</div>
                  <div className="text-xs font-medium">{t.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {t.artisanId?.fullName || 'Unassigned'} • {t.completedQuantity}/{t.targetQuantity}
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) => moveTask(t._id, e.target.value)}
                    className="w-full px-2 py-1 rounded border border-slate-200 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-[11px]"
                  >
                    {KANBAN_COLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </Card>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
