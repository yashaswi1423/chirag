'use client';
import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import RiskBadge from '@/components/RiskBadge';
import SustainabilityBadge from '@/components/SustainabilityBadge';
import { apiBatches, apiBatch, apiBatchBundle, type BatchRow, type PhotoCheckRow, type EventRow, type FhirBundle } from '@/lib/api';
import { getToken, getRole, clearSession } from '@/lib/auth';

const STAGE_COLOR: Record<string, string> = {
  COLLECTION: '#0d6e3f',
  PROCESSING: '#2563eb',
  QC_TESTING: '#7c3aed',
  PACKAGING:  '#d97706',
};

const STAGE_EMOJI: Record<string, string> = {
  COLLECTION: '🌿',
  PROCESSING: '⚙️',
  QC_TESTING: '🔬',
  PACKAGING:  '📦',
};

export default function DashboardPage() {
  const [token, setToken]       = useState<string | null>(null);
  const [role, setRoleState]    = useState<string | null>(null);
  const [batches, setBatches]   = useState<BatchRow[]>([]);
  const [loading, setLoading]   = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail]     = useState<{ batch: BatchRow; events: EventRow[]; photo_check?: PhotoCheckRow | null } | null>(null);
  const [bundle, setBundle]     = useState<FhirBundle | null>(null);
  const [showBundle, setShowBundle] = useState(false);
  const [qrDataUrl, setQrDataUrl]   = useState<string | null>(null);
  const [qrVerifyUrl, setQrVerifyUrl] = useState<string | null>(null);
  const [showQr, setShowQr]         = useState(false);
  const [search, setSearch]         = useState('');
  const [filterStage, setFilterStage] = useState('ALL');
  const [serials, setSerials]         = useState<string[]>([]);
  const [unitCount, setUnitCount]     = useState('100');
  const [serialMsg, setSerialMsg]     = useState<{ ok: boolean; text: string } | null>(null);
  const [serialBusy, setSerialBusy]   = useState(false);

  useEffect(() => {
    const t = getToken(); const r = getRole();
    if (t) { setToken(t); setRoleState(r); loadBatches(t); }
  }, []);

  async function loadBatches(t: string) {
    setLoading(true);
    const res = await apiBatches(t);
    setLoading(false);
    if (res.ok) setBatches(res.data.batches);
  }

  async function loadDetail(id: string) {
    if (!token) return;
    setSelected(id); setBundle(null); setShowBundle(false); setShowQr(false); setQrDataUrl(null);
    setSerials([]); setSerialMsg(null);
    const res = await apiBatch(id, token);
    if (res.ok) setDetail(res.data);
    if (res.ok && res.data.batch.current_stage === 'PACKAGING') loadSerials(id, token);
  }

  async function loadSerials(id: string, t: string) {
    try {
      const res  = await fetch(`/api/v1/serials/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${t}` } });
      const body = await res.json() as { ok: boolean; serials?: { serial: string }[] };
      if (body.ok && body.serials) setSerials(body.serials.map(s => s.serial));
    } catch { /* ignore */ }
  }

  async function generateSerials(id: string) {
    if (!token) return;
    const n = Number(unitCount);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      setSerialMsg({ ok: false, text: 'Unit count must be a whole number from 1 to 10000' }); return;
    }
    setSerialBusy(true); setSerialMsg(null);
    try {
      const res  = await fetch('/api/v1/serials/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ batchId: id, unitCount: n }),
      });
      const body = await res.json() as { ok: boolean; error?: string };
      setSerialMsg(body.ok
        ? { ok: true,  text: `✅ ${n} unit serials generated` }
        : { ok: false, text: body.error ?? `Failed (HTTP ${res.status})` });
      await loadSerials(id, token);
    } catch (e) {
      setSerialMsg({ ok: false, text: String(e) });
    }
    setSerialBusy(false);
  }

  async function loadBundle(id: string) {
    if (!token) return;
    const res = await apiBatchBundle(id, token);
    if (res.ok) { setBundle(res.data); setShowBundle(true); }
  }

  async function loadQr(id: string) {
    if (!token) return;
    try {
      const res = await fetch(`/api/v1/batches/${id}/qr-data`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json() as { ok: boolean; qrDataUrl: string; verifyUrl: string };
      if (body.ok) {
        setQrDataUrl(body.qrDataUrl);
        setQrVerifyUrl(body.verifyUrl);
        setShowQr(true);
      }
    } catch { /* ignore */ }
  }

  function handleLogin(r: string) {
    const t = getToken();
    setToken(t); setRoleState(r);
    if (t) loadBatches(t);
  }

  if (!token) return <><NavBar /><LoginForm onLogin={handleLogin} /></>;

  const filtered = batches.filter(b => {
    const matchSearch = !search || b.id.includes(search) || b.species.toLowerCase().includes(search.toLowerCase());
    const matchStage  = filterStage === 'ALL' || b.current_stage === filterStage;
    return matchSearch && matchStage;
  });

  const stages = ['ALL', 'COLLECTION', 'PROCESSING', 'QC_TESTING', 'PACKAGING'];

  const statusStyle = (s: string): React.CSSProperties => ({
    display: 'inline-block', padding: '2px 10px', borderRadius: 999,
    fontSize: '0.7rem', fontWeight: 700,
    background: s === 'RECALLED' ? '#fee2e2' : s === 'ACTIVE' ? '#d1fae5' : '#f3f4f6',
    color: s === 'RECALLED' ? '#dc2626' : s === 'ACTIVE' ? '#0d6e3f' : '#6b7280',
  });

  return (
    <>
      <NavBar />
      <div className="page-wrap fade-in">
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'1.5rem', flexWrap:'wrap', gap:'0.75rem' }}>
          <div>
            <div className="section-title">📊 Stakeholder Dashboard</div>
            <div className="section-sub">Full batch lifecycle · Cryptographic event chain · FHIR bundles</div>
          </div>
          <div style={{ display:'flex', gap:'0.5rem', alignItems:'center' }}>
            <span className="badge badge-green">{role}</span>
            <button onClick={() => { clearSession(); setToken(null); setBatches([]); setDetail(null); }}
              className="btn btn-secondary" style={{ fontSize:'0.82rem' }}>
              Sign out
            </button>
          </div>
        </div>

        {/* Summary row */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(120px,1fr))', gap:'0.75rem', marginBottom:'1.5rem' }}>
          {(['COLLECTION','PROCESSING','QC_TESTING','PACKAGING'] as const).map(stage => {
            const count = batches.filter(b => b.current_stage === stage).length;
            return (
              <div key={stage} className="stat-card" style={{ borderTop:`3px solid ${STAGE_COLOR[stage]}` }}>
                <div className="stat-value" style={{ color: STAGE_COLOR[stage] }}>{count}</div>
                <div className="stat-label">{STAGE_EMOJI[stage]} {stage.replace('_',' ')}</div>
              </div>
            );
          })}
          <div className="stat-card" style={{ borderTop:'3px solid #dc2626' }}>
            <div className="stat-value" style={{ color:'#dc2626' }}>{batches.filter(b=>b.status==='RECALLED').length}</div>
            <div className="stat-label">🚨 RECALLED</div>
          </div>
          <div className="stat-card" style={{ borderTop:'3px solid var(--orange)' }}>
            <div className="stat-value" style={{ color:'var(--orange)' }}>{batches.filter(b=>b.risk_flagged).length}</div>
            <div className="stat-label">⚠️ FLAGGED</div>
          </div>
        </div>

        {/* Search + filter */}
        <div style={{ display:'flex', gap:'0.75rem', marginBottom:'1rem', flexWrap:'wrap', alignItems:'center' }}>
          <input placeholder="🔍  Search batch ID or species…" value={search} onChange={e=>setSearch(e.target.value)}
            style={{ maxWidth:300, flex:'1 1 220px' }} />
          <div style={{ display:'flex', gap:'4px', flexWrap:'wrap' }}>
            {stages.map(s => (
              <button key={s} onClick={()=>setFilterStage(s)}
                className={`tab-btn ${filterStage===s?'active':''}`}
                style={{ fontSize:'0.78rem', padding:'0.3rem 0.7rem' }}>
                {s === 'ALL' ? 'All' : STAGE_EMOJI[s]+' '+s.replace('_',' ')}
              </button>
            ))}
          </div>
          <button onClick={()=>token && loadBatches(token)} className="btn btn-primary" style={{ fontSize:'0.82rem' }}>
            ↻ Refresh
          </button>
        </div>

        {/* Main grid */}
        <div style={{ display:'grid', gridTemplateColumns: selected ? '380px 1fr' : '1fr', gap:'1.25rem' }}>
          {/* Batch list */}
          <div style={{ minWidth:0 }}>
            {loading && (
              <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
                {[1,2,3].map(i => <div key={i} className="shimmer" style={{ height:90, borderRadius:12 }} />)}
              </div>
            )}
            <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
              {filtered.map(b => (
                <div key={b.id} className="card" onClick={() => loadDetail(b.id)} style={{
                  cursor:'pointer',
                  borderLeft: selected === b.id
                    ? `4px solid ${STAGE_COLOR[b.current_stage] ?? 'var(--green)'}`
                    : '4px solid transparent',
                  background: selected === b.id ? '#f0fdf4' : 'white',
                }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:'0.5rem' }}>
                    <div style={{ minWidth:0 }}>
                      <div style={{ fontSize:'0.72rem', color:'var(--muted)', fontFamily:'monospace', marginBottom:'2px' }}>
                        {b.id.slice(0,16)}…
                      </div>
                      <div style={{ fontWeight:700, fontSize:'0.95rem' }}>{b.species}</div>
                    </div>
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'3px', flexShrink:0 }}>
                      <span style={statusStyle(b.status)}>{b.status}</span>
                      <span style={{ fontSize:'0.7rem', color: STAGE_COLOR[b.current_stage] ?? 'var(--muted)', fontWeight:600 }}>
                        {STAGE_EMOJI[b.current_stage]} {b.current_stage}
                      </span>
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:'0.4rem', marginTop:'0.5rem', flexWrap:'wrap', alignItems:'center' }}>
                    <SustainabilityBadge score={b.sustainability_score} />
                    <RiskBadge score={b.risk_score} flagged={!!b.risk_flagged} />
                    <span style={{ fontSize:'0.7rem', color:'var(--muted)', marginLeft:'auto' }}>
                      {new Date(b.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  {b.status === 'RECALLED' && (
                    <div style={{ background:'#fee2e2', borderRadius:6, padding:'0.3rem 0.6rem', marginTop:'0.5rem', fontSize:'0.78rem', color:'#dc2626', fontWeight:600 }}>
                      🚨 {b.recall_reason}
                    </div>
                  )}
                </div>
              ))}
              {!loading && filtered.length === 0 && (
                <div style={{ textAlign:'center', padding:'3rem', color:'var(--muted)' }}>
                  <div style={{ fontSize:'2.5rem', marginBottom:'0.5rem' }}>🌿</div>
                  <div style={{ fontWeight:600 }}>No batches found</div>
                  <div style={{ fontSize:'0.85rem', marginTop:'0.3rem' }}>Submit events via the mobile app or run the e2e test</div>
                </div>
              )}
            </div>
          </div>

          {/* Detail panel */}
          {selected && detail && (
            <div className="fade-in" style={{ minWidth:0 }}>
              {/* Panel header */}
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem', flexWrap:'wrap', gap:'0.5rem' }}>
                <div>
                  <div style={{ fontWeight:800, fontSize:'1.1rem' }}>{detail.batch.species}</div>
                  <code style={{ fontSize:'0.72rem', color:'var(--muted)' }}>{detail.batch.id}</code>
                </div>
                <div style={{ display:'flex', gap:'0.4rem', flexWrap:'wrap' }}>
                  <button onClick={() => loadQr(selected)} className="btn btn-primary" style={{ fontSize:'0.78rem', padding:'0.35rem 0.8rem' }}>
                    📱 QR Code
                  </button>
                  <button onClick={() => loadBundle(selected)} className="btn btn-blue" style={{ fontSize:'0.78rem', padding:'0.35rem 0.8rem' }}>
                    📄 FHIR
                  </button>
                  <button onClick={() => { setSelected(null); setDetail(null); }} className="btn btn-secondary" style={{ fontSize:'0.78rem', padding:'0.35rem 0.6rem' }}>
                    ✕
                  </button>
                </div>
              </div>

              {/* QR Panel */}
              {showQr && qrDataUrl && (
                <div className="card qr-wrapper fade-in" style={{ marginBottom:'1rem' }}>
                  <div style={{ fontWeight:700, color:'var(--green)', fontSize:'0.9rem' }}>📱 Batch QR Code</div>
                  <img src={qrDataUrl} alt="Batch QR" width={200} height={200} />
                  <div style={{ fontSize:'0.75rem', color:'var(--muted)', textAlign:'center', maxWidth:260 }}>
                    Opens the verify page with this batch pre-filled — the consumer then enters the unit serial from the label
                  </div>
                  <div style={{ fontSize:'0.68rem', color:'var(--muted)', fontFamily:'monospace', maxWidth:260, wordBreak:'break-all', textAlign:'center' }}>
                    {qrVerifyUrl}
                  </div>
                  <button onClick={() => { const a=document.createElement('a'); a.href=qrDataUrl; a.download=`ayuverify-${selected.slice(0,8)}.png`; a.click(); }}
                    className="btn btn-primary" style={{ fontSize:'0.78rem' }}>
                    ⬇️ Download QR PNG
                  </button>
                  <button onClick={()=>setShowQr(false)} className="btn btn-secondary" style={{ fontSize:'0.75rem' }}>
                    Close
                  </button>
                </div>
              )}

              {/* Unit serials — only once the batch is packaged */}
              {detail.batch.current_stage === 'PACKAGING' && (
                <div className="card fade-in" style={{ marginBottom:'1rem' }}>
                  <div style={{ fontWeight:700, marginBottom:'0.6rem', fontSize:'0.9rem', color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em' }}>
                    🏷️ Unit Serials {serials.length > 0 && `· ${serials.length}`}
                  </div>
                  {serials.length === 0 && (role === 'MANUFACTURER' || role === 'ADMIN') && (
                    <div style={{ display:'flex', gap:'0.5rem', alignItems:'center', flexWrap:'wrap' }}>
                      <label style={{ fontSize:'0.8rem', color:'var(--muted)' }} htmlFor="unit-count">Units</label>
                      <input id="unit-count" type="number" min={1} max={10000} value={unitCount}
                        onChange={e => setUnitCount(e.target.value)} style={{ width:110 }} />
                      <button onClick={() => generateSerials(detail.batch.id)} disabled={serialBusy}
                        className="btn btn-primary" style={{ fontSize:'0.8rem' }}>
                        {serialBusy ? '⏳ Generating…' : 'Generate serials'}
                      </button>
                    </div>
                  )}
                  {serials.length === 0 && role !== 'MANUFACTURER' && role !== 'ADMIN' && (
                    <div style={{ fontSize:'0.82rem', color:'var(--muted)' }}>
                      No serials yet — the manufacturer or an admin generates them.
                    </div>
                  )}
                  {serialMsg && (
                    <div style={{ fontSize:'0.8rem', marginTop:'0.5rem', color: serialMsg.ok ? 'var(--green)' : '#dc2626' }}>
                      {serialMsg.text}
                    </div>
                  )}
                  {serials.length > 0 && (
                    <div style={{ display:'flex', flexDirection:'column', gap:'0.3rem' }}>
                      {serials.slice(0, 10).map(s => (
                        <div key={s} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:'0.5rem' }}>
                          <code style={{ fontSize:'0.75rem' }}>{s}</code>
                          <a href={`/verify?batchId=${encodeURIComponent(detail.batch.id)}&serial=${encodeURIComponent(s)}`}
                            target="_blank" rel="noreferrer" className="btn btn-secondary"
                            style={{ fontSize:'0.72rem', padding:'0.2rem 0.6rem' }}>
                            🔍 Verify
                          </a>
                        </div>
                      ))}
                      {serials.length > 10 && (
                        <div style={{ fontSize:'0.75rem', color:'var(--muted)' }}>
                          …and {serials.length - 10} more (format: {detail.batch.id}-U00001 … -U{String(serials.length).padStart(5, '0')})
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Event timeline */}
              <div className="card" style={{ marginBottom:'1rem' }}>
                <div style={{ fontWeight:700, marginBottom:'1rem', fontSize:'0.9rem', color:'var(--muted)', textTransform:'uppercase', letterSpacing:'0.05em' }}>
                  ⛓ Cryptographic Event Chain
                </div>
                {detail.events.map((ev, i) => (
                  <div key={ev.id} style={{ display:'flex', gap:'0.75rem', marginBottom: i < detail.events.length-1 ? '0.5rem' : 0 }}>
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
                      <div style={{ width:12, height:12, borderRadius:'50%', background: STAGE_COLOR[ev.stage]??'#888', marginTop:4, flexShrink:0, boxShadow:`0 0 0 3px white, 0 0 0 5px ${STAGE_COLOR[ev.stage]??'#888'}40` }} />
                      {i < detail.events.length-1 && <div style={{ width:2, flex:1, background:'var(--border-mid)', marginTop:4, minHeight:24 }} />}
                    </div>
                    <div style={{ flex:1, paddingBottom:'0.75rem', paddingTop:'0' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', flexWrap:'wrap', gap:'0.3rem', alignItems:'center' }}>
                        <span style={{ fontWeight:700, color: STAGE_COLOR[ev.stage]??'#888', fontSize:'0.88rem' }}>
                          {STAGE_EMOJI[ev.stage]} {ev.stage}
                        </span>
                        <span style={{ fontSize:'0.75rem', color:'var(--muted)' }}>
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <div style={{ display:'flex', gap:'0.35rem', flexWrap:'wrap', marginTop:'0.3rem' }}>
                        <SustainabilityBadge score={ev.sustainability_score} />
                        <RiskBadge score={ev.risk_score} flagged={!!ev.risk_flagged} />
                        {ev.geo_violation === 1 && <span className="badge badge-orange">📍 GEO VIOLATION</span>}
                        {ev.stage === 'COLLECTION' && (detail.photo_check
                          ? <span className="badge badge-green">📷 Plant photo verified ({Math.round(detail.photo_check.plant_score * 100)}%)</span>
                          : <span className="badge badge-grey">📷 No verified photo</span>)}
                      </div>
                      {ev.lat && (
                        <div style={{ fontSize:'0.75rem', color:'var(--muted)', marginTop:'0.25rem' }}>
                          📍 {ev.lat.toFixed(4)}, {ev.lng?.toFixed(4)}
                        </div>
                      )}
                      <div className="hash-pill" style={{ marginTop:'0.3rem' }}>
                        ⛓ {ev.event_hash.slice(0,40)}…
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* FHIR Bundle */}
              {showBundle && bundle && (
                <div className="card fade-in">
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'0.75rem' }}>
                    <div style={{ fontWeight:700, fontSize:'0.9rem' }}>📄 FHIR-Inspired Bundle</div>
                    <button onClick={() => setShowBundle(false)} className="btn btn-secondary" style={{ fontSize:'0.75rem', padding:'0.2rem 0.6rem' }}>✕</button>
                  </div>
                  <p className="synthetic" style={{ marginBottom:'0.5rem' }}>{bundle._disclaimer}</p>
                  <pre style={{ background:'#f8fafc', borderRadius:8, padding:'0.75rem', fontSize:'0.68rem', overflowX:'auto', maxHeight:'320px', border:'1px solid var(--border)', lineHeight:1.5 }}>
                    {JSON.stringify(bundle, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
