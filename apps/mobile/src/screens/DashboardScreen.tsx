/**
 * DashboardScreen — Modern redesign. Home screen after login.
 */
import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useSync } from '../hooks/useSync';
import { useConnectivity } from '../hooks/useConnectivity';
import { useLang } from '../context/LanguageContext';
import LanguageSwitcher from '../components/LanguageSwitcher';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = { navigation: NativeStackNavigationProp<RootStackParamList, 'Dashboard'> };

const G  = '#0d6e3f';
const G2 = '#10b981';

const ROLE_CARDS: Record<string, Array<{ emoji: string; title: string; sub: string; screen: keyof RootStackParamList; color: string }>> = {
  FARMER: [
    { emoji: '🌾', title: 'Log New Harvest',       sub: '4-step GPS + AI + eco wizard',      screen: 'Collection',           color: '#0d6e3f' },
    { emoji: '📦', title: 'My Batches',             sub: 'Verified · Flagged · Paid · Recalled', screen: 'MyBatches',         color: '#2563eb' },
    { emoji: '💚', title: 'Sustainability Wallet',  sub: 'Score · Multiplier · ₹ Bonus',       screen: 'SustainabilityWallet', color: '#d97706' },
  ],
  PROCESSOR: [
    { emoji: '⚙️', title: 'New Processing Event', sub: 'Yield, moisture, drying method',  screen: 'Processing', color: '#2563eb' },
    { emoji: '📦', title: 'My Batches',            sub: 'View all assigned batches',       screen: 'MyBatches',  color: '#7c3aed' },
  ],
  QC_LAB: [
    { emoji: '🔬', title: 'New QC Test',    sub: 'Purity %, heavy metal, pesticide', screen: 'QC',        color: '#7c3aed' },
    { emoji: '📦', title: 'My Batches',     sub: 'View all assigned batches',        screen: 'MyBatches', color: '#2563eb' },
  ],
  MANUFACTURER: [
    { emoji: '📦', title: 'New Packaging Event', sub: 'Units, expiry, QR generation', screen: 'Packaging', color: '#d97706' },
    { emoji: '📋', title: 'My Batches',          sub: 'View all assigned batches',    screen: 'MyBatches', color: '#2563eb' },
  ],
  ADMIN: [
    { emoji: '📊', title: 'Batch Lookup',    sub: 'Search any batch by ID',   screen: 'BatchDetail', color: '#0d6e3f' },
    { emoji: '📶', title: 'Offline Queue',   sub: 'Events pending sync',      screen: 'Queue',       color: '#6b7280' },
  ],
};

