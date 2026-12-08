import React, { useEffect, useState } from 'react';
import { CheckCircle2, Coins, Download, Mic, MicOff, ShieldCheck, Upload, WifiOff } from 'lucide-react';
import api from '../../services/api';
import { cacheAssignedTasks, getCachedTasks, getPendingQueue } from '../../services/offlineDb';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useOfflineSync } from '../../hooks/useOfflineSync';
import { Card, Badge, Button } from '../../components/ui/Primitives';
import { exportPayslipPdf } from '../../utils/pdfExport';

export function ArtisanDashboardPage() {
  const { user, profile } = useAuth();
  const { isOnline, pendingCount, lastSyncedAt, syncNow } = useOfflineSync();
  const [tasks, setTasks] = useState([]);
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    if (isOnline) {
      api.get('/production/tasks').then((r) => {
        const list = r.data.data || [];
        setTasks(list);
        cacheAssignedTasks(user._id, list).catch(() => {});
      }).catch(() => {});
      api.get('/payments').then((r) => setPayments(r.data.data || [])).catch(() => {});
    } else {
      getCachedTasks(user._id).then(setTasks).catch(() => {});
    }
  }, [isOnline]);

  const paidTotal = payments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.totalAmount, 0);
  const pendingTotal = payments.filter((p) => p.status === 'pending_approval').reduce((s, p) => s + p.totalAmount, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Vanakkam, {user?.name}</h1>
          <p className="text-xs text-slate-500">Artisan Code: {profile?.artisanCode || 'ART'} • Offline-Ready PWA</p>
        </div>
        {pendingCount > 0 && (
          <Button size="sm" onClick={syncNow}>Sync {pendingCount} Offline Item(s)</Button>
        )}
      </div>

      {!isOnline && (
        <Card className="bg-amber-50 dark:bg-amber-950/30 border-amber-300 flex items-center gap-2 text-xs">
          <WifiOff className="w-4 h-4 text-amber-600" /> Offline mode active. Actions are safely queued in IndexedDB and auto-sync on reconnect.
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><div className="text-xs text-slate-500">Assigned Tasks</div><div className="text-2xl font-bold">{tasks.length}</div></Card>
        <Card><div className="text-xs text-slate-500">Completed Units</div><div className="text-2xl font-bold">{profile?.totalCompletedUnits ?? 0}</div></Card>
        <Card><div className="text-xs text-emerald-600">Paid Earnings</div><div className="text-2xl font-bold text-emerald-600">₹{paidTotal.toLocaleString('en-IN')}</div></Card>
        <Card><div className="text-xs text-amber-600">Pending Approval</div><div className="text-2xl font-bold text-amber-600">₹{pendingTotal.toLocaleString('en-IN')}</div></Card>
      </div>

      <Card className="space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold text-sm">Active Assigned Tasks</h2>
          {lastSyncedAt && <span className="text-[11px] text-slate-400">Synced: {new Date(lastSyncedAt).toLocaleTimeString('en-IN')}</span>}
        </div>
        <div className="space-y-2">
          {tasks.map((t) => (
            <div key={t._id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 flex justify-between items-center text-xs">
              <div>
                <div className="font-semibold">{t.taskCode} — {t.title}</div>
                <div className="text-slate-500">Progress: {t.completedQuantity}/{t.targetQuantity} units</div>
              </div>
              <Badge variant={t.status === 'completed' ? 'emerald' : 'sky'}>{t.status}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function ArtisanTasksProductionPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { isOnline, queueAction, pendingCount } = useOfflineSync();
  const [tasks, setTasks] = useState([]);
  const [queuedOps, setQueuedOps] = useState([]);
  const [unitsMap, setUnitsMap] = useState({});
  const [issueText, setIssueText] = useState('');

  const load = () => {
    getPendingQueue(user._id).then(setQueuedOps).catch(() => {});
    if (isOnline) {
      api.get('/production/tasks').then((r) => {
        setTasks(r.data.data || []);
        cacheAssignedTasks(user._id, r.data.data || []).catch(() => {});
      });
    } else {
      getCachedTasks(user._id).then(setTasks);
    }
  };
  useEffect(() => { load(); }, [isOnline, pendingCount]);

  const logProgress = async (taskId, quickUnits = null) => {
    const units = quickUnits !== null ? quickUnits : Number(unitsMap[taskId] || 1);
    if (!isOnline) {
      await queueAction('production_log', { taskId, unitsProduced: units, notes: 'Offline PWA log' });
      toast('Saved Locally (Pending Server Sync)', 'info');
      load();
      return;
    }
    try {
      await api.post('/production/logs', { taskId, unitsProduced: units });
      toast(`Server Confirmed: Logged ${units} completed units`, 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to log progress', 'error');
    }
  };

  const reportDifficulty = async (taskId) => {
    if (!issueText.trim()) return;
    try {
      await api.patch(`/production/tasks/${taskId}`, { difficultyReported: issueText });
      toast('Difficulty reported to Cluster Admin', 'success');
      setIssueText('');
    } catch {
      toast('Report failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">My Tasks & Production Updates</h1>
      <div className="space-y-3">
        {tasks.map((t) => (
          <Card key={t._id} className="space-y-3">
            <div className="flex justify-between items-center">
              <div>
                <div className="font-bold text-sm">{t.taskCode} — {t.title}</div>
                <div className="text-xs text-slate-500">Completed: {t.completedQuantity} / {t.targetQuantity} • Deadline: {new Date(t.deadline).toLocaleDateString('en-IN')}</div>
              </div>
              <Badge variant="emerald">{t.status}</Badge>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              <Button size="lg" variant="secondary" onClick={() => logProgress(t._id, 5)}>+5 Units</Button>
              <Button size="lg" variant="secondary" onClick={() => logProgress(t._id, 10)}>+10 Units</Button>
              <input
                type="number"
                min={1}
                placeholder="Units"
                value={unitsMap[t._id] || ''}
                onChange={(e) => setUnitsMap({ ...unitsMap, [t._id]: e.target.value })}
                className="w-24 px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm"
              />
              <Button size="lg" onClick={() => logProgress(t._id)}>Save Units</Button>
              <Badge variant={isOnline ? 'emerald' : 'amber'}>{isOnline ? 'Server Confirmed Sync' : 'Offline Mode'}</Badge>
            </div>
            <div className="flex flex-wrap gap-2 items-center pt-1">
              <input
                placeholder="Report difficulty..."
                value={issueText}
                onChange={(e) => setIssueText(e.target.value)}
                className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-xs"
              />
              <Button size="sm" variant="outline" onClick={() => reportDifficulty(t._id)}>Report Issue</Button>
            </div>
          </Card>
        ))}
        {queuedOps.length > 0 && (
          <Card className="border-amber-300 bg-amber-50/60 dark:bg-amber-950/30 space-y-2 text-xs">
            <div className="font-bold text-amber-800 dark:text-amber-300">Locally Saved (Pending Server Sync: {queuedOps.length})</div>
            {queuedOps.map((q) => (
              <div key={q.idempotencyKey} className="flex justify-between">
                <span>{q.type} • {JSON.stringify(q.payload)}</span>
                <Badge variant="amber">Saved Locally</Badge>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

export function ArtisanAttendancePage() {
  const { toast } = useToast();
  const { isOnline, queueAction } = useOfflineSync();
  const [records, setRecords] = useState([]);
  const [leaveReason, setLeaveReason] = useState('');

  const load = () => {
    if (isOnline) api.get('/attendance').then((r) => setRecords(r.data.data || []));
  };
  useEffect(() => { load(); }, [isOnline]);

  const mark = async (action) => {
    if (!isOnline && action === 'check_in') {
      await queueAction('attendance', { status: 'present', date: new Date().toISOString().slice(0, 10), checkInTime: new Date().toISOString() });
      toast('Check-in queued offline in IndexedDB', 'info');
      return;
    }
    try {
      await api.post('/attendance', { action, leaveReason });
      toast(`Attendance ${action.replace('_', ' ')} recorded`, 'success');
      setLeaveReason('');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Attendance failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Attendance Check-In / Check-Out</h1>
      <Card className="flex flex-wrap gap-3 items-center">
        <Button onClick={() => mark('check_in')}><CheckCircle2 className="w-4 h-4" /> Check In Today</Button>
        <Button variant="secondary" onClick={() => mark('check_out')}>Check Out</Button>
        <input value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} placeholder="Leave reason..." className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm flex-1 min-w-[180px]" />
        <Button variant="outline" onClick={() => mark('leave')}>Request Leave</Button>
      </Card>
      <Card>
        <div className="space-y-2 text-xs">
          {records.map((r) => (
            <div key={r._id} className="flex justify-between p-2 rounded bg-slate-50 dark:bg-zinc-800/60">
              <span className="font-semibold">{r.date}</span>
              <span>Hours: {r.hoursWorked}h (OT: {r.overtimeHours}h)</span>
              <Badge variant={r.status === 'present' ? 'emerald' : 'amber'}>{r.status}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function ArtisanQualityUploadPage() {
  const { toast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [taskId, setTaskId] = useState('');
  const [batchSize, setBatchSize] = useState(10);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => { api.get('/production/tasks').then((r) => setTasks(r.data.data || [])); }, []);

  const submitQc = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('taskId', taskId);
      fd.append('batchSize', String(batchSize));
      if (file) fd.append('image', file);
      const res = await api.post('/quality/inspect', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setResult(res.data.data);
      toast('Quality inspection submitted', 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not upload the inspection photo. Use a JPEG, PNG, or WebP up to 3 MB on the hosted app.', 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-emerald-600" /> Upload Product Image for Quality Check</h1>
      <Card>
        <form onSubmit={submitQc} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Production Task</label>
            <select required value={taskId} onChange={(e) => setTaskId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select task...</option>
              {tasks.map((t) => <option key={t._id} value={t._id}>{t.taskCode} — {t.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Batch Size (units)</label>
            <input type="number" min={1} value={batchSize} onChange={(e) => setBatchSize(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Completed Textile Image</label>
            <input type="file" required accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs" />
          </div>
          <Button type="submit"><Upload className="w-4 h-4" /> Run AI Quality Inspection</Button>
        </form>
      </Card>
      {result && (
        <Card className="space-y-2 text-xs">
          <div className="flex justify-between">
            <strong>{result.report.reportNumber}</strong>
            <Badge variant={result.report.aiStatus === 'Pass' ? 'emerald' : 'amber'}>{result.report.aiStatus} ({result.report.qualityScore}/100)</Badge>
          </div>
          <div>Mode: <code>{result.report.operatingMode}</code></div>
          {result.aiMeta?.disclaimer && <div className="text-amber-600">{result.aiMeta.disclaimer}</div>}
        </Card>
      )}
    </div>
  );
}

export function ArtisanEarningsPaymentsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [payments, setPayments] = useState([]);
  const load = () => api.get('/payments').then((r) => setPayments(r.data.data || []));
  useEffect(() => { load(); }, []);

  const dispute = async (id) => {
    const reason = window.prompt('Describe the wage/unit discrepancy:');
    if (!reason) return;
    try {
      await api.post(`/payments/${id}/dispute`, { disputeReason: reason });
      toast('Payment dispute submitted', 'warning');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not confirm the payment dispute. Refresh before retrying.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Coins className="w-5 h-5 text-emerald-600" /> My Earnings & Payment History</h1>
      <div className="space-y-3">
        {payments.map((p) => (
          <Card key={p._id} className="flex flex-wrap justify-between items-center gap-3 text-xs">
            <div>
              <div className="font-bold text-sm">{p.paymentNumber} — ₹{p.totalAmount.toLocaleString('en-IN')}</div>
              <div className="text-slate-500">{p.calculationBreakdown}</div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={p.status === 'paid' ? 'emerald' : p.status === 'disputed' ? 'rose' : 'amber'}>{p.status}</Badge>
              <Button size="sm" variant="outline" onClick={() => exportPayslipPdf(p)}>
                <Download className="w-3.5 h-3.5" /> Payslip PDF
              </Button>
              {user.role === 'artisan' && p.status !== 'disputed' && (
                <Button size="sm" variant="outline" onClick={() => dispute(p._id)}>Dispute</Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ArtisanVoiceAssistantPage() {
  const { toast } = useToast();
  const [language, setLanguage] = useState('ta');
  const [text, setText] = useState('இன்று நான் 20 புடவைகள் நெய்து முடித்துவிட்டேன்.');
  const [listening, setListening] = useState(false);
  const [response, setResponse] = useState(null);

  const examples = [
    'இன்று நான் 20 புடவைகள் நெய்து முடித்துவிட்டேன்.',
    'எனது சம்பளம் எவ்வளவு?',
    'இன்று எனக்கு என்ன வேலை உள்ளது?',
    'Check in my attendance today',
  ];

  const startMic = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast('Browser SpeechRecognition unavailable — use text input below', 'warning');
      return;
    }
    const rec = new SpeechRecognition();
    rec.lang = language === 'ta' ? 'ta-IN' : 'en-IN';
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setText(transcript);
    };
    rec.start();
  };

  const sendCommand = async (confirmAction = false) => {
    try {
      const res = await api.post('/agents/voice', {
        text,
        language,
        confirmAction,
        proposedAction: confirmAction ? response : null,
      });
      setResponse(res.data.data);
      if (confirmAction) toast('Action confirmed and executed!', 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Voice command failed', 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">Multilingual Voice Assistant (Tamil & English)</h1>
        <p className="text-xs text-slate-500">Captures voice or text, extracts intent & quantities, and requires confirmation before modifying records.</p>
      </div>
      <Card className="space-y-4">
        <div className="flex gap-2">
          <Button size="sm" variant={language === 'ta' ? 'primary' : 'outline'} onClick={() => setLanguage('ta')}>தமிழ் (Tamil)</Button>
          <Button size="sm" variant={language === 'en' ? 'primary' : 'outline'} onClick={() => setLanguage('en')}>English</Button>
          <Button size="sm" variant="secondary" onClick={startMic}>
            {listening ? <MicOff className="w-4 h-4 text-rose-500" /> : <Mic className="w-4 h-4" />}
            {listening ? 'Listening...' : 'Speak'}
          </Button>
        </div>

        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm"
        />

        <div className="flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <button key={ex} type="button" onClick={() => setText(ex)} className="text-[11px] px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800 hover:bg-emerald-50">
              {ex}
            </button>
          ))}
        </div>

        <Button onClick={() => sendCommand(false)}>Process Voice Command</Button>
      </Card>

      {response && (
        <Card className="space-y-3 border-emerald-500/40">
          <div className="flex gap-2">
            <Badge variant="emerald">Lang: {response.detected_language || language}</Badge>
            <Badge variant="sky">Intent: {response.intent}</Badge>
          </div>
          <p className="text-sm font-medium">{response.detected_language === 'ta' ? response.replyTa : response.replyEn}</p>
          <p className="text-xs text-slate-500">{response.detected_language === 'ta' ? response.replyEn : response.replyTa}</p>
          {response.requires_confirmation && !response.executed && (
            <Button onClick={() => sendCommand(true)}>Confirm & Execute Action</Button>
          )}
        </Card>
      )}
    </div>
  );
}

export function ArtisanProfilePage() {
  const { user, profile, refreshAuth } = useAuth();
  const { toast } = useToast();
  const [consent, setConsent] = useState(Boolean(profile?.consentDisplayNameOnPassport));

  const saveConsent = async () => {
    await api.put('/auth/profile', { consentPublicName: consent });
    await refreshAuth();
    toast('Privacy preference saved', 'success');
  };

  return (
    <div className="space-y-5 max-w-lg">
      <h1 className="text-2xl font-bold">Artisan Profile & Consent</h1>
      <Card className="space-y-3 text-sm">
        <div><strong>Name:</strong> {user?.name}</div>
        <div><strong>Code:</strong> {profile?.artisanCode}</div>
        <div><strong>Skills:</strong> {(profile?.skills || []).join(', ')}</div>
        <div><strong>Wage Rate:</strong> ₹{profile?.pieceRatePerUnit}/unit</div>
        <label className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800 text-xs">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          I explicitly consent to display my name on customer Digital Product Passports.
        </label>
        <Button size="sm" onClick={saveConsent}>Save Privacy Setting</Button>
      </Card>
    </div>
  );
}
