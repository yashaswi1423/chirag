import Link from 'next/link';

export default function HomePage() {
  return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(160deg, #064e2b 0%, #0d6e3f 50%, #10b981 100%)', color:'white' }}>
      {/* Nav */}
      <nav style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1rem 2rem', borderBottom:'1px solid rgba(255,255,255,0.1)' }}>
        <div style={{ fontWeight:900, fontSize:'1.3rem', letterSpacing:'-0.02em' }}>
          🌿 Ayu<span style={{ color:'#6ee7b7' }}>Verify</span>
        </div>
        <div style={{ display:'flex', gap:'1rem' }}>
          <Link href="/dashboard" style={{ color:'rgba(255,255,255,0.85)', fontSize:'0.9rem', textDecoration:'none' }}>Dashboard</Link>
          <Link href="/admin" style={{ color:'rgba(255,255,255,0.85)', fontSize:'0.9rem', textDecoration:'none' }}>Analytics</Link>
          <Link href="/verify" style={{ color:'rgba(255,255,255,0.85)', fontSize:'0.9rem', textDecoration:'none' }}>Verify</Link>
        </div>
      </nav>

      {/* Hero */}
      <div style={{ maxWidth:900, margin:'0 auto', padding:'4rem 2rem 3rem', textAlign:'center' }}>
        <div style={{ display:'inline-block', background:'rgba(255,255,255,0.12)', border:'1px solid rgba(255,255,255,0.2)', borderRadius:999, padding:'0.3rem 1rem', fontSize:'0.78rem', fontWeight:600, marginBottom:'1.5rem', backdropFilter:'blur(8px)' }}>
          🎓 New Horizon College of Engineering · CSE Data Science · 2026–27
        </div>
        <h1 style={{ fontSize:'clamp(2rem,5vw,3.5rem)', fontWeight:900, lineHeight:1.15, letterSpacing:'-0.03em', marginBottom:'1.25rem' }}>
          Cryptographic & AI-Driven<br />
          <span style={{ color:'#6ee7b7' }}>Herbal Supply Chain</span><br />
          Traceability Platform
        </h1>
        <p style={{ fontSize:'1.05rem', color:'rgba(255,255,255,0.78)', maxWidth:620, margin:'0 auto 2.5rem', lineHeight:1.65 }}>
          AyuVerify secures every step of the Ayurvedic herb journey — from GPS-locked farm collection to consumer QR verification — using Ed25519 signatures, SHA-256 hashing, and Isolation Forest anomaly detection.
        </p>
        <div style={{ display:'flex', gap:'1rem', justifyContent:'center', flexWrap:'wrap' }}>
          <Link href="/dashboard" style={{ background:'white', color:'var(--green)', padding:'0.75rem 2rem', borderRadius:12, fontWeight:800, fontSize:'1rem', textDecoration:'none', boxShadow:'0 4px 16px rgba(0,0,0,0.2)', display:'inline-block' }}>
            → Open Dashboard
          </Link>
          <Link href="/verify" style={{ background:'rgba(255,255,255,0.15)', color:'white', padding:'0.75rem 2rem', borderRadius:12, fontWeight:600, fontSize:'1rem', textDecoration:'none', border:'1px solid rgba(255,255,255,0.3)', backdropFilter:'blur(4px)', display:'inline-block' }}>
            🔍 Verify a Product
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div style={{ maxWidth:900, margin:'0 auto', padding:'0 2rem 3rem' }}>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'1rem' }}>
          {[
            { val:'113/113', label:'Tests Passing', emoji:'✅' },
            { val:'0.039ms', label:'Ed25519 Sign', emoji:'⚡' },
            { val:'0.049ms', label:'Ed25519 Verify', emoji:'🔐' },
            { val:'2.15ms', label:'Ingest Latency', emoji:'🚀' },
            { val:'0.885', label:'ML Precision', emoji:'🤖' },
            { val:'1.00', label:'ML Recall', emoji:'🎯' },
          ].map(({ val, label, emoji }) => (
            <div key={label} style={{ background:'rgba(255,255,255,0.1)', borderRadius:12, padding:'1.25rem', textAlign:'center', border:'1px solid rgba(255,255,255,0.15)', backdropFilter:'blur(8px)' }}>
              <div style={{ fontSize:'1rem', marginBottom:'0.25rem' }}>{emoji}</div>
              <div style={{ fontWeight:900, fontSize:'1.5rem', letterSpacing:'-0.02em' }}>{val}</div>
              <div style={{ fontSize:'0.72rem', color:'rgba(255,255,255,0.65)', marginTop:'0.2rem' }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Features */}
      <div style={{ background:'rgba(0,0,0,0.2)', padding:'3rem 2rem' }}>
        <div style={{ maxWidth:900, margin:'0 auto' }}>
          <h2 style={{ textAlign:'center', fontSize:'1.5rem', fontWeight:800, marginBottom:'2rem', color:'#6ee7b7' }}>
            Complete Supply Chain · 4 Stages · 6 Roles
          </h2>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:'1rem' }}>
            {[
              { emoji:'🌿', stage:'COLLECTION', role:'FARMER', desc:'GPS-locked harvest with geo-commitment hash, eco-practice checklist, sustainability score' },
              { emoji:'⚙️', stage:'PROCESSING', role:'PROCESSOR', desc:'Yield ratio, moisture %, drying method — all cryptographically signed and chained' },
              { emoji:'🔬', stage:'QC TESTING', role:'QC_LAB', desc:'Purity %, heavy metal flags, pesticide tests, certificate reference — ML risk scored' },
              { emoji:'📦', stage:'PACKAGING', role:'MANUFACTURER', desc:'Unit count, expiry date, QR code generation — full provenance bundle for consumers' },
            ].map(({ emoji, stage, role, desc }) => (
              <div key={stage} style={{ background:'rgba(255,255,255,0.08)', borderRadius:12, padding:'1.25rem', border:'1px solid rgba(255,255,255,0.12)' }}>
                <div style={{ fontSize:'1.75rem', marginBottom:'0.5rem' }}>{emoji}</div>
                <div style={{ fontWeight:800, fontSize:'0.95rem', color:'#6ee7b7' }}>{stage}</div>
                <div style={{ fontSize:'0.72rem', color:'rgba(255,255,255,0.5)', fontWeight:600, marginBottom:'0.5rem' }}>by {role}</div>
                <div style={{ fontSize:'0.8rem', color:'rgba(255,255,255,0.72)', lineHeight:1.5 }}>{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick links */}
      <div style={{ maxWidth:900, margin:'0 auto', padding:'3rem 2rem' }}>
        <h2 style={{ textAlign:'center', fontSize:'1.25rem', fontWeight:800, marginBottom:'1.5rem' }}>All Portals</h2>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))', gap:'0.75rem' }}>
          {[
            { href:'/dashboard',          emoji:'📊', label:'Stakeholder Dashboard', desc:'All batch chains + FHIR + QR' },
            { href:'/admin',              emoji:'🗺️', label:'Admin Analytics',       desc:'Overview, map, quota, recalls' },
            { href:'/admin/farmers',      emoji:'🌿', label:'Farmer Dashboard',      desc:'GPS, eco scores, incentives' },
            { href:'/admin/lab',          emoji:'🔬', label:'Lab Dashboard',         desc:'QC results, purity, flags' },
            { href:'/admin/manufacturer', emoji:'🏭', label:'Manufacturer Panel',    desc:'Units, expiry, packaging' },
            { href:'/verify',             emoji:'🔍', label:'Consumer Verify',       desc:'Scan QR, check provenance' },
          ].map(({ href, emoji, label, desc }) => (
            <Link key={href} href={href} style={{ textDecoration:'none' }}>
              <div style={{ background:'rgba(255,255,255,0.08)', borderRadius:12, padding:'1rem', border:'1px solid rgba(255,255,255,0.12)', cursor:'pointer', transition:'all 0.15s' }}>
                <div style={{ fontSize:'1.5rem', marginBottom:'0.4rem' }}>{emoji}</div>
                <div style={{ fontWeight:700, fontSize:'0.85rem', color:'white' }}>{label}</div>
                <div style={{ fontSize:'0.73rem', color:'rgba(255,255,255,0.55)', marginTop:'0.2rem' }}>{desc}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Footer */}
      <div style={{ borderTop:'1px solid rgba(255,255,255,0.1)', padding:'1.5rem 2rem', textAlign:'center', fontSize:'0.78rem', color:'rgba(255,255,255,0.45)' }}>
        <div style={{ marginBottom:'0.5rem' }}>
          AyuVerify v2 · Archita Panda · Bhoomi Yadav · Chandana N · Chirag R Chandragiri
        </div>
        <div style={{ marginBottom:'0.5rem' }}>
          Guide: Dr. J. Joshua Daniel Raj · Dept of CSE (Data Science) · NHCE, Bengaluru · 2026–27
        </div>
        <div style={{ display:'flex', gap:'1rem', justifyContent:'center', flexWrap:'wrap' }}>
          <a href="/privacy" style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.75rem' }}>Privacy Policy</a>
          <span style={{ color:'rgba(255,255,255,0.3)' }}>·</span>
          <a href="/terms" style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.75rem' }}>Terms & Conditions</a>
          <span style={{ color:'rgba(255,255,255,0.3)' }}>·</span>
          <a href="/sitemap.xml" style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.75rem' }}>Sitemap</a>
        </div>
      </div>
    </div>
  );
}
