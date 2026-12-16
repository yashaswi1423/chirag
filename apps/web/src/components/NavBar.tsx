'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/dashboard',          label: '📊 Dashboard'    },
  { href: '/ingest',             label: '📝 Submit Event' },
  { href: '/admin',              label: '🗺️ Analytics'    },
  { href: '/admin/farmers',      label: '🌿 Farmers'      },
  { href: '/admin/lab',          label: '🔬 Lab'          },
  { href: '/admin/manufacturer', label: '🏭 Manufacturer' },
  { href: '/verify',             label: '🔍 Verify'       },
  { href: '/keys',               label: '🔐 Keys'         },
];

export default function NavBar() {
  const path = usePathname();
  return (
    <nav style={{
      background: 'linear-gradient(135deg, #064e2b 0%, #0d6e3f 60%, #10b981 100%)',
      color: '#fff',
      display: 'flex', alignItems: 'center',
      padding: '0 1.5rem', height: 56,
      boxShadow: '0 2px 12px rgba(13,110,63,0.3)',
      position: 'sticky', top: 0, zIndex: 100,
      gap: '0.15rem',
    }}>
      {/* Logo */}
      <Link href="/" style={{
        color: '#fff', fontWeight: 900, fontSize: '1.1rem',
        marginRight: '1.25rem', textDecoration: 'none',
        display: 'flex', alignItems: 'center', gap: '0.4rem',
        letterSpacing: '-0.02em', flexShrink: 0,
      }}>
        <span style={{ fontSize: '1.3rem' }}>🌿</span>
        <span>Ayu<span style={{ color: '#6ee7b7' }}>Verify</span></span>
      </Link>

      {/* Nav links */}
      <div style={{ display: 'flex', gap: '2px', overflowX: 'auto', flex: 1 }}>
        {links.map(l => {
          const active = l.href === '/admin'
            ? path === '/admin'
            : path.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} style={{
              color: active ? '#fff' : 'rgba(255,255,255,0.72)',
              fontWeight: active ? 700 : 450,
              padding: '0.3rem 0.65rem',
              borderRadius: 8,
              background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
              textDecoration: 'none', fontSize: '0.82rem',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s',
              backdropFilter: active ? 'blur(4px)' : 'none',
              border: active ? '1px solid rgba(255,255,255,0.25)' : '1px solid transparent',
            }}>
              {l.label}
            </Link>
          );
        })}
      </div>

      {/* AyuVerify tagline */}
      <div style={{
        fontSize: '0.68rem', color: 'rgba(255,255,255,0.5)',
        fontStyle: 'italic', flexShrink: 0, display: 'none',
        // shown on larger screens via CSS
      }}>
        Cryptographic Herbal Traceability
      </div>
    </nav>
  );
}
