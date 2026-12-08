import React, { useEffect, useState } from 'react';
import { Package, Truck } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';

export function SupplierDashboardPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  useEffect(() => { api.get('/procurement').then((r) => setRequests(r.data.data || [])); }, []);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Supplier Portal — {user?.name}</h1>
      <div className="grid sm:grid-cols-3 gap-4">
        <Card><div className="text-xs text-slate-500">Open Requests</div><div className="text-2xl font-bold">{requests.filter((r) => r.status === 'open').length}</div></Card>
        <Card><div className="text-xs text-slate-500">Approved Orders</div><div className="text-2xl font-bold">{requests.filter((r) => r.status === 'approved').length}</div></Card>
        <Card><div className="text-xs text-emerald-600">Delivered</div><div className="text-2xl font-bold text-emerald-600">{requests.filter((r) => r.status === 'delivered').length}</div></Card>
      </div>
    </div>
  );
}

export function SupplierCataloguePage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const [catalogue, setCatalogue] = useState([]);
  const [catalogueReady, setCatalogueReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newItem, setNewItem] = useState({ materialName: '', unit: 'kg', unitPrice: 280, leadTimeDays: 3, availableStock: 500 });

  useEffect(() => {
    api.get('/suppliers').then((r) => {
      const me = (r.data.data || [])[0];
      if (!me || me._id !== profile?._id) throw new Error('Supplier catalogue is unavailable');
      setCatalogue(me.catalogue || []);
      setCatalogueReady(true);
    }).catch((error) => toast(error.response?.data?.message || 'Could not load your catalogue. Reload the page to try again.', 'error'));
  }, [profile?._id, toast]);

  const addItem = async (e) => {
    e.preventDefault();
    if (!profile?._id || !catalogueReady || saving) return;
    const updated = [...catalogue, newItem];
    setSaving(true);
    try {
      const { data } = await api.put(`/suppliers/${profile._id}/catalogue`, { catalogue: updated });
      setCatalogue(data.data.catalogue);
      setNewItem((current) => ({ ...current, materialName: '' }));
      toast('Catalogue updated', 'success');
    } catch (error) {
      toast(error.response?.data?.message || 'Could not confirm the catalogue update. Reload the page before retrying.', 'error');
      setCatalogueReady(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Package className="w-5 h-5 text-emerald-600" /> Raw Material Catalogue</h1>
      <Card>
        <form onSubmit={addItem} className="grid sm:grid-cols-4 gap-3 items-end">
          <input required placeholder="Material Name" value={newItem.materialName} onChange={(e) => setNewItem({ ...newItem, materialName: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          <input required type="number" placeholder="Price/unit" value={newItem.unitPrice} onChange={(e) => setNewItem({ ...newItem, unitPrice: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          <input required type="number" placeholder="Stock" value={newItem.availableStock} onChange={(e) => setNewItem({ ...newItem, availableStock: Number(e.target.value) })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          <Button type="submit" disabled={!catalogueReady || saving}>Add Material</Button>
        </form>
      </Card>
      <div className="grid sm:grid-cols-2 gap-3">
        {catalogue.map((c, idx) => (
          <Card key={idx} className="text-xs flex justify-between items-center">
            <div>
              <div className="font-bold text-sm">{c.materialName}</div>
              <div className="text-slate-500">Stock: {c.availableStock} {c.unit} • Lead time: {c.leadTimeDays}d</div>
            </div>
            <div className="text-base font-bold text-emerald-600">₹{c.unitPrice}/{c.unit}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SupplierRequestsDeliveriesPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState([]);
  const [quotePrice, setQuotePrice] = useState({});

  const load = () => api.get('/procurement').then((r) => setRequests(r.data.data || []));
  useEffect(() => { load(); }, []);

  const submitQuote = async (prId) => {
    const unitPrice = Number(quotePrice[prId]);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      toast('Enter a nonnegative unit price.', 'error');
      return;
    }
    try {
      await api.post(`/procurement/${prId}/quotations`, { unitPrice, deliveryDays: 3 });
      toast('Quotation submitted', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not submit the quotation. Refresh before retrying.', 'error');
    }
  };

  const updateDelivery = async (prId, status) => {
    try {
      await api.patch(`/procurement/${prId}/delivery`, { status });
      toast(`Delivery status updated to ${status}`, 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not confirm the delivery update. Refresh before retrying.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Truck className="w-5 h-5 text-emerald-600" /> Procurement Requests & Deliveries</h1>
      <div className="space-y-3">
        {requests.map((pr) => (
          <Card key={pr._id} className="space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <div className="font-bold text-sm">{pr.requestNumber} — {pr.materialName} ({pr.requestedQuantity} {pr.unit})</div>
              <Badge variant={pr.status === 'delivered' ? 'emerald' : 'sky'}>{pr.status}</Badge>
            </div>
            <div className="flex flex-wrap gap-2 items-center">
              {['open', 'quoted'].includes(pr.status) && (
                <>
                  <input
                    type="number"
                    placeholder="Unit Price (₹)"
                    value={quotePrice[pr._id] || ''}
                    onChange={(e) => setQuotePrice({ ...quotePrice, [pr._id]: e.target.value })}
                    className="w-32 px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <Button size="sm" onClick={() => submitQuote(pr._id)}>Submit Quotation</Button>
                </>
              )}
              {['approved', 'ordered', 'in_transit'].includes(pr.status) && (
                <>
                  <Button size="sm" variant="outline" onClick={() => updateDelivery(pr._id, 'in_transit')}>Mark In Transit</Button>
                  <Button size="sm" onClick={() => updateDelivery(pr._id, 'delivered')}>Mark Delivered (Auto Restock)</Button>
                </>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
