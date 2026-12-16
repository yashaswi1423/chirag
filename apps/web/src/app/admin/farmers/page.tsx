'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import { apiFarmerStats } from '@/lib/api';
import type { HarvestPoint, QuotaRow, IncentiveRow } from '@/lib/api';
import { getToken as gt, getRole as gr, clearSession as cs } from '@/lib/auth';

const HarvestMap = dynamic(() => import('@/components/HarvestMap'), { ssr: false });

export default function FarmerDashboard() {
  const [token, setToken]       = useState<string | null>(null);
  const [role,  setRole]        = useState<string | null>(null);
  const [points, setPoints]     = useState<HarvestPoint[]>([]);
  const [incentives, setInc]    = useState<IncentiveRow[]>([]);
  const [quota, setQuota]       = useState<QuotaRow[]>([]);
  const [loading, setLoading]   = useState(false);
  const [tab, setTab]           = useState<'map'|'incentives'|'quota'>('map');

  useEffect(() => {
    const t = gt(); const r = gr();
    if (t) { setToken(t); setRole(r); load(t); }
  }, []);

  async function load(t: string) {
    setLoading(true);
    const res = await apiFarmerStats(t);
    if (res.ok) {
      setPoints(res.data.points);
      setInc(res.data.incentives);
      setQuota(res.data.quotaUsage);
    }
    setLoading(false);
  }

  function handleLogin(r: string) {
    const t = gt(); setToken(t); setRole(r);
    if (t) load(t);
  }

  if (!token) return <><NavBar /><LoginForm onLogin={handleLogin} /></>;

  const flaggedCount = points.filter(p => p.geo_violation).length;
  const avgScore = points.length
    ? (points.reduce((s, p) => s + (p.sustainability_score ?? 0), 0) / points.length).toFixed(1)
    : '—';

  const TABS = [
    { id:'map' as const,        label:'🗺️ Harvest Map' },
    { id:'incentives' as const, label:'💰 Incentives'  },
    { id:'quota' as const,      label:'📏 Quota Usage' },
  ];

  return (
    <>
      <NavBar />
      <div style={{ maxWidth:1200, margin:'0 auto', padding:'1.5rem' }}>
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1.25rem' }}>
          <div>
            <h1 style={{ fontSize:'1.5rem', color:'var(--green)' }}>🌿 Farmer Dashboard</h1>
            <p style={{ color:'var(--muted)', fontSize:'0.88rem', marginTop:'0.25rem' }}>
              COLLECTION events · GPS analysis · Eco incentives
            </p>
          </div>
          <div style={{ display:'flex', gap:'0.5rem', alignItems:'center' }}>
            <span className="badge badge-grey">{role}</span>
            <button onClick={() => { cs(); setToken(null); }}
              style={{ background:'none', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'0.3rem 0.8rem', color:'var(--muted)', fontSize:'0.85rem', cursor:'pointer' }}>
              Sign out
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'1rem', marginBottom:'1.5rem' }}>
          {[
            { label:'Total Harvests',    value: points.length,  color:'var(--green)' },
            { label:'Avg Eco Score',     value: avgScore,       color:'var(--blue)' },
            { label:'Geo Violations',    value: flaggedCount,   color: flaggedCount > 0 ? 'var(--red)' : 'var(--green)' },
            { label:'Active Farmers',    value: incentives.length, color:'var(--blue)' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card" style={{ textAlign:'center' }}>
              <div style={{ fontSize:'2rem', fontWeight:800, color }}>{value}</div>
              <div style={{ fontSize:'0.82rem', color:'var(--muted)', marginTop:'0.25rem' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display:'flex', gap:'0.25rem', marginBottom:'1.25rem', flexWrap:'wrap' }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              padding:'0.4rem 1rem', border:'none', borderRadius:'var(--radius)', fontSize:'0.88rem', cursor:'pointer',
              background: tab === t.id ? 'var(--green)' : 'var(--card)',
              color: tab === t.id ? '#fff' : 'var(--text)',
              fontWeight: tab === t.id ? 700 : 400,
              boxShadow: 'var(--shadow)',
            }}>{t.label}</button>
          ))}
        </div>

        {loading && <p style={{ color:'var(--muted)' }}>Loading…</p>}

        {/* Map */}
        {tab === 'map' && (
          <div className="card" style={{ padding:0, overflow:'hidden' }}>
            <div style={{ height:460 }}>
              <HarvestMap points={points} />
            </div>
            <div style={{ padding:'0.75rem 1rem', borderTop:'1px solid var(--border)', display:'flex', gap:'1.5rem', fontSize:'0.82rem', color:'var(--muted)' }}>
              <span>🟢 Valid harvest</span>
              <span>🔴 Geo violation</span>
              <span className="synthetic">Zone boundaries are SYNTHETIC</span>
            </div>
          </div>
        )}

        {/* Incentives table */}
        {tab === 'incentives' && (
          <div className="card">
            <h3 style={{ marginBottom:'1rem', fontSize:'1rem' }}>
              Farmer Incentive Ledger <span className="synthetic">[Plain DB ledger — not crypto]</span>
            </h3>
            <table>
              <thead>
                <tr>
                  <th>Username</th><th>Display Name</th><th>Harvests</th>
                  <th>Total Earned (INR)</th><th>Avg Eco Score</th>
                </tr>
              </thead>
              <tbody>
                {incentives.map((r, i) => (
                  <tr key={i}>
                    <td><code style={{ fontSize:'0.8rem' }}>{r.username}</code></td>
                    <td>{r.display_name ?? '—'}</td>
                    <td>{r.entries}</td>
                    <td style={{ color:'var(--green)', fontWeight:600 }}>₹{r.total_credited.toFixed(2)}</td>
                    <td>
                      <span style={{
                        color: r.avg_sustainability_score >= 70 ? 'var(--green)' : r.avg_sustainability_score >= 50 ? 'var(--orange)' : 'var(--red)',
                        fontWeight: 600,
                      }}>
                        {r.avg_sustainability_score?.toFixed(1)}/100
                      </span>
                      <span className="synthetic" style={{ marginLeft:'0.5rem' }}>[SYNTHETIC]</span>
                    </td>
                  </tr>
                ))}
                {incentives.length === 0 && (
                  <tr><td colSpan={5} style={{ textAlign:'center', color:'var(--muted)', padding:'2rem' }}>No incentive data yet — run the e2e test to generate data</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Quota table */}
        {tab === 'quota' && (
          <div className="card">
            <h3 style={{ marginBottom:'1rem', fontSize:'1rem' }}>
              Zone Quota Usage <span className="synthetic">[SYNTHETIC quota values]</span>
            </h3>
            <table>
              <thead>
                <tr><th>Zone</th><th>Species</th><th>Season</th><th>Used (kg)</th><th>Quota (kg)</th><th>% Used</th></tr>
              </thead>
              <tbody>
                {quota.map((r, i) => {
                  const pct = r.quota_kg_per_season > 0 ? (r.used_kg / r.quota_kg_per_season * 100) : 0;
                  return (
                    <tr key={i}>
                      <td style={{ fontSize:'0.82rem' }}>{r.zone_name}</td>
                      <td style={{ fontStyle:'italic', fontSize:'0.82rem' }}>{r.species_name}</td>
                      <td>{r.season}</td>
                      <td>{r.used_kg.toFixed(1)}</td>
                      <td>{r.quota_kg_per_season}</td>
                      <td style={{ minWidth:120 }}>
                        <div style={{ background:'var(--bg)', borderRadius:4, height:8, width:'100%' }}>
                          <div style={{ background: pct > 90 ? 'var(--red)' : pct > 70 ? 'var(--orange)' : 'var(--green)', height:'100%', borderRadius:4, width:`${Math.min(pct,100)}%` }} />
                        </div>
                        <span style={{ fontSize:'0.78rem', color:'var(--muted)' }}>{pct.toFixed(0)}%</span>
                      </td>
                    </tr>
                  );
                })}
                {quota.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign:'center', color:'var(--muted)', padding:'2rem' }}>No quota data yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
