/**
 * ProcessingScreen — PROCESSOR role.
 * Signs a PROCESSING event referencing the previous COLLECTION hash.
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

const PROCESS_TYPES = ['drying', 'grinding', 'extraction', 'cleaning', 'sorting'];

export default function ProcessingScreen() {
  const { token, userId } = useAuth();
  const [batchId, setBatchId]         = useState('');
  const [prevHash, setPrevHash]       = useState('');
  const [processType, setProcessType] = useState(PROCESS_TYPES[0]!);
  const [inputMass, setInputMass]     = useState('');
  const [outputMass, setOutputMass]   = useState('');
  const [moisture, setMoisture]       = useState('');
  const [facilityId, setFacilityId]   = useState('facility-01');
  const [submitting, setSubmitting]   = useState(false);
  const [result, setResult]           = useState<string | null>(null);

  async function handleSubmit() {
    if (!batchId.trim() || !prevHash.trim() || !inputMass || !outputMass || !moisture) {
      setResult('❌ All fields are required');
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const kp = await getOrCreateKeyPair();
      const payload = {
        stage:          'PROCESSING',
        batchId:        batchId.trim(),
        actorId:        userId ?? 'unknown',
        timestamp:      new Date().toISOString(),
        prevEventHash:  prevHash.trim(),
        process_type:   processType,
        input_mass_kg:  parseFloat(inputMass),
        output_mass_kg: parseFloat(outputMass),
        moisture_pct:   parseFloat(moisture),
        facility_id:    facilityId.trim(),
      };
      const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);

      if (!token) {
        enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'PROCESSING', batch_id: batchId, created_at: new Date().toISOString() });
        setResult('📶 Queued (offline)');
        return;
      }
      const res = await ingest(envelope, token);
      if (res.ok) {
        setResult('✅ Processing event submitted');
        setBatchId(''); setPrevHash(''); setInputMass(''); setOutputMass(''); setMoisture('');
      } else if (res.status === 0) {
        enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'PROCESSING', batch_id: batchId, created_at: new Date().toISOString() });
        setResult('📶 Offline — queued for sync');
      } else {
        setResult(`❌ ${res.error}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>⚙️ Processing Event</Text>

      {[
        { label: 'Batch ID', value: batchId, setter: setBatchId, placeholder: 'batch-xxxxxxxx' },
        { label: 'Previous Event Hash (64 hex chars)', value: prevHash, setter: setPrevHash, placeholder: 'a1b2c3...' },
        { label: 'Facility ID', value: facilityId, setter: setFacilityId, placeholder: 'facility-01' },
        { label: 'Input Mass (kg)', value: inputMass, setter: setInputMass, placeholder: '20', numeric: true },
        { label: 'Output Mass (kg)', value: outputMass, setter: setOutputMass, placeholder: '16', numeric: true },
        { label: 'Moisture %', value: moisture, setter: setMoisture, placeholder: '8', numeric: true },
      ].map(({ label, value, setter, placeholder, numeric }) => (
        <View key={label}>
          <Text style={styles.label}>{label}</Text>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={setter}
            placeholder={placeholder}
            placeholderTextColor="#999"
            keyboardType={numeric ? 'decimal-pad' : 'default'}
            autoCapitalize="none"
          />
        </View>
      ))}

      <Text style={styles.label}>Process Type</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {PROCESS_TYPES.map((t) => (
          <TouchableOpacity key={t} style={[styles.chip, processType === t && styles.chipActive]} onPress={() => setProcessType(t)}>
            <Text style={[styles.chipText, processType === t && styles.chipTextActive]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Sign & Submit</Text>}
      </TouchableOpacity>

      {result && <View style={styles.resultBox}><Text style={styles.resultText}>{result}</Text></View>}
    </ScrollView>
  );
}

const G = '#2980b9';
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f0' },
  content:   { padding: 16, paddingBottom: 40 },
  title:     { fontSize: 20, fontWeight: 'bold', color: G, marginBottom: 16 },
  label:     { fontSize: 13, fontWeight: '600', color: '#333', marginTop: 14, marginBottom: 4 },
  input:     { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 14, color: '#222', backgroundColor: '#fff' },
  chip:      { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#ccc', marginRight: 8, backgroundColor: '#fff' },
  chipActive: { backgroundColor: G, borderColor: G },
  chipText:  { fontSize: 12, color: '#555' },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  submitBtn: { backgroundColor: G, borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  resultBox: { backgroundColor: '#e8f4fb', borderRadius: 8, padding: 12, marginTop: 12 },
  resultText: { fontSize: 14, color: '#1a5276', textAlign: 'center' },
});
