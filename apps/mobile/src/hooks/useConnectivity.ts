/**
 * useConnectivity — monitors network state and returns connectivity mode.
 *
 * Mode:
 *   'online'  — full API sync active (WiFi / 4G / localhost)
 *   'sms'     — 2G / slow connection — SMS queue mode
 *   'offline' — no network
 */
import { useState, useEffect } from 'react';
import { Platform } from 'react-native';

export type ConnectivityMode = 'online' | 'sms' | 'offline';

export interface ConnectivityState {
  mode: ConnectivityMode;
  label: string;
  color: string;
  emoji: string;
}

const MODES: Record<ConnectivityMode, ConnectivityState> = {
  online:  { mode: 'online',  label: 'Online — Full Sync',   color: '#27ae60', emoji: '🟢' },
  sms:     { mode: 'sms',     label: '2G / SMS Mode',        color: '#f39c12', emoji: '🟡' },
  offline: { mode: 'offline', label: 'Offline — Local Save', color: '#7f8c8d', emoji: '⚫' },
};

// Same-origin when served by server.js on the phone (server proxies /health);
// direct localhost on PC; LAN IP on native device.
function getHealthUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    return isLocal ? 'http://localhost:3001/health' : '/health';
  }
  return 'http://192.168.1.111:3001/health';
}

const HEALTH_URL = getHealthUrl();

export function useConnectivity(): ConnectivityState {
  const [mode, setMode] = useState<ConnectivityMode>('offline');

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        const start = Date.now();
        const res = await fetch(HEALTH_URL, { signal: controller.signal });
        clearTimeout(timeout);
        if (!res.ok) { if (!cancelled) setMode('offline'); return; }
        const latency = Date.now() - start;
        if (!cancelled) setMode(latency < 2000 ? 'online' : 'sms');
      } catch {
        if (!cancelled) setMode('offline');
      }
    }

    check();
    const interval = setInterval(check, 10000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  return MODES[mode];
}
