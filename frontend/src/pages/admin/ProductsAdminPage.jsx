import React, { useEffect, useState } from 'react';
import { Layers, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card } from '../../components/ui/Primitives';

const EMPTY_FORM = {
  name: '',
  nameTa: '',
  sku: '',
  category: 'Handloom Sarees',
  description: '',
  imageUrl: '',
  unitPrice: 1200,
  unitCostEstimate: 780,
  laborRatePerUnit: 250,
  estimatedHoursPerUnit: 3,
  requiredSkills: 'Handloom Weaving',
  certificationVerified: false,
  certificationBody: '',
  billOfMaterials: [{ materialName: 'Organic Cotton Yarn', quantityPerUnit: 1.5, unit: 'kg', wastagePercent: 5, conversionFactor: 1 }],
  manufacturingStages: [
    { stageName: 'Cutting', sequence: 1, requiredSkill: 'Tailoring & Cutting', machineName: 'Cutting Table', estimatedMinutesPerUnit: 30 },
    { stageName: 'Weaving / Stitching', sequence: 2, requiredSkill: 'Handloom Weaving', machineName: 'Pit Loom', estimatedMinutesPerUnit: 120 },
    { stageName: 'Finishing & QC', sequence: 3, requiredSkill: 'Border Finishing', machineName: 'Steam Press', estimatedMinutesPerUnit: 30 },
  ],
};

