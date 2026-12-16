import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'http://localhost:3000';
  return [
    { url: base,                      lastModified: new Date(), changeFrequency: 'weekly',  priority: 1 },
    { url: `${base}/dashboard`,       lastModified: new Date(), changeFrequency: 'daily',   priority: 0.9 },
    { url: `${base}/verify`,          lastModified: new Date(), changeFrequency: 'daily',   priority: 0.9 },
    { url: `${base}/admin`,           lastModified: new Date(), changeFrequency: 'daily',   priority: 0.8 },
    { url: `${base}/admin/farmers`,   lastModified: new Date(), changeFrequency: 'daily',   priority: 0.7 },
    { url: `${base}/admin/lab`,       lastModified: new Date(), changeFrequency: 'daily',   priority: 0.7 },
    { url: `${base}/admin/manufacturer`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/privacy`,         lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${base}/terms`,           lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
  ];
}
