import Link from 'next/link';

export default function NotFound() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ textAlign: 'center', padding: '2rem' }}>
        <div style={{ fontSize: '5rem', marginBottom: '1rem' }}>🌿</div>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--green)', marginBottom: '0.5rem' }}>
          Page Not Found
        </h1>
        <p style={{ color: '#6b7280', marginBottom: '2rem', fontSize: '0.9rem' }}>
          This batch doesn&apos;t exist in the supply chain.
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link href="/" style={{ background: '#0d6e3f', color: 'white', padding: '0.6rem 1.5rem', borderRadius: 10, fontWeight: 700, textDecoration: 'none', fontSize: '0.9rem' }}>
            → Go Home
          </Link>
          <Link href="/dashboard" style={{ background: 'white', color: '#0d6e3f', padding: '0.6rem 1.5rem', borderRadius: 10, fontWeight: 600, textDecoration: 'none', fontSize: '0.9rem', border: '1.5px solid #d1fae5' }}>
            📊 Dashboard
          </Link>
          <Link href="/verify" style={{ background: 'white', color: '#0d6e3f', padding: '0.6rem 1.5rem', borderRadius: 10, fontWeight: 600, textDecoration: 'none', fontSize: '0.9rem', border: '1.5px solid #d1fae5' }}>
            🔍 Verify Product
          </Link>
        </div>
      </div>
    </div>
  );
}
