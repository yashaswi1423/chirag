/**
 * LoginScreen — tries real API first, falls back to offline demo.
 */
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator,
} from 'react-native';
import { getOrCreateKeyPair } from '../crypto';
import { useAuth } from '../context/AuthContext';
import { login } from '../api/client';

// Offline demo fallback credentials
const DEMO_USERS = [
  { username: 'farmer',    password: '1234', role: 'FARMER',      displayName: 'Demo Farmer' },
  { username: 'admin',     password: '1234', role: 'ADMIN',       displayName: 'Demo Admin' },
  { username: 'processor', password: '1234', role: 'PROCESSOR',   displayName: 'Demo Processor' },
  { username: 'lab',       password: '1234', role: 'QC_LAB',      displayName: 'Demo Lab' },
  { username: 'mfr',       password: '1234', role: 'MANUFACTURER',displayName: 'Demo Manufacturer' },
];

// Real API seeded users
const API_USERS = [
  { username: 'farmer_ravi',       hint: 'FARMER' },
  { username: 'admin',             hint: 'ADMIN' },
  { username: 'processor_priya',   hint: 'PROCESSOR' },
  { username: 'lab_analyst',       hint: 'QC_LAB' },
  { username: 'manufacturer_amv',  hint: 'MANUFACTURER' },
  { username: 'regulator',         hint: 'REGULATOR' },
];

export default function LoginScreen() {
  const { setAuth } = useAuth();
  const [username, setUsername] = useState('farmer_ravi');
  const [password, setPassword] = useState('Password1!');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  async function handleLogin() {
    setLoading(true);
    setError(null);
    try {
      // Always generate/retrieve the Ed25519 keypair FIRST so we can send
      // it inside the login request itself — this atomically registers the
      // key on the server and avoids the KEY_REVOKED deadlock.
      const kp = await getOrCreateKeyPair();

      // Try real API — pass devicePublicKey so the server replaces any
      // previously revoked key in the same transaction as login.
      const result = await login(username.trim(), password, kp.publicKey);
      if (result.ok) {
        setAuth({
          token:       result.data.token,
          role:        result.data.role,
          userId:      result.data.userId,
          publicKeyId: result.data.publicKeyId ?? kp.publicKey.slice(0, 16),
          username:    username.trim(),
        });
        return;
      }
      // Fall back to offline demo
      const demo = DEMO_USERS.find(u => u.username === username.trim() && u.password === password);
      if (demo) {
        setAuth({
          token:       'demo-token-offline',
          role:        demo.role,
          userId:      `user-${demo.username}`,
          publicKeyId: kp.publicKey.slice(0, 16),
          username:    demo.displayName,
        });
        return;
      }
      setError(result.error || 'Invalid credentials');
    } catch {
      setError('Cannot reach server — try offline demo credentials below');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>🌿</Text>
        <Text style={styles.title}>AyuVerify</Text>
        <Text style={styles.subtitle}>Ayurvedic Supply Chain Verification</Text>
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          placeholder="farmer_ravi"
          placeholderTextColor="#999"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Password1!"
          placeholderTextColor="#999"
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={styles.loginBtn} onPress={handleLogin} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={styles.loginBtnText}>Login</Text>
          }
        </TouchableOpacity>
      </View>

      {/* API credentials */}
      <View style={styles.credsCard}>
        <Text style={styles.credsTitle}>API Credentials (Password1! for all)</Text>
        {API_USERS.map(u => (
          <TouchableOpacity
            key={u.username}
            style={styles.credRow}
            onPress={() => { setUsername(u.username); setPassword('Password1!'); setError(null); }}
          >
            <Text style={styles.credUser}>{u.username}</Text>
            <Text style={styles.credRole}>{u.hint}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Offline demo credentials */}
      <View style={styles.demoCard}>
        <Text style={styles.demoTitle}>Offline Demo (no API needed)</Text>
        <Text style={styles.demoText}>farmer / 1234 &nbsp;•&nbsp; admin / 1234</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flexGrow: 1, backgroundColor: '#f5f5f0', padding: 20, justifyContent: 'center' },
  header:       { alignItems: 'center', marginBottom: 24 },
  logo:         { fontSize: 48, marginBottom: 4 },
  title:        { fontSize: 28, fontWeight: '800', color: '#1a7a4a' },
  subtitle:     { fontSize: 12, color: '#888', marginTop: 2, textAlign: 'center' },
  form:         { backgroundColor: '#fff', borderRadius: 14, padding: 20, marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6 },
  label:        { fontSize: 13, fontWeight: '600', color: '#333', marginBottom: 4, marginTop: 10 },
  input:        { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 15, color: '#222' },
  error:        { color: '#c0392b', fontSize: 12, marginTop: 8, textAlign: 'center' },
  loginBtn:     { backgroundColor: '#1a7a4a', borderRadius: 10, padding: 16, alignItems: 'center', marginTop: 16 },
  loginBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  credsCard:    { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1 },
  credsTitle:   { fontSize: 11, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  credRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderColor: '#f5f5f5' },
  credUser:     { fontSize: 13, color: '#1a7a4a', fontWeight: '600' },
  credRole:     { fontSize: 11, color: '#888', backgroundColor: '#f0f0f0', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  demoCard:     { backgroundColor: '#fff8e1', borderRadius: 10, padding: 12, alignItems: 'center' },
  demoTitle:    { fontSize: 11, fontWeight: '700', color: '#856404', marginBottom: 4 },
  demoText:     { fontSize: 12, color: '#666' },
});
