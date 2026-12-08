import React, { useEffect, useState } from 'react';
import ReactFlow, { Background, Controls } from 'reactflow';
import 'reactflow/dist/style.css';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { AlertTriangle, Download, GitBranch, Handshake, HeartHandshake, Radar, Recycle, TrendingUp } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';
import { exportQuotationPdf } from '../../utils/pdfExport';

// ---- 5. Artisan Livelihood Protection & Prosperity Dashboard ----
export function LivelihoodProtectionPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState({ forecasts: [], summary: {} });
  const [goalInput, setGoalInput] = useState(2500);
  const [hoursInput, setHoursInput] = useState(8);

  const load = () => api.get('/livelihood/forecast').then((r) => setData(r.data.data || { forecasts: [], summary: {} }));
  useEffect(() => { load(); }, []);

  const updateMyGoal = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/livelihood/preferences', {
        voluntaryWeeklyIncomeGoal: Number(goalInput),
        preferredWorkingHours: Number(hoursInput),
      });
      toast('Voluntary income goal & preferred hours updated', 'success');
      load();
    } catch {
      toast('Update failed', 'error');
    }
  };

  const respondOpportunity = async (taskId, decision) => {
    try {
      await api.post(`/livelihood/opportunities/${taskId}/respond`, { decision });
      toast(`Work opportunity ${decision === 'accept' ? 'accepted' : 'declined'}`, 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not respond to opportunity', 'error');
    }
  };

  const s = data.summary || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><HeartHandshake className="w-6 h-6 text-emerald-700" /> Artisan Livelihood Protection & Prosperity</h1>
        <p className="text-xs text-slate-500">Projected weekly/monthly earnings vs voluntary goals with income shortage alerts. Projections are non-guaranteed estimates.</p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <Card><div className="text-xs text-slate-500">Artisans Tracked</div><div className="text-2xl font-bold">{s.artisansCount ?? 0}</div></Card>
        <Card><div className="text-xs text-amber-600">Income Shortage Alerts</div><div className="text-2xl font-bold text-amber-600">{s.shortageAlertsCount ?? 0}</div></Card>
        <Card><div className="text-xs text-emerald-700">Avg Workload Utilization</div><div className="text-2xl font-bold text-emerald-700">{s.avgWorkloadPercent ?? 0}%</div></Card>
      </div>

      {user?.role === 'artisan' && (
        <Card>
          <form onSubmit={updateMyGoal} className="flex flex-wrap gap-3 items-end text-xs">
            <div>
              <label className="block font-medium mb-1">Voluntary Weekly Goal (₹)</label>
              <input type="number" min={0} value={goalInput} onChange={(e) => setGoalInput(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <div>
              <label className="block font-medium mb-1">Preferred Hours / Day</label>
              <input type="number" min={1} max={12} value={hoursInput} onChange={(e) => setHoursInput(e.target.value)} className="px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
            </div>
            <Button type="submit">Save My Preferences</Button>
          </form>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {(data.forecasts || []).slice(0, 12).map((f) => (
          <Card key={f.artisanId} className="space-y-2.5 text-xs">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-bold text-sm">{f.fullName}</div>
                <div className="text-slate-500">{f.clusterName} • Skills: {(f.skills || []).join(', ')}</div>
              </div>
              <Badge variant={f.shortageAlert ? 'amber' : 'emerald'}>
                {f.shortageAlert ? `Shortage -₹${f.incomeGapInr}` : 'Goal Met'}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg app-canvas dark:bg-zinc-900">
              <div>Projected/wk: <strong>₹{f.projectedWeeklyEarningsInr}</strong></div>
              <div>Goal/wk: <strong>₹{f.voluntaryWeeklyIncomeGoalInr}</strong></div>
              <div>Workload: <strong>{f.currentWorkloadPercent}%</strong></div>
            </div>
            {f.recommendedExtraTasks?.length > 0 && (
              <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1.5">
                <div className="text-emerald-700 dark:text-emerald-400">
                  Opportunity: <strong>{f.recommendedExtraTasks[0].title}</strong> (+₹{f.recommendedExtraTasks[0].potentialEarningsInr})
                </div>
                {user?.role === 'artisan' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => respondOpportunity(f.recommendedExtraTasks[0].taskId, 'accept')}>Accept</Button>
                    <Button size="sm" variant="outline" onClick={() => respondOpportunity(f.recommendedExtraTasks[0].taskId, 'decline')}>Decline</Button>
                  </div>
                )}
              </div>
            )}
            <div className="text-[11px] text-slate-400">Training: {(f.recommendedTraining || []).join(', ')}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---- 6. Rural Skill Graph (React Flow) ----
export function RuralSkillGraphPage() {
  const { toast } = useToast();
  const [graph, setGraph] = useState({ nodes: [], edges: [] });
  const [products, setProducts] = useState([]);
  const [selectedProd, setSelectedProd] = useState('');
  const [teamRes, setTeamRes] = useState(null);

  useEffect(() => {
    api.get('/skills/graph').then((r) => setGraph(r.data.data || { nodes: [], edges: [] }));
    api.get('/products').then((r) => setProducts(r.data.data || []));
  }, []);

  const matchTeam = async () => {
    try {
      const res = await api.post('/skills/match', { productId: selectedProd || products[0]?._id });
      setTeamRes(res.data.data);
      toast('Verified multi-skill team matched', 'success');
    } catch {
      toast('Team match failed', 'error');
    }
  };

  const grouped = { artisan: [], skill: [], product: [], machine: [] };
  (graph.nodes || []).forEach((n) => {
    if (grouped[n.type]) grouped[n.type].push(n);
  });

  const colX = { artisan: 40, skill: 320, product: 620, machine: 620 };
  const rfNodes = [];
  Object.entries(grouped).forEach(([type, list]) => {
    list.slice(0, 8).forEach((n, idx) => {
      const yOffset = type === 'machine' ? 280 + idx * 70 : 30 + idx * 72;
      rfNodes.push({
        id: n.id,
        position: { x: colX[type], y: yOffset },
        data: { label: `${type.toUpperCase()}: ${n.label}` },
        style: {
          fontSize: 11,
          padding: 8,
          borderRadius: 10,
          background: type === 'skill' ? '#ecfdf5' : type === 'machine' ? '#fffbeb' : '#ffffff',
          border: type === 'skill' ? '1.5px solid #059669' : '1px solid #cbd5e1',
        },
      });
    });
  });

  const visibleIds = new Set(rfNodes.map((n) => n.id));
  const rfEdges = (graph.edges || [])
    .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
    .map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label, style: { stroke: '#059669' } }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><GitBranch className="w-6 h-6 text-emerald-700" /> Rural Skill Graph</h1>
          <p className="text-xs text-slate-500">Interactive MongoDB graph of verified artisans, skills, machines, and products.</p>
        </div>
        <div className="flex gap-2 items-center">
          <select value={selectedProd} onChange={(e) => setSelectedProd(e.target.value)} className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white  text-xs">
            {products.slice(0, 10).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
          <Button size="sm" onClick={matchTeam}>Match Verified Team</Button>
        </div>
      </div>

      <Card className="h-[420px] p-0 overflow-hidden">
        <ReactFlow nodes={rfNodes} edges={rfEdges} fitView>
          <Background />
          <Controls />
        </ReactFlow>
      </Card>

      {teamRes && (
        <Card className="space-y-2 text-xs">
          <div className="font-bold text-sm">Recommended Team for {teamRes.productName}</div>
          <div className="grid sm:grid-cols-3 gap-2">
            {(teamRes.recommendedTeam || []).map((t, i) => (
              <div key={i} className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
                <div className="font-bold">{t.artisanName}</div>
                <div>Skill: {t.requiredSkill} • {t.clusterName}</div>
                <div className="text-slate-500">Quality: {t.qualityScore}% • Completed: {t.verifiedCompletedUnits} units</div>
              </div>
            ))}
          </div>
          {teamRes.skillGaps?.length > 0 && <div className="text-amber-600">Skill gaps detected: {teamRes.skillGaps.join(', ')}</div>}
        </Card>
      )}
    </div>
  );
}

// ---- 7. AI Circular Economy Marketplace ----
export function CircularMarketplacePage() {
  const { toast } = useToast();
  const [data, setData] = useState({ listings: [], exchangeRequests: [], sustainabilityMetrics: {} });

  const load = () => api.get('/circular-marketplace').then((r) => setData(r.data.data || { listings: [], exchangeRequests: [], sustainabilityMetrics: {} }));
  useEffect(() => { load(); }, []);

  const matchListing = async (listingId) => {
    try {
      await api.post('/circular-marketplace/match', { listingId });
      toast('Cross-village circular match generated!', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Match failed', 'error');
    }
  };

  const approveExchange = async (id) => {
    try {
      await api.post(`/circular-marketplace/requests/${id}/approve`);
      toast('Exchange approved and non-double-counting ledger updated', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Approval failed', 'error');
    }
  };

  const m = data.sustainabilityMetrics || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Recycle className="w-6 h-6 text-emerald-700" /> AI Circular Economy Marketplace</h1>
        <p className="text-xs text-slate-500">Cross-village scrap material exchange ledger. Distinguishes actual verified savings from estimated revenue.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><div className="text-xs text-slate-500">Waste Generated</div><div className="text-xl font-bold">{m.wasteGeneratedKg ?? 0} kg</div></Card>
        <Card><div className="text-xs text-emerald-700">Reused / Transferred</div><div className="text-xl font-bold text-emerald-700">{(m.wasteReusedKg ?? 0) + (m.wasteTransferredKg ?? 0)} kg ({m.materialRecoveryPercent ?? 0}%)</div></Card>
        <Card><div className="text-xs text-emerald-700">Actual Verified Revenue</div><div className="text-xl font-bold">₹{(m.actualAdditionalRevenueInr ?? 0).toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-sky-600">Estimated Exchange Potential</div><div className="text-xl font-bold">₹{(m.estimatedAdditionalRevenueInr ?? 0).toLocaleString('en-IN')}</div></Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {(data.listings || []).map((l) => (
          <Card key={l._id} className="space-y-2 text-xs">
            <div className="flex justify-between items-start">
              <div>
                <Badge variant="emerald">{l.listingCode}</Badge>
                <h3 className="font-bold text-sm mt-1">{l.title}</h3>
                <div className="text-slate-500">From: {l.sourceClusterId?.name} • Grade {l.qualityGrade} • {l.dimensions}</div>
              </div>
              <Badge variant={l.status === 'transferred' ? 'sky' : 'amber'}>{l.status}</Badge>
            </div>
            <div>Available: <strong>{l.availableKg} kg</strong> • Asking: ₹{l.askingPricePerKgInr}/kg</div>
            {l.availableKg > 0 && (
              <Button size="sm" onClick={() => matchListing(l._id)}>Find Best Receiving Village</Button>
            )}
          </Card>
        ))}
      </div>

      <Card className="space-y-3">
        <h2 className="font-semibold text-sm">Cross-Village Exchange Requests</h2>
        {(data.exchangeRequests || []).map((ex) => (
          <div key={ex._id} className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 text-xs flex flex-wrap justify-between items-center gap-2">
            <div>
              <strong>{ex.requestCode}</strong>: {ex.requestedKg} kg → {ex.receivingClusterId?.name} for <strong>{ex.targetProduct}</strong> ({ex.distanceKm} km, Transport ₹{ex.estimatedTransportCostInr}, Est. Revenue ₹{ex.estimatedAdditionalRevenueInr})
            </div>
            {ex.status === 'pending_approval' ? (
              <Button size="sm" onClick={() => approveExchange(ex._id)}>Approve Transfer</Button>
            ) : (
              <Badge variant="emerald">{ex.status}</Badge>
            )}
          </div>
        ))}
      </Card>
    </div>
  );
}

// ---- 8. Predictive Rural Disruption Radar ----
export function RiskRadarPage() {
  const { toast } = useToast();
  const [risks, setRisks] = useState([]);

  const load = (refresh = false) =>
    api.get('/risks', { params: refresh ? { refresh: 'true' } : {} }).then((r) => setRisks(r.data.data || []));

  useEffect(() => { load(true); }, []);

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Radar className="w-6 h-6 text-emerald-700" /> Predictive Rural Risk Radar</h1>
          <p className="text-xs text-slate-500">Explainable early-warning risk scoring distinguishing rule-based thresholds from statistical estimates.</p>
        </div>
        <Button size="sm" onClick={() => { load(true); toast('Risk radar refreshed from live ERP records', 'info'); }}>Scan ERP Risks</Button>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {risks.map((r) => (
          <Card key={r._id} className="space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-bold text-sm uppercase">{r.riskCategory.replace(/_/g, ' ')}</span>
              <Badge variant={r.severity === 'critical' || r.severity === 'high' ? 'rose' : 'amber'}>Score {r.riskScore}/100</Badge>
            </div>
            <div className="text-slate-500">{r.clusterId?.name} • Method: <code>{r.scoringMethod}</code> • Source: {r.dataSource}</div>
            <div><strong>Evidence:</strong> {r.supportingEvidence}</div>
            <div className="text-emerald-700 dark:text-emerald-400"><strong>Preventive Action:</strong> {r.recommendedPreventiveAction}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ---- 9. AI Order Negotiation Intelligence ----
export function OrderNegotiationPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [clusters, setClusters] = useState([]);
  const [clusterId, setClusterId] = useState('');
  const [clusterError, setClusterError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    const controller = new AbortController();
    api.get('/clusters', { signal: controller.signal })
      .then(({ data }) => setClusters(data.data))
      .catch(() => { if (!controller.signal.aborted) setClusterError('Could not load clusters. Refresh to retry.'); });
    return () => controller.abort();
  }, [isSuperAdmin]);
  const [form, setForm] = useState({ productName: 'Handloom Cotton Kurta', quantity: 1000, targetDeadlineDays: 10, targetProfitMarginPercent: 20, agreedArtisanWagePerUnit: 150 });
  const [scenarios, setScenarios] = useState([]);

  const load = () => api.get('/quotations').then((r) => setScenarios(r.data.data || []));
  useEffect(() => { load(); }, []);

  const generate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/quotations/simulate', { ...form, ...(isSuperAdmin ? { clusterId } : {}) });
      toast('Generated 3 quotation options preserving 100% artisan wages', 'success');
      load();
    } catch (error) {
      toast(error.response?.data?.message || 'Could not generate quotations.', 'error');
    }
  };

  const approve = async (id, label) => {
    await api.patch(`/quotations/${id}/approve`, { status: 'approved', selectedOptionLabel: label });
    toast(`Approved ${label} for customer dispatch`, 'success');
    load();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Handshake className="w-6 h-6 text-emerald-700" /> AI Order Negotiation Studio</h1>
        <p className="text-xs text-slate-500">Generates Express, Standard, and Economy quotations without sacrificing agreed artisan wages.</p>
      </div>

      <Card>
        <form onSubmit={generate} className="grid sm:grid-cols-5 gap-3 items-end text-xs">
          {isSuperAdmin && (
            <div className="sm:col-span-5">
              <label htmlFor="quotation-cluster" className="block font-medium mb-1">Cluster</label>
              <select id="quotation-cluster" required value={clusterId} onChange={(event) => setClusterId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 dark:border-slate-700">
                <option value="">Select a cluster</option>
                {clusters.map((cluster) => <option key={cluster._id} value={cluster._id}>{cluster.name}</option>)}
              </select>
              {clusterError && <p role="alert" className="mt-1 text-red-600">{clusterError}</p>}
            </div>
          )}
          <div>
            <label className="block font-medium mb-1">Product</label>
            <input value={form.productName} onChange={(e) => setForm({ ...form, productName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
          </div>
          <div>
            <label className="block font-medium mb-1">Quantity</label>
            <input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
          </div>
          <div>
            <label className="block font-medium mb-1">Deadline (Days)</label>
            <input type="number" value={form.targetDeadlineDays} onChange={(e) => setForm({ ...form, targetDeadlineDays: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
          </div>
          <div>
            <label className="block font-medium mb-1">Protected Wage (₹/u)</label>
            <input type="number" value={form.agreedArtisanWagePerUnit} onChange={(e) => setForm({ ...form, agreedArtisanWagePerUnit: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent" />
          </div>
          <Button type="submit" disabled={isSuperAdmin && !clusterId}>Generate 3 Quotes</Button>
        </form>
      </Card>

      {scenarios.slice(0, 3).map((sc) => (
        <Card key={sc._id} className="space-y-3">
          <div className="flex justify-between items-center">
            <div className="font-bold text-sm">{sc.quotationCode} — {sc.productName} ({sc.quantity} units)</div>
            <div className="flex items-center gap-2">
              <Badge variant={sc.approvalStatus === 'approved' || sc.approvalStatus === 'customer_confirmed' ? 'emerald' : 'amber'}>{sc.approvalStatus}</Badge>
              <Button size="sm" variant="outline" onClick={() => exportQuotationPdf(sc)}>
                <Download className="w-3.5 h-3.5" /> PDF
              </Button>
            </div>
          </div>
          <div className="grid md:grid-cols-3 gap-3 text-xs">
            {(sc.options || []).map((opt) => (
              <div key={opt.optionLabel} className="p-3 rounded-xl border border-stone-200 dark:border-zinc-800 space-y-1.5">
                <div className="font-bold text-emerald-700 dark:text-emerald-400">{opt.optionLabel} • {opt.deliveryDays} Days</div>
                <div>Sell Price: <strong>₹{opt.recommendedSellingPricePerUnit}/unit</strong> (Min Viable ₹{opt.minimumViablePricePerUnit})</div>
                <div>Total Quote: <strong>₹{opt.totalQuoteAmountInr.toLocaleString('en-IN')}</strong></div>
                <div>Profit: <strong>₹{opt.expectedProfitInr.toLocaleString('en-IN')}</strong> ({opt.profitMarginPercent}%)</div>
                <div className="text-emerald-700">Artisan Wages Protected: ₹{opt.artisanWagesPreservedInr.toLocaleString('en-IN')}</div>
                {sc.approvalStatus === 'pending_approval' && (
                  <Button size="sm" className="w-full mt-2" onClick={() => approve(sc._id, opt.optionLabel)}>Approve {opt.optionLabel.split(' ')[1]}</Button>
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

// ---- 10. Rural Impact Intelligence Dashboard ----
export function ImpactIntelligencePage() {
  const [impact, setImpact] = useState(null);
  useEffect(() => { api.get('/impact').then((r) => setImpact(r.data.data)); }, []);

  const downloadReport = () => {
    if (!impact) return;
    const blob = new Blob([JSON.stringify(impact, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GramaForge-AI-Impact-Report.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!impact) return null;
  const m = impact.metrics;

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><TrendingUp className="w-6 h-6 text-emerald-700" /> Rural Impact Intelligence Dashboard</h1>
          <p className="text-xs text-slate-500">Live social, financial, and sustainability metrics computed from MongoDB records.</p>
        </div>
        <Button variant="outline" onClick={downloadReport}><Download className="w-4 h-4" /> Export Impact Report</Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><div className="text-xs text-slate-500">Artisans Receiving Work</div><div className="text-2xl font-bold">{m.artisansReceivingWork}</div></Card>
        <Card><div className="text-xs text-emerald-700">Actual Artisan Earnings</div><div className="text-2xl font-bold text-emerald-700">₹{m.totalActualArtisanEarningsInr.toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-slate-500">Disruptions Resolved</div><div className="text-2xl font-bold">{m.disruptionsResolved}</div><div className="text-[11px] text-emerald-600">Est. Loss Avoided ₹{m.estimatedLossesAvoidedInr.toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-slate-500">Waste Reused / Savings</div><div className="text-2xl font-bold">{m.materialWasteReusedKg} kg</div><div className="text-[11px] text-emerald-600">Verified ₹{m.verifiedFinancialSavingsInr.toLocaleString('en-IN')}</div></Card>
      </div>

      <Card>
        <h2 className="font-semibold text-sm mb-3">Baseline vs OR-Tools Optimized vs Actual Outcomes (%)</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={impact.comparisonSeries}>
              <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="fulfillmentRate" fill="var(--primary)" name="Fulfillment %" />
              <Bar dataKey="capacityUtilization" fill="var(--warning)" name="Utilization %" />
              <Bar dataKey="earningsIndex" fill="#0ea5e9" name="Earnings Index" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
