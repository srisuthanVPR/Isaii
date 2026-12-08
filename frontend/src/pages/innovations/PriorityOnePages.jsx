import React, { useEffect, useState } from 'react';
import ReactFlow, { Background, Controls, MiniMap } from 'reactflow';
import 'reactflow/dist/style.css';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { AlertTriangle, CheckCircle2, Cpu, FileSearch, Network, Play, ShieldAlert, Zap } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';

const DISRUPTION_TYPES = [
  'machine_breakdown',
  'artisan_absence',
  'raw_material_shortage',
  'supplier_delay',
  'quality_rejection',
  'electricity_outage',
  'transportation_disruption',
  'demand_surge',
  'deadline_risk',
  'capacity_reduction',
];

// ---- 1. Self-Healing Manufacturing Control Centre ----
export function SelfHealingCentrePage() {
  const { socket, user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const { toast } = useToast();
  const [events, setEvents] = useState([]);
  const [history, setHistory] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [form, setForm] = useState({
    clusterId: '',
    disruptionType: 'machine_breakdown',
    severity: 'high',
    title: 'Main Jacquard Loom Motor Failure',
    lostCapacityUnits: 400,
    durationDays: 3,
  });
  const [priority, setPriority] = useState('balanced');

  const load = async () => {
    const [evRes, histRes, clRes] = await Promise.all([
      api.get('/disruptions'),
      api.get('/recovery/history'),
      api.get('/clusters?publicOnly=true'),
    ]);
    setEvents(evRes.data.data || []);
    setHistory(histRes.data.data || []);
    const cls = clRes.data.data || [];
    setClusters(cls);

  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => load();
    socket.on('disruption:reported', refresh);
    socket.on('recovery:executed', refresh);
    return () => {
      socket.off('disruption:reported', refresh);
      socket.off('recovery:executed', refresh);
    };
  }, [socket]);

  const report = async (e) => {
    e.preventDefault();
    try {
      const { clusterId, ...details } = form;
      await api.post('/disruptions/report', { ...details, ...(isSuperAdmin ? { clusterId } : {}), lostCapacityUnits: Number(form.lostCapacityUnits), durationDays: Number(form.durationDays) });
      toast('Disruption detected & impact analyzed', 'warning');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to report disruption', 'error');
    }
  };

  const generatePlans = async (disruptionEventId) => {
    try {
      await api.post('/recovery/generate', { disruptionEventId, priority });
      toast('OR-Tools CP-SAT generated 3 recovery plans', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Plan generation failed', 'error');
    }
  };

  const approvePlan = async (planId) => {
    try {
      await api.post(`/recovery/${planId}/approve`, { decision: 'approved' });
      toast('Recovery plan approved by administrator', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Approval failed', 'error');
    }
  };

  const executePlan = async (planId) => {
    try {
      await api.post(`/recovery/${planId}/execute`, { idempotencyKey: `exec-${planId}` });
      toast('Recovery plan executed with constraint revalidation!', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Execution failed', 'error');
    }
  };

  const activeEvent = events[0];
  const beforeAfterChart = activeEvent
    ? [
        {
          stage: 'Before Disruption',
          capacity: activeEvent.clusterId?.dailyCapacityUnits * 5 || 600,
        },
        {
          stage: 'After Disruption',
          capacity: Math.max(0, (activeEvent.clusterId?.dailyCapacityUnits * 5 || 600) - activeEvent.lostCapacityUnits),
        },
        {
          stage: 'Recovered Capacity',
          capacity:
            Math.max(0, (activeEvent.clusterId?.dailyCapacityUnits * 5 || 600) - activeEvent.lostCapacityUnits) +
            (activeEvent.recoveryPlans?.[0]?.recoveredUnits || 0),
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-emerald-700" /> Self-Healing Manufacturing Control Centre
          </h1>
          <p className="text-xs text-slate-500">
            Autonomous disruption detection + Google OR-Tools CP-SAT 3-plan recovery with human approval & constraint revalidation.
          </p>
        </div>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white  text-xs font-medium">
          <option value="balanced">Objective: Balanced (Speed + Cost)</option>
          <option value="cost">Objective: Lowest Additional Cost</option>
          <option value="livelihood">Objective: Most Livelihood-Friendly</option>
        </select>
      </div>

      {/* Report Disruption + Before/After Visual */}
      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <h2 className="font-semibold text-sm mb-3">Report / Simulate Production Disruption</h2>
          <form onSubmit={report} className="grid sm:grid-cols-3 gap-3 items-end">
            <div>
              {isSuperAdmin ? (<>
              <label className="block text-xs font-medium mb-1">Cluster</label>
              <select required value={form.clusterId} onChange={(e) => setForm({ ...form, clusterId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white  text-xs">
                <option value="">Select a cluster</option>
                {clusters.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
              </>) : <p className="text-xs font-medium">{user.clusterId?.name || 'Assigned cluster'}</p>}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Disruption Type</label>
              <select value={form.disruptionType} onChange={(e) => setForm({ ...form, disruptionType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white  text-xs">
                {DISRUPTION_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Lost Capacity (Units)</label>
              <input type="number" min={10} value={form.lostCapacityUnits} onChange={(e) => setForm({ ...form, lostCapacityUnits: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Disruption Description</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent text-xs" />
            </div>
            <Button type="submit" variant="danger"><AlertTriangle className="w-4 h-4" /> Trigger Detection</Button>
          </form>
        </Card>

        <Card>
          <h2 className="font-semibold text-sm mb-2">Capacity Transformation</h2>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={beforeAfterChart}>
                <XAxis dataKey="stage" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="capacity" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Live Disruption Feed & 3 Recovery Plans */}
      <div className="space-y-4">
        {events.map((ev) => (
          <Card key={ev._id} className="space-y-4">
            <div className="flex flex-wrap justify-between items-start gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="rose">{ev.eventCode}</Badge>
                  <Badge variant="amber">{ev.disruptionType.replace(/_/g, ' ')}</Badge>
                  <Badge variant={ev.status === 'resolved' ? 'emerald' : 'sky'}>{ev.status}</Badge>
                </div>
                <h3 className="font-bold text-base mt-1.5">{ev.title}</h3>
                <div className="text-xs text-slate-500">
                  Cluster: <strong>{ev.clusterId?.name}</strong> • Lost Capacity: <strong>-{ev.lostCapacityUnits} units</strong> • Financial Risk: <strong>₹{(ev.estimatedFinancialImpactInr || 0).toLocaleString('en-IN')}</strong>
                </div>
              </div>
              {ev.status === 'detected' && (
                <Button size="sm" onClick={() => generatePlans(ev._id)}>
                  <Zap className="w-4 h-4" /> Generate OR-Tools Recovery Plans
                </Button>
              )}
            </div>

            {ev.recoveryPlans?.length > 0 && (
              <div className="grid md:grid-cols-3 gap-3">
                {ev.recoveryPlans.map((p) => (
                  <div key={p._id} className="p-3.5 rounded-xl border border-stone-200 dark:border-zinc-800 app-canvas dark:bg-zinc-900 space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold uppercase text-emerald-700 dark:text-emerald-400">
                        #{p.rank} {p.strategyType.replace(/_/g, ' ')}
                      </span>
                      <Badge variant={p.feasible ? 'emerald' : 'rose'}>
                        {p.feasible ? 'Feasible' : `Shortage: ${p.unrecoveredShortageUnits}`}
                      </Badge>
                    </div>
                    <div>Recovered: <strong>{p.recoveredUnits} units</strong> • Delay: <strong>{p.expectedDelayDays}d</strong></div>
                    <div>Add. Cost: <strong>₹{p.additionalCostInr.toLocaleString('en-IN')}</strong> • Fairness: <strong>{p.fairnessScore}/100</strong></div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-400">{p.tradeOffSummary}</p>
                    {p.infeasibilityReason && <p className="text-[11px] text-rose-600 font-medium">{p.infeasibilityReason}</p>}
                    <div className="space-y-1 pt-1 border-t border-stone-200 dark:border-zinc-800">
                      {(p.actions || []).map((a, idx) => (
                        <div key={idx} className="text-[11px]">• {a.description}</div>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-2">
                      {p.approvalStatus === 'pending' && (
                        <Button size="sm" onClick={() => approvePlan(p._id)}>Approve</Button>
                      )}
                      {p.approvalStatus === 'approved' && (
                        <Button size="sm" onClick={() => executePlan(p._id)}><Play className="w-3.5 h-3.5" /> Execute Plan</Button>
                      )}
                      {['executed', 'rejected', 'outdated'].includes(p.approvalStatus) && (
                        <Badge variant={p.approvalStatus === 'executed' ? 'emerald' : 'default'}>{p.approvalStatus}</Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      {history.length > 0 && (
        <Card className="space-y-2">
          <h2 className="font-semibold text-sm">Executed Recovery History</h2>
          {history.map((h) => (
            <div key={h._id} className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-900 text-xs flex justify-between items-center">
              <span><strong>{h.executionCode}</strong> — {h.notes}</span>
              <Badge variant="emerald">Revalidated & {h.status}</Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

// ---- 2. Rural Manufacturing Swarm Network (React Flow) ----
export function SwarmNetworkPage() {
  const { toast } = useToast();
  const [network, setNetwork] = useState({ nodes: [], links: [], activeCollaborations: [] });
  const [orderQty, setOrderQty] = useState(1000);
  const [optResult, setOptResult] = useState(null);

  const load = () => api.get('/network/capacity').then((r) => setNetwork(r.data.data || { nodes: [], links: [], activeCollaborations: [] }));
  useEffect(() => { load(); }, []);

  const runSwarmOpt = async () => {
    try {
      const res = await api.post('/network/optimize', { orderQuantity: Number(orderQty), leadClusterId: network.nodes[0]?.clusterId });
      setOptResult(res.data.data);
      toast('Virtual Factory Swarm optimized', 'success');
    } catch {
      toast('Optimization failed', 'error');
    }
  };

  const flowNodes = (network.nodes || []).map((n, idx) => ({
    id: String(n.clusterId),
    position: { x: 40 + idx * 310, y: idx % 2 === 0 ? 50 : 180 },
    data: {
      label: (
        <div className="p-2 text-left space-y-1 min-w-[210px]">
          <div className="flex justify-between items-center">
            <span className="font-bold text-xs text-emerald-800">{n.village}</span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${n.productionStatus === 'disrupted' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
              {n.productionStatus}
            </span>
          </div>
          <div className="text-[11px] font-semibold">{n.name}</div>
          <div className="text-[10px] text-slate-600">
            Spare Cap: <strong>{n.availableSpareUnits}</strong> • Artisans: <strong>{n.activeArtisans}</strong> • Inbound: <strong>{n.inboundAssignedUnits}</strong>
          </div>
          <div className="text-[10px] text-amber-700">{(n.specialties || []).slice(0, 2).join(', ')}</div>
        </div>
      ),
    },
    style: {
      background: '#ffffff',
      border: n.productionStatus === 'disrupted' ? '2px solid #e11d48' : '2px solid #059669',
      borderRadius: 12,
    },
  }));

  const flowEdges = (network.links || []).map((l, idx) => ({
    id: `edge-${idx}`,
    source: String(l.sourceClusterId),
    target: String(l.targetClusterId),
    animated: l.activeTransferredUnits > 0,
    label:
      l.activeTransferredUnits > 0
        ? `${l.activeTransferredUnits} units • ${l.straightDistanceKm} km (road ~${l.estimatedRoadDistanceKm} km)`
        : `${l.straightDistanceKm} km straight (~${l.estimatedRoadDistanceKm} km road)`,
    style: { stroke: l.activeTransferredUnits > 0 ? '#059669' : '#94a3b8', strokeWidth: l.activeTransferredUnits > 0 ? 2.5 : 1.2 },
  }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Network className="w-6 h-6 text-emerald-700" /> Rural Manufacturing Swarm Network</h1>
          <p className="text-xs text-slate-500">Interactive React Flow virtual factory distinguishing Haversine straight-line vs road travel distance.</p>
        </div>
        <div className="flex gap-2 items-center">
          <input type="number" min={50} value={orderQty} onChange={(e) => setOrderQty(e.target.value)} className="w-28 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white  text-xs" />
          <Button size="sm" onClick={runSwarmOpt}>Optimize Swarm Allocation</Button>
        </div>
      </div>

      <Card className="h-[400px] p-0 overflow-hidden">
        <ReactFlow nodes={flowNodes} edges={flowEdges} fitView>
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </Card>

      {optResult && (
        <Card className="border-emerald-500/40 space-y-2 text-xs">
          <div className="flex justify-between">
            <strong>Swarm Virtual Factory Distribution</strong>
            <Badge variant="sky">{optResult.solver}</Badge>
          </div>
          <p>{optResult.summary_explanation}</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {(optResult.allocations || []).map((a) => (
              <div key={a.cluster_id} className="p-2.5 rounded-lg bg-stone-50 dark:bg-zinc-900">
                <div className="font-bold">{a.cluster_name}</div>
                <div>Assigned: <strong>{a.allocated_quantity} units</strong> • {a.distance_km} km straight</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

// ---- 3. Digital Twin Crisis Simulator (Isolated 3-Scenario Comparison) ----
export function CrisisSimulatorPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [clusters, setClusters] = useState([]);
  const [clusterId, setClusterId] = useState('');
  const [running, setRunning] = useState(false);
  const [clusterError, setClusterError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [controls, setControls] = useState({
    scenarioName: 'Monsoon Loom Breakdown + Supplier Delay',
    orderDemandUnits: 1000,
    deadlineDays: 10,
    machineBreakdownPercent: 40,
    artisanAbsencePercent: 15,
    materialShortageUnits: 50,
    supplierDelayDays: 2,
    demandSurgeUnits: 100,
    qualityRejectionPercent: 4,
    electricityOutageHoursPerDay: 2,
    transportationDelayDays: 1,
  });
  const [sim, setSim] = useState(null);

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    const controller = new AbortController();
    api.get('/clusters', { signal: controller.signal })
      .then(({ data }) => setClusters(data.data))
      .catch((error) => {
        if (!controller.signal.aborted) setClusterError(error.response?.data?.message || 'Could not load clusters. Refresh to retry.');
      });
    return () => controller.abort();
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isSuperAdmin && !clusterId) return undefined;
    const controller = new AbortController();
    api.get('/digital-twin/crisis', {
      signal: controller.signal,
      params: isSuperAdmin ? { clusterId } : undefined,
    }).then(({ data }) => {
      if (!controller.signal.aborted) setSim((current) => current || data.data?.[0] || null);
    }).catch((error) => {
      if (!controller.signal.aborted) setHistoryError(error.response?.data?.message || 'Could not load saved crisis simulations.');
    });
    return () => controller.abort();
  }, [isSuperAdmin, clusterId]);

  const runCrisis = async (e) => {
    e.preventDefault();
    if (running || (isSuperAdmin && !clusterId)) return;
    setRunning(true);
    try {
      const { data } = await api.post('/digital-twin/crisis', {
        ...controls,
        ...(isSuperAdmin ? { clusterId } : {}),
      });
      setSim(data.data);
      toast('Isolated crisis simulation completed.', 'success');
    } catch (error) {
      toast(error.response?.data?.message || 'Could not confirm the crisis simulation. Check saved results before retrying.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const comp = sim?.scenariosComparison || {};
  const rows = [
    ['Original Plan', comp.originalPlan],
    ['Disrupted (No Recovery)', comp.disruptedWithoutRecovery],
    ['AI Recovery Plan', comp.aiRecoveryPlan],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Cpu className="w-6 h-6 text-emerald-700" /> Digital Twin Crisis Simulator</h1>
        <p className="text-xs text-slate-500">Isolated SimPy + OR-Tools scenario sandbox comparing Original vs Disrupted vs AI Recovery. Never modifies live ERP records.</p>
      </div>

      {(clusterError || historyError) && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{clusterError || historyError}</p>}

      <div className="grid lg:grid-cols-3 gap-5">
        <Card>
          <form onSubmit={runCrisis} className="grid grid-cols-2 gap-2.5 text-xs">
            {isSuperAdmin && (
              <div className="col-span-2">
                <label htmlFor="crisis-cluster" className="block font-medium">Cluster</label>
                <select id="crisis-cluster" required disabled={running} value={clusterId} onChange={(event) => {
                  setSim(null);
                  setHistoryError('');
                  setClusterId(event.target.value);
                }} className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700">
                  <option value="">Select a cluster</option>
                  {clusters.map((cluster) => <option key={cluster._id} value={cluster._id}>{cluster.name}</option>)}
                </select>
              </div>
            )}
            <label className="col-span-2 block font-medium" htmlFor="crisis-name">Scenario name</label>
            <input id="crisis-name" className="col-span-2 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 dark:border-slate-700"
              required maxLength={120} value={controls.scenarioName}
              onChange={(event) => setControls({ ...controls, scenarioName: event.target.value })} />
            {[
              ['orderDemandUnits', 'Demand Units'],
              ['deadlineDays', 'Deadline (Days)'],
              ['machineBreakdownPercent', 'Machine Loss %'],
              ['artisanAbsencePercent', 'Absence %'],
              ['materialShortageUnits', 'Material Shortage'],
              ['supplierDelayDays', 'Supplier Delay (d)'],
              ['demandSurgeUnits', 'Demand Surge'],
              ['electricityOutageHoursPerDay', 'Power Outage (h/d)'],
              ['transportationDelayDays', 'Transport Delay (d)'],
              ['qualityRejectionPercent', 'Defect Rate %'],
            ].map(([k, lbl]) => (
              <div key={k}>
                <label className="block font-medium mb-1">{lbl}</label>
                <input type="number" value={controls[k]} onChange={(e) => setControls({ ...controls, [k]: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
              </div>
            ))}
            <div className="col-span-2 pt-2">
              <Button type="submit" disabled={running || (isSuperAdmin && !clusterId)} className="w-full"><Play className="w-4 h-4" /> {running ? 'Running simulation...' : 'Run Isolated Crisis Simulation'}</Button>
            </div>
          </form>
        </Card>

        {sim && (
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-sm">{sim.scenarioName}</h2>
              <div className="flex flex-wrap gap-2">
                <Badge variant="amber">Isolated Simulation Only</Badge>
                {sim.engineMode === 'deterministic_isolated_fallback' && <Badge>Estimated fallback</Badge>}
              </div>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sim.dailySeries || []}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="original" stroke="#64748b" strokeDasharray="4 4" name="Original Plan" />
                  <Line type="monotone" dataKey="disrupted" stroke="#e11d48" strokeWidth={2} name="Disrupted (No Recovery)" />
                  <Line type="monotone" dataKey="aiRecovery" stroke="var(--primary)" strokeWidth={2.5} name="AI Recovery Plan" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-stone-200 dark:border-zinc-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Scenario</th>
                    <th className="py-2 pr-3">Est. Days</th>
                    <th className="py-2 pr-3">Output</th>
                    <th className="py-2 pr-3">Add. Cost</th>
                    <th className="py-2 pr-3">Artisan Wages</th>
                    <th className="py-2 pr-3">Feasible</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-zinc-800">
                  {rows.map(([label, d]) => (
                    <tr key={label}>
                      <td className="py-2 pr-3 font-semibold">{label}</td>
                      <td className="py-2 pr-3">{d?.estimated_days ?? '-'}d</td>
                      <td className="py-2 pr-3">{d?.expected_output ?? '-'}</td>
                      <td className="py-2 pr-3">₹{(d?.additional_cost_inr || 0).toLocaleString('en-IN')}</td>
                      <td className="py-2 pr-3">₹{(d?.artisan_earnings_inr || 0).toLocaleString('en-IN')}</td>
                      <td className="py-2 pr-3"><Badge variant={d?.feasible ? 'emerald' : 'rose'}>{d?.feasible ? 'Yes' : 'No'}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---- 4. Explainable AI Decision Ledger ----
export function DecisionLedgerPage() {
  const [decisions, setDecisions] = useState([]);
  useEffect(() => { api.get('/ai-decisions').then((r) => setDecisions(r.data.data || [])); }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><FileSearch className="w-6 h-6 text-emerald-700" /> Explainable AI Decision Ledger</h1>
        <p className="text-xs text-slate-500">Auditable reasoning trace for every optimization & recovery recommendation. No fabricated confidence scores.</p>
      </div>
      <div className="space-y-4">
        {decisions.map((d) => (
          <Card key={d._id} className="space-y-3 text-xs">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-stone-200 dark:border-zinc-800 pb-2">
              <div>
                <Badge variant="emerald">{d.decisionId}</Badge> <strong className="ml-2 text-sm">{d.selectedRecommendation}</strong>
              </div>
              <Badge variant={d.approvalStatus === 'executed' ? 'emerald' : 'amber'}>{d.approvalStatus}</Badge>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              <div><strong>What happened:</strong> {d.whatHappened}</div>
              <div><strong>Why identified:</strong> {d.whyIdentified}</div>
              <div><strong>Optimization objective:</strong> {d.optimizationObjective}</div>
              <div><strong>Expected impact:</strong> {d.expectedProductionImpact} • {d.expectedArtisanIncomeImpact}</div>
              <div><strong>Assumptions:</strong> {(d.assumptions || []).join('; ')}</div>
              <div><strong>Remaining risks:</strong> {(d.remainingRisks || []).join('; ')}</div>
            </div>
            <div className="p-2.5 rounded-lg app-canvas dark:bg-zinc-900 text-slate-600 dark:text-zinc-300">
              <strong>Explanation:</strong> {d.explanation}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
