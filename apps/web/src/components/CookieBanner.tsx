'use client';
import { useState, useEffect } from 'react';

export default function CookieBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const accepted = localStorage.getItem('ayuverify_cookies');
    if (!accepted) setShow(true);
  }, []);

  function accept() {
    localStorage.setItem('ayuverify_cookies', '1');
    setShow(false);
  }

  if (!show) return null;

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 9999,
      background: '#0a1628', color: 'white',
      padding: '1rem 1.5rem',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: '1rem', flexWrap: 'wrap',
      borderTop: '2px solid #10b981',
      boxShadow: '0 -4px 20px rgba(0,0,0,0.3)',
    }}>
      <div style={{ flex: 1, fontSize: '0.85rem', color: 'rgba(255,255,255,0.85)', lineHeight: 1.5 }}>
        🍪 This prototype uses session storage for authentication tokens and localStorage for consent preferences only. 
        No tracking cookies. No third-party analytics. <a href="/privacy" style={{ color: '#6ee7b7' }}>Privacy Policy</a>
      </div>
      <div style={{ display: 'flex', gap: '0.75rem', flexShrink: 0 }}>
        <button onClick={accept} style={{
          background: '#10b981', color: 'white', border: 'none', borderRadius: 8,
          padding: '0.5rem 1.25rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.85rem',
        }}>
          ✓ Accept
        </button>
        <a href="/privacy" style={{
          background: 'transparent', color: 'rgba(255,255,255,0.65)', border: '1px solid rgba(255,255,255,0.3)',
          borderRadius: 8, padding: '0.5rem 1rem', fontWeight: 500, cursor: 'pointer', fontSize: '0.82rem',
          textDecoration: 'none', display: 'inline-block',
        }}>
          Learn more
        </a>
      </div>
    </div>
  );
}
