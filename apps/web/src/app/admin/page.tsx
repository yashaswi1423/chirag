'use client';
import { useEffect, useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import {
  apiAnalyticsOverview, apiHarvestMap, apiQuotaUsage,
  apiIncentives, apiRecalls, apiRecall,
  type Overview, type HarvestPoint, type QuotaRow, type IncentiveRow, type BatchRow,
} from '@/lib/api';
import { getToken, getRole, clearSession, saveSession } from '@/lib/auth';

// Leaflet must be loaded client-side only (no SSR)
const HarvestMap = dynamic(() => import('@/components/HarvestMap'), { ssr: false });

type Tab = 'overview' | 'map' | 'quota' | 'incentives' | 'recalls';

export default function AdminPage() {
  const [token, setToken]       = useState<string | null>(null);
  const [role, setRoleState]    = useState<string | null>(null);
  const [tab, setTab]           = useState<Tab>('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [points, setPoints]     = useState<HarvestPoint[]>([]);
  const [quota, setQuota]       = useState<QuotaRow[]>([]);
  const [incentives, setIncentives] = useState<IncentiveRow[]>([]);
  const [recalls, setRecalls]   = useState<BatchRow[]>([]);
  const [loading, setLoading]   = useState(false);
  const [recallReason, setRecallReason] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = getToken(); const r = getRole();
    if (t) { setToken(t); setRoleState(r); loadAll(t); }
  }, []);

  async function loadAll(t: string) {
    setLoading(true);
    const [ov, mp, qu, inc, rec] = await Promise.all([
      apiAnalyticsOverview(t), apiHarvestMap(t),
      apiQuotaUsage(t), apiIncentives(t), apiRecalls(t),
    ]);
    if (ov.ok)  setOverview(ov.data.overview);
    if (mp.ok)  setPoints(mp.data.points);
    if (qu.ok)  setQuota(qu.data.quotaUsage);
    if (inc.ok) setIncentives(inc.data.incentives);
    if (rec.ok) setRecalls(rec.data.recalls);
    setLoading(false);
  }

  async function handleRecall(batchId: string) {
    if (!token) return;
    const reason = recallReason[batchId] ?? '';
    if (!reason.trim()) { alert('Enter a recall reason'); return; }
    const res = await apiRecall(token, batchId, reason);
    if (res.ok) { alert('Batch recalled'); loadAll(token); }
    else alert('Error: ' + res.error);
  }

  function handleLogin(r: string) {
    const t = getToken(); setToken(t); setRoleState(r);
    if (t) loadAll(t);
  }

  if (!token) return <><NavBar /><LoginForm onLogin={handleLogin} /></>;

  const TABS: { id: Tab; label: string }[] = [
    { id:'overview',   label:'📊 Overview'   },
    { id:'map',        label:'🗺️ Harvest Map' },
    { id:'quota',      label:'📏 Quota'       },
    { id:'incentives', label:'💰 Incentives'  },
    { id:'recalls',    label:'🚨 Recalls'     },
  ];

  return (
    <>
      <NavBar />
      <div style={{ maxWidth:1200, margin:'0 auto', padding:'1.5rem' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1.25rem' }}>
          <h1 style={{ fontSize:'1.5rem', color:'var(--blue)' }}>🗺️ Admin Analytics</h1>
          <div style={{ display:'flex', gap:'0.5rem', alignItems:'center' }}>
            <span className="badge badge-grey">{role}</span>
            <button onClick={() => { clearSession(); setToken(null); }} style={{ background:'none', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'0.3rem 0.8rem', color:'var(--muted)', fontSize:'0.85rem', cursor:'pointer' }}>Sign out</button>
          </div>
        </div>

        {/* Role dashboard quick links */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:'0.75rem', marginBottom:'1.75rem' }}>
          {[
            { href:'/admin/farmers',      emoji:'🌿', label:'Farmer Dashboard',      desc:'GPS map · Eco scores · Incentives · Quota',  color:'var(--green)',  bg:'#d1fae5' },
            { href:'/admin/lab',          emoji:'🔬', label:'Lab Analyst Dashboard', desc:'QC results · Purity % · Heavy metals · Flags',color:'var(--blue)',   bg:'var(--blue-l)' },
            { href:'/admin/manufacturer', emoji:'🏭', label:'Manufacturer Dashboard',desc:'Packaging · Units · Expiry · Recalls',         color:'var(--orange)', bg:'var(--orange-l)' },
          ].map(({ href, emoji, label, desc, color, bg }) => (
            <a key={href} href={href} style={{ textDecoration:'none' }}>
              <div className="card" style={{ borderLeft:`4px solid ${color}`, cursor:'pointer', background: bg, border:`1px solid ${color}30` }}>
                <div style={{ fontWeight:800, color, fontSize:'1rem', display:'flex', alignItems:'center', gap:'0.4rem' }}>
                  <span>{emoji}</span> {label}
                </div>
                <div style={{ fontSize:'0.78rem', color:'var(--muted)', marginTop:'0.3rem' }}>{desc}</div>
              </div>
            </a>
          ))}
        </div>

        {/* Tab bar */}
        <div style={{ display:'flex', gap:'0.25rem', marginBottom:'1.25rem', flexWrap:'wrap' }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding:'0.4rem 1rem', border:'none', borderRadius:'var(--radius)', fontSize:'0.88rem', cursor:'pointer',
              background: tab === t.id ? 'var(--blue)' : 'var(--card)',
              color: tab === t.id ? '#fff' : 'var(--text)',
              fontWeight: tab === t.id ? 700 : 400,
              boxShadow: 'var(--shadow)',
            }}>{t.label}</button>
          ))}
        </div>

        {loading && <p style={{ color:'var(--muted)' }}>Loading…</p>}

        {/* Overview */}
        {tab === 'overview' && overview && (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))', gap:'1rem' }}>
            {[
              { label:'Total Batches',    value: overview.totalBatches,    color:'var(--green)' },
              { label:'Total Events',     value: overview.totalEvents,     color:'var(--blue)' },
              { label:'Risk Flagged',     value: overview.flagged,         color:'var(--orange)' },
              { label:'Recalled',         value: overview.recalled,        color:'var(--red)' },
              { label:'Geo Violations',   value: overview.geoViolations,   color:'var(--orange)' },
              { label:'Incentives (INR)', value: `₹${overview.totalIncentiveINR.toFixed(0)}`, color:'var(--green)' },
            ].map(({ label, value, color }) => (
              <div key={label} className="card" style={{ textAlign:'center' }}>
                <div style={{ fontSize:'2rem', fontWeight:800, color }}>{value}</div>
                <div style={{ fontSize:'0.82rem', color:'var(--muted)', marginTop:'0.25rem' }}>{label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Map */}
        {tab === 'map' && (
          <div className="card" style={{ padding:0, overflow:'hidden' }}>
            <div style={{ height:500 }}>
              <HarvestMap points={points} />
            </div>
            <p className="synthetic" style={{ padding:'0.5rem 1rem' }}>
              Harvest points from COLLECTION events. Zone boundaries are SYNTHETIC.
            </p>
          </div>
        )}

        {/* Quota */}
        {tab === 'quota' && (
          <div className="card">
            <h3 style={{ marginBottom:'1rem', fontSize:'1rem' }}>Zone Quota Usage <span className="synthetic">[SYNTHETIC data]</span></h3>
            <table>
              <thead><tr><th>Zone</th><th>Species</th><th>Season</th><th>Used (kg)</th><th>Quota (kg)</th><th>%</th></tr></thead>
              <tbody>
                {quota.map((r,i) => {
                  const pct = r.quota_kg_per_season > 0 ? (r.used_kg / r.quota_kg_per_season * 100) : 0;
                  return (
                    <tr key={i}>
                      <td style={{ fontSize:'0.82rem' }}>{r.zone_name}</td>
                      <td style={{ fontSize:'0.82rem', fontStyle:'italic' }}>{r.species_name}</td>
                      <td>{r.season}</td>
                      <td>{r.used_kg.toFixed(1)}</td>
                      <td>{r.quota_kg_per_season}</td>
                      <td>
                        <div style={{ background:'var(--bg)', borderRadius:4, height:8, width:'100%', minWidth:80 }}>
                          <div style={{ background: pct > 90 ? 'var(--red)' : pct > 70 ? 'var(--orange)' : 'var(--green)', height:'100%', borderRadius:4, width:`${Math.min(pct,100)}%` }} />
                        </div>
                        <span style={{ fontSize:'0.78rem', color:'var(--muted)' }}>{pct.toFixed(0)}%</span>
                      </td>
                    </tr>
                  );
                })}
                {quota.length === 0 && <tr><td colSpan={6} style={{ textAlign:'center', color:'var(--muted)', padding:'2rem' }}>No quota data yet</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {/* Incentives */}
        {tab === 'incentives' && (
          <div className="card">
            <h3 style={{ marginBottom:'1rem', fontSize:'1rem' }}>Incentive Ledger <span className="synthetic">[Plain DB — not cryptocurrency]</span></h3>
            <table>
              <thead><tr><th>Collector</th><th>Display Name</th><th>Entries</th><th>Total Credited (INR)</th><th>Avg Sustainability</th></tr></thead>
              <tbody>
                {incentives.map((r,i) => (
                  <tr key={i}>
                    <td><code style={{ fontSize:'0.8rem' }}>{r.username}</code></td>
                    <td>{r.display_name ?? '—'}</td>
                    <td>{r.entries}</td>
                    <td>₹{r.total_credited.toFixed(2)}</td>
                    <td>{r.avg_sustainability_score?.toFixed(1)}/100 <span className="synthetic">[SYNTHETIC]</span></td>
                  </tr>
                ))}
                {incentives.length === 0 && <tr><td colSpan={5} style={{ textAlign:'center', color:'var(--muted)', padding:'2rem' }}>No incentive entries yet</td></tr>}
              </tbody>
            </table>
          </div>
        )}

        {/* Recalls */}
        {tab === 'recalls' && (
          <div>
            <div className="card" style={{ marginBottom:'1.5rem' }}>
              <h3 style={{ marginBottom:'1rem', fontSize:'1rem' }}>🚨 Recalled Batches</h3>
              <table>
                <thead><tr><th>Batch ID</th><th>Species</th><th>Recalled At</th><th>Reason</th></tr></thead>
                <tbody>
                  {recalls.map((r,i) => (
                    <tr key={i}>
                      <td><code style={{ fontSize:'0.8rem' }}>{r.id}</code></td>
                      <td style={{ fontStyle:'italic' }}>{r.species}</td>
                      <td style={{ fontSize:'0.82rem' }}>{r.recalled_at ? new Date(r.recalled_at).toLocaleString() : '—'}</td>
                      <td style={{ fontSize:'0.82rem', color:'var(--red)' }}>{r.recall_reason}</td>
                    </tr>
                  ))}
                  {recalls.length === 0 && <tr><td colSpan={4} style={{ textAlign:'center', color:'var(--muted)', padding:'2rem' }}>No recalls</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Issue recall */}
            <div className="card">
              <h3 style={{ fontSize:'1rem', marginBottom:'0.75rem' }}>Issue Recall (Admin/Regulator)</h3>
              <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem', maxWidth:500 }}>
                <input id="recall-id" placeholder="Batch ID" style={{ marginBottom:0 }} />
                <input id="recall-reason" placeholder="Reason for recall" style={{ marginBottom:0 }}
                  value={recallReason['_new'] ?? ''}
                  onChange={e => setRecallReason(r => ({ ...r, _new: e.target.value }))} />
                <button onClick={() => {
                  const id = (document.getElementById('recall-id') as HTMLInputElement)?.value;
                  if (id) handleRecall(id);
                }} style={{ background:'var(--red)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'0.5rem 1rem', cursor:'pointer', fontWeight:700 }}>
                  🚨 Issue Recall
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
