'use client';
import { useState } from 'react';
import { apiLogin } from '@/lib/api';
import { saveSession } from '@/lib/auth';

interface Props { onLogin: (role: string) => void; }

const DEMO_USERS = [
  { username: 'admin',              password: 'Password1!', role: 'ADMIN',        emoji: '🛡️' },
  { username: 'farmer_ravi',        password: 'Password1!', role: 'FARMER',       emoji: '🌿' },
  { username: 'processor_priya',    password: 'Password1!', role: 'PROCESSOR',    emoji: '⚙️' },
  { username: 'lab_analyst',        password: 'Password1!', role: 'QC_LAB',       emoji: '🔬' },
  { username: 'manufacturer_amv',   password: 'Password1!', role: 'MANUFACTURER', emoji: '🏭' },
  { username: 'regulator',          password: 'Password1!', role: 'REGULATOR',    emoji: '📋' },
];

export default function LoginForm({ onLogin }: Props) {
  const [user, setUser]       = useState('admin');
  const [pass, setPass]       = useState('Password1!');
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    const res = await apiLogin(user, pass);
    setLoading(false);
    if (!res.ok) { setError(res.error); return; }
    saveSession(res.data.token, res.data.role, res.data.userId);
    onLogin(res.data.role);
  }

  return (
    <div style={{ minHeight:'80vh', display:'flex', alignItems:'center', justifyContent:'center', padding:'1rem' }}>
      <div style={{ width:'100%', maxWidth:420 }}>
        {/* Brand */}
        <div style={{ textAlign:'center', marginBottom:'2rem' }}>
          <div style={{ fontSize:'3rem', marginBottom:'0.5rem' }}>🌿</div>
          <h1 style={{ fontSize:'1.75rem', fontWeight:900, color:'var(--green)', letterSpacing:'-0.03em' }}>
            Ayu<span style={{ color:'var(--green-mid)' }}>Verify</span>
          </h1>
          <p style={{ color:'var(--muted)', fontSize:'0.88rem', marginTop:'0.3rem' }}>
            Cryptographic Herbal Supply Chain Traceability
          </p>
        </div>

        {/* Login card */}
        <div className="card" style={{ boxShadow:'0 8px 32px rgba(13,110,63,0.15)', border:'1px solid var(--border-mid)' }}>
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom:'1rem' }}>
              <label style={{ fontSize:'0.82rem', fontWeight:600, color:'var(--text-mid)', display:'block', marginBottom:'0.3rem' }}>
                Username
              </label>
              <input
                value={user}
                onChange={e => setUser(e.target.value)}
                placeholder="Enter username"
                autoComplete="username"
              />
            </div>
            <div style={{ marginBottom:'1.25rem' }}>
              <label style={{ fontSize:'0.82rem', fontWeight:600, color:'var(--text-mid)', display:'block', marginBottom:'0.3rem' }}>
                Password
              </label>
              <input
                type="password"
                value={pass}
                onChange={e => setPass(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div style={{ background:'#fee2e2', border:'1px solid #fca5a5', borderRadius:8, padding:'0.5rem 0.75rem', marginBottom:'1rem', fontSize:'0.85rem', color:'#dc2626' }}>
                ⚠️ {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width:'100%', padding:'0.65rem', cursor: loading ? 'wait' : 'pointer',
                background: loading ? 'var(--grey)' : 'linear-gradient(135deg, var(--green) 0%, var(--green-mid) 100%)',
                color:'#fff', border:'none', borderRadius:10, fontWeight:700, fontSize:'0.95rem',
                boxShadow: loading ? 'none' : '0 4px 12px rgba(16,185,129,0.35)',
                transition:'all 0.2s',
              }}
            >
              {loading ? '⏳ Signing in…' : '→ Sign In'}
            </button>
          </form>

          {/* Quick-select demo users */}
          <div style={{ marginTop:'1.25rem', borderTop:'1px solid var(--border)', paddingTop:'1rem' }}>
            <div style={{ fontSize:'0.75rem', fontWeight:600, color:'var(--muted)', marginBottom:'0.5rem', textTransform:'uppercase', letterSpacing:'0.05em' }}>
              Quick login — demo accounts
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.4rem' }}>
              {DEMO_USERS.map(u => (
                <button
                  key={u.username}
                  type="button"
                  onClick={() => { setUser(u.username); setPass(u.password); }}
                  style={{
                    padding:'0.35rem 0.5rem', border:'1px solid var(--border-mid)',
                    borderRadius:8, background: user === u.username ? 'var(--green-l)' : 'white',
                    cursor:'pointer', fontSize:'0.75rem', fontWeight:600, textAlign:'left',
                    color: user === u.username ? 'var(--green)' : 'var(--text)',
                    display:'flex', alignItems:'center', gap:'0.3rem', transition:'all 0.1s',
                  }}
                >
                  <span>{u.emoji}</span>
                  <span>{u.role}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <p style={{ textAlign:'center', fontSize:'0.72rem', color:'var(--muted)', marginTop:'1rem' }}>
          All passwords: <code>Password1!</code> · New Horizon College of Engineering
        </p>
      </div>
    </div>
  );
}