export default function ProductsAdminPage() {
  const { toast } = useToast();
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const load = async () => {
    try {
      const [pRes, mRes] = await Promise.all([api.get('/products'), api.get('/inventory')]);
      setProducts(pRes.data.data || []);
      setMaterials(mRes.data.data || []);
    } catch {
      toast('Failed to load products or materials', 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const startEdit = (p) => {
    setEditingId(p._id);
    setForm({
      name: p.name || '',
      nameTa: p.nameTa || '',
      sku: p.sku || '',
      category: p.category || 'Handloom Sarees',
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      unitPrice: p.unitPrice || 0,
      unitCostEstimate: p.unitCostEstimate || 0,
      laborRatePerUnit: p.laborRatePerUnit || 0,
      estimatedHoursPerUnit: p.estimatedHoursPerUnit || 2,
      requiredSkills: (p.requiredSkills || []).join(', '),
      certificationVerified: Boolean(p.certificationVerified),
      certificationBody: p.certificationBody || '',
      billOfMaterials: p.billOfMaterials?.length ? p.billOfMaterials : EMPTY_FORM.billOfMaterials,
      manufacturingStages: p.manufacturingStages?.length ? p.manufacturingStages : EMPTY_FORM.manufacturingStages,
    });
    setShowForm(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      unitPrice: Number(form.unitPrice),
      unitCostEstimate: Number(form.unitCostEstimate),
      laborRatePerUnit: Number(form.laborRatePerUnit),
      estimatedHoursPerUnit: Number(form.estimatedHoursPerUnit),
      requiredSkills: String(form.requiredSkills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      billOfMaterials: form.billOfMaterials.map((b) => ({
        ...b,
        quantityPerUnit: Number(b.quantityPerUnit || 0),
        wastagePercent: Number(b.wastagePercent || 0),
        conversionFactor: Number(b.conversionFactor || 1),
      })),
      manufacturingStages: form.manufacturingStages.map((s, idx) => ({
        ...s,
        sequence: Number(s.sequence || idx + 1),
        estimatedMinutesPerUnit: Number(s.estimatedMinutesPerUnit || 30),
      })),
    };

    try {
      if (editingId) {
        await api.put(`/products/${editingId}`, payload);
        toast('Product, BOM, and manufacturing stages updated', 'success');
      } else {
        await api.post('/products', payload);
        toast('Product created with BOM & stage template', 'success');
      }
      setShowForm(false);
      setEditingId(null);
      load();
    } catch (err) {
      toast(err.response?.data?.message || 'Could not save product', 'error');
    }
  };

  const addBomRow = () =>
    setForm((f) => ({
      ...f,
      billOfMaterials: [...f.billOfMaterials, { materialId: '', materialName: '', quantityPerUnit: 1, unit: 'meters', wastagePercent: 5, conversionFactor: 1 }],
    }));

  const removeBomRow = (idx) =>
    setForm((f) => ({ ...f, billOfMaterials: f.billOfMaterials.filter((_, i) => i !== idx) }));

  const addStageRow = () =>
    setForm((f) => ({
      ...f,
      manufacturingStages: [
        ...f.manufacturingStages,
        { stageName: 'New Stage', sequence: f.manufacturingStages.length + 1, requiredSkill: 'Handloom Weaving', machineName: '', estimatedMinutesPerUnit: 45 },
      ],
    }));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-600" /> Products, BOM & Manufacturing Stages
          </h1>
          <p className="text-xs text-slate-500">Define finished goods, Bill of Materials (with wastage %), pricing, and stage dependencies.</p>
        </div>
        <Button onClick={startCreate}>
          <Plus className="w-4 h-4" /> New Product
        </Button>
      </div>

      {showForm && (
        <Card className="space-y-4">
          <div className="flex justify-between items-center border-b border-stone-200 dark:border-zinc-800 pb-2">
            <h2 className="font-bold text-sm">{editingId ? 'Edit Product & BOM' : 'Create New Product'}</h2>
            <button onClick={() => setShowForm(false)} className="text-xs text-slate-500 flex items-center gap-1">
              <X className="w-4 h-4" /> Close
            </button>
          </div>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Product Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Tamil Name (Optional)</label>
                <input value={form.nameTa} onChange={(e) => setForm({ ...form, nameTa: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Category</label>
                <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">SKU</label>
                <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Auto-generated if blank" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Selling Price (₹)</label>
                <input type="number" min={1} required value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Unit Cost Estimate (₹)</label>
                <input type="number" min={0} required value={form.unitCostEstimate} onChange={(e) => setForm({ ...form, unitCostEstimate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Artisan Labor Rate / Unit (₹)</label>
                <input type="number" min={0} required value={form.laborRatePerUnit} onChange={(e) => setForm({ ...form, laborRatePerUnit: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-medium mb-1">Required Skills (comma-sep)</label>
                <input value={form.requiredSkills} onChange={(e) => setForm({ ...form, requiredSkills: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Product Description & Specifications</label>
                <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
              </div>
              <div className="space-y-2">
                <div>
                  <label className="block font-medium mb-1">Photo URL (Optional)</label>
                  <input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://..." className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
                </div>
                <label className="inline-flex items-center gap-2 font-medium">
                  <input type="checkbox" checked={form.certificationVerified} onChange={(e) => setForm({ ...form, certificationVerified: e.target.checked })} />
                  Verified Cooperative / Handloom Certification
                </label>
                {form.certificationVerified && (
                  <input value={form.certificationBody} onChange={(e) => setForm({ ...form, certificationBody: e.target.value })} placeholder="Certification body / ref" className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-transparent" />
                )}
              </div>
            </div>

            {/* BOM Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold">Bill of Materials (Per Unit)</h3>
                <Button type="button" size="sm" variant="outline" onClick={addBomRow}>
                  <Plus className="w-3.5 h-3.5" /> Add Material
                </Button>
              </div>
              {form.billOfMaterials.map((b, idx) => (
                <div key={idx} className="grid sm:grid-cols-5 gap-2 text-xs items-center">
                  <select
                    value={b.materialId || ''}
                    onChange={(e) => {
                      const mat = materials.find((m) => m._id === e.target.value);
                      const next = [...form.billOfMaterials];
                      next[idx] = { ...next[idx], materialId: e.target.value, materialName: mat ? mat.name : next[idx].materialName, unit: mat ? mat.unit : next[idx].unit };
                      setForm({ ...form, billOfMaterials: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  >
                    <option value="">Custom Material Name</option>
                    {materials.map((m) => (
                      <option key={m._id} value={m._id}>{m.name} ({m.unit})</option>
                    ))}
                  </select>
                  <input
                    placeholder="Material name"
                    value={b.materialName}
                    onChange={(e) => {
                      const next = [...form.billOfMaterials];
                      next[idx] = { ...next[idx], materialName: e.target.value };
                      setForm({ ...form, billOfMaterials: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Qty / unit"
                    value={b.quantityPerUnit}
                    onChange={(e) => {
                      const next = [...form.billOfMaterials];
                      next[idx] = { ...next[idx], quantityPerUnit: e.target.value };
                      setForm({ ...form, billOfMaterials: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Wastage %"
                    value={b.wastagePercent ?? 5}
                    onChange={(e) => {
                      const next = [...form.billOfMaterials];
                      next[idx] = { ...next[idx], wastagePercent: e.target.value };
                      setForm({ ...form, billOfMaterials: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      placeholder="Unit"
                      value={b.unit}
                      onChange={(e) => {
                        const next = [...form.billOfMaterials];
                        next[idx] = { ...next[idx], unit: e.target.value };
                        setForm({ ...form, billOfMaterials: next });
                      }}
                      className="w-20 px-2 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                    />
                    {form.billOfMaterials.length > 1 && (
                      <button type="button" onClick={() => removeBomRow(idx)} className="text-rose-600 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Manufacturing Stages Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold">Manufacturing Stage Dependencies</h3>
                <Button type="button" size="sm" variant="outline" onClick={addStageRow}>
                  <Plus className="w-3.5 h-3.5" /> Add Stage
                </Button>
              </div>
              {form.manufacturingStages.map((s, idx) => (
                <div key={idx} className="grid sm:grid-cols-4 gap-2 text-xs">
                  <input
                    placeholder="Stage name (e.g. Cutting)"
                    value={s.stageName}
                    onChange={(e) => {
                      const next = [...form.manufacturingStages];
                      next[idx] = { ...next[idx], stageName: e.target.value };
                      setForm({ ...form, manufacturingStages: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <input
                    placeholder="Required skill"
                    value={s.requiredSkill}
                    onChange={(e) => {
                      const next = [...form.manufacturingStages];
                      next[idx] = { ...next[idx], requiredSkill: e.target.value };
                      setForm({ ...form, manufacturingStages: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <input
                    placeholder="Machine / Workstation"
                    value={s.machineName || ''}
                    onChange={(e) => {
                      const next = [...form.manufacturingStages];
                      next[idx] = { ...next[idx], machineName: e.target.value };
                      setForm({ ...form, manufacturingStages: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                  <input
                    type="number"
                    placeholder="Minutes / unit"
                    value={s.estimatedMinutesPerUnit}
                    onChange={(e) => {
                      const next = [...form.manufacturingStages];
                      next[idx] = { ...next[idx], estimatedMinutesPerUnit: e.target.value };
                      setForm({ ...form, manufacturingStages: next });
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-zinc-700 bg-transparent"
                  />
                </div>
              ))}
            </div>

            <Button type="submit">
              <Save className="w-4 h-4" /> {editingId ? 'Save Product Changes' : 'Create Product'}
            </Button>
          </form>
        </Card>
      )}

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.map((p) => (
          <Card key={p._id} className="space-y-3 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <Badge variant="emerald">{p.category}</Badge>
                  <div className="text-[11px] text-slate-500 mt-1">{p.sku} • {p.clusterId?.village || 'Cluster'}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => startEdit(p)}>
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </Button>
              </div>
              <h3 className="font-bold text-base">{p.name}</h3>
              {p.nameTa && <div className="text-xs text-emerald-700 dark:text-emerald-400">{p.nameTa}</div>}
              <p className="text-xs text-slate-600 dark:text-zinc-400">{p.description}</p>
              <div className="text-xs space-y-1 pt-2 border-t border-slate-200 dark:border-zinc-800">
                <div>Price: <strong>₹{p.unitPrice}</strong> • Est. Cost: <strong>₹{p.unitCostEstimate}</strong> • Labor: <strong>₹{p.laborRatePerUnit}</strong></div>
                <div>BOM Items: <strong>{(p.billOfMaterials || []).length}</strong> • Stages: <strong>{(p.manufacturingStages || []).length || 3}</strong></div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(p.billOfMaterials || []).map((b, i) => (
                    <Badge key={i}>{b.materialName}: {b.quantityPerUnit} {b.unit} (+{b.wastagePercent ?? 5}% waste)</Badge>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
