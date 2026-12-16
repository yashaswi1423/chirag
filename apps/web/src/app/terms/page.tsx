import NavBar from '@/components/NavBar';

export const metadata = {
  title: 'Terms & Conditions',
  description: 'AyuVerify Terms and Conditions of Use',
};

export default function TermsPage() {
  return (
    <>
      <NavBar />
      <div className="page-wrap" style={{ maxWidth: 800 }}>
        <div className="card fade-in" style={{ marginTop: '1rem' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 900, color: 'var(--green)', marginBottom: '0.5rem' }}>
            📋 Terms & Conditions
          </h1>
          <p style={{ color: 'var(--muted)', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
            Last updated: December 2026 · AyuVerify v2 · Academic Prototype
          </p>

          {[
            {
              title: '1. Academic Prototype',
              content: 'AyuVerify is an academic prototype developed as part of the Bachelor of Engineering (CSE Data Science) programme at New Horizon College of Engineering, Bengaluru (Academic Year 2026–27). It is NOT a production system and should NOT be used for commercial supply-chain operations.',
            },
            {
              title: '2. No Warranties',
              content: 'This software is provided "as is" without warranty of any kind. The AyuVerify team makes no representations about the suitability, reliability, availability, or accuracy of the information and services contained on this platform for any purpose.',
            },
            {
              title: '3. Synthetic Data',
              content: 'All sustainability scores, incentive calculations, zone quotas, and ML risk assessments are generated from synthetic datasets. They do not constitute legal, financial, or regulatory advice. Do not use these values for actual commercial transactions.',
            },
            {
              title: '4. Cryptographic Disclaimer',
              content: 'While AyuVerify implements industry-standard Ed25519 signatures and SHA-256 hashing, the prototype has not undergone a formal security audit. The key management system (Expo SecureStore) is suitable for demonstration purposes. Production deployments would require hardware-backed key storage and formal security review.',
            },
            {
              title: '5. Intellectual Property',
              content: 'AyuVerify is developed by Archita Panda, Bhoomi Yadav, Chandana N, and Chirag R Chandragiri under the guidance of Dr. J. Joshua Daniel Raj. The source code is for academic demonstration and submission purposes.',
            },
            {
              title: '6. Acceptable Use',
              content: 'You may use this platform for: academic review, demonstration, testing, and evaluation. You may NOT use it for: actual commercial herb trading, regulatory submissions, or any purpose that relies on the synthetic data as factual information.',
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
