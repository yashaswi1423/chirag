import type { Metadata } from 'next';
import './globals.css';
import CookieBanner from '@/components/CookieBanner';

export const metadata: Metadata = {
  metadataBase: new URL('http://localhost:3000'),
  title: {
    default: 'AyuVerify — Cryptographic Herbal Supply Chain Traceability',
    template: '%s | AyuVerify',
  },
  description: 'AyuVerify secures every step of the Ayurvedic herb journey — from GPS-locked farm collection to consumer QR verification — using Ed25519 signatures, SHA-256 hashing, and Isolation Forest anomaly detection.',
  keywords: ['Ayurveda', 'supply chain', 'traceability', 'Ed25519', 'cryptography', 'herbal', 'medicinal plants', 'QR code', 'blockchain alternative', 'NHCE'],
  authors: [
    { name: 'Archita Panda' },
    { name: 'Bhoomi Yadav' },
    { name: 'Chandana N' },
    { name: 'Chirag R Chandragiri' },
  ],
  creator: 'AyuVerify Team — New Horizon College of Engineering',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'http://localhost:3000',
    siteName: 'AyuVerify',
    title: 'AyuVerify — Cryptographic Herbal Supply Chain Traceability',
    description: 'Offline-first, cryptographically secured provenance platform for Ayurvedic herb supply chains. Ed25519 + SHA-256 + Isolation Forest.',
    images: [
      {
        url: '/og-image.svg',
        width: 1200,
        height: 630,
        alt: 'AyuVerify — Herbal Supply Chain Traceability',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AyuVerify — Herbal Supply Chain Traceability',
    description: 'Cryptographic & AI-driven traceability for Ayurvedic medicinal-plant supply chains',
    images: ['/og-image.svg'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  icons: {
    icon: '/favicon.svg',
    shortcut: '/favicon.svg',
    apple: '/favicon.svg',
  },
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#0d6e3f" />
        <meta name="color-scheme" content="light" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
      </head>
      <body>
        {children}
        <CookieBanner />
      </body>
    </html>
  );
}
