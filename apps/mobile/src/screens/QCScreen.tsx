/**
 * QCScreen — QC_LAB role. Signs a QC_TESTING event.
 */
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Switch,
} from 'react-native';
import { uuidv4 as uuid } from '../crypto';
import { useAuth } from '../context/AuthContext';
import { getOrCreateKeyPair, signPayload } from '../crypto';
import { enqueue } from '../db/queue';
import { ingest } from '../api/client';

export default function QCScreen() {
  const { token, userId } = useAuth();
  const [batchId, setBatchId]         = useState('');
  const [prevHash, setPrevHash]       = useState('');
  const [labId, setLabId]             = useState('lab-01');
  const [purity, setPurity]           = useState('');
  const [moisture, setMoisture]       = useState('');
  const [certRef, setCertRef]         = useState('');
  const [heavyMetal, setHeavyMetal]   = useState(false);
  const [pesticide, setPesticide]     = useState(false);
  const [microbial, setMicrobial]     = useState(false);
  const [submitting, setSubmitting]   = useState(false);
  const [result, setResult]           = useState<string | null>(null);

  async function handleSubmit() {
    if (!batchId.trim() || !prevHash.trim() || !purity || !moisture || !certRef.trim()) {
      setResult('❌ All fields are required'); return;
    }
    setSubmitting(true); setResult(null);
    try {
      const kp = await getOrCreateKeyPair();
      const payload = {
        stage:            'QC_TESTING',
        batchId:          batchId.trim(),
        actorId:          userId ?? 'unknown',
        timestamp:        new Date().toISOString(),
        prevEventHash:    prevHash.trim(),
        lab_id:           labId.trim(),
        purity_pct:       parseFloat(purity),
        moisture_pct:     parseFloat(moisture),
        heavy_metal_flag: heavyMetal,
        pesticide_flag:   pesticide,
        microbial_flag:   microbial,
        certificate_ref:  certRef.trim(),
      };
      const envelope = await signPayload(payload, kp.privateKey, kp.publicKey);
      if (!token) {
        enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'QC_TESTING', batch_id: batchId, created_at: new Date().toISOString() });
        setResult('📶 Queued (offline)'); return;
      }
      const res = await ingest(envelope, token);
      if (res.ok) { setResult('✅ QC event submitted'); setBatchId(''); setPrevHash(''); setPurity(''); setMoisture(''); setCertRef(''); }
      else if (res.status === 0) { enqueue({ id: uuid(), payload: JSON.stringify(envelope), stage: 'QC_TESTING', batch_id: batchId, created_at: new Date().toISOString() }); setResult('📶 Queued'); }
      else setResult(`❌ ${res.error}`);
    } finally { setSubmitting(false); }
  }

  const FlagRow = ({ label, value, setter }: { label: string; value: boolean; setter: (v: boolean) => void }) => (
    <View style={styles.flagRow}>
      <Text style={styles.flagLabel}>{label}</Text>
      <Switch value={value} onValueChange={setter} trackColor={{ true: '#e74c3c' }} />
    </View>
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>🔬 QC Testing Event</Text>

      {[
        { label: 'Batch ID', value: batchId, setter: setBatchId, placeholder: 'batch-xxxxxxxx' },
        { label: 'Previous Event Hash', value: prevHash, setter: setPrevHash, placeholder: 'a1b2c3...' },
        { label: 'Lab ID', value: labId, setter: setLabId, placeholder: 'lab-01' },
        { label: 'Purity %', value: purity, setter: setPurity, placeholder: '96', numeric: true },
        { label: 'Moisture %', value: moisture, setter: setMoisture, placeholder: '7', numeric: true },
        { label: 'Certificate Reference', value: certRef, setter: setCertRef, placeholder: 'CERT-001' },
      ].map(({ label, value, setter, placeholder, numeric }) => (
        <View key={label}>
          <Text style={styles.label}>{label}</Text>
          <TextInput style={styles.input} value={value} onChangeText={setter}
            placeholder={placeholder} placeholderTextColor="#999"
            keyboardType={numeric ? 'decimal-pad' : 'default'} autoCapitalize="none" />
        </View>
      ))}

      <Text style={[styles.label, { marginTop: 16 }]}>Contamination Flags</Text>
      <FlagRow label="Heavy Metal Detected" value={heavyMetal} setter={setHeavyMetal} />
      <FlagRow label="Pesticide Detected"   value={pesticide}  setter={setPesticide} />
      <FlagRow label="Microbial Detected"   value={microbial}  setter={setMicrobial} />

      <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} disabled={submitting}>
        {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Sign & Submit</Text>}
      </TouchableOpacity>
      {result && <View style={styles.resultBox}><Text style={styles.resultText}>{result}</Text></View>}
    </ScrollView>
  );
}

const G = '#8e44ad';
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f0' },
  content:   { padding: 16, paddingBottom: 40 },
  title:     { fontSize: 20, fontWeight: 'bold', color: G, marginBottom: 16 },
  label:     { fontSize: 13, fontWeight: '600', color: '#333', marginTop: 14, marginBottom: 4 },
  input:     { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 14, color: '#222', backgroundColor: '#fff' },
  flagRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#eee' },
  flagLabel: { fontSize: 14, color: '#333' },
  submitBtn: { backgroundColor: G, borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 20 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  resultBox: { backgroundColor: '#f5eef8', borderRadius: 8, padding: 12, marginTop: 12 },
  resultText: { fontSize: 14, color: '#6c3483', textAlign: 'center' },
});