export default function DashboardScreen({ navigation }: Props) {
  const { username, role, clearAuth } = useAuth();
  const { queueSize, refreshCount }   = useSync();
  const connectivity                   = useConnectivity();
  const { t }                          = useLang();

  useEffect(() => { refreshCount(); }, []);

  const cards = ROLE_CARDS[role ?? 'FARMER'] ?? ROLE_CARDS['FARMER']!;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      {/* ── Connectivity Bar ── */}
      <View style={[styles.connBar, { backgroundColor: connectivity.color }]}>
        <View style={styles.connDot} />
        <Text style={styles.connText}>{connectivity.emoji}  {connectivity.label}</Text>
      </View>

      {/* ── Hero Header ── */}
      <View style={styles.hero}>
        <View style={styles.heroLeft}>
          <Text style={styles.heroGreeting}>Welcome back</Text>
          <Text style={styles.heroName}>{username}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{role}</Text>
          </View>
        </View>
        <View style={styles.heroIcon}>
          <Text style={{ fontSize: 36 }}>🌿</Text>
        </View>
      </View>

      {/* ── Language Switcher ── */}
      <View style={{ paddingHorizontal: 16, marginBottom: 8 }}>
        <LanguageSwitcher />
      </View>

      {/* ── Offline queue banner ── */}
      {queueSize > 0 && (
        <TouchableOpacity style={styles.queueBanner} onPress={() => navigation.navigate('Queue')} activeOpacity={0.85}>
          <View style={styles.queueBannerLeft}>
            <Text style={styles.queueIcon}>📶</Text>
            <View>
              <Text style={styles.queueTitle}>{queueSize} event{queueSize > 1 ? 's' : ''} pending sync</Text>
              <Text style={styles.queueSub}>Tap to sync when online</Text>
            </View>
          </View>
          <Text style={styles.queueArrow}>→</Text>
        </TouchableOpacity>
      )}

      {/* ── Main Action Cards ── */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      {cards.map((card) => (
        <TouchableOpacity
          key={card.screen}
          style={[styles.mainCard, { borderLeftColor: card.color }]}
          onPress={() => navigation.navigate(card.screen as never)}
          activeOpacity={0.88}
        >
          <View style={[styles.cardIconWrap, { backgroundColor: card.color + '15' }]}>
            <Text style={styles.cardIcon}>{card.emoji}</Text>
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{card.title}</Text>
            <Text style={styles.cardSub}>{card.sub}</Text>
          </View>
          <Text style={[styles.cardArrow, { color: card.color }]}>›</Text>
        </TouchableOpacity>
      ))}

      {/* ── Secondary actions ── */}
      <Text style={styles.sectionTitle}>Tools</Text>
      <View style={styles.secondaryGrid}>
        <TouchableOpacity style={styles.secBtn} onPress={() => navigation.navigate('BatchDetail')} activeOpacity={0.85}>
          <Text style={styles.secIcon}>🔍</Text>
          <Text style={styles.secLabel}>Batch Lookup</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secBtn} onPress={() => navigation.navigate('Queue')} activeOpacity={0.85}>
          <Text style={styles.secIcon}>📶</Text>
          <Text style={styles.secLabel}>Offline Queue {queueSize > 0 ? `(${queueSize})` : ''}</Text>
        </TouchableOpacity>
      </View>

      {/* ── Info card ── */}
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>🔐 System Status</Text>
        <View style={styles.infoGrid}>
          {[
            { icon: '✅', text: 'Ed25519 signatures on-device' },
            { icon: '✅', text: 'SHA-256 canonical hashing' },
            { icon: '✅', text: 'Offline SQLite queue active' },
            { icon: '⚠️', text: 'AI crop ID: SIMULATED' },
            { icon: '⚠️', text: 'Sustainability data: SYNTHETIC' },
          ].map((item) => (
            <View key={item.text} style={styles.infoRow}>
              <Text style={styles.infoIcon}>{item.icon}</Text>
              <Text style={styles.infoText}>{item.text}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* ── Logout ── */}
      <TouchableOpacity style={styles.logoutBtn} onPress={clearAuth} activeOpacity={0.85}>
        <Text style={styles.logoutText}>⬅ Sign Out</Text>
      </TouchableOpacity>

      <Text style={styles.footer}>
        AyuVerify v2 · NHCE CSE Data Science · 2026–27
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#f0fdf4' },
  content:       { paddingBottom: 48 },

  connBar:       { paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
  connDot:       { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.7)' },
  connText:      { color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },

  hero:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingBottom: 12, backgroundColor: '#fff', marginBottom: 4, borderBottomWidth: 1, borderBottomColor: '#d1fae5' },
  heroLeft:      { flex: 1 },
  heroGreeting:  { fontSize: 11, color: '#6b7280', fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.5 },
  heroName:      { fontSize: 24, fontWeight: '900', color: G, marginTop: 2, letterSpacing: -0.5 },
  rolePill:      { marginTop: 6, alignSelf: 'flex-start', backgroundColor: '#d1fae5', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  roleText:      { color: G, fontWeight: '700', fontSize: 11, letterSpacing: 0.5 },
  heroIcon:      { width: 56, height: 56, backgroundColor: '#d1fae5', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  queueBanner:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fefce8', marginHorizontal: 16, marginBottom: 8, padding: 14, borderRadius: 12, borderLeftWidth: 4, borderLeftColor: '#d97706', elevation: 1 },
  queueBannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  queueIcon:     { fontSize: 20 },
  queueTitle:    { fontSize: 13, fontWeight: '700', color: '#92400e' },
  queueSub:      { fontSize: 11, color: '#b45309', marginTop: 1 },
  queueArrow:    { fontSize: 20, color: '#d97706', fontWeight: '700' },

  sectionTitle:  { fontSize: 10, fontWeight: '800', color: '#9ca3af', paddingHorizontal: 16, marginTop: 16, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 2 },

  mainCard:      { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 10, padding: 16, borderRadius: 16, borderLeftWidth: 4, elevation: 2, shadowColor: '#0d6e3f', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  cardIconWrap:  { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
  cardIcon:      { fontSize: 24 },
  cardBody:      { flex: 1 },
  cardTitle:     { fontSize: 15, fontWeight: '800', color: '#111827', letterSpacing: -0.2 },
  cardSub:       { fontSize: 11, color: '#6b7280', marginTop: 2 },
  cardArrow:     { fontSize: 24, fontWeight: '300' },

  secondaryGrid: { flexDirection: 'row', marginHorizontal: 16, gap: 10, marginBottom: 4 },
  secBtn:        { flex: 1, backgroundColor: '#fff', padding: 14, borderRadius: 12, alignItems: 'center', elevation: 1, borderWidth: 1, borderColor: '#d1fae5' },
  secIcon:       { fontSize: 24, marginBottom: 4 },
  secLabel:      { fontSize: 11, fontWeight: '600', color: '#374151', textAlign: 'center' },

  infoCard:      { margin: 16, backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#d1fae5', elevation: 1 },
  infoTitle:     { fontSize: 12, fontWeight: '800', color: G, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  infoGrid:      { gap: 6 },
  infoRow:       { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoIcon:      { fontSize: 12, width: 16 },
  infoText:      { fontSize: 12, color: '#374151' },

  logoutBtn:     { margin: 16, marginTop: 8, padding: 14, borderRadius: 12, borderWidth: 1.5, borderColor: '#d1fae5', alignItems: 'center', backgroundColor: '#fff' },
  logoutText:    { fontSize: 14, color: '#6b7280', fontWeight: '600' },

  footer:        { textAlign: 'center', fontSize: 10, color: '#9ca3af', marginBottom: 8, paddingHorizontal: 16 },
});
