import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, QrCode, BarChart3, Settings, Download } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useThemeLang } from '../../context/ThemeLangContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';

export function AdminPassportsPage() {
  const { toast } = useToast();
  const [passports, setPassports] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderId, setOrderId] = useState('');

  const load = () => {
    api.get('/passports').then((r) => setPassports(r.data.data || []));
    api.get('/orders').then((r) => setOrders(r.data.data || []));
  };
  useEffect(() => { load(); }, []);

  const generate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/passports', { orderId, quantityInBatch: 50 });
      toast('Digital Product Passport QR generated', 'success');
      load();
    } catch {
      toast('Failed to generate passport', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold flex items-center gap-2"><QrCode className="w-5 h-5 text-emerald-600" /> Digital Product Passports</h1>
      <Card>
        <form onSubmit={generate} className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[240px]">
            <label className="block text-xs font-medium mb-1">Order</label>
            <select required value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select order...</option>
              {orders.map((o) => <option key={o._id} value={o._id}>{o.orderNumber} — {o.productName}</option>)}
            </select>
          </div>
          <Button type="submit">Generate QR Passport</Button>
        </form>
      </Card>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {passports.map((p) => (
          <Card key={p._id} className="space-y-2">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-bold text-sm">{p.passportId}</div>
                <div className="text-xs text-slate-500">{p.productName}</div>
              </div>
              <Badge variant="emerald">{p.qualityInspectionStatus}</Badge>
            </div>
            {p.qrCodeDataUrl && <img src={p.qrCodeDataUrl} alt={p.passportId} className="w-28 h-28 rounded border bg-white p-1" />}
            <div className="text-xs text-slate-500">{p.manufacturingVillage} • Scans: {p.scanCount}</div>
            <Link to={`/verify/${p.passportId}`} className="text-xs text-emerald-600 font-semibold hover:underline block">
              Open Public Verification Page →
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ReportsPage() {
  const [summary, setSummary] = useState(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const load = () =>
    api
      .get('/reports/summary', { params: { startDate: startDate || undefined, endDate: endDate || undefined } })
      .then((r) => setSummary(r.data.data));

  useEffect(() => {
    load();
  }, [startDate, endDate]);

  const exportCsv = () => {
    if (!summary) return;
    const rows = [
      ['Section', 'Metric', 'Value', 'Classification'],
      ['Sales & Fulfilment', 'Total Orders', summary.ordersSummary.total, 'Recorded'],
      ['Sales & Fulfilment', 'Delivered Orders', summary.ordersSummary.delivered, 'Recorded'],
      ['Sales & Fulfilment', 'Recorded Revenue (INR)', summary.ordersSummary.totalRevenueInr, 'Recorded'],
      ['Sales & Fulfilment', 'Estimated Costs (INR)', summary.ordersSummary.estimatedCostsInr, 'Estimated'],
      ['Sales & Fulfilment', 'Estimated Gross Margin (INR)', summary.ordersSummary.estimatedGrossMarginInr, 'Estimated'],
      ['Inventory & Procurement', 'Materials Tracked', summary.inventoryProcurementSummary.totalMaterials, 'Recorded'],
      ['Inventory & Procurement', 'Low Stock Alerts', summary.inventoryProcurementSummary.lowStockCount, 'Recorded'],
      ['Inventory & Procurement', 'Open Procurement Requests', summary.inventoryProcurementSummary.procurementOpenCount, 'Recorded'],
      ['Production', 'Task Completion Rate (%)', summary.productionSummary.completionRatePercent, 'Recorded'],
      ['Quality', 'First-Pass Yield (%)', summary.qualitySummary.firstPassYieldPercent, 'Recorded'],
      ['Quality', 'Average Quality Score', summary.qualitySummary.avgQualityScore, 'Recorded'],
      ['Workforce & Attendance', 'Attendance Rate (%)', summary.workforceAttendanceSummary.attendanceRatePercent, 'Recorded'],
      ['Payroll', 'Disbursed Wages (INR)', summary.payrollSummary.totalDisbursedInr, 'Recorded'],
      ['Payroll', 'Pending Approval Wages (INR)', summary.payrollSummary.pendingApprovalInr, 'Recorded'],
      ['Sustainability', 'Material Recovery Rate (%)', summary.sustainabilitySummary.recoveryRatePercent, 'Recorded'],
      ['Sustainability', 'Verified Material Savings (INR)', summary.sustainabilitySummary.verifiedSavingsInr, 'Recorded'],
      ['Sustainability', 'Estimated Potential Savings (INR)', summary.sustainabilitySummary.estimatedPotentialSavingsInr, 'Estimated'],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GramaForge-ERP-Report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><BarChart3 className="w-5 h-5 text-emerald-600" /> Operational & Sustainability Reports</h1>
          <p className="text-xs text-slate-500">Live reports distinguishing recorded actuals from estimated cost/savings figures.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900" />
          <span>to</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900" />
          <Button size="sm" variant="outline" onClick={exportCsv}><Download className="w-3.5 h-3.5" /> Export CSV</Button>
        </div>
      </div>

      {summary && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Sales & Order Fulfilment</div>
            <div>Total Orders: <strong>{summary.ordersSummary.total}</strong> • Delivered: <strong>{summary.ordersSummary.delivered}</strong></div>
            <div>Recorded Order Value: <strong>₹{summary.ordersSummary.totalRevenueInr.toLocaleString('en-IN')}</strong></div>
            <div className="text-slate-500">Est. Cost: ₹{summary.ordersSummary.estimatedCostsInr.toLocaleString('en-IN')} • Est. Gross Margin: ₹{summary.ordersSummary.estimatedGrossMarginInr.toLocaleString('en-IN')}</div>
          </Card>

          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Inventory & Procurement</div>
            <div>Materials Tracked: <strong>{summary.inventoryProcurementSummary.totalMaterials}</strong> • Low Stock Alerts: <strong className="text-amber-600">{summary.inventoryProcurementSummary.lowStockCount}</strong></div>
            <div>Reserved Units: <strong>{summary.inventoryProcurementSummary.totalReservedUnits}</strong> • Consumed: <strong>{summary.inventoryProcurementSummary.totalConsumedUnits}</strong></div>
            <div>Open Procurement Requests: <strong>{summary.inventoryProcurementSummary.procurementOpenCount}</strong> / {summary.inventoryProcurementSummary.procurementRequestsTotal}</div>
          </Card>

          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Production Efficiency</div>
            <div>Tasks Completed: <strong>{summary.productionSummary.completedTasks}</strong> / {summary.productionSummary.totalTasks}</div>
            <div>Units Produced: <strong>{summary.productionSummary.totalCompletedUnits}</strong> / {summary.productionSummary.totalTargetUnits}</div>
            <div>Completion Rate: <strong>{summary.productionSummary.completionRatePercent}%</strong></div>
          </Card>

          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Quality & Rework</div>
            <div>Inspections: <strong>{summary.qualitySummary.inspectionsCount}</strong> • Units Inspected: <strong>{summary.qualitySummary.inspectedUnits}</strong></div>
            <div>First-Pass Yield: <strong>{summary.qualitySummary.firstPassYieldPercent}%</strong> • Rejected: <strong>{summary.qualitySummary.rejectedUnits}</strong></div>
            <div>Average Quality Score: <strong>{summary.qualitySummary.avgQualityScore}/100</strong></div>
          </Card>

          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Workforce, Attendance & Payroll</div>
            <div>Attendance Rate: <strong>{summary.workforceAttendanceSummary.attendanceRatePercent}%</strong> ({summary.workforceAttendanceSummary.presentRecords}/{summary.workforceAttendanceSummary.attendanceRecords})</div>
            <div>Disbursed Wages: <strong className="text-emerald-700">₹{summary.payrollSummary.totalDisbursedInr.toLocaleString('en-IN')}</strong></div>
            <div>Pending Approval: <strong>₹{summary.payrollSummary.pendingApprovalInr.toLocaleString('en-IN')}</strong> • Disputed: <strong>{summary.payrollSummary.disputedCount}</strong></div>
          </Card>

          <Card className="space-y-1.5">
            <div className="font-bold text-sm text-[#14532d] dark:text-emerald-400">Material Recovery & Sustainability</div>
            <div>Scrap Recorded: <strong>{summary.sustainabilitySummary.totalWasteKg} kg</strong> • Utilized: <strong>{summary.sustainabilitySummary.utilizedWasteKg} kg</strong></div>
            <div>Recovery Rate: <strong>{summary.sustainabilitySummary.recoveryRatePercent}%</strong></div>
            <div>Verified Savings: <strong>₹{summary.sustainabilitySummary.verifiedSavingsInr.toLocaleString('en-IN')}</strong> <span className="text-slate-500">(Est. Potential: ₹{summary.sustainabilitySummary.estimatedPotentialSavingsInr.toLocaleString('en-IN')})</span></div>
          </Card>
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const [items, setItems] = useState([]);
  const load = () => api.get('/notifications').then((r) => setItems(r.data.data || []));
  useEffect(() => { load(); }, []);
  const markRead = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    load();
  };
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="w-5 h-5 text-emerald-600" /> Real-Time Notifications</h1>
      {items.map((n) => (
        <Card key={n._id} className={`flex justify-between items-center gap-3 ${n.isRead ? 'opacity-65' : ''}`}>
          <div>
            <div className="font-semibold text-sm">{n.title}</div>
            <div className="text-xs text-slate-600 dark:text-zinc-400">{n.message}</div>
          </div>
          {!n.isRead && <Button size="sm" variant="outline" onClick={() => markRead(n._id)}>Mark Read</Button>}
        </Card>
      ))}
    </div>
  );
}

export function SettingsPage() {
  const { user } = useAuth();
  const { darkMode, toggleDarkMode, lang, setLang } = useThemeLang();
  return (
    <div className="space-y-5 max-w-xl">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Settings className="w-5 h-5 text-emerald-600" /> Workspace Settings</h1>
      <Card className="space-y-4 text-sm">
        <div><strong>Account:</strong> {user?.name} ({user?.email})</div>
        <div><strong>Role:</strong> {user?.role}</div>
        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-zinc-800">
          <span>Dark Theme</span>
          <Button size="sm" variant="outline" onClick={toggleDarkMode}>{darkMode ? 'Disable' : 'Enable'}</Button>
        </div>
        <div className="flex items-center justify-between">
          <span>Preferred Language</span>
          <Button size="sm" variant="outline" onClick={() => setLang(lang === 'en' ? 'ta' : 'en')}>{lang === 'en' ? 'Switch to தமிழ்' : 'Switch to English'}</Button>
        </div>
      </Card>
    </div>
  );
}
