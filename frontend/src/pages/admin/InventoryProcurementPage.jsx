import React, { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles, ArrowUpDown } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';

export function InventoryPage() {
  const { toast } = useToast();
  const [materials, setMaterials] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [movement, setMovement] = useState({ rawMaterialId: '', type: 'stock_in', quantity: 50, reason: '' });

  const load = () => {
    api.get('/inventory').then((r) => setMaterials(r.data.data || []));
    api.get('/inventory/reservations').then((r) => setReservations(r.data.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const issueReserved = async (reservationId) => {
    try {
      await api.post('/inventory/issue', { reservationId });
      toast('Reserved material issued to production', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Issue failed', 'error');
    }
  };

  const handleMove = async (e) => {
    e.preventDefault();
    try {
      await api.post('/inventory/movements', { ...movement, quantity: Number(movement.quantity) });
      toast('Inventory updated', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Movement failed', 'error');
    }
  };

  const runForecast = async () => {
    try {
      const res = await api.post('/inventory/forecast', { horizonDays: 14 });
      setForecast(res.data.data);
      toast('14-day AI inventory forecast generated', 'success');
    } catch {
      toast('Forecast failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Raw Material & Inventory Management</h1>
          <p className="text-xs text-slate-500">Atomic stock controls preventing negative inventory & duplicate deductions.</p>
        </div>
        <Button onClick={runForecast}>
          <Sparkles className="w-4 h-4" /> AI 14-Day Forecast
        </Button>
      </div>

      <Card>
        <h2 className="font-semibold text-sm mb-3 flex items-center gap-2">
          <ArrowUpDown className="w-4 h-4 text-emerald-600" /> Record Stock Movement
        </h2>
        <form onSubmit={handleMove} className="grid sm:grid-cols-5 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Raw Material</label>
            <select required value={movement.rawMaterialId} onChange={(e) => setMovement({ ...movement, rawMaterialId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select material...</option>
              {materials.map((m) => (
                <option key={m._id} value={m._id}>{m.name} ({m.stockQuantity} {m.unit})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Type</label>
            <select value={movement.type} onChange={(e) => setMovement({ ...movement, type: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="stock_in">Stock In</option>
              <option value="stock_out">Stock Out</option>
              <option value="damaged">Damaged</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Qty</label>
            <input type="number" min={1} required value={movement.quantity} onChange={(e) => setMovement({ ...movement, quantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <Button type="submit">Apply</Button>
        </form>
      </Card>

      {forecast && (
        <Card className="border-emerald-500/40">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-sm">AI Inventory Forecast ({forecast.horizon_days} days)</h2>
            <Badge variant="sky">{forecast.operating_mode}</Badge>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(forecast.forecasts || []).slice(0, 6).map((f) => (
              <div key={f.material_id} className="p-3 rounded-lg bg-slate-50 dark:bg-zinc-800/60 text-xs space-y-1">
                <div className="font-semibold">{f.name}</div>
                <div>Days to stockout: <strong>{f.days_until_stockout}d</strong></div>
                <div>Reorder qty: <strong>{f.recommended_reorder_qty}</strong></div>
                <Badge variant={f.risk === 'Sufficient' ? 'emerald' : 'amber'}>{f.risk}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Material</th>
                <th className="py-2 pr-4">Category</th>
                <th className="py-2 pr-4">Stock</th>
                <th className="py-2 pr-4">Reserved</th>
                <th className="py-2 pr-4">Available</th>
                <th className="py-2 pr-4">Threshold</th>
                <th className="py-2 pr-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {materials.map((m) => (
                <tr key={m._id}>
                  <td className="py-2.5 pr-4 font-semibold">{m.materialCode}</td>
                  <td className="py-2.5 pr-4">{m.name}</td>
                  <td className="py-2.5 pr-4">{m.category}</td>
                  <td className="py-2.5 pr-4">{m.stockQuantity} {m.unit}</td>
                  <td className="py-2.5 pr-4">{m.reservedQuantity}</td>
                  <td className="py-2.5 pr-4 font-semibold">{m.availableQuantity}</td>
                  <td className="py-2.5 pr-4">{m.minimumThreshold}</td>
                  <td className="py-2.5 pr-4">
                    {m.isLowStock ? (
                      <Badge variant="rose" className="gap-1"><AlertTriangle className="w-3 h-3" /> Low Stock</Badge>
                    ) : (
                      <Badge variant="emerald">Healthy</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold text-sm">Order Material Reservations (Reserved → Issued → Consumed)</h2>
        {reservations.length === 0 ? (
          <p className="text-xs text-slate-500">No material reservations yet. Confirm an order to reserve BOM stock automatically.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 dark:border-zinc-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Order</th>
                  <th className="py-2 pr-4">Material</th>
                  <th className="py-2 pr-4">Reserved</th>
                  <th className="py-2 pr-4">Consumed</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {reservations.map((r) => (
                  <tr key={r._id}>
                    <td className="py-2 pr-4 font-semibold">{r.orderId?.orderNumber || '-'}</td>
                    <td className="py-2 pr-4">{r.rawMaterialId?.name || '-'}</td>
                    <td className="py-2 pr-4">{r.reservedQuantity} {r.rawMaterialId?.unit || ''}</td>
                    <td className="py-2 pr-4">{r.consumedQuantity || 0} {r.rawMaterialId?.unit || ''}</td>
                    <td className="py-2 pr-4"><Badge variant={r.status === 'consumed' ? 'emerald' : 'amber'}>{r.status}</Badge></td>
                    <td className="py-2 pr-4">
                      {r.status !== 'consumed' && (
                        <Button size="sm" variant="outline" onClick={() => issueReserved(r._id)}>Issue to Production</Button>
                      )}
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

export function ProcurementPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [form, setForm] = useState({ rawMaterialId: '', requestedQuantity: 200, urgency: 'high' });

  const load = () => {
    api.get('/procurement').then((r) => setRequests(r.data.data || []));
    api.get('/inventory').then((r) => setMaterials(r.data.data || []));
  };
  useEffect(() => { load(); }, []);

  const raisePr = async (e) => {
    e.preventDefault();
    try {
      await api.post('/procurement', { ...form, requestedQuantity: Number(form.requestedQuantity) });
      toast('Procurement request created', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Error creating request', 'error');
    }
  };

  const approveQuote = async (quotationId) => {
    try {
      await api.post(`/procurement/quotations/${quotationId}/approve`);
      toast('Supplier quotation approved', 'success');
      load();
    } catch {
      toast('Approval failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Procurement & Supplier Quotations</h1>
      <Card>
        <form onSubmit={raisePr} className="grid sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Material</label>
            <select required value={form.rawMaterialId} onChange={(e) => setForm({ ...form, rawMaterialId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Select material...</option>
              {materials.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Quantity</label>
            <input type="number" min={1} required value={form.requestedQuantity} onChange={(e) => setForm({ ...form, requestedQuantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          </div>
          <Button type="submit">Raise Request</Button>
        </form>
      </Card>

      <div className="space-y-3">
        {requests.map((pr) => (
          <Card key={pr._id} className="space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <span className="font-bold text-sm">{pr.requestNumber}</span> — {pr.materialName} ({pr.requestedQuantity} {pr.unit})
              </div>
              <Badge variant={pr.status === 'delivered' ? 'emerald' : 'sky'}>{pr.status}</Badge>
            </div>
            {pr.quotations?.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {pr.quotations.map((q) => (
                  <div key={q._id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-semibold">{q.supplierId?.name || 'Supplier'}</div>
                      <div>₹{q.unitPrice}/unit • Total ₹{q.totalPrice.toLocaleString('en-IN')} • {q.deliveryDays}d</div>
                    </div>
                    {q.status === 'submitted' && pr.status !== 'approved' ? (
                      <Button size="sm" onClick={() => approveQuote(q._id)}>Approve</Button>
                    ) : (
                      <Badge variant={q.status === 'accepted' ? 'emerald' : 'default'}>{q.status}</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SuppliersAdminPage() {
  const [suppliers, setSuppliers] = useState([]);
  useEffect(() => { api.get('/suppliers').then((r) => setSuppliers(r.data.data || [])); }, []);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Verified Raw Material Suppliers</h1>
      <div className="grid md:grid-cols-2 gap-4">
        {suppliers.map((s) => (
          <Card key={s._id} className="space-y-2">
            <div className="flex justify-between">
              <h3 className="font-bold">{s.name}</h3>
              <Badge variant="emerald">Rating {s.rating}/5</Badge>
            </div>
            <div className="text-xs text-slate-500">{s.location} • {s.email}</div>
            <div className="flex flex-wrap gap-1 pt-1">
              {(s.materialCategories || []).map((c) => <Badge key={c}>{c}</Badge>)}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
