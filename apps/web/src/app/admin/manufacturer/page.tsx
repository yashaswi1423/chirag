'use client';
import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import LoginForm from '@/components/LoginForm';
import { apiManufacturerStats } from '@/lib/api';
import type { PackagingEventRow } from '@/lib/api';
import { getToken, getRole, clearSession } from '@/lib/auth';

export default function ManufacturerDashboard() {
  const [token, setToken]     = useState<string | null>(null);
  const [role,  setRole]      = useState<string | null>(null);
  const [events, setEvents]   = useState<PackagingEventRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch]   = useState('');
  const [filter, setFilter]   = useState<'all'|'recalled'|'flagged'>('all');

  useEffect(() => {
    const t = getToken(); const r = getRole();
    if (t) { setToken(t); setRole(r); load(t); }
  }, []);

  async function load(t: string) {
    setLoading(true);
    const res = await apiManufacturerStats(t);
    if (res.ok) setEvents(res.data.events);
    setLoading(false);
  }

  function handleLogin(r: string) {
    const t = getToken(); setToken(t); setRole(r);
    if (t) load(t);
  }

  if (!token) return <><NavBar /><LoginForm onLogin={handleLogin} /></>;

  const filtered = events.filter(e => {
    const matchSearch = !search
      || e.batch_id.includes(search)
      || (e.species ?? '').toLowerCase().includes(search.toLowerCase())
      || (e.product_name ?? '').toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === 'all' ? true :
      filter === 'recalled' ? e.status === 'RECALLED' :
      filter === 'flagged' ? e.risk_flagged === 1 : true;
    return matchSearch && matchFilter;
  });

  const totalUnits   = events.reduce((s, e) => s + (e.unit_count ?? 0), 0);
  const recalled     = events.filter(e => e.status === 'RECALLED').length;
  const riskFlagged  = events.filter(e => e.risk_flagged).length;
  const products     = [...new Set(events.map(e => e.product_name).filter(Boolean))].length;

  // Check expiry — count expired batches
  const today = new Date();
  const expiringSoon = events.filter(e => {
    if (!e.expiry_date) return false;
    const exp = new Date(e.expiry_date);
    const diff = (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 90;
  }).length;

  return (
    <>
      <NavBar />
      <div style={{ maxWidth:1200, margin:'0 auto', padding:'1.5rem' }}>
        {/* Header */}
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1.25rem' }}>
          <div>
            <h1 style={{ fontSize:'1.5rem', color:'var(--orange)' }}>🏭 Manufacturer Dashboard</h1>
            <p style={{ color:'var(--muted)', fontSize:'0.88rem', marginTop:'0.25rem' }}>
              PACKAGING events · Unit counts · Expiry tracking · Product status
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
            { label:'Batches Packaged', value: events.length,  color:'var(--orange)' },
            { label:'Total Units',      value: totalUnits.toLocaleString(), color:'var(--blue)' },
            { label:'Products',         value: products,        color:'var(--green)' },
            { label:'Recalled',         value: recalled,        color: recalled > 0 ? 'var(--red)' : 'var(--green)' },
            { label:'Expiring ≤90d',    value: expiringSoon,   color: expiringSoon > 0 ? 'var(--orange)' : 'var(--green)' },
            { label:'Risk Flagged',     value: riskFlagged,    color: riskFlagged > 0 ? 'var(--orange)' : 'var(--green)' },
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
            placeholder="Search batch ID, species, product…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ flex:'1 1 240px', maxWidth:360, padding:'0.4rem 0.75rem', border:'1px solid var(--border)', borderRadius:'var(--radius)', fontSize:'0.88rem', background:'var(--card)', color:'var(--text)' }}
          />
          {(['all','recalled','flagged'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} style={{
              padding:'0.35rem 0.9rem', border:'none', borderRadius:'var(--radius)', fontSize:'0.82rem', cursor:'pointer',
              background: filter === f ? 'var(--orange)' : 'var(--card)',
              color: filter === f ? '#fff' : 'var(--text)',
              fontWeight: filter === f ? 700 : 400,
              boxShadow: 'var(--shadow)',
            }}>
              {f === 'all' ? '📦 All' : f === 'recalled' ? '🚨 Recalled' : '⚠️ Risk Flagged'}
            </button>
          ))}
        </div>

        {loading && <p style={{ color:'var(--muted)' }}>Loading…</p>}

        {/* Packaging Events table */}
        <div className="card" style={{ padding:0, overflow:'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Batch ID</th>
                <th>Species</th>
                <th>Product Name</th>
                <th>Packaged On</th>
                <th>Units</th>
                <th>Unit Weight</th>
                <th>Expiry</th>
                <th>Status</th>
                <th>Risk Score</th>
                <th>Hash</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((e, i) => {
                const expDate = e.expiry_date ? new Date(e.expiry_date) : null;
                const daysLeft = expDate ? Math.ceil((expDate.getTime() - today.getTime()) / 86400000) : null;
                const expColor = daysLeft == null ? 'var(--muted)' : daysLeft < 0 ? 'var(--red)' : daysLeft <= 90 ? 'var(--orange)' : 'var(--green)';

                return (
                  <tr key={i}>
                    <td><code style={{ fontSize:'0.75rem' }}>{e.batch_id.slice(0,8)}…</code></td>
                    <td style={{ fontStyle:'italic', fontSize:'0.82rem' }}>{e.species}</td>
                    <td style={{ fontSize:'0.82rem' }}>{e.product_name ?? '—'}</td>
                    <td style={{ fontSize:'0.78rem', color:'var(--muted)' }}>
                      {new Date(e.timestamp).toLocaleDateString()}
                    </td>
                    <td style={{ fontWeight:600, color:'var(--blue)' }}>
                      {e.unit_count?.toLocaleString() ?? '—'}
                    </td>
                    <td style={{ fontSize:'0.82rem' }}>
                      {e.unit_weight_g != null ? `${e.unit_weight_g}g` : '—'}
                    </td>
                    <td style={{ fontSize:'0.82rem', color: expColor, fontWeight: daysLeft != null && daysLeft <= 90 ? 700 : 400 }}>
                      {e.expiry_date ?? '—'}
                      {daysLeft != null && daysLeft >= 0 && daysLeft <= 90 && (
                        <span style={{ marginLeft:'0.3rem', fontSize:'0.72rem' }}>({daysLeft}d)</span>
                      )}
                      {daysLeft != null && daysLeft < 0 && (
                        <span style={{ marginLeft:'0.3rem', fontSize:'0.72rem', color:'var(--red)' }}>(EXPIRED)</span>
                      )}
                    </td>
                    <td>
                      <span style={{
                        padding:'0.15rem 0.5rem', borderRadius:999, fontSize:'0.78rem', fontWeight:600,
                        background:
                          e.status === 'RECALLED' ? 'var(--red)' :
                          e.status === 'PACKAGING' ? 'var(--green)' : 'var(--blue)',
                        color:'#fff',
                      }}>
                        {e.status}
                      </span>
                    </td>
                    <td>
                      {e.risk_score != null ? (
                        <span style={{
                          padding:'0.15rem 0.5rem', borderRadius:999, fontSize:'0.78rem', fontWeight:600,
                          background: e.risk_flagged ? 'var(--orange)' : 'var(--card)',
                          color: e.risk_flagged ? '#fff' : 'var(--muted)',
                          border: e.risk_flagged ? 'none' : '1px solid var(--border)',
                        }}>
                          {e.risk_score.toFixed(2)} {e.risk_flagged ? '⚠️' : ''}
                        </span>
                      ) : '—'}
                    </td>
                    <td><code style={{ fontSize:'0.72rem', color:'var(--muted)' }}>{e.event_hash.slice(0,8)}…</code></td>
                  </tr>
                );
              })}
              {filtered.length === 0 && !loading && (
                <tr><td colSpan={10} style={{ textAlign:'center', color:'var(--muted)', padding:'2.5rem' }}>
                  {events.length === 0
                    ? 'No packaging events yet — run e2e.js to generate data'
                    : 'No results for current filter'}
                </td></tr>
              )}
            </tbody>
          </table>
          <div style={{ padding:'0.5rem 1rem', borderTop:'1px solid var(--border)', fontSize:'0.78rem', color:'var(--muted)' }}>
            Showing {filtered.length} of {events.length} packaging events
          </div>
        </div>
      </div>
    </>
  );
}
