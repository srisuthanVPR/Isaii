import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bot, Send, Zap } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';

export default function ActionCentrePage() {
  const { toast } = useToast();
  const [data, setData] = useState({ summary: {}, actions: [] });
  const [query, setQuery] = useState('Which orders are likely to miss their deadlines?');
  const [assistantRes, setAssistantRes] = useState(null);
  const [asking, setAsking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/analytics/action-centre');
      setData(response.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load operational issues.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const askAssistant = async (e, customQ = null) => {
    if (e) e.preventDefault();
    const text = customQ || query;
    setAsking(true);
    try {
      const res = await api.post('/assistant/query', { query: text });
      setAssistantRes(res.data.data);
    } catch {
      toast('Assistant query failed', 'error');
    } finally {
      setAsking(false);
    }
  };

  const quickQueries = [
    'Which orders are likely to miss their deadlines?',
    'How much fabric is required for the next five orders?',
    'Which cluster has spare capacity?',
    'Which material batches have recurring quality problems?',
    'How can I recover from this machine failure?',
  ];

  const s = data.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#14532d]" /> Operations Action Centre
          </h1>
          <p className="text-xs text-slate-500">Urgency-ranked operational issues linked directly to resolution workflows.</p>
        </div>
        <Button size="sm" variant="outline" onClick={load} disabled={loading}>{loading ? 'Loading issues...' : 'Refresh issues'}</Button>
      </div>

      {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error} Use Refresh issues to try again.</p>}
      {!error && !loading && <div className="grid sm:grid-cols-3 gap-4">
        <Card><div className="text-xs text-rose-600 font-medium">Critical Issues</div><div className="text-2xl font-bold text-rose-600">{s.criticalCount ?? 0}</div></Card>
        <Card><div className="text-xs text-amber-600 font-medium">High-Priority Risks</div><div className="text-2xl font-bold text-amber-600">{s.highCount ?? 0}</div></Card>
        <Card><div className="text-xs text-[#14532d] font-medium">Pending Approvals</div><div className="text-2xl font-bold text-[#14532d]">{s.pendingApprovalsCount ?? 0}</div></Card>
      </div>}

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-3">
          {(data.actions || []).map((act) => (
            <Card key={act.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant={act.urgency === 'critical' ? 'rose' : act.urgency === 'high' ? 'amber' : 'sky'}>{act.urgency}</Badge>
                  <span className="text-xs font-semibold text-slate-500">{act.category}</span>
                </div>
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  {act.title}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {(act.recommendedActions || []).map((btn) => (
                  <Link key={btn.label} to={btn.to} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-stone-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
                    {btn.label}
                  </Link>
                ))}
              </div>
            </Card>
          ))}
          {!loading && !error && data.actions?.length === 0 && (
            <Card className="text-sm text-emerald-700">All orders, inventory levels, and quality reviews are currently on track.</Card>
          )}
        </div>

        {/* Practical ERP-Aware Operational Assistant */}
        <Card className="space-y-3 h-fit">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Bot className="w-4 h-4 text-[#14532d]" /> ERP Operational Assistant
          </div>
          <p className="text-[11px] text-slate-500">Answers operational questions from authorized MongoDB records.</p>
          <form onSubmit={(e) => askAssistant(e)} className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about deadlines, fabric, capacity..."
              className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-transparent text-xs"
            />
            <Button size="sm" type="submit" disabled={asking}><Send className="w-3.5 h-3.5" /></Button>
          </form>
          <div className="flex flex-wrap gap-1">
            {quickQueries.map((qq) => (
              <button
                key={qq}
                type="button"
                onClick={() => {
                  setQuery(qq);
                  askAssistant(null, qq);
                }}
                className="text-[10px] text-left px-2 py-1 rounded bg-stone-100 dark:bg-zinc-800 hover:bg-emerald-50"
              >
                {qq}
              </button>
            ))}
          </div>
          {assistantRes && (
            <div className="p-3 rounded-lg bg-[#faf8f4] dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-xs space-y-2">
              <div className="font-semibold text-[#14532d] dark:text-emerald-400">{assistantRes.answer}</div>
              {assistantRes.records?.length > 0 && (
                <div className="text-[11px] text-slate-500">
                  Referenced {assistantRes.records.length} authorized ERP record(s).
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
