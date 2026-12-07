import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ShoppingCart, Star, Truck } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, Badge, Button } from '../../components/ui/Primitives';
import { exportInvoicePdf, exportQuotationPdf } from '../../utils/pdfExport';

export function CustomerDashboardPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState([]);
  useEffect(() => { api.get('/orders').then((r) => setOrders(r.data.data || [])); }, []);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Welcome, {user?.name}</h1>
      <div className="grid sm:grid-cols-3 gap-4">
        <Card><div className="text-xs text-slate-500">Total Orders</div><div className="text-2xl font-bold">{orders.length}</div></Card>
        <Card><div className="text-xs text-slate-500">In Progress</div><div className="text-2xl font-bold">{orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status)).length}</div></Card>
        <Card><div className="text-xs text-emerald-600">Delivered</div><div className="text-2xl font-bold text-emerald-600">{orders.filter((o) => o.status === 'Delivered').length}</div></Card>
      </div>
      <Card className="space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold text-sm">Active Orders</h2>
          <Link to="/customer/place-order"><Button size="sm"><ShoppingCart className="w-4 h-4" /> Place Bulk / Individual Order</Button></Link>
        </div>
        <div className="space-y-2">
          {orders.slice(0, 6).map((o) => (
            <div key={o._id} className="p-3 rounded-lg border border-slate-200 dark:border-zinc-800 flex justify-between items-center text-xs">
              <div>
                <div className="font-semibold">{o.orderNumber} — {o.productName} ({o.quantity} units)</div>
                <div className="text-slate-500">Est. Delivery: {o.aiEstimatedCompletionDate ? new Date(o.aiEstimatedCompletionDate).toLocaleDateString('en-IN') : '-'}</div>
              </div>
              <Badge variant="emerald">{o.status}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function CustomerPlaceOrderPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ productId: '', quantity: 50, deliveryDeadline: '', priority: 'medium', notes: '' });

  useEffect(() => { api.get('/products').then((r) => setProducts(r.data.data || [])); }, []);

  const submitOrder = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/orders', { ...form, quantity: Number(form.quantity) });
      toast(`Order ${res.data.data.orderNumber} placed!`, 'success');
    } catch (err) {
      toast(err.response?.data?.message || 'Order failed', 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-xl">
      <h1 className="text-2xl font-bold">Place Bulk or Individual Order</h1>
      <Card>
        <form onSubmit={submitOrder} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Select Product</label>
            <select required value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm">
              <option value="">Choose product...</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.name} — ₹{p.unitPrice}/unit ({p.clusterId?.village})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Quantity</label>
              <input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Delivery Deadline</label>
              <input type="date" required value={form.deliveryDeadline} onChange={(e) => setForm({ ...form, deliveryDeadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
            </div>
          </div>
          <textarea rows={2} placeholder="Customization or packaging notes..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent text-sm" />
          <Button type="submit" className="w-full">Submit Order</Button>
        </form>
      </Card>
    </div>
  );
}

export function CustomerOrdersTrackingPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const load = () => {
    api.get('/orders').then((r) => setOrders(r.data.data || []));
    api.get('/quotations').then((r) => setQuotations(r.data.data || [])).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const confirmQuote = async (id, selectedOptionLabel) => {
    try {
      await api.patch(`/quotations/${id}/customer-confirm`, { selectedOptionLabel });
      toast('Quotation confirmed and order created', 'success');
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Confirmation failed', 'error');
    }
  };

  const submitFeedback = async (id) => {
    const rating = window.prompt('Rate this order from 1 to 5:', '5');
    if (!rating) return;
    await api.post(`/orders/${id}/feedback`, { rating: Number(rating), comment: 'Great rural craftsmanship!' });
    toast('Thank you for your feedback!', 'success');
    load();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Truck className="w-5 h-5 text-emerald-600" /> Order Tracking & Quotations</h1>
      {quotations.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-semibold text-sm">Approved Quotations Awaiting Your Confirmation</h2>
          <div className="space-y-2.5">
            {quotations.map((q) => (
              <div key={q._id} className="p-3 rounded-lg border border-stone-200 dark:border-zinc-800 text-xs flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="font-bold">{q.quotationCode} — {q.productName} ({q.quantity} units)</div>
                  <div className="text-slate-500">Tier: {q.selectedOptionLabel} • Status: {q.approvalStatus}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => exportQuotationPdf(q)}><Download className="w-3.5 h-3.5" /> PDF</Button>
                  {q.approvalStatus !== 'customer_confirmed' && (
                    <Button size="sm" onClick={() => confirmQuote(q._id, q.selectedOptionLabel)}>Confirm Quotation</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
      <div className="space-y-4">
        {orders.map((o) => (
          <Card key={o._id} className="space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold">{o.orderNumber} — {o.productName}</div>
                <div className="text-xs text-slate-500">Qty: {o.quantity} • Total: ₹{o.totalAmount?.toLocaleString('en-IN')} • Completed: {o.completedQuantity}/{o.quantity}</div>
              </div>
              <Badge variant="emerald">{o.status}</Badge>
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {(o.statusHistory || []).map((h, i) => (
                <span key={i} className="px-2 py-1 rounded bg-slate-100 dark:bg-zinc-800">
                  {h.status} ({new Date(h.changedAt).toLocaleDateString('en-IN')})
                </span>
              ))}
            </div>
            <div className="flex justify-between items-center text-xs">
              <span>AI Est. Completion: <strong>{o.aiEstimatedCompletionDate ? new Date(o.aiEstimatedCompletionDate).toLocaleDateString('en-IN') : '-'}</strong></span>
              {!o.feedback?.rating && (
                <Button size="sm" variant="outline" onClick={() => submitFeedback(o._id)}><Star className="w-3.5 h-3.5" /> Rate Order</Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function CustomerCataloguePage() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/products')
      .then((res) => setProducts(res.data.data || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Product Catalogue</h1>
          <p className="text-xs text-slate-500">Direct-from-cluster handcrafted textiles and sustainable goods.</p>
        </div>
        <input
          type="text"
          placeholder="Search products or categories..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm w-full sm:w-72"
        />
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading products...</div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((p) => (
            <Card key={p._id} className="flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <Badge variant="emerald">{p.category}</Badge>
                  <span className="text-xs text-slate-500">{p.sku}</span>
                </div>
                <h3 className="font-bold text-base mt-2">{p.name}</h3>
                {p.nameTa && <div className="text-xs text-emerald-700 dark:text-emerald-400">{p.nameTa}</div>}
                <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1">{p.description}</p>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-emerald-600">₹{p.unitPrice}</div>
                  <div className="text-[11px] text-slate-500">{p.clusterId?.village || 'Village Cluster'}</div>
                </div>
                <Link to="/customer/place-order">
                  <Button size="sm">Order Now</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function CustomerInvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  useEffect(() => { api.get('/invoices').then((r) => setInvoices(r.data.data || [])); }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">My Invoices</h1>
      <div className="space-y-3">
        {invoices.map((inv) => (
          <Card key={inv._id} className="flex justify-between items-center text-xs">
            <div>
              <div className="font-bold text-sm">{inv.invoiceNumber}</div>
              <div className="text-slate-500">Order {inv.orderId?.orderNumber} • Total ₹{inv.totalAmount?.toLocaleString('en-IN')}</div>
            </div>
            <Button size="sm" variant="outline" onClick={() => exportInvoicePdf(inv)}><Download className="w-3.5 h-3.5" /> Download PDF</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}
