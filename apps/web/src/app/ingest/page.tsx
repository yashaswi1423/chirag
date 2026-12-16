'use client';
/**
 * Event Submission Portal — PROCESSOR, QC_LAB, MANUFACTURER.
 * Uses libsodium Ed25519 signing (same as mobile app).
 */
import { useState, useEffect, useRef } from 'react';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import { getToken, getRole, clearSession } from '@/lib/auth';

const BASE = typeof window === 'undefined' ? 'http://localhost:3001' : '';

async function apiFetch(path: string, opts: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers: { ...headers, ...((opts.headers as Record<string, string>) ?? {}) } });
  return res.json();
}

const WKEY = 'ayuverify.web.keypair.v1';
interface KP { publicKey: string; privateKey: string }

async function getSodium() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lib = (await import('libsodium-wrappers' as never)) as any;
  await lib.default.ready;
  return lib.default;
}

async function getOrCreateWebKeyPair(): Promise<KP> {
  const stored = localStorage.getItem(WKEY);
  if (stored) return JSON.parse(stored) as KP;
  const lib = await getSodium();
  const kp = lib.crypto_sign_keypair();
  const pair: KP = {
    publicKey:  lib.to_base64(kp.publicKey,  lib.base64_variants.ORIGINAL),
    privateKey: lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL),
  };
  localStorage.setItem(WKEY, JSON.stringify(pair));
  return pair;
}

function sortKeys(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return (v as unknown[]).map(sortKeys);
  const o = v as Record<string, unknown>;
  return Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])]));
}
function canonicalJson(v: unknown) { return JSON.stringify(sortKeys(v)); }

async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function signEnvelope(payload: Record<string, unknown>, kp: KP) {
  const lib = await getSodium();
  const hash = await sha256hex(canonicalJson(payload));
  const hashBytes = new TextEncoder().encode(hash);
  const privBytes = lib.from_base64(kp.privateKey, lib.base64_variants.ORIGINAL);
  const sigBytes  = lib.crypto_sign_detached(hashBytes, privBytes);
  return {
    payload,
    eventHash:      hash,
    signature:      lib.to_base64(sigBytes, lib.base64_variants.ORIGINAL),
    signerPublicKey: kp.publicKey,
  };
}

