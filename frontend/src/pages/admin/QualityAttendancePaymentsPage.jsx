import React, { useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, RotateCcw, Users, HandCoins, Upload, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';
import { LivelihoodProtectionPage } from '../innovations/PriorityTwoThreePages';
import { exportPayslipPdf } from '../../utils/pdfExport';

export function QualityInspectionAdminPage() {
  const { toast } = useToast();
  const [reports, setReports] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const load = () => {
    api.get('/quality').then((r) => setReports(r.data.data || []));
    api.get('/quality/analytics').then((r) => setAnalytics(r.data.data || null)).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const decide = async (id, humanDecision) => {
    try {
      await api.patch(`/quality/${id}/review`, { humanDecision });
      toast(`Inspection marked ${humanDecision}`, 'success');
      load();
    } catch {
      toast('Decision failed', 'error');
    }
  };

  const uploadPostRepair = async (id, file) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      await api.post(`/quality/${id}/post-repair`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast('Post-repair photo submitted for final approval', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not upload the repair photo. Use a JPEG, PNG, or WebP up to 3 MB on the hosted app.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Closed-Loop Quality Management</h1>
        <p className="text-xs text-slate-500">
          Batch & stage defect traceability, Pareto analytics, rework loops, and post-repair verification. Final decisions require human approval.
        </p>
      </div>

      {analytics && (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Card><div className="text-xs text-slate-500">First-Pass Yield</div><div className="text-2xl font-bold text-[#14532d]">{analytics.firstPassYieldPercent}%</div></Card>
            <Card><div className="text-xs text-slate-500">Rework Units</div><div className="text-2xl font-bold">{analytics.reworkQuantity}</div><div className="text-[11px] text-rose-600">Cost: ₹{analytics.reworkCostInr}</div></Card>
            <Card className="col-span-2 text-xs"><div className="font-semibold">Preventive Insight</div><p className="text-slate-600 dark:text-zinc-400 mt-1">{analytics.preventiveRecommendation}</p></Card>
          </div>
          <Card className="lg:col-span-2">
            <div className="text-xs font-semibold mb-2">Defect Category Pareto</div>
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.paretoData || []}>
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="var(--warning)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {reports.map((r) => (
          <Card key={r._id} className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-bold text-sm">{r.reportNumber}</div>
                <div className="text-xs text-slate-500">
                  {r.taskId?.title || 'Task'} • Batch: {r.productionBatch || '-'} • Material: {r.materialBatch || '-'} • Stage: {r.manufacturingStage || '-'}
                </div>
              </div>
              <Badge variant={r.aiStatus === 'Pass' ? 'emerald' : r.aiStatus === 'Review Required' ? 'amber' : 'rose'}>
                {r.aiStatus} ({r.qualityScore}/100)
              </Badge>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <Badge variant="sky">{r.operatingMode}</Badge>
              <Badge>Decision: {r.humanDecision}</Badge>
              {r.ssimComparisonNote && <Badge variant="amber">Post-Repair Uploaded</Badge>}
            </div>
            {r.defects?.length > 0 && (
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs space-y-1">
                {r.defects.map((d, i) => (
                  <div key={i}>
                    Defect: <strong>{d.category}</strong> (Conf {Math.round(d.confidence * 100)}%)
                  </div>
                ))}
              </div>
            )}
            <div className="text-xs text-slate-600 dark:text-zinc-400">{r.ssimComparisonNote || r.recommendedAction}</div>
            <div className="flex flex-wrap gap-2 pt-1 items-center">
              {r.humanDecision === 'pending' && (
                <>
                  <Button size="sm" onClick={() => decide(r._id, 'approved')}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve Batch
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => decide(r._id, 'rework_required')}>
                    <RotateCcw className="w-3.5 h-3.5" /> Trigger Rework
                  </Button>
                </>
              )}
              {r.humanDecision === 'rework_required' && !r.postRepairImageUrl && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 text-xs font-medium cursor-pointer hover:bg-stone-50">
                  <Upload className="w-3.5 h-3.5" /> Upload Post-Repair Photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => uploadPostRepair(r._id, e.target.files?.[0])} />
                </label>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ArtisansAdminPage() {
  const [artisans, setArtisans] = useState([]);
  const [tab, setTab] = useState('directory');
  useEffect(() => { api.get('/artisans').then((r) => setArtisans(r.data.data || [])); }, []);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Users className="w-5 h-5 text-[#14532d]" /> Artisan Workforce & Livelihood</h1>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'directory' ? 'primary' : 'outline'} onClick={() => setTab('directory')}>Directory</Button>
          <Button size="sm" variant={tab === 'livelihood' ? 'primary' : 'outline'} onClick={() => setTab('livelihood')}>Livelihood & Fairness</Button>
        </div>
      </div>
      {tab === 'livelihood' ? (
        <LivelihoodProtectionPage />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Code</th>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Skills</th>
                  <th className="py-2 pr-4">Wage Mode</th>
                  <th className="py-2 pr-4">Daily Cap</th>
                  <th className="py-2 pr-4">Quality</th>
                  <th className="py-2 pr-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {artisans.map((a) => (
                  <tr key={a._id}>
                    <td className="py-2.5 pr-4 font-semibold">{a.artisanCode}</td>
                    <td className="py-2.5 pr-4">{a.fullName}</td>
                    <td className="py-2.5 pr-4">{(a.skills || []).join(', ')}</td>
                    <td className="py-2.5 pr-4">{a.wageType} (₹{a.pieceRatePerUnit}/u)</td>
                    <td className="py-2.5 pr-4">{a.dailyCapacityUnits} units</td>
                    <td className="py-2.5 pr-4">{a.qualityScore}%</td>
                    <td className="py-2.5 pr-4"><Badge variant={a.availabilityStatus === 'available' ? 'emerald' : 'amber'}>{a.availabilityStatus}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

export function AttendanceAdminPage() {
  const [records, setRecords] = useState([]);
  useEffect(() => { api.get('/attendance').then((r) => setRecords(r.data.data || [])); }, []);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Artisan Attendance & Work Hours</h1>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Date</th>
                <th className="py-2 pr-4">Artisan</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Hours</th>
                <th className="py-2 pr-4">Overtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {records.map((r) => (
                <tr key={r._id}>
                  <td className="py-2.5 pr-4 font-semibold">{r.date}</td>
                  <td className="py-2.5 pr-4">{r.artisanId?.fullName || '-'}</td>
                  <td className="py-2.5 pr-4"><Badge variant={r.status === 'present' ? 'emerald' : 'amber'}>{r.status}</Badge></td>
                  <td className="py-2.5 pr-4">{r.hoursWorked}h</td>
                  <td className="py-2.5 pr-4">{r.overtimeHours}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function PaymentsAdminPage() {
  const { toast } = useToast();
  const [payments, setPayments] = useState([]);
  const [artisans, setArtisans] = useState([]);
  const [artisanId, setArtisanId] = useState('');
  const [unitsOverride, setUnitsOverride] = useState('');

  const load = () => {
    api.get('/payments').then((r) => setPayments(r.data.data || []));
    api.get('/artisans').then((r) => setArtisans(r.data.data || []));
  };
  useEffect(() => { load(); }, []);

  const calculatePay = async (e) => {
    e.preventDefault();
    try {
      await api.post('/payments/calculate', {
        artisanId,
        ...(unitsOverride !== '' ? { approvedUnitsOverride: Number(unitsOverride) } : {}),
      });
      toast('Deterministic wage record generated', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Calculation failed', 'error');
    }
  };

  const approvePay = async (id) => {
    try {
      await api.patch(`/payments/${id}/approve`, { action: 'pay' });
      toast('Payment approved & simulated disbursement completed', 'success');
      load();
    } catch {
      toast('Approval failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><HandCoins className="w-5 h-5 text-emerald-600" /> Artisan Payment Management</h1>
        <p className="text-xs text-slate-500">Deterministic backend wage calculations requiring administrator approval.</p>
      </div>

      <Card>
        <form onSubmit={calculatePay} className="grid sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Artisan</label>
            <select required value={artisanId} onChange={(e) => setArtisanId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select artisan...</option>
              {artisans.map((a) => <option key={a._id} value={a._id}>{a.fullName} (₹{a.pieceRatePerUnit}/unit)</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Approved Units (optional)</label>
            <input type="number" min={0} placeholder="Auto from QC" value={unitsOverride} onChange={(e) => setUnitsOverride(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <Button type="submit">Calculate Wage</Button>
        </form>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Payment #</th>
                <th className="py-2 pr-3">Artisan</th>
                <th className="py-2 pr-3">Breakdown</th>
                <th className="py-2 pr-3">Total (₹)</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {payments.map((p) => (
                <tr key={p._id}>
                  <td className="py-2.5 pr-3 font-semibold">{p.paymentNumber}</td>
                  <td className="py-2.5 pr-3">{p.artisanId?.fullName || p.supplierId?.name || '-'}</td>
                  <td className="py-2.5 pr-3">{p.calculationBreakdown}</td>
                  <td className="py-2.5 pr-3 font-bold">₹{(p.totalAmount || 0).toLocaleString('en-IN')}</td>
                  <td className="py-2.5 pr-3"><Badge variant={p.status === 'paid' ? 'emerald' : p.status === 'disputed' ? 'rose' : 'amber'}>{p.status}</Badge></td>
                  <td className="py-2.5 pr-3 flex items-center gap-2">
                    {p.status === 'pending_approval' && (
                      <Button size="sm" onClick={() => approvePay(p._id)}>Approve & Pay</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => exportPayslipPdf(p)}>
                      <Download className="w-3.5 h-3.5" /> Payslip PDF
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
