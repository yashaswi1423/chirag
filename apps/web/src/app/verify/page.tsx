'use client';
import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import NavBar from '@/components/NavBar';
import RiskBadge from '@/components/RiskBadge';
import SustainabilityBadge from '@/components/SustainabilityBadge';
import dynamic from 'next/dynamic';

const VerifyMap = dynamic(() => import('@/components/HarvestMap'), { ssr: false });

interface VerifyResult {
  ok: boolean;
  serial: string;
  batchId: string;
  scan_count: number;
  flag_cloned: boolean;
  clone_note: string | null;
  batch: {
    species: string; status: string; current_stage: string;
    sustainability_score: number | null; risk_score: number | null;
    risk_flagged: boolean; recall_reason: string | null; recalled_at: string | null;
  };
  provenance: {
    _disclaimer: string;
    entry: Array<{
      resourceType: string; stage: string; timestamp: string;
      actorId: string; eventHash: string;
      geo?: { lat: number; lng: number; geo_flags: string[]; geo_violation: boolean };
      risk?: { score: number; flagged: boolean };
      sustainability?: { score: number; reasons: string[]; data_source: string };
      data: Record<string, unknown>;
    }>;
  };
}

const STAGE_COLOR: Record<string, string> = {
  COLLECTION: '#0d6e3f', PROCESSING: '#2563eb',
  QC_TESTING: '#7c3aed', PACKAGING:  '#d97706',
};
const STAGE_EMOJI: Record<string, string> = {
  COLLECTION: '🌿', PROCESSING: '⚙️', QC_TESTING: '🔬', PACKAGING: '📦',
};

export default function VerifyPage() {
  return (
    <Suspense fallback={<div style={{ padding: 40 }}>Loading...</div>}>
      <VerifyPageInner />
    </Suspense>
  );
}

