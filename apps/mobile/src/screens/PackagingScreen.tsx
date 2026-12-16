/**
 * PackagingScreen — MANUFACTURER role. Signs a PACKAGING event.
 */
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { uuidv4 as uuid } from '../crypto';
import { useAuth } from '../context/AuthContext';
import { getOrCreateKeyPair, signPayload } from '../crypto';
import { enqueue } from '../db/queue';
import { ingest } from '../api/client';

export default function PackagingScreen() {
  const { token, userId } = useAuth();
  const [batchId, setBatchId]       = useState('');
  const [prevHash, setPrevHash]     = useState('');
  const [productName, setProductName] = useState('');
  const [unitCount, setUnitCount]   = useState('');
  const [unitWeight, setUnitWeight] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult]         = useState<string | null>(null);

  async function handleSubmit() {
    if (!batchId.trim() || !prevHash.trim() || !productName.trim() || !unitCount || !unitWeight || !expiryDate.trim()) {
      setResult('❌ All fields are required'); return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim())) {
      setResult('❌ Expiry date must be YYYY-MM-DD'); return;
    }
    setSubmitting(true); setResult(null);
    try {
      const kp = await getOrCreateKeyPair();
      const payload = {
        stage:          'PACKAGING',
        batchId:        batchId.trim(),
        actorId:        userId ?? 'unknown',
        timestamp:      new Date().toISOString(),
        prevEventHash:  prevHash.trim(),
        product_name:   productName.trim(),
        unit_count:     parseInt(unitCount, 10),
        unit_weight_g:  parseFloat(unitWeight),
        expiry_date:    expiryDate.trim(),
      };
      const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);
      if (!token) {
        enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'PACKAGING', batch_id: batchId, created_at: new Date().toISOString() });
        setResult('📶 Queued (offline)'); return;
      }
      const res = await ingest(envelope, token);
      if (res.ok) { setResult('✅ Packaging event submitted'); setBatchId(''); setPrevHash(''); setProductName(''); setUnitCount(''); setUnitWeight(''); setExpiryDate(''); }
      else if (res.status === 0) { enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'PACKAGING', batch_id: batchId, created_at: new Date().toISOString() }); setResult('📶 Queued'); }
      else setResult(`❌ ${res.error}`);
    } finally { setSubmitting(false); }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>📦 Packaging Event</Text>
      {[
        { label: 'Batch ID', value: batchId, setter: setBatchId, placeholder: 'batch-xxxxxxxx' },
        { label: 'Previous Event Hash', value: prevHash, setter: setPrevHash, placeholder: 'a1b2c3...' },
        { label: 'Product Name', value: productName, setter: setProductName, placeholder: 'Ashwagandha Capsules 500mg' },
        { label: 'Unit Count', value: unitCount, setter: setUnitCount, placeholder: '500', numeric: true },
        { label: 'Unit Weight (g)', value: unitWeight, setter: setUnitWeight, placeholder: '500', numeric: true },
        { label: 'Expiry Date (YYYY-MM-DD)', value: expiryDate, setter: setExpiryDate, placeholder: '2027-12-31' },
      ].map(({ label, value, setter, placeholder, numeric }) => (
        <View key={label}>
          <Text style={styles.label}>{label}</Text>
          <TextInput style={styles.input} value={value} onChangeText={setter}
            placeholder={placeholder} placeholderTextColor="#999"
            keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize="none" />
        </View>
      ))}
      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Sign & Submit</Text>}
      </TouchableOpacity>
      {result && <View style={styles.resultBox}><Text style={styles.resultText}>{result}</Text></View>}
    </ScrollView>
  );
}

const G = '#e67e22';
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f0' },
  content:   { padding: 16, paddingBottom: 40 },
  title:     { fontSize: 20, fontWeight: 'bold', color: G, marginBottom: 16 },
  label:     { fontSize: 13, fontWeight: '600', color: '#333', marginTop: 14, marginBottom: 4 },
  input:     { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 14, color: '#222', backgroundColor: '#fff' },
  submitBtn: { backgroundColor: G, borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  resultBox: { backgroundColor: '#fef9e7', borderRadius: 8, padding: 12, marginTop: 12 },
  resultText: { fontSize: 14, color: '#7d6608', textAlign: 'center' },
});
