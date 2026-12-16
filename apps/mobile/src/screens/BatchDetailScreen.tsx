/**
 * BatchDetailScreen — look up a batch by ID, show events + risk/sustainability.
 */
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getBatch } from '../api/client';

interface BatchEvent {
  id: string;
  stage: string;
  timestamp: string;
  risk_score: number | null;
  risk_flagged: number;
  sustainability_score: number | null;
  geo_violation: number;
  geo_flags: string | null;
}

interface BatchData {
  id: string;
  species: string;
  current_stage: string;
  status: string;
  sustainability_score: number | null;
  risk_score: number | null;
  risk_flagged: number;
  recall_reason: string | null;
  recalled_at: string | null;
}

export default function BatchDetailScreen() {
  const { token } = useAuth();
  const [batchId, setBatchId]   = useState('');
  const [loading, setLoading]   = useState(false);
  const [batch, setBatch]       = useState<BatchData | null>(null);
  const [events, setEvents]     = useState<BatchEvent[]>([]);
  const [error, setError]       = useState<string | null>(null);

  async function handleLookup() {
    if (!batchId.trim()) return;
    if (!token) { setError('Not logged in'); return; }
    setLoading(true); setError(null); setBatch(null); setEvents([]);
    try {
      const res = await getBatch(batchId.trim(), token);
      if (!res.ok) { setError(res.error); return; }
      const data = res.data as { batch: BatchData; events: BatchEvent[] };
      setBatch(data.batch);
      setEvents(data.events);
    } finally {
      setLoading(false);
    }
  }

  const statusColor = (s: string) =>
    s === 'RECALLED' ? '#c0392b' : s === 'ACTIVE' ? '#1a7a4a' : '#7f8c8d';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>🔍 Batch Lookup</Text>

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          value={batchId}
          onChangeText={setBatchId}
          placeholder="Enter batch ID"
          placeholderTextColor="#999"
          autoCapitalize="none"
        />
        <TouchableOpacity style={styles.searchBtn} onPress={handleLookup} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.searchBtnText}>Look up</Text>}
        </TouchableOpacity>
      </View>

      {error && <Text style={styles.errorText}>{error}</Text>}

      {batch && (
        <>
          {/* Recall banner */}
          {batch.status === 'RECALLED' && (
            <View style={styles.recallBanner}>
              <Text style={styles.recallTitle}>🚨 BATCH RECALLED</Text>
              <Text style={styles.recallReason}>{batch.recall_reason}</Text>
              <Text style={styles.recallTime}>{batch.recalled_at}</Text>
            </View>
          )}

          {/* Batch summary */}
          <View style={styles.card}>
            <View style={styles.cardRow}>
              <Text style={styles.cardLabel}>Species</Text>
              <Text style={styles.cardValue}>{batch.species}</Text>
            </View>
            <View style={styles.cardRow}>
              <Text style={styles.cardLabel}>Stage</Text>
              <Text style={styles.cardValue}>{batch.current_stage}</Text>
            </View>
            <View style={styles.cardRow}>
              <Text style={styles.cardLabel}>Status</Text>
              <Text style={[styles.cardValue, { color: statusColor(batch.status), fontWeight: 'bold' }]}>{batch.status}</Text>
            </View>
            <View style={styles.cardRow}>
              <Text style={styles.cardLabel}>Sustainability</Text>
              <Text style={styles.cardValue}>
                {batch.sustainability_score !== null ? `${batch.sustainability_score}/100 [SYNTHETIC]` : '—'}
              </Text>
            </View>
            <View style={styles.cardRow}>
              <Text style={styles.cardLabel}>Risk Score</Text>
              <Text style={[styles.cardValue, batch.risk_flagged ? styles.riskFlagged : null]}>
                {batch.risk_score !== null ? batch.risk_score.toFixed(2) : '—'}
                {batch.risk_flagged ? ' ⚠ FLAGGED [SYNTHETIC MODEL]' : ''}
              </Text>
            </View>
          </View>

          {/* Events timeline */}
          <Text style={styles.sectionTitle}>Event Chain ({events.length})</Text>
          {events.map((ev, idx) => (
            <View key={ev.id} style={styles.eventCard}>
              <View style={styles.eventRow}>
                <Text style={styles.eventStage}>{ev.stage}</Text>
                <Text style={styles.eventTime}>{new Date(ev.timestamp).toLocaleString()}</Text>
              </View>
              {ev.sustainability_score !== null && (
                <Text style={styles.eventMeta}>🌿 Sustainability: {ev.sustainability_score}/100 [SYNTHETIC]</Text>
              )}
              {ev.risk_flagged === 1 && (
                <Text style={styles.riskMeta}>⚠ Risk flagged: {ev.risk_score?.toFixed(2)} [SYNTHETIC MODEL]</Text>
              )}
              {ev.geo_violation === 1 && (
                <Text style={styles.geoMeta}>📍 GEO_VIOLATION — outside approved zone</Text>
              )}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#f5f5f0' },
  content:      { padding: 16, paddingBottom: 40 },
  title:        { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 16 },
  searchRow:    { flexDirection: 'row', gap: 8 },
  searchInput:  { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 14, color: '#222', backgroundColor: '#fff' },
  searchBtn:    { backgroundColor: '#1a7a4a', borderRadius: 8, padding: 12, justifyContent: 'center' },
  searchBtnText:{ color: '#fff', fontWeight: '600', fontSize: 13 },
  errorText:    { color: '#c0392b', fontSize: 13, marginTop: 8 },
  recallBanner: { backgroundColor: '#fdedec', borderRadius: 10, padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#c0392b' },
  recallTitle:  { fontSize: 15, fontWeight: 'bold', color: '#c0392b' },
  recallReason: { fontSize: 13, color: '#c0392b', marginTop: 4 },
  recallTime:   { fontSize: 11, color: '#888', marginTop: 2 },
  card:         { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginTop: 12, elevation: 1 },
  cardRow:      { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: '#f0f0f0' },
  cardLabel:    { fontSize: 13, color: '#666' },
  cardValue:    { fontSize: 13, color: '#222', fontWeight: '500', flex: 1, textAlign: 'right' },
  riskFlagged:  { color: '#c0392b' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginTop: 20, marginBottom: 8 },
  eventCard:    { backgroundColor: '#fff', borderRadius: 8, padding: 12, marginBottom: 8, elevation: 1 },
  eventRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eventStage:   { fontSize: 12, fontWeight: '700', color: '#1a7a4a', backgroundColor: '#e8f5e9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  eventTime:    { fontSize: 11, color: '#888' },
  eventMeta:    { fontSize: 11, color: '#2e7d32', marginTop: 4 },
  riskMeta:     { fontSize: 11, color: '#c0392b', marginTop: 2 },
  geoMeta:      { fontSize: 11, color: '#e67e22', marginTop: 2 },
});
