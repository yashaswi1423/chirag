'use client';
/**
 * Key Management page.
 *
 * SECURITY NOTE (documented as demo-grade):
 *   Private key stored in browser IndexedDB — accessible to JS on same origin.
 *   Production should use Web Crypto non-extractable keys or hardware tokens.
 *
 * Flow:
 *   1. Generate Ed25519 keypair (libsodium-wrappers)
 *   2. Store private key in IndexedDB
 *   3. Register public key with the API
 */
import { useEffect, useState } from 'react';
import NavBar from '@/components/NavBar';
import { getStoredKeyPair, storeKeyPair, clearKeyPair } from '@/lib/keystore';
import { apiRegister, apiRevokeKey } from '@/lib/api';
import { getToken, getRole } from '@/lib/auth';

export default function KeysPage() {
  const [pubKey, setPubKey]       = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [token, setToken]         = useState<string | null>(null);
  const [role, setRoleState]      = useState<string | null>(null);
  const [status, setStatus]       = useState('');
  const [loading, setLoading]     = useState(false);
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole]     = useState('FARMER');
  const [revokeUserId, setRevokeUserId] = useState('');
  const [revokeReason, setRevokeReason] = useState('');

  useEffect(() => {
    setToken(getToken()); setRoleState(getRole());
    getStoredKeyPair().then(kp => {
      if (kp) { setPubKey(kp.publicKey); setCreatedAt(kp.createdAt); }
    });
  }, []);

  async function generateKey() {
    setLoading(true); setStatus('');
    try {
      // Dynamic import — libsodium is only available client-side in Next.js
      const sodium = await import('libsodium-wrappers');
      await sodium.default.ready;
      const lib = sodium.default;
      const kp  = lib.crypto_sign_keypair();
      const pub  = lib.to_base64(kp.publicKey,  lib.base64_variants.ORIGINAL);
      const priv = lib.to_base64(kp.privateKey, lib.base64_variants.ORIGINAL);
      await storeKeyPair(pub, priv);
      setPubKey(pub);
      setCreatedAt(new Date().toISOString());
      setStatus('✅ Keypair generated and stored in IndexedDB');
    } catch (e) {
      setStatus('❌ ' + String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister() {
    if (!pubKey) { setStatus('❌ Generate a keypair first'); return; }
    if (!regUsername || !regPassword) { setStatus('❌ Username and password required'); return; }
    setLoading(true); setStatus('');
    const res = await apiRegister({
      username: regUsername, password: regPassword,
      role: regRole, publicKey: pubKey,
    });
    setLoading(false);
    if (res.ok) setStatus(`✅ Registered! userId: ${res.data.userId}  keyId: ${res.data.publicKeyId}`);
    else setStatus('❌ ' + res.error);
  }

  async function handleRevoke() {
    if (!token) { setStatus('❌ Not logged in'); return; }
    if (!revokeUserId || !revokeReason) { setStatus('❌ User ID and reason required'); return; }
    setLoading(true); setStatus('');
    const res = await apiRevokeKey(token, { userId: revokeUserId, reason: revokeReason });
    setLoading(false);
    if (res.ok) setStatus('✅ Key revoked');
    else setStatus('❌ ' + res.error);
  }

  async function handleClear() {
    if (!confirm('Delete stored keypair from IndexedDB?')) return;
    await clearKeyPair();
    setPubKey(null); setCreatedAt(null);
    setStatus('🗑 Keypair cleared from IndexedDB');
  }

  return (
    <>
      <NavBar />
      <div style={{ maxWidth: 700, margin: '0 auto', padding: '1.5rem' }}>
        <h1 style={{ fontSize:'1.5rem', color:'var(--grey)', marginBottom:'1.5rem' }}>🔐 Key Management</h1>

        <div className="card" style={{ marginBottom:'1rem', borderLeft:'4px solid var(--orange)', background:'#fef9e7' }}>
          <strong>⚠ Demo-grade security</strong>
          <p style={{ fontSize:'0.85rem', marginTop:'0.3rem', color:'var(--muted)' }}>
            Private keys are stored in browser IndexedDB, which is accessible to JavaScript on the same origin.
            In production, use Web Crypto API with non-extractable keys or a hardware security key.
          </p>
        </div>

        {/* Current key */}
        <div className="card" style={{ marginBottom:'1rem' }}>
          <h3 style={{ fontSize:'1rem', marginBottom:'0.75rem' }}>Current Keypair (IndexedDB)</h3>
          {pubKey ? (
            <>
              <p style={{ fontSize:'0.82rem', color:'var(--muted)' }}>Generated: {createdAt}</p>
              <div style={{ background:'var(--bg)', borderRadius:'var(--radius)', padding:'0.75rem', marginTop:'0.5rem' }}>
                <p style={{ fontSize:'0.72rem', fontWeight:600, color:'var(--muted)', marginBottom:'0.25rem' }}>Public Key (base64 — safe to share):</p>
                <code style={{ fontSize:'0.72rem', wordBreak:'break-all' }}>{pubKey}</code>
              </div>
              <p style={{ fontSize:'0.75rem', color:'var(--red)', marginTop:'0.5rem' }}>
                🔒 Private key is in IndexedDB — never displayed here
              </p>
              <button onClick={handleClear} style={{ marginTop:'0.75rem', background:'var(--red)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'0.4rem 0.8rem', cursor:'pointer', fontSize:'0.85rem' }}>
                🗑 Clear Keypair
              </button>
            </>
          ) : (
            <p style={{ color:'var(--muted)', marginBottom:'0.75rem' }}>No keypair found in IndexedDB.</p>
          )}
          <button onClick={generateKey} disabled={loading} style={{ marginTop:'0.75rem', background:'var(--green)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'0.5rem 1rem', cursor:'pointer', fontWeight:700 }}>
            {loading ? 'Generating…' : '+ Generate New Keypair'}
          </button>
        </div>

        {/* Register */}
        <div className="card" style={{ marginBottom:'1rem' }}>
          <h3 style={{ fontSize:'1rem', marginBottom:'0.75rem' }}>Register with API</h3>
          <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
            <input placeholder="Username" value={regUsername} onChange={e => setRegUsername(e.target.value)} />
            <input placeholder="Password (min 8 chars)" type="password" value={regPassword} onChange={e => setRegPassword(e.target.value)} />
            <select value={regRole} onChange={e => setRegRole(e.target.value)}>
              {['FARMER','PROCESSOR','QC_LAB','MANUFACTURER','ADMIN','REGULATOR'].map(r => <option key={r}>{r}</option>)}
            </select>
            <button onClick={handleRegister} disabled={loading || !pubKey} style={{ background:'var(--green)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'0.5rem 1rem', cursor:'pointer', fontWeight:700 }}>
              Register Public Key
            </button>
          </div>
        </div>

        {/* Revoke */}
        {(role === 'ADMIN' || role === 'REGULATOR') && (
          <div className="card" style={{ marginBottom:'1rem' }}>
            <h3 style={{ fontSize:'1rem', marginBottom:'0.75rem' }}>Revoke Key (Admin/Regulator)</h3>
            <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
              <input placeholder="User ID (UUID)" value={revokeUserId} onChange={e => setRevokeUserId(e.target.value)} />
              <input placeholder="Reason for revocation" value={revokeReason} onChange={e => setRevokeReason(e.target.value)} />
              <button onClick={handleRevoke} disabled={loading} style={{ background:'var(--red)', color:'#fff', border:'none', borderRadius:'var(--radius)', padding:'0.5rem 1rem', cursor:'pointer', fontWeight:700 }}>
                🚫 Revoke Key
              </button>
            </div>
          </div>
        )}

        {status && (
          <div style={{ marginTop:'0.5rem', padding:'0.75rem', background: status.startsWith('✅') ? 'var(--green-l)' : '#fdedec', borderRadius:'var(--radius)', fontSize:'0.9rem' }}>
            {status}
          </div>
        )}
      </div>
    </>
  );
}
