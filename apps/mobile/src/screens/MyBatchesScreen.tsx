/**
 * MyBatchesScreen — lists the farmer's submitted batches.
 *
 * Status tags: Pending SMS Sync | Verified | Flagged for Review | Paid
 * Fetches from API when online; shows offline queue items when offline.
 */
import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator, RefreshControl,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { listPending } from '../db/queue';
import { useLang } from '../context/LanguageContext';

import { Platform } from 'react-native';

// Same-origin on phone (server.js proxy); localhost on PC browser
function getWebBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (!isLocal) return ''; // phone — same-origin proxy
  }
  return 'http://localhost:3001';
}

const BASE_URL = getWebBaseUrl();

interface ApiBatch {
  id: string;
  species: string;
  current_stage: string;
  status: string;
  sustainability_score: number | null;
  risk_score: number | null;
  risk_flagged: number;
  recall_reason: string | null;
  created_at: string;
}

type BatchStatus = 'Pending SMS Sync' | 'Verified' | 'Flagged for Review' | 'Paid' | 'RECALLED';

function deriveStatus(batch: ApiBatch): BatchStatus {
  if (batch.status === 'RECALLED') return 'RECALLED';
  if (batch.risk_flagged) return 'Flagged for Review';
  if (batch.current_stage === 'PACKAGING') return 'Paid';
  if (batch.current_stage === 'QC_TESTING' || batch.current_stage === 'PROCESSING') return 'Verified';
  return 'Verified';
}

const STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  'Pending SMS Sync':  { bg: '#fff3cd', text: '#856404' },
  'Verified':          { bg: '#d4edda', text: '#155724' },
  'Flagged for Review':{ bg: '#f8d7da', text: '#721c24' },
  'Paid':              { bg: '#d1ecf1', text: '#0c5460' },
  'RECALLED':          { bg: '#f8d7da', text: '#721c24' },
};

export default function MyBatchesScreen() {
  const { token } = useAuth();
  const { t } = useLang();
  const [batches, setBatches] = useState<ApiBatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingCount = listPending().length;

  const fetchBatches = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError(null);
    try {
      const res = await fetch(`${BASE_URL}/api/v1/batches`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) { setError('Failed to load batches'); return; }
      const data = await res.json() as { batches: ApiBatch[] };
      setBatches(data.batches ?? []);
    } catch {
      setError('Offline — showing cached data');
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [token]);

  useEffect(() => { fetchBatches(); }, [fetchBatches]);

  const renderItem = ({ item }: { item: ApiBatch }) => {
    const status = deriveStatus(item);
    const sc = STATUS_COLORS[status] ?? STATUS_COLORS['Verified'];
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <Text style={styles.species}>{item.species}</Text>
          <View style={[styles.badge, { backgroundColor: sc.bg }]}>
            <Text style={[styles.badgeText, { color: sc.text }]}>{t(status) || status}</Text>
          </View>
        </View>
        <Text style={styles.batchId} numberOfLines={1}>{item.id}</Text>
        <View style={styles.cardRow}>
          <Text style={styles.meta}>Stage: {item.current_stage}</Text>
          {item.sustainability_score !== null &&
            <Text style={styles.meta}>🌿 {item.sustainability_score}/100</Text>}
        </View>
        {item.risk_flagged === 1 &&
          <Text style={styles.flagged}>⚠ Risk flagged — awaiting review</Text>}
        <Text style={styles.time}>{new Date(item.created_at).toLocaleDateString()}</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Offline queue notice */}
      {pendingCount > 0 && (
        <View style={styles.pendingBanner}>
          <Text style={styles.pendingText}>
            📶 {pendingCount} batch{pendingCount > 1 ? 'es' : ''} pending SMS sync
          </Text>
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {loading && !refreshing
        ? <ActivityIndicator size="large" color="#1a7a4a" style={{ marginTop: 40 }} />
        : (
          <FlatList
            data={batches}
            keyExtractor={(i) => i.id}
            renderItem={renderItem}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); fetchBatches(); }}
                colors={['#1a7a4a']}
              />
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No batches yet. Log a harvest to get started!</Text>
              </View>
            }
            contentContainerStyle={styles.list}
          />
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#f5f5f0' },
  pendingBanner:{ backgroundColor: '#fff3cd', padding: 12, margin: 12, borderRadius: 8 },
  pendingText:  { color: '#856404', fontSize: 13, fontWeight: '600', textAlign: 'center' },
  error:        { color: '#c0392b', fontSize: 13, margin: 16, textAlign: 'center' },
  list:         { padding: 12, paddingTop: 4 },
  card:         { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4 },
  cardTop:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 },
  species:      { fontSize: 15, fontWeight: '700', color: '#1a7a4a', flex: 1 },
  badge:        { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginLeft: 8 },
  badgeText:    { fontSize: 11, fontWeight: '700' },
  batchId:      { fontSize: 11, color: '#999', fontFamily: 'monospace', marginBottom: 6 },
  cardRow:      { flexDirection: 'row', justifyContent: 'space-between' },
  meta:         { fontSize: 12, color: '#666' },
  flagged:      { fontSize: 11, color: '#c0392b', marginTop: 4, fontWeight: '600' },
  time:         { fontSize: 11, color: '#bbb', marginTop: 4 },
  empty:        { alignItems: 'center', paddingVertical: 60 },
  emptyText:    { fontSize: 14, color: '#aaa', textAlign: 'center' },
});
