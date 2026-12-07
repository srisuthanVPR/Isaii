import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Leaf, MapPin, QrCode, Search, ShieldCheck } from 'lucide-react';
import api from '../../services/api';
import { Card, Badge, Button } from '../../components/ui/Primitives';

export default function VerifyPassportPage() {
  const { passportId } = useParams();
  const navigate = useNavigate();
  const [queryId, setQueryId] = useState(passportId || '');
  const [passport, setPassport] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadPassport = async (id) => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/passports/verify/${encodeURIComponent(id)}`);
      setPassport(res.data.data);
    } catch (err) {
      setPassport(null);
      setError(err.response?.data?.message || 'Passport ID not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (passportId) {
      setQueryId(passportId);
      loadPassport(passportId);
    }
  }, [passportId]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (queryId.trim()) {
      navigate(`/verify/${queryId.trim()}`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-12 px-4 space-y-6">
      <div className="text-center space-y-2">
        <Badge variant="emerald">Digital Product Passport</Badge>
        <h1 className="text-3xl font-bold">Verify Rural Craft Authenticity</h1>
        <p className="text-sm text-slate-600 dark:text-zinc-400">
          Scan a product QR code or enter its Passport ID (e.g., <code>GF-PASS-DEMO01</code>) to inspect verified origin and quality records.
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2 max-w-lg mx-auto">
        <input
          value={queryId}
          onChange={(e) => setQueryId(e.target.value)}
          placeholder="Enter Passport ID (e.g. GF-PASS-DEMO01)"
          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-charcoal-900 text-sm"
        />
        <Button type="submit" disabled={loading}>
          <Search className="w-4 h-4" /> Verify
        </Button>
      </form>

      {error && (
        <Card className="border-rose-300 text-rose-700 dark:text-rose-300 text-sm text-center">{error}</Card>
      )}

      {passport && (
        <Card className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between gap-6 border-b border-slate-200 dark:border-zinc-800 pb-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-emerald-600 text-sm">Authentic Rural Cluster Product</span>
              </div>
              <h2 className="text-2xl font-bold">{passport.productName}</h2>
              <div className="text-xs text-slate-500">
                Passport: <strong>{passport.passportId}</strong> • Batch: <strong>{passport.batchNumber}</strong> • Scans: {passport.scanCount}
              </div>
              <div className="flex items-center gap-1.5 text-sm pt-1">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>Origin: <strong>{passport.manufacturingVillage}</strong></span>
              </div>
              <div className="text-xs text-slate-500">
                Manufactured: {new Date(passport.manufacturingDate).toLocaleDateString('en-IN')} • Hash: <code>{passport.authenticityHash}</code>
              </div>
            </div>
            <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-slate-200">
              <QRCodeSVG value={window.location.href} size={112} />
              <span className="text-[10px] text-slate-500 mt-1.5 flex items-center gap-1">
                <QrCode className="w-3 h-3" /> Verified QR
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <h3 className="text-sm font-semibold mb-2">Materials & Sustainability</h3>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {(passport.materialsUsed || []).map((m) => (
                  <Badge key={m}>{m}</Badge>
                ))}
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <Leaf className="w-4 h-4" />
                <span>
                  {passport.sustainabilityInfo?.certificationVerified
                    ? `Certified (${passport.sustainabilityInfo.certificationBody}) — `
                    : ''}
                  {passport.sustainabilityInfo?.carbonFootprintNote}
                </span>
              </div>
              {passport.consentedArtisanNames?.length > 0 && (
                <div className="mt-3 text-xs text-slate-600 dark:text-zinc-300">
                  <strong>Crafted with consent by:</strong> {passport.consentedArtisanNames.join(', ')}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold mb-2">Verified Production Stages</h3>
              <div className="space-y-2">
                {(passport.productionStages || []).map((st, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-zinc-800/60">
                    <span className="flex items-center gap-1.5 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {st.stage}
                    </span>
                    <Badge variant="emerald">{st.status}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
