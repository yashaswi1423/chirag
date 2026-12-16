'use client';
/**
 * Leaflet map component for harvest point visualization.
 * Client-only (no SSR) — imported via next/dynamic with ssr:false.
 */
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import type { HarvestPoint } from '@/lib/api';

interface Props { points: HarvestPoint[] }

export default function HarvestMap({ points }: Props) {
  const center: [number, number] = points.length > 0
    ? [points[0]!.lat, points[0]!.lng]
    : [22.5, 78.9]; // Centre of India

  return (
    <MapContainer center={center} zoom={5} style={{ height:'100%', width:'100%' }}>
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      {points.map(p => (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={8}
          pathOptions={{
            color:     p.geo_violation ? '#e67e22' : '#1a7a4a',
            fillColor: p.geo_violation ? '#e67e22' : '#1a7a4a',
            fillOpacity: 0.75,
          }}
        >
          <Popup>
            <strong>{p.species}</strong><br />
            Batch: <code style={{ fontSize:'0.75rem' }}>{p.batch_id}</code><br />
            {new Date(p.timestamp).toLocaleString()}<br />
            {p.geo_violation === 1 && <span style={{ color:'#e67e22' }}>⚠ GEO_VIOLATION</span>}
            {p.sustainability_score !== null && (
              <><br />🌿 Sustainability: {p.sustainability_score}/100 <em style={{ fontSize:'0.7rem' }}>[SYNTHETIC]</em></>
            )}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
