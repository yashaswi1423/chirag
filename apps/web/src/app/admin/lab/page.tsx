'use client';
import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import { apiLabStats } from '@/lib/api';
import type { QcEventRow } from '@/lib/api';
import { getToken, getRole, clearSession } from '@/lib/auth';

export default function LabDashboard() {
  const [token, setToken]     = useState<string | null>(null);
  const [role,  setRole]      = useState<string | null>(null);
  const [events, setEvents]   = useState<QcEventRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch]   = useState('');
  const [filter, setFilter]   = useState<'all'|'flagged'|'heavy_metal'|'pesticide'>('all');

  useEffect(() => {
    const t = getToken(); const r = getRole();
    if (t) { setToken(t); setRole(r); load(t); }
  }, []);

  async function load(t: string) {
    setLoading(true);
    const res = await apiLabStats(t);
    if (res.ok) setEvents(res.data.events);
    setLoading(false);
  }

  function handleLogin(r: string) {
    const t = getToken(); setToken(t); setRole(r);
    if (t) load(t);
  }

  if (!token) return <><NavBar /><LoginForm onLogin={handleLogin} /></>;

  const filtered = events.filter(e => {
    const matchSearch = !search || e.batch_id.includes(search) || (e.species ?? '').toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === 'all' ? true :
      filter === 'flagged' ? e.risk_flagged === 1 :
      filter === 'heavy_metal' ? e.heavy_metal_flag === 1 :
      filter === 'pesticide' ? e.pesticide_flag === 1 : true;
    return matchSearch && matchFilter;
  });

  const totalFlagged     = events.filter(e => e.risk_flagged).length;
  const heavyMetalIssues = events.filter(e => e.heavy_metal_flag).length;
  const pesticideIssues  = events.filter(e => e.pesticide_flag).length;
  const avgPurity        = events.length
    ? (events.reduce((s, e) => s + (e.purity_pct ?? 0), 0) / events.length).toFixed(1)
    : '—';

  return (
    <>
      <NavBar />
      <div style={{ maxWidth:1200, margin:'0 auto', padding:'1.5rem' }}>
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1.25rem' }}>
          <div>
            <h1 style={{ fontSize:'1.5rem', color:'var(--blue)' }}>🔬 Lab Analyst Dashboard</h1>
            <p style={{ color:'var(--muted)', fontSize:'0.88rem', marginTop:'0.25rem' }}>
              QC_TESTING events · Purity · Heavy metals · Pesticide flags
            </p>
          </div>
          <div style={{ display:'flex', gap:'0.5rem', alignItems:'center' }}>
            <span className="badge badge-grey">{role}</span>
            <button onClick={() => { clearSession(); setToken(null); }}
              style={{ background:'none', border:'1px solid var(--border)', borderRadius:'var(--radius)', padding:'0.3rem 0.8rem', color:'var(--muted)', fontSize:'0.85rem', cursor:'pointer' }}>
              Sign out
            </button>
          </div>
        </div>

        {/* Summary cards */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'1rem', marginBottom:'1.5rem' }}>
          {[
            { label:'QC Tests Logged',   value: events.length,     color:'var(--blue)' },
            { label:'Avg Purity %',      value: avgPurity + '%',   color:'var(--green)' },
            { label:'Heavy Metal Flags', value: heavyMetalIssues,  color: heavyMetalIssues > 0 ? 'var(--red)' : 'var(--green)' },
            { label:'Pesticide Flags',   value: pesticideIssues,   color: pesticideIssues > 0 ? 'var(--orange)' : 'var(--green)' },
            { label:'Risk Flagged',      value: totalFlagged,      color: totalFlagged > 0 ? 'var(--orange)' : 'var(--green)' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card" style={{ textAlign:'center' }}>
              <div style={{ fontSize:'2rem', fontWeight:800, color }}>{value}</div>
              <div style={{ fontSize:'0.82rem', color:'var(--muted)', marginTop:'0.25rem' }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display:'flex', gap:'0.75rem', marginBottom:'1rem', flexWrap:'wrap', alignItems:'center' }}>
          <input
            placeholder="Search batch ID or species…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ flex:'1 1 220px', maxWidth:320, padding:'0.4rem 0.75rem', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:'0.88rem', background:'var(--card)', color:'var(--text)' }}
          />
          {(['all','flagged','heavy_metal','pesticide'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding:'0.35rem 0.9rem', border:'none', borderRadius:'var(--radius)', fontSize:'0.82rem', cursor:'pointer',
              background: filter === f ? 'var(--blue)' : 'var(--card)',
              color: filter === f ? '#fff' : 'var(--text)',
              fontWeight: filter === f ? 700 : 400,
              boxShadow: 'var(--shadow)',
            }}>
              {f === 'all' ? '📋 All' : f === 'flagged' ? '⚠️ Risk Flagged' : f === 'heavy_metal' ? '☠️ Heavy Metal' : '🌿 Pesticide'}
            </button>
          ))}
        </div>

        {loading && <p style={{ color:'var(--muted)' }}>Loading…</p>}

        {/* QC Events table */}
        <div className="card" style={{ padding:0, overflow:'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Batch ID</th>
                <th>Species</th>
                <th>Date</th>
                <th>Purity %</th>
                <th>Moisture %</th>
                <th>Heavy Metal</th>
                <th>Pesticide</th>
                <th>Certificate</th>
                <th>Risk Score</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e, i) => (
                <tr key={i}>
                  <td><code style={{ fontSize:'0.75rem' }}>{e.batch_id.slice(0,8)}…</code></td>
                  <td style={{ fontStyle:'italic', fontSize:'0.82rem' }}>{e.species}</td>
                  <td style={{ fontSize:'0.78rem', color:'var(--muted)' }}>
                    {new Date(e.timestamp).toLocaleDateString()}
                  </td>
                  <td style={{ fontWeight:600, color: (e.purity_pct ?? 0) >= 90 ? 'var(--green)' : (e.purity_pct ?? 0) >= 75 ? 'var(--orange)' : 'var(--red)' }}>
                    {e.purity_pct != null ? `${e.purity_pct}%` : '—'}
                  </td>
                  <td style={{ fontSize:'0.82rem' }}>
                    {e.moisture_pct != null ? `${e.moisture_pct}%` : '—'}
                  </td>
                  <td style={{ textAlign:'center' }}>
                    {e.heavy_metal_flag
                      ? <span style={{ color:'var(--red)', fontWeight:700 }}>⚠️ FAIL</span>
                      : <span style={{ color:'var(--green)', fontSize:'0.82rem' }}>✅ PASS</span>}
                  </td>
                  <td style={{ textAlign:'center' }}>
                    {e.pesticide_flag
                      ? <span style={{ color:'var(--orange)', fontWeight:700 }}>⚠️ FAIL</span>
                      : <span style={{ color:'var(--green)', fontSize:'0.82rem' }}>✅ PASS</span>}
                  </td>
                  <td style={{ fontSize:'0.75rem', color:'var(--muted)' }}>
                    {e.certificate_ref ?? '—'}
                  </td>
                  <td>
                    {e.risk_score != null ? (
                      <span style={{
                        padding:'0.15rem 0.5rem', borderRadius:999, fontSize:'0.78rem', fontWeight:600,
                        background: e.risk_flagged ? 'var(--red)' : 'var(--green)',
                        color:'#fff',
                      }}>
                        {e.risk_score.toFixed(2)} {e.risk_flagged ? '⚠️' : ''}
                      </span>
                    ) : '—'}
                  </td>
                  <td><code style={{ fontSize:'0.72rem', color:'var(--muted)' }}>{e.event_hash.slice(0,8)}…</code></td>
                </tr>
              ))}
              {filtered.length === 0 && !loading && (
                <tr><td colSpan={10} style={{ textAlign:'center', color:'var(--muted)', padding:'2.5rem' }}>
                  {events.length === 0
                    ? 'No QC tests logged yet — run e2e.js to generate data'
                    : 'No results for current filter'}
                </td></tr>
              )}
            </tbody>
          </table>
          <div style={{ padding:'0.5rem 1rem', borderTop:'1px solid var(--border)', fontSize:'0.78rem', color:'var(--muted)' }}>
            Showing {filtered.length} of {events.length} QC events
          </div>
        </div>
      </div>
    </>
  );
}
