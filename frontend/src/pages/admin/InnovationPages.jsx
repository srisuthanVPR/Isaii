import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Bot, CheckCircle2, Coins, Cpu, Download, GitBranch, Play, Recycle } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button, Skeleton } from '../../components/ui/Primitives';

export function ProfitSimulatorPage() {
  const { toast } = useToast();
  const [params, setParams] = useState({
    quantity: 1000,
    sellingPricePerUnit: 520,
    rawMaterialCostPerUnit: 175,
    laborCostPerUnit: 150,
    transportationTotal: 8500,
    electricityTotal: 4200,
    packagingPerUnit: 18,
    wastagePercent: 4,
    overheadPercent: 6,
  });
  const [result, setResult] = useState(null);

  const runSim = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await api.post('/simulation/profit', params);
      setResult(res.data.data);
    } catch {
      toast('Simulation failed', 'error');
    }
  };

  useEffect(() => { runSim(); }, []);

  const downloadQuotation = () => {
    if (!result) return;
    const text = `GRAMAFORGE AI QUOTATION\nQuantity: ${result.quantity}\nUnit Price: INR ${result.sellingPricePerUnit}\nExpected Revenue: INR ${result.expectedRevenue}\nTotal Manufacturing Cost: INR ${result.totalManufacturingCost}\nEstimated Profit: INR ${result.estimatedProfit} (${result.profitMarginPercent}%)\nRecommendations:\n- ${result.recommendations.join('\n- ')}`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GramaForge-Quotation-${result.quantity}units.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Coins className="w-5 h-5 text-emerald-600" /> AI Profit & Quotation Simulator</h1>
          <p className="text-xs text-slate-500">Deterministic cost, margin, and quotation modeling before order acceptance.</p>
        </div>
        {result && (
          <Button variant="outline" onClick={downloadQuotation}><Download className="w-4 h-4" /> Download Quotation</Button>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <form onSubmit={runSim} className="grid grid-cols-2 gap-3">
            {[
              ['quantity', 'Order Quantity'],
              ['sellingPricePerUnit', 'Selling Price / Unit (₹)'],
              ['rawMaterialCostPerUnit', 'Raw Material / Unit (₹)'],
              ['laborCostPerUnit', 'Labour Cost / Unit (₹)'],
              ['transportationTotal', 'Transport Total (₹)'],
              ['electricityTotal', 'Electricity Total (₹)'],
              ['packagingPerUnit', 'Packaging / Unit (₹)'],
              ['wastagePercent', 'Estimated Wastage (%)'],
              ['overheadPercent', 'Overhead (%)'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-medium mb-1">{label}</label>
                <input
                  type="number"
                  value={params[key]}
                  onChange={(e) => setParams({ ...params, [key]: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm"
                />
              </div>
            ))}
            <div className="col-span-2 pt-2">
              <Button type="submit" className="w-full">Recalculate Profitability</Button>
            </div>
          </form>
        </Card>

        {result && (
          <Card className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                <div className="text-xs text-slate-500">Expected Revenue</div>
                <div className="text-xl font-bold">₹{result.expectedRevenue.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                <div className="text-xs text-slate-500">Total Cost (₹{result.costPerUnit}/unit)</div>
                <div className="text-xl font-bold">₹{result.totalManufacturingCost.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50">
                <div className="text-xs text-emerald-700 dark:text-emerald-300">Estimated Profit</div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">₹{result.estimatedProfit.toLocaleString('en-IN')}</div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50">
                <div className="text-xs text-emerald-700 dark:text-emerald-300">Profit Margin</div>
                <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{result.profitMarginPercent}%</div>
              </div>
            </div>
            <div className="text-xs space-y-1 border-t border-slate-200 dark:border-zinc-800 pt-3">
              <div>Raw Material: ₹{result.rawMaterialExpenses.toLocaleString('en-IN')} • Labour: ₹{result.labourCharges.toLocaleString('en-IN')}</div>
              <div>Wastage: ₹{result.estimatedWastage.toLocaleString('en-IN')} • Overhead: ₹{result.productionOverhead.toLocaleString('en-IN')}</div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">Recommendations:</div>
              {result.recommendations.map((rec, i) => (
                <div key={i} className="text-xs p-2 rounded bg-slate-50 dark:bg-zinc-800/60">{rec}</div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

export function CollaborationPage() {
  const { toast } = useToast();
  const [collabs, setCollabs] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');

  const load = async () => {
    const [colRes, cluRes, ordRes] = await Promise.all([
      api.get('/collaboration'),
      api.get('/clusters?publicOnly=true'),
      api.get('/orders'),
    ]);
    setCollabs(colRes.data.data || []);
    setClusters(cluRes.data.data || []);
    setOrders(ordRes.data.data || []);
  };
  useEffect(() => { load(); }, []);

  const generateMatch = async () => {
    if (!selectedOrderId) return toast('Select an order first', 'warning');
    try {
      const res = await api.post('/collaboration/recommend', { orderId: selectedOrderId });
      toast(res.data.message, 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Collaboration match failed', 'error');
    }
  };

  const decide = async (id, decision) => {
    try {
      await api.patch(`/collaboration/${id}/approve`, { decision });
      toast(`Collaboration ${decision}`, 'success');
      load();
    } catch {
      toast('Approval failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><GitBranch className="w-5 h-5 text-emerald-600" /> AI Inter-Village Collaboration Network</h1>
        <p className="text-xs text-slate-500">OR-Tools + Haversine capacity sharing across village clusters without exposing private customer/artisan PII.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select value={selectedOrderId} onChange={(e) => setSelectedOrderId(e.target.value)} className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select order to evaluate overflow distribution...</option>
              {orders.map((o) => <option key={o._id} value={o._id}>{o.orderNumber} — {o.productName} ({o.quantity} units)</option>)}
            </select>
            <Button onClick={generateMatch}>Find Partner Clusters</Button>
          </div>

          <div className="space-y-3">
            {collabs.map((c) => (
              <div key={c._id} className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <span className="font-bold text-sm">{c.requestNumber}</span> — {c.productName} ({c.totalOrderQuantity} units)
                  </div>
                  <Badge variant={c.status === 'approved' ? 'emerald' : 'amber'}>{c.status}</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-zinc-400">{c.aiExplanation}</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {(c.allocations || []).map((a) => (
                    <div key={a._id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 text-xs">
                      <div className="font-semibold">{a.partnerClusterId?.name || 'Partner'} ({a.allocatedQuantity} units)</div>
                      <div className="text-slate-500">{a.distanceKm} km • Match {a.matchScore}% • Payout ₹{a.totalPayoutAmount?.toLocaleString('en-IN')}</div>
                    </div>
                  ))}
                </div>
                {c.status === 'pending_approval' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => decide(c._id, 'approved')}>Approve Collaboration</Button>
                    <Button size="sm" variant="danger" onClick={() => decide(c._id, 'rejected')}>Reject</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Simple Geographic Cluster Network Map */}
        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Tamil Nadu Cluster Map (Coordinates)</h2>
          <div className="relative h-64 rounded-xl bg-emerald-50/70 dark:bg-zinc-900 border border-emerald-200 dark:border-zinc-800 overflow-hidden p-3">
            {clusters.map((cl) => {
              const xPct = Math.min(88, Math.max(10, ((cl.location?.lng - 76.5) / 4.0) * 100));
              const yPct = Math.min(85, Math.max(12, ((13.5 - cl.location?.lat) / 4.5) * 100));
              return (
                <div
                  key={cl._id}
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <div className="w-3.5 h-3.5 rounded-full bg-emerald-600 ring-4 ring-emerald-200 dark:ring-emerald-900" />
                  <span className="mt-1 px-1.5 py-0.5 rounded bg-white/90 dark:bg-charcoal-900 text-[10px] font-semibold shadow-sm whitespace-nowrap">
                    {cl.village} ({cl.dailyCapacityUnits}/d)
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500">Haversine distances computed dynamically between cluster lat/lng coordinates.</p>
        </Card>
      </div>
    </div>
  );
}

export function WasteToWealthPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [data, setData] = useState({ materials: [], recommendations: [], summary: {} });
  const [clusters, setClusters] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    clusterId: '', materialType: 'cotton_scraps', name: 'Organic Cotton Cutting Scraps', quantityKg: 40, reusableKg: 35,
  });

  const load = () => api.get('/waste')
    .then((r) => setData(r.data.data))
    .catch((err) => toast(err.response?.data?.message || 'Could not load waste records. Try refreshing the page.', 'error'));

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!isSuperAdmin) return;
    api.get('/clusters').then((r) => setClusters(r.data.data))
      .catch(() => toast('Could not load clusters. Try refreshing the page.', 'error'));
  }, [isSuperAdmin]);

  const logWaste = async (e) => {
    e.preventDefault();
    if (saving) return;
    const { clusterId, quantityKg, reusableKg, ...fields } = form;
    if (Number(reusableKg) > Number(quantityKg)) {
      toast('Reusable weight cannot exceed total waste weight.', 'error');
      return;
    }
    setSaving(true);
    try {
      const { data: result } = await api.post('/waste', {
        ...fields,
        ...(isSuperAdmin ? { clusterId } : {}),
        quantityKg: Number(quantityKg),
        reusableKg: Number(reusableKg),
      });
      toast(result.message, 'success');
      await load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not confirm the waste record. Refresh the list before retrying.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const s = data.summary || {};

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Recycle className="w-5 h-5 text-emerald-600" /> AI Waste-to-Wealth & Sustainability</h1>
        <p className="text-xs text-slate-500">Distinguishes verified savings from estimated upcycling opportunities matched to cluster skills.</p>
      </div>

      <div className="grid sm:grid-cols-4 gap-4">
        <Card><div className="text-xs text-slate-500">Reusable Waste</div><div className="text-xl font-bold">{s.totalAvailableWasteKg ?? 0} kg</div></Card>
        <Card><div className="text-xs text-slate-500">Utilized Waste</div><div className="text-xl font-bold">{s.totalUtilizedKg ?? 0} kg</div></Card>
        <Card><div className="text-xs text-emerald-600">Verified Savings</div><div className="text-xl font-bold text-emerald-600">₹{(s.verifiedSavingsInr ?? 0).toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-sky-600">Estimated Potential</div><div className="text-xl font-bold text-sky-600">₹{(s.estimatedPotentialIncomeInr ?? 0).toLocaleString('en-IN')}</div></Card>
      </div>

      <Card>
        <form onSubmit={logWaste} className="grid sm:grid-cols-3 gap-3 items-end">
          {isSuperAdmin && (
            <label className="block text-xs font-medium">
              Cluster
              <select required value={form.clusterId} onChange={(e) => setForm({ ...form, clusterId: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                <option value="">Select a cluster</option>
                {clusters.map((cluster) => <option key={cluster._id} value={cluster._id}>{cluster.name}</option>)}
              </select>
            </label>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Material Type</label>
            <select value={form.materialType} onChange={(e) => setForm({ ...form, materialType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="cotton_scraps">Cotton Scraps</option>
              <option value="silk_scraps">Silk Scraps</option>
              <option value="small_fabric_pieces">Small Fabric Pieces</option>
              <option value="coconut_coir">Coconut Coir</option>
              <option value="wood_scraps">Wood Scraps</option>
              <option value="yarn_ends">Yarn Ends</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Description</label>
            <input maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <label className="block text-xs font-medium">
            Total waste (kg)
            <input required type="number" min="0.001" step="any" value={form.quantityKg} onChange={(e) => setForm({ ...form, quantityKg: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </label>
          <div>
            <label className="block text-xs font-medium mb-1">Reusable (kg)</label>
            <input required type="number" min={0} step="any" max={form.quantityKg} value={form.reusableKg} onChange={(e) => setForm({ ...form, reusableKg: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Recording?' : 'Record Waste'}</Button>
        </form>
      </Card>

      {data.materials.length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-sm font-semibold">Recent waste records</h2>
          <div className="divide-y divide-slate-200 dark:divide-zinc-700">
            {data.materials.slice(0, 5).map((material) => (
              <div key={material._id} className="flex flex-wrap justify-between gap-2 py-2 text-xs">
                <span className="font-medium">{material.name}</span>
                <span>{material.reusableKg} kg reusable / {material.quantityKg} kg total</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {(data.recommendations || []).map((rec) => (
          <Card key={rec._id} className="space-y-2">
            <div className="flex justify-between items-start">
              <h3 className="font-bold text-sm">{rec.recommendedProduct}</h3>
              <Badge variant={rec.savingsClassification === 'verified' ? 'emerald' : 'sky'}>{rec.savingsClassification}</Badge>
            </div>
            <div className="text-xs text-slate-600 dark:text-zinc-400">
              Output: <strong>{rec.producibleQuantity} units</strong> • Est. Cost ₹{rec.estimatedManufacturingCost} • Est. Selling ₹{rec.estimatedSellingPrice} • Potential Profit <strong>₹{rec.potentialProfit}</strong>
            </div>
            <div className="text-[11px] text-slate-500">{rec.rationale}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DigitalTwinPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [clusters, setClusters] = useState([]);
  const [clusterId, setClusterId] = useState('');
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!isSuperAdmin) return;
    api.get('/clusters').then((r) => setClusters(r.data.data))
      .catch(() => toast('Could not load clusters. Try refreshing the page.', 'error'));
  }, [isSuperAdmin]);
  const [params, setParams] = useState({
    simulationName: 'Peak Festival Demand Stress Test',
    artisanCount: 12,
    demandUnits: 1000,
    availableMaterialUnits: 950,
    dailyCapacityPerArtisan: 10,
    machineAvailabilityPercent: 92,
    artisanAbsenceRatePercent: 8,
    delayProbabilityPercent: 10,
    materialShortageUnits: 50,
    defectRatePercent: 4,
    deliveryDeadlineDays: 10,
  });
  const [latest, setLatest] = useState(null);
  const [scenarios, setScenarios] = useState([]);
  const [comparisonId, setComparisonId] = useState('');
  const comparison = scenarios.find((scenario) => scenario._id === comparisonId);
  const stageDetails = latest ? [
    ['Material intake', latest.parameters?.availableMaterialUnits, ' units available in the scenario'],
    ['Production', latest.parameters?.artisanCount, ' artisans assigned in the scenario'],
    ['Quality and dispatch', latest.simulatedResult?.expectedOutput, ' units expected to be completed'],
  ] : [];

  const runSim = async (e) => {
    if (e) e.preventDefault();
    if (running) return;
    setRunning(true);
    try {
      const res = await api.post('/simulation/digital-twin', { ...params, ...(isSuperAdmin ? { clusterId } : {}) });
      setLatest(res.data.data);
      setScenarios((existing) => [res.data.data, ...existing].slice(0, 30));
      setComparisonId('');
      toast('Digital twin simulation completed.', 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not confirm the simulation. Refresh before retrying.', 'error');
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    api.get('/simulation/digital-twin').then((r) => {
      const saved = r.data.data || [];
      setScenarios((existing) => existing.length ? existing : saved);
      setLatest((selected) => selected || saved[0] || null);
    }).catch(() => toast('Could not load recent simulations.', 'error'));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Cpu className="w-5 h-5 text-emerald-600" /> Manufacturing Digital Twin (SimPy)</h1>
        <p className="text-xs text-slate-500">Compare production scenarios. Results are simulated and saved separately from inventory and production records.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <Card>
          <form onSubmit={runSim} className="grid grid-cols-2 gap-3">
            {isSuperAdmin && (
              <label className="col-span-2 block text-xs font-medium">
                Cluster
                <select required value={clusterId} onChange={(e) => setClusterId(e.target.value)} className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
                  <option value="">Select a cluster</option>
                  {clusters.map((cluster) => <option key={cluster._id} value={cluster._id}>{cluster.name}</option>)}
                </select>
              </label>
            )}
            <label className="col-span-2 text-xs font-medium">
              Scenario name
              <input required maxLength={120} value={params.simulationName}
                onChange={(event) => setParams({ ...params, simulationName: event.target.value })}
                className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-sm" />
            </label>
            {[
              ['artisanCount', 'Artisans'],
              ['demandUnits', 'Demand Units'],
              ['availableMaterialUnits', 'Material Units'],
              ['dailyCapacityPerArtisan', 'Cap / Artisan / Day'],
              ['machineAvailabilityPercent', 'Machine Avail %'],
              ['artisanAbsenceRatePercent', 'Absence Rate %'],
              ['defectRatePercent', 'Defect Rate %'],
              ['delayProbabilityPercent', 'Delay probability %'],
              ['materialShortageUnits', 'Material shortage units'],
              ['deliveryDeadlineDays', 'Deadline (Days)'],
            ].map(([k, lbl]) => (
              <div key={k}>
                <label htmlFor={`twin-${k}`} className="block text-xs font-medium mb-1">{lbl}</label>
                <input id={`twin-${k}`} type="number" required min={0} step={k.endsWith('Percent') ? 'any' : 1} value={params[k]} onChange={(e) => setParams({ ...params, [k]: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
              </div>
            ))}
            <div className="col-span-2 pt-2">
              <Button type="submit" disabled={running} className="w-full"><Play className="w-4 h-4" /> {running ? 'Running simulation?' : 'Run Simulation'}</Button>
            </div>
          </form>
        </Card>

        {latest && (
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2 className="font-bold text-sm">{latest.simulationName}</h2>
              <div className="flex gap-2">
                <Badge variant="sky">{latest.engineMode}</Badge>
                <Badge variant={latest.simulatedResult?.deadlineRisk === 'Low' ? 'emerald' : 'rose'}>
                  Risk: {latest.simulatedResult?.deadlineRisk}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                <div>Simulated Days</div>
                <strong className="text-base">{latest.simulatedResult?.estimatedDays}d (vs {latest.baselinePlan?.estimatedDays}d)</strong>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                <div>Expected Output</div>
                <strong className="text-base">{latest.simulatedResult?.expectedOutput} units</strong>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                <div>Est. Expenses</div>
                <strong className="text-base">₹{(latest.simulatedResult?.estimatedExpenses || 0).toLocaleString('en-IN')}</strong>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50">
                <div>Expected Profit</div>
                <strong className="text-base text-emerald-700 dark:text-emerald-300">₹{(latest.simulatedResult?.expectedProfit || 0).toLocaleString('en-IN')}</strong>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium">
                Saved scenario
                <select value={latest._id} onChange={(e) => {
                  setLatest(scenarios.find((scenario) => scenario._id === e.target.value));
                  setComparisonId('');
                }} className="mt-1 w-full rounded-lg border p-2 text-sm">
                  {scenarios.map((scenario) => <option key={scenario._id} value={scenario._id}>{scenario.simulationName}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium">
                Compare with
                <select value={comparisonId} onChange={(e) => setComparisonId(e.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm">
                  <option value="">Baseline only</option>
                  {scenarios.filter((scenario) => scenario._id !== latest._id && scenario.clusterId === latest.clusterId)
                    .map((scenario) => <option key={scenario._id} value={scenario._id}>{scenario.simulationName}</option>)}
                </select>
              </label>
            </div>
            <ol aria-label="Simulated material and production flow" className="grid gap-2 sm:grid-cols-3">
              {stageDetails.map(([title, value, unit]) => (
                <li key={title} className="app-canvas rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">{title}</summary>
                    <p className="mt-2 text-xs text-slate-500">{value ?? 'Unavailable'}{value != null && unit}</p>
                  </details>
                </li>
              ))}
            </ol>
            {comparison && (
              <p className="app-canvas rounded-lg p-3 text-sm">
                <strong>{comparison.simulationName}</strong> projected {comparison.simulatedResult?.expectedOutput ?? 'an unavailable number of'} units in {comparison.simulatedResult?.estimatedDays ?? 'an unavailable number of'} days.
              </p>
            )}
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={latest.simulatedResult?.dailyProgressSeries || []}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="baselineCumulative" stroke="var(--muted)" strokeDasharray="4 4" name="Baseline Plan" />
                  <Line type="monotone" dataKey="simulatedCumulative" stroke="var(--primary)" strokeWidth={2} name="Simulated Plan" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {latest.simulatedResult?.bottlenecks?.length > 0 && (
              <div className="text-xs space-y-1">
                <strong>Bottlenecks & Corrective Actions:</strong>
                {latest.simulatedResult.bottlenecks.map((b, i) => <div key={i} className="text-amber-600">• {b}</div>)}
                {latest.simulatedResult.recommendedActions?.map((a, i) => <div key={i} className="text-emerald-600">✓ {a}</div>)}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

export function AgentControlCentrePage() {
  const { toast } = useToast();
  const [overview, setOverview] = useState({ agents: [], logs: [], recommendations: [], aiServiceHealth: {} });
  const [approvals, setApprovals] = useState([]);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [forecast, setForecast] = useState(null);
  const [forecastBusy, setForecastBusy] = useState(false);
  const [forecastError, setForecastError] = useState('');

  const loadForecast = async () => {
    setForecastBusy(true);
    setForecastError('');
    try {
      const { data } = await api.get('/analytics/demand-forecast');
      setForecast(data.data);
    } catch (err) {
      setForecastError(err.response?.data?.message || 'Could not load the demand forecast.');
    } finally {
      setForecastBusy(false);
    }
  };
  const demandSeries = forecast ? [
    ...forecast.history.map(({ month, orders }) => ({ month, observed: orders })),
    ...forecast.forecast.map(({ month, orders }) => ({ month, predicted: orders })),
  ] : [];

  const load = async () => {
    setLoadError('');
    try {
      const [agRes, appRes] = await Promise.all([api.get('/agents'), api.get('/approvals')]);
      setOverview(agRes.data.data);
      setApprovals(appRes.data.data || []);
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Agent status and recommendations could not be loaded.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const triggerAgents = async () => {
    setRunning(true);
    try {
      await api.post('/agents/execute', { triggerEvent: 'admin_control_centre_trigger' });
      toast('Multi-agent workflow executed', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'The agent cycle could not be completed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const decideApproval = async (id, status) => {
    try {
      await api.patch(`/approvals/${id}`, { status });
      toast(`Approval ${status}`, 'success');
      load();
    } catch {
      toast('Decision failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Bot className="w-5 h-5 text-emerald-600" /> Multi-Agent AI Control Centre</h1>
          <p className="text-xs text-slate-500">
            LangGraph orchestrated agents • Python AI Service: <strong>{overview.aiServiceHealth?.authenticated
              ? 'Online and authenticated'
              : overview.aiServiceHealth?.online
                ? 'Online, authentication unavailable'
                : overview.aiServiceHealth?.online === false ? 'Unavailable (backend fallback active)' : 'Checking service status'}</strong>
          </p>
        </div>
        <Button onClick={triggerAgents} disabled={running}>
          <Play className="w-4 h-4" /> {running ? 'Running Agents...' : 'Execute Multi-Agent Cycle'}
        </Button>
      </div>

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold">AI workflows</h2>
        <nav aria-label="AI workflows" className="flex flex-wrap gap-2">
          {[
            ['Production optimization', '/admin/production'],
            ['Inventory forecast', '/admin/inventory'],
            ['Quality analysis', '/admin/quality'],
            ['Waste reuse', '/admin/waste'],
            ['Delivery estimates', '/admin/orders'],
            ['Self-healing', '/admin/self-healing'],
          ].map(([label, to]) => (
            <Link key={to} to={to} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:border-emerald-600 dark:border-slate-700">{label}</Link>
          ))}
        </nav>
      </Card>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Order demand forecast</h2>
          <Button size="sm" variant="outline" onClick={loadForecast} disabled={forecastBusy}>
            {forecastBusy ? 'Forecasting?' : 'Forecast order demand'}
          </Button>
        </div>
        {forecastError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{forecastError}</p>}
        {forecastBusy && <div role="status" aria-label="Loading demand forecast"><Skeleton className="h-36" /></div>}
        {!forecastBusy && !forecastError && forecast?.status === 'insufficient_history' && (
          <p className="text-sm text-slate-500">A forecast needs orders from at least two completed months.</p>
        )}
        {!forecastBusy && !forecastError && forecast?.status === 'ready' && (
          <>
            <p className="text-xs text-slate-500">{forecast.note}</p>
            <div className="h-52 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={demandSeries}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Line dataKey="observed" name="Observed orders" stroke="var(--primary)" />
                  <Line dataKey="predicted" name="Forecast orders" stroke="var(--secondary)" strokeDasharray="4 4" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>
      {loading && <div role="status" aria-label="Loading agents"><Skeleton className="h-32" /></div>}
      {loadError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{loadError} <Button size="sm" variant="outline" onClick={load}>Retry</Button></p>}
      {!loading && !loadError && (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Agent recommendations</h2>
          {overview.recommendations.length === 0 && <p className="text-sm text-slate-500">No recommendations yet. Run an agent cycle to evaluate current operations.</p>}
          {overview.recommendations.map((recommendation) => (
            <details key={recommendation._id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <summary className="cursor-pointer text-sm font-medium">{recommendation.title}</summary>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{recommendation.description}</p>
              <div className="mt-2 flex gap-2">
                <Badge>{recommendation.status}</Badge>
                {recommendation.requiresApproval && <Badge variant="amber">Approval required</Badge>}
              </div>
            </details>
          ))}
        </Card>
      )}

      {overview.aiServiceHealth && overview.aiServiceHealth.online === false && (
        <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200">
          Python AI microservice is currently unavailable ({overview.aiServiceHealth.error || 'offline'}). Core ERP operations continue using safe backend deterministic fallbacks.
        </Card>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(overview.agents || []).map((ag) => (
          <Card key={ag._id} className="space-y-2">
            <div className="flex justify-between items-start">
              <div className="font-bold text-sm">{ag.name}</div>
              <Badge variant={ag.status === 'error' ? 'rose' : 'emerald'}>{ag.status}</Badge>
            </div>
            <p className="text-xs text-slate-600 dark:text-zinc-400">{ag.currentTask}</p>
            <div className="flex justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-zinc-800">
              <span>Runs: {ag.executionCount}</span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Human-in-the-Loop Approval Queue</h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {approvals.map((ap) => (
              <div key={ap._id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold">{ap.title}</span>
                  <Badge variant={ap.status === 'approved' ? 'emerald' : ap.status === 'rejected' ? 'rose' : 'amber'}>{ap.status}</Badge>
                </div>
                <p className="text-slate-500">{ap.description}</p>
                {ap.status === 'pending' && (
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" onClick={() => decideApproval(ap._id, 'approved')}><CheckCircle2 className="w-3.5 h-3.5" /> Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => decideApproval(ap._id, 'rejected')}>Reject</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Recent Agent Execution Logs</h2>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(overview.logs || []).slice(0, 15).map((log) => (
              <div key={log._id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-zinc-800/60 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold">{log.agentName}</span>
                  <span className="text-slate-400">{new Date(log.createdAt).toLocaleTimeString('en-IN')}</span>
                </div>
                <div>{log.summary}</div>
                <div className="text-[11px] text-slate-500">Mode: {log.operatingMode}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