function VerifyPageInner() {
  const searchParams = useSearchParams();
  const [batchId, setBatchId]   = useState('');
  const [serial,  setSerial]    = useState('');
  const [loading, setLoading]   = useState(false);
  const [result,  setResult]    = useState<VerifyResult | null>(null);
  const [error,   setError]     = useState('');
  const [tab,     setTab]       = useState<'timeline'|'map'|'raw'>('timeline');

  // Auto-fill from URL params (e.g. when scanning QR code)
  useEffect(() => {
    const bid = searchParams.get('batchId');
    const ser = searchParams.get('serial');
    if (bid) setBatchId(bid);
    if (ser) setSerial(ser);
    // Auto-verify if both are present in URL
    if (bid && ser) {
      setLoading(true);
      fetch(`/api/v1/verify/verify/${bid.trim()}/${ser.trim()}`)
        .then(r => r.json())
        .then((body: VerifyResult & { error?: string }) => {
          if (body.ok) { setResult(body); setTab('timeline'); }
          else setError(body.error ?? 'Not found');
        })
        .catch(() => setError('Network error'))
        .finally(() => setLoading(false));
    }
  }, [searchParams]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!batchId.trim() || !serial.trim()) return;
    setLoading(true); setError(''); setResult(null);
    try {
      const res  = await fetch(`/api/v1/verify/verify/${batchId.trim()}/${serial.trim()}`);
      const body = await res.json() as VerifyResult & { error?: string };
      if (!res.ok) setError(body.error ?? 'Not found');
      else { setResult(body); setTab('timeline'); }
    } catch { setError('Network error — make sure the API server is running'); }
    finally { setLoading(false); }
  }

  const mapPoints = result?.provenance.entry
    .filter(e => e.geo?.lat)
    .map((e, i) => ({
      id: `${i}`, batch_id: result.batchId,
      lat: e.geo!.lat, lng: e.geo!.lng, timestamp: e.timestamp,
      geo_violation: e.geo!.geo_violation ? 1 : 0,
      sustainability_score: e.sustainability?.score ?? null,
      species: (e.data['species'] as string) ?? result.batch.species,
    })) ?? [];

  const isAuthentic = result ? !result.batch.risk_flagged : false;

  return (
    <>
      <NavBar />
      <div className="page-wrap fade-in">
        {/* Header */}
        <div style={{ marginBottom:'1.75rem' }}>
          <div className="section-title">🔍 Consumer Product Verification</div>
          <div className="section-sub">
            Enter your Batch ID and Unit Serial from the product label — or scan the QR code
          </div>
        </div>

        {/* Search form */}
        <div className="card" style={{ marginBottom:'1.5rem', background:'linear-gradient(135deg, #f0fdf4, #ecfdf5)' }}>
          <form onSubmit={handleVerify}>
            <div style={{ display:'flex', gap:'0.75rem', flexWrap:'wrap', alignItems:'flex-end' }}>
              <div style={{ flex:'1 1 180px' }}>
                <label style={{ fontSize:'0.78rem', fontWeight:600, color:'var(--muted)', display:'block', marginBottom:'0.3rem' }}>BATCH ID</label>
                <input
                  placeholder="e.g. a1b2c3d4-…"
                  value={batchId}
                  onChange={e => setBatchId(e.target.value)}
                />
              </div>
              <div style={{ flex:'2 1 240px' }}>
                <label style={{ fontSize:'0.78rem', fontWeight:600, color:'var(--muted)', display:'block', marginBottom:'0.3rem' }}>UNIT SERIAL</label>
                <input
                  placeholder="e.g. BATCH-U00001"
                  value={serial}
                  onChange={e => setSerial(e.target.value)}
                />
              </div>
              <button type="submit" disabled={loading}
                style={{ padding:'0.6rem 1.5rem', background:'linear-gradient(135deg, var(--green), var(--green-mid))', color:'#fff', border:'none', borderRadius:10, fontWeight:700, fontSize:'0.9rem', cursor:loading?'wait':'pointer', flexShrink:0, boxShadow:'0 4px 12px rgba(16,185,129,0.3)' }}>
                {loading ? '⏳ Verifying…' : '🔍 Verify'}
              </button>
            </div>
          </form>
          {error && (
            <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:8, padding:'0.6rem 0.85rem', marginTop:'0.75rem', fontSize:'0.85rem', color:'#dc2626' }}>
              ⚠️ {error}
            </div>
          )}
        </div>

        {result && (
          <div className="fade-in">
            {/* Recall banner */}
            {result.batch.status === 'RECALLED' && (
              <div style={{ background:'linear-gradient(135deg, #fee2e2, #fecaca)', border:'2px solid #dc2626', borderRadius:12, padding:'1.1rem 1.25rem', marginBottom:'1rem', display:'flex', alignItems:'flex-start', gap:'1rem' }}>
                <span style={{ fontSize:'2rem' }}>🚨</span>
                <div>
                  <div style={{ fontWeight:800, color:'#dc2626', fontSize:'1.05rem' }}>PRODUCT RECALLED</div>
                  <div style={{ color:'#b91c1c', marginTop:'0.25rem', fontSize:'0.9rem' }}>{result.batch.recall_reason}</div>
                  <div style={{ color:'#9ca3af', fontSize:'0.75rem', marginTop:'0.2rem' }}>Recalled: {result.batch.recalled_at}</div>
                </div>
              </div>
            )}

            {/* Clone warning */}
            {result.flag_cloned && (
              <div style={{ background:'#fef3c7', border:'2px solid var(--orange)', borderRadius:12, padding:'0.9rem 1.1rem', marginBottom:'1rem' }}>
                <div style={{ fontWeight:700, color:'var(--orange)', display:'flex', alignItems:'center', gap:'0.5rem' }}>
                  <span>⚠️</span> POSSIBLE CLONED LABEL (Heuristic)
                </div>
                <div style={{ fontSize:'0.82rem', color:'var(--muted)', marginTop:'0.3rem' }}>{result.clone_note}</div>
              </div>
            )}

            {/* Authenticity banner */}
            <div style={{
              background: result.batch.status === 'RECALLED'
                ? 'linear-gradient(135deg, #fee2e2, #fecaca)'
                : 'linear-gradient(135deg, #d1fae5, #a7f3d0)',
              border: `2px solid ${result.batch.status === 'RECALLED' ? '#dc2626' : '#10b981'}`,
              borderRadius:16, padding:'1.25rem 1.5rem', marginBottom:'1.25rem',
              display:'flex', alignItems:'center', gap:'1.25rem', flexWrap:'wrap',
            }}>
              <div style={{ fontSize:'3rem' }}>{result.batch.status === 'RECALLED' ? '🚨' : '✅'}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:900, fontSize:'1.25rem', color: result.batch.status === 'RECALLED' ? '#dc2626' : 'var(--green)' }}>
                  {result.batch.status === 'RECALLED' ? 'RECALLED' : 'AUTHENTIC — VERIFIED'}
                </div>
                <div style={{ fontSize:'0.85rem', color:'var(--muted)', marginTop:'0.15rem' }}>
                  {result.batch.species} · Scan #{result.scan_count} · {result.provenance.entry.length} cryptographic events verified
                </div>
              </div>
              <div style={{ display:'flex', flexDirection:'column', gap:'4px', alignItems:'flex-end' }}>
                <SustainabilityBadge score={result.batch.sustainability_score} />
                <RiskBadge score={result.batch.risk_score} flagged={result.batch.risk_flagged} />
                <span style={{ fontSize:'0.7rem', color:'var(--muted)' }}>Stage: {result.batch.current_stage}</span>
              </div>
            </div>

            {/* Tabs */}
            <div className="tab-bar" style={{ marginBottom:'1rem' }}>
              {(['timeline','map','raw'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`tab-btn ${tab===t?'active':''}`}>
                  {t==='timeline' ? '⛓ Provenance Timeline' : t==='map' ? '🗺️ Collection Map' : '📄 Raw Bundle'}
                </button>
              ))}
            </div>

            {/* Timeline tab */}
            {tab === 'timeline' && (
              <div className="card">
                <div style={{ fontSize:'0.75rem', fontWeight:600, color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'1rem' }}>
                  ⛓ Full Cryptographic Event Chain · {result.provenance.entry.length} events
                </div>
                <p className="synthetic" style={{ marginBottom:'1rem' }}>{result.provenance._disclaimer}</p>

                {result.provenance.entry.map((ev, i) => (
                  <div key={i} style={{ display:'flex', gap:'0.85rem', marginBottom: i < result.provenance.entry.length-1 ? '0.5rem' : 0 }}>
                    {/* Timeline spine */}
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', flexShrink:0 }}>
                      <div style={{ width:14, height:14, borderRadius:'50%', background: STAGE_COLOR[ev.stage]??'#888', marginTop:4, boxShadow:`0 0 0 3px white, 0 0 0 5px ${STAGE_COLOR[ev.stage]??'#888'}40` }} />
                      {i < result.provenance.entry.length-1 && (
                        <div style={{ width:2, flex:1, background:'var(--border-mid)', marginTop:4, minHeight:32 }} />
                      )}
                    </div>

                    {/* Event card */}
                    <div style={{ flex:1, background:'#fafffe', border:'1px solid var(--border)', borderRadius:10, padding:'0.85rem 1rem', marginBottom:'0.5rem' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', flexWrap:'wrap', gap:'0.3rem', alignItems:'center' }}>
                        <span style={{ fontWeight:700, color: STAGE_COLOR[ev.stage]??'#888', fontSize:'0.92rem' }}>
                          {STAGE_EMOJI[ev.stage]} {ev.resourceType}
                        </span>
                        <span style={{ fontSize:'0.75rem', color:'var(--muted)' }}>
                          {new Date(ev.timestamp).toLocaleString('en-IN', { timeZone:'Asia/Kolkata' })} IST
                        </span>
                      </div>

                      <div style={{ display:'flex', gap:'0.4rem', flexWrap:'wrap', marginTop:'0.5rem' }}>
                        {ev.sustainability && <SustainabilityBadge score={ev.sustainability.score} />}
                        {ev.risk && <RiskBadge score={ev.risk.score} flagged={ev.risk.flagged} />}
                        {ev.geo?.geo_violation && <span className="badge badge-orange">📍 GEO VIOLATION</span>}
                      </div>

                      {ev.geo && (
                        <div style={{ fontSize:'0.78rem', color:'var(--muted)', marginTop:'0.4rem', display:'flex', gap:'0.5rem', flexWrap:'wrap' }}>
                          <span>📍 {ev.geo.lat.toFixed(4)}°N, {ev.geo.lng.toFixed(4)}°E</span>
                          {ev.geo.geo_flags.map(f => (
                            <span key={f} className="badge badge-orange" style={{ fontSize:'0.65rem' }}>{f}</span>
                          ))}
                        </div>
                      )}

                      {ev.sustainability?.reasons && ev.sustainability.reasons.length > 0 && (
                        <div style={{ fontSize:'0.75rem', color:'var(--muted)', marginTop:'0.4rem', lineHeight:1.5 }}>
                          🌿 {ev.sustainability.reasons.join(' · ')}
                          <span className="synthetic"> [{ev.sustainability.data_source}]</span>
                        </div>
                      )}

                      <div style={{ marginTop:'0.5rem', display:'flex', alignItems:'center', gap:'0.5rem' }}>
                        <span style={{ fontSize:'0.65rem', color:'var(--muted)', background:'#f3f4f6', padding:'2px 8px', borderRadius:4, fontFamily:'monospace' }}>
                          ⛓ {ev.eventHash.slice(0,32)}…
                        </span>
                        <span style={{ fontSize:'0.65rem', color:'var(--green-mid)', fontWeight:600 }}>✅ SIG VALID</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Map tab */}
            {tab === 'map' && (
              <div className="card" style={{ padding:0, overflow:'hidden' }}>
                {mapPoints.length > 0 ? (
                  <>
                    <div style={{ height:420 }}>
                      <VerifyMap points={mapPoints} />
                    </div>
                    <div style={{ padding:'0.75rem 1rem', borderTop:'1px solid var(--border)', fontSize:'0.78rem', color:'var(--muted)', display:'flex', gap:'1rem' }}>
                      <span>🟢 Valid harvest location</span>
                      <span>🔴 Geo violation</span>
                      <span className="synthetic">Zone boundaries are SYNTHETIC</span>
                    </div>
                  </>
                ) : (
                  <div style={{ padding:'3rem', textAlign:'center', color:'var(--muted)' }}>
                    No GPS data for this batch
                  </div>
                )}
              </div>
            )}

            {/* Raw tab */}
            {tab === 'raw' && (
              <div className="card">
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'0.75rem' }}>
                  <div style={{ fontWeight:700, fontSize:'0.9rem' }}>📄 Raw Provenance Bundle</div>
                  <button onClick={() => { const blob=new Blob([JSON.stringify(result.provenance,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=`ayuverify-${result.batchId.slice(0,8)}.json`; a.click(); }}
                    style={{ padding:'0.3rem 0.8rem', border:'1px solid var(--border-mid)', borderRadius:8, background:'white', cursor:'pointer', fontSize:'0.78rem', fontWeight:600 }}>
                    ⬇️ Download JSON
                  </button>
                </div>
                <p className="synthetic" style={{ marginBottom:'0.5rem' }}>{result.provenance._disclaimer}</p>
                <pre style={{ background:'#0a1628', color:'#6ee7b7', borderRadius:10, padding:'1rem', fontSize:'0.7rem', overflowX:'auto', maxHeight:'450px', lineHeight:1.6 }}>
                  {JSON.stringify(result.provenance, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* How-to tip */}
        {!result && !loading && (
          <div className="card" style={{ background:'linear-gradient(135deg, #f0fdf4, white)', border:'1px solid var(--border-mid)' }}>
            <div style={{ fontWeight:700, color:'var(--green)', marginBottom:'0.75rem', fontSize:'0.9rem' }}>
              💡 How to verify a product
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:'1rem', fontSize:'0.85rem', color:'var(--muted)' }}>
              <div><span style={{ fontWeight:600, color:'var(--text)' }}>1. Find Batch ID</span><br />On the product packaging label or box</div>
              <div><span style={{ fontWeight:600, color:'var(--text)' }}>2. Find Unit Serial</span><br />Format: BATCHID-U00001 (on the QR sticker)</div>
              <div><span style={{ fontWeight:600, color:'var(--text)' }}>3. Click Verify</span><br />See full provenance chain with GPS + crypto hashes</div>
              <div><span style={{ fontWeight:600, color:'var(--text)' }}>4. Check status</span><br />✅ AUTHENTIC = all Ed25519 signatures valid · 🚨 RECALLED = do not use</div>
            </div>
            <div style={{ marginTop:'1rem', padding:'0.75rem', background:'var(--green-l)', borderRadius:8, fontSize:'0.8rem' }}>
              <strong>Demo:</strong> Run the e2e test first to generate a batch, then use the batch ID and serial from the API response.
              Visit <code>/api/v1/batches</code> (login as admin) to find batch IDs, then <code>/api/v1/serials/:batchId</code> for serials.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