export default function IngestPage() {
  const [token, setToken]     = useState<string | null>(null);
  const [role, setRole]       = useState<string | null>(null);
  const [batchId, setBatchId] = useState('');
  const [batches, setBatches] = useState<{ id: string; species: string }[]>([]);
  const [result, setResult]   = useState<string | null>(null);
  const [error, setError]     = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [keyStatus, setKeyStatus] = useState('');
  const keyRef = useRef<KP | null>(null);

  // Processing fields
  const [inputMass,  setInputMass]  = useState('20');
  const [outputMass, setOutputMass] = useState('16');
  const [moisture,   setMoisture]   = useState('12');
  const [method,     setMethod]     = useState('SHADE_DRIED');
  // QC fields
  const [purity,    setPurity]    = useState('98.5');
  const [metalPass, setMetalPass] = useState('true');
  const [pestPass,  setPestPass]  = useState('true');
  const [certId,    setCertId]    = useState('');
  // Packaging fields
  const [productName, setProductName] = useState('');
  const [unitCount,   setUnitCount]   = useState('1000');
  const [packType,    setPackType]    = useState('BOTTLE');
  const [expiryDate,  setExpiryDate]  = useState('');

  useEffect(() => {
    const t = getToken(); const r = getRole();
    if (t && r) { setToken(t); setRole(r); init(t, r); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function init(t: string, r: string) {
    setKeyStatus('🔑 Setting up signing key...');
    try {
      const kp = await getOrCreateWebKeyPair();
      keyRef.current = kp;
      const ukRes = await apiFetch('/api/v1/auth/update-key', { method: 'POST', body: JSON.stringify({ publicKey: kp.publicKey }) }, t);
      if (ukRes.ok) {
        setKeyStatus(`✅ Key registered (${(ukRes.publicKeyId as string)?.slice(0, 8)}...)`);
      } else {
        setKeyStatus(`⚠️ Key issue: ${ukRes.error as string}`);
      }
    } catch (e) {
      setKeyStatus(`❌ Key error: ${String(e)}`);
    }
    await loadBatches(t);
  }

  async function loadBatches(t: string) {
    try {
      const res = await apiFetch('/api/v1/batches', {}, t);
      if (res.ok && Array.isArray(res.batches) && res.batches.length > 0) {
        setBatches((res.batches as { id: string; species: string }[]).map(b => ({ id: b.id, species: b.species || 'Unknown' })));
      }
    } catch { /* ignore */ }
  }

  async function handleSubmit() {
    if (!token || !role || !batchId.trim()) { setError('Please enter a Batch ID'); return; }
    if (!keyRef.current) { setError('Signing key not ready'); return; }

    setLoading(true); setError(null); setResult(null);
    try {
      const meRes = await apiFetch('/api/v1/auth/me', {}, token);
      const actorId = (meRes.user as { sub: string })?.sub;
      if (!actorId) throw new Error('Could not get user ID from token');

      const batchRes = await apiFetch(`/api/v1/batches/${batchId.trim()}`, {}, token);
      const events = (batchRes.events ?? []) as { event_hash: string }[];
      const prevHash = events.length > 0 ? events[events.length - 1].event_hash : '0'.repeat(64);

      const eventId = crypto.randomUUID();
      const now = new Date().toISOString();
      const stageMap: Record<string, string> = { PROCESSOR: 'PROCESSING', QC_LAB: 'QC_TESTING', MANUFACTURER: 'PACKAGING' };
      const stage = stageMap[role];
      if (!stage) { setError(`Role ${role} cannot submit events here`); setLoading(false); return; }

      let payload: Record<string, unknown> = {};

      if (role === 'PROCESSOR') {
        payload = {
          stage, batchId: batchId.trim(), actorId, timestamp: now, eventId,
          prevEventHash: prevHash,
          process_type: method,
          input_mass_kg:  parseFloat(inputMass)  || 20,
          output_mass_kg: parseFloat(outputMass) || 16,
          moisture_pct:   parseFloat(moisture)   || 12,
          facility_id: 'FAC-WEB-001',
          notes: 'Web portal submission',
        };
      } else if (role === 'QC_LAB') {
        payload = {
          stage, batchId: batchId.trim(), actorId, timestamp: now, eventId,
          prevEventHash: prevHash,
          lab_id: 'LAB-WEB-001',
          purity_pct:      parseFloat(purity) || 98.5,
          moisture_pct:    8.5,
          heavy_metal_flag: metalPass !== 'true',
          pesticide_flag:   pestPass !== 'true',
          microbial_flag:   false,
          certificate_ref:  certId || `CERT-${Date.now()}`,
          notes: 'Web portal QC submission',
        };
      } else if (role === 'MANUFACTURER') {
        payload = {
          stage, batchId: batchId.trim(), actorId, timestamp: now, eventId,
          prevEventHash: prevHash,
          product_name: productName || 'Herbal Capsules',
          unit_count:   parseInt(unitCount) || 1000,
          unit_weight_g: 500,
          expiry_date:  expiryDate || new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
          notes: 'Web portal packaging',
        };
      }

      const envelope = await signEnvelope(payload, keyRef.current);
      const res = await apiFetch('/api/v1/ingest', { method: 'POST', body: JSON.stringify(envelope) }, token);

      if (res.ok) {
        setResult(`✅ ${stage} event accepted! Batch ${batchId.trim()} is now at ${stage} stage.`);
        await loadBatches(token);
      } else {
        setError(`Server error: ${(res.error as string) || (res.code as string) || JSON.stringify(res)}`);
      }
    } catch (e) {
      setError(`Failed: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  }

  if (!token) return (
    <div>
      <NavBar />
      <div style={{ maxWidth: 420, margin: '60px auto', padding: 20 }}>
        <LoginForm onLogin={(r) => {
          const t = typeof window !== 'undefined' ? (sessionStorage.getItem('ayuverify_token') || '') : '';
          setToken(t); setRole(r); if (t) init(t, r);
        }} />
      </div>
    </div>
  );

  const stageMap: Record<string, string> = { PROCESSOR: 'PROCESSING', QC_LAB: 'QC_TESTING', MANUFACTURER: 'PACKAGING' };
  const myStage = stageMap[role ?? ''] ?? '';
  const stageColor: Record<string, string> = { PROCESSING: '#2563eb', QC_TESTING: '#7c3aed', PACKAGING: '#d97706' };
  const color = stageColor[myStage] || '#1a7a4a';

  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f0' }}>
      <NavBar />
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '32px 20px' }}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color, margin: 0 }}>📝 Submit Event</h1>
            <p style={{ color: '#888', margin: '4px 0 0', fontSize: 13 }}>
              Role: <strong style={{ color }}>{role}</strong>
              {myStage && <> → submits <strong style={{ color }}>{myStage}</strong> events</>}
            </p>
            <p style={{ color: keyStatus.startsWith('✅') ? '#065f46' : '#888', margin: '4px 0 0', fontSize: 12 }}>{keyStatus}</p>
          </div>
          <button onClick={() => { clearSession(); setToken(null); setRole(null); setKeyStatus(''); }}
            style={{ background: '#fee2e2', color: '#c0392b', border: 'none', borderRadius: 8, padding: '8px 16px', cursor: 'pointer', fontWeight: 600 }}>
            Sign out
          </button>
        </div>

        {!myStage && (
          <div style={{ background: '#fff3cd', border: '1px solid #ffc107', borderRadius: 10, padding: 16, marginBottom: 20 }}>
            <strong>⚠️ {role} cannot submit events here.</strong><br />
            Only PROCESSOR, QC_LAB, and MANUFACTURER can submit on this page.
            Farmers submit via the mobile app. Admins use the dashboard.
          </div>
        )}

        {myStage && <>
          {/* Batch selection */}
          <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.07)', marginBottom: 20 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: '#333', marginTop: 0, marginBottom: 16 }}>1. Select Batch</h2>
            {batches.length > 0 && (
              <>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Quick select (batches you&apos;ve worked on)</label>
                <select value={batchId} onChange={e => setBatchId(e.target.value)}
                  style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 6, marginBottom: 14, fontSize: 14 }}>
                  <option value="">— select —</option>
                  {batches.map(b => <option key={b.id} value={b.id}>{b.id} · {b.species}</option>)}
                </select>
              </>
            )}
            <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Batch ID (copy from Admin dashboard)</label>
            <input value={batchId} onChange={e => setBatchId(e.target.value)}
              placeholder="e.g. batch-38806291"
              style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: `2px solid ${batchId ? color : '#ddd'}`, marginTop: 6, fontSize: 14, boxSizing: 'border-box', fontFamily: 'monospace' }} />
            <p style={{ fontSize: 11, color: '#888', margin: '6px 0 0' }}>
              💡 Go to <a href="/dashboard" style={{ color }}>Admin Dashboard</a> to find the batch ID from the farmer&apos;s COLLECTION event.
            </p>
          </div>

          {/* PROCESSOR form */}
          {role === 'PROCESSOR' && (
            <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.07)', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: '#2563eb', marginTop: 0 }}>2. ⚙️ Processing Details</h2>
              {([
                { label: 'Input Mass (kg) — weight received from farmer', val: inputMass, set: setInputMass, ph: '20' },
                { label: 'Output Mass (kg) — weight after drying/grinding', val: outputMass, set: setOutputMass, ph: '16' },
                { label: 'Moisture % — final moisture content', val: moisture, set: setMoisture, ph: '12' },
              ] as { label: string; val: string; set: (v: string) => void; ph: string }[]).map(f => (
                <div key={f.label} style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>{f.label}</label>
                  <input value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph} type="number"
                    style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14, boxSizing: 'border-box' }} />
                </div>
              ))}
              <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Processing Method</label>
              <select value={method} onChange={e => setMethod(e.target.value)}
                style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14 }}>
                {['SHADE_DRIED', 'SUN_DRIED', 'OVEN_DRIED', 'GROUND', 'EXTRACTED'].map(m => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
              </select>
            </div>
          )}

          {/* QC_LAB form */}
          {role === 'QC_LAB' && (
            <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.07)', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: '#7c3aed', marginTop: 0 }}>2. 🔬 QC Testing Details</h2>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Purity %</label>
                <input value={purity} onChange={e => setPurity(e.target.value)} placeholder="98.5" type="number" step="0.1"
                  style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14, boxSizing: 'border-box' }} />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Certificate Number</label>
                <input value={certId} onChange={e => setCertId(e.target.value)} placeholder="LAB-2024-001"
                  style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14, boxSizing: 'border-box' }} />
              </div>
              {([{ label: 'Heavy Metals Test', val: metalPass, set: setMetalPass }, { label: 'Pesticide Test', val: pestPass, set: setPestPass }] as { label: string; val: string; set: (v: string) => void }[]).map(f => (
                <div key={f.label} style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>{f.label}</label>
                  <select value={f.val} onChange={e => f.set(e.target.value)}
                    style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14 }}>
                    <option value="true">✅ PASS</option>
                    <option value="false">❌ FAIL</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          {/* MANUFACTURER form */}
          {role === 'MANUFACTURER' && (
            <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 12px rgba(0,0,0,0.07)', marginBottom: 20 }}>
              <h2 style={{ fontSize: 17, fontWeight: 700, color: '#d97706', marginTop: 0 }}>2. 📦 Packaging Details</h2>
              {([
                { label: 'Product Name', val: productName, set: setProductName, ph: 'Ashwagandha Capsules 500mg', type: 'text' },
                { label: 'Unit Count', val: unitCount, set: setUnitCount, ph: '1000', type: 'number' },
                { label: 'Expiry Date', val: expiryDate, set: setExpiryDate, ph: '', type: 'date' },
              ] as { label: string; val: string; set: (v: string) => void; ph: string; type: string }[]).map(f => (
                <div key={f.label} style={{ marginBottom: 14 }}>
                  <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>{f.label}</label>
                  <input value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph} type={f.type}
                    style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14, boxSizing: 'border-box' }} />
                </div>
              ))}
              <label style={{ fontSize: 13, fontWeight: 600, color: '#555' }}>Pack Type</label>
              <select value={packType} onChange={e => setPackType(e.target.value)}
                style={{ display: 'block', width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #ddd', marginTop: 4, fontSize: 14 }}>
                {['BOTTLE', 'SACHET', 'BOX', 'BLISTER'].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          )}

          {error  && <div style={{ background: '#fee2e2', color: '#c0392b', borderRadius: 10, padding: 14, marginBottom: 16, fontWeight: 600 }}>❌ {error}</div>}
          {result && <div style={{ background: '#d1fae5', color: '#065f46', borderRadius: 10, padding: 16, marginBottom: 16, fontWeight: 700, fontSize: 15 }}>{result}<br/><a href="/dashboard" style={{ color: '#0d6e3f', fontSize: 13 }}>→ View in Dashboard</a></div>}

          <button
            onClick={handleSubmit}
            disabled={loading || !batchId.trim() || !keyStatus.startsWith('✅')}
            style={{ width: '100%', background: loading || !batchId.trim() || !keyStatus.startsWith('✅') ? '#ccc' : color, color: '#fff', border: 'none', borderRadius: 12, padding: '16px 0', fontSize: 16, fontWeight: 700, cursor: loading ? 'not-allowed' : 'pointer', transition: 'background 0.2s' }}>
            {loading ? '⏳ Signing & submitting...' : `✅ Sign & Submit ${myStage} Event`}
          </button>
        </>}
      </div>
    </div>
  );
}
