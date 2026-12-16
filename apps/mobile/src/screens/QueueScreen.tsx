/**
 * QueueScreen — shows pending offline events and allows manual sync.
 */
import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { listPending, clearAll, type PendingEvent } from '../db/queue';
import { useSync } from '../hooks/useSync';

export default function QueueScreen() {
  const { syncing, lastResult, sync } = useSync();
  const [events, setEvents] = useState<PendingEvent[]>([]);

  function refresh() {
    setEvents(listPending());
  }

  useEffect(() => { refresh(); }, []);

  async function handleSync() {
    await sync();
    refresh();
  }

  function handleClear() {
    // Alert.alert does nothing in react-native-web
    if (Platform.OS === 'web') {
      if (window.confirm('Remove all pending events? This cannot be undone.')) { clearAll(); refresh(); }
      return;
    }
    Alert.alert('Clear Queue', 'Remove all pending events? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => { clearAll(); refresh(); } },
    ]);
  }

  const renderItem = ({ item }: { item: PendingEvent }) => {
    const env = JSON.parse(item.payload) as { eventHash?: string };
    return (
      <View style={styles.eventCard}>
        <View style={styles.eventHeader}>
          <Text style={styles.stageBadge}>{item.stage}</Text>
          <Text style={styles.retries}>retries: {item.retries}</Text>
        </View>
        <Text style={styles.batchId}>{item.batch_id}</Text>
        <Text style={styles.hash} numberOfLines={1}>
          hash: {env.eventHash?.slice(0, 20)}...
        </Text>
        <Text style={styles.time}>{new Date(item.created_at).toLocaleString()}</Text>
        {item.last_error && (
          <Text style={styles.errorText}>⚠ {item.last_error}</Text>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>📶 Offline Queue</Text>
        <Text style={styles.count}>{events.length} pending</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.syncBtn} onPress={handleSync} disabled={syncing}>
          {syncing
            ? <ActivityIndicator color="#fff" size="small" />
            : <Text style={styles.syncBtnText}>⬆ Sync Now</Text>
          }
        </TouchableOpacity>
        <TouchableOpacity style={styles.clearBtn} onPress={handleClear}>
          <Text style={styles.clearBtnText}>🗑 Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.refreshBtn} onPress={refresh}>
          <Text style={styles.refreshBtnText}>↻ Refresh</Text>
        </TouchableOpacity>
      </View>

      {lastResult && (
        <View style={styles.resultBox}>
          <Text style={styles.resultText}>
            Last sync: ✓{lastResult.sent} sent  ✗{lastResult.failed} failed  ⏭{lastResult.skipped} skipped
          </Text>
        </View>
      )}

      <FlatList
        data={events}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>✅ Queue is empty</Text>
          </View>
        }
        contentContainerStyle={styles.list}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#f5f5f0' },
  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 8 },
  title:       { fontSize: 20, fontWeight: 'bold', color: '#333' },
  count:       { fontSize: 13, color: '#888', backgroundColor: '#eee', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  actions:     { flexDirection: 'row', paddingHorizontal: 16, gap: 8, marginBottom: 8 },
  syncBtn:     { flex: 1, backgroundColor: '#1a7a4a', borderRadius: 8, padding: 12, alignItems: 'center' },
  syncBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  clearBtn:    { backgroundColor: '#c0392b', borderRadius: 8, padding: 12, alignItems: 'center', paddingHorizontal: 16 },
  clearBtnText:{ color: '#fff', fontWeight: '600', fontSize: 13 },
  refreshBtn:  { backgroundColor: '#7f8c8d', borderRadius: 8, padding: 12, alignItems: 'center', paddingHorizontal: 16 },
  refreshBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  resultBox:   { marginHorizontal: 16, backgroundColor: '#e8f5e9', borderRadius: 8, padding: 10, marginBottom: 8 },
  resultText:  { fontSize: 12, color: '#2e7d32' },
  list:        { padding: 16, paddingTop: 0 },
  eventCard:   { backgroundColor: '#fff', borderRadius: 10, padding: 14, marginBottom: 10, elevation: 1 },
  eventHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  stageBadge:  { backgroundColor: '#1a7a4a', color: '#fff', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  retries:     { fontSize: 11, color: '#888' },
  batchId:     { fontSize: 13, fontWeight: '600', color: '#333' },
  hash:        { fontSize: 10, color: '#999', fontFamily: 'monospace', marginTop: 2 },
  time:        { fontSize: 11, color: '#aaa', marginTop: 2 },
  errorText:   { fontSize: 11, color: '#c0392b', marginTop: 4 },
  empty:       { alignItems: 'center', paddingVertical: 40 },
  emptyText:   { fontSize: 15, color: '#888' },
});
