import NavBar from '@/components/NavBar';

export const metadata = {
  title: 'Privacy Policy',
  description: 'AyuVerify Privacy Policy — how we handle supply-chain data',
};

export default function PrivacyPage() {
  return (
    <>
      <NavBar />
      <div className="page-wrap" style={{ maxWidth: 800 }}>
        <div className="card fade-in" style={{ marginTop: '1rem' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--green)', marginBottom: '0.5rem' }}>
            🔐 Privacy Policy
          </h1>
          <p style={{ color: 'var(--muted)', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
            Last updated: December 2026 · AyuVerify v2 · New Horizon College of Engineering
          </p>

          {[
            {
              title: '1. Data We Collect',
              content: 'AyuVerify collects supply-chain event data including: herb batch metadata (species, mass, location), cryptographic hashes and Ed25519 signatures, actor identifiers (hashed), GPS coordinates of collection events, QR scan timestamps and anonymised IP addresses for clone detection, and sustainability/quality assessment scores (all marked SYNTHETIC in prototype).',
            },
            {
              title: '2. How We Use Data',
              content: 'All collected data is used solely for: (a) verifying the cryptographic integrity of supply-chain records, (b) providing end-to-end provenance traceability to consumers, (c) generating anonymised analytics for academic research purposes, and (d) operating the AyuVerify prototype platform.',
            },
            {
              title: '3. Data Storage',
              content: 'This is a prototype/academic system. Data is stored in a local SQLite database on the development host. No data is transmitted to third-party services. In a production deployment, data would be stored in a secured PostgreSQL instance with encryption at rest.',
            },
            {
              title: '4. Cryptographic Keys',
              content: 'Private keys are stored exclusively on the user\'s device (in Expo SecureStore for the mobile app, or in memory for the demo web portal). AyuVerify never stores, transmits, or has access to private keys. Only public keys are registered with the server.',
            },
            {
              title: '5. QR Scan Data',
              content: 'When a consumer scans a product QR code, the scan timestamp and anonymised IP address are recorded for clone-detection heuristics. No personally identifiable consumer information is collected or stored. Scan counts are visible to batch owners and regulators.',
            },
            {
              title: '6. GPS Location',
              content: 'GPS coordinates are recorded only during the COLLECTION stage by authorised FARMER role holders. These coordinates are stored as part of the cryptographically signed event record. Location data is used for geo-ecological zone validation and displayed to authorised stakeholders and consumers as part of provenance verification.',
            },
            {
              title: '7. Synthetic Data Notice',
              content: 'All sustainability scores, eco-practice incentive calculations, zone quota values, ML anomaly scores, and species conservation statuses in this prototype are SYNTHETIC and generated from statistical distributions. They do not represent real field measurements or official government data.',
            },
            {
              title: '8. Contact',
              content: 'For privacy-related enquiries, contact the AyuVerify team: Chirag R Chandragiri (chirag210605@gmail.com) · Dept of CSE (Data Science) · New Horizon College of Engineering, Bengaluru.',
            },
          ].map(({ title, content }) => (
            <div key={title} style={{ marginBottom: '1.25rem' }}>
              <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.4rem' }}>{title}</h2>
              <p style={{ color: 'var(--muted)', lineHeight: 1.7, fontSize: '0.9rem' }}>{content}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
