/**
 * SustainabilityWalletScreen
 *
 * Shows:
 * - Weekly sustainability score (0–100)
 * - Active price multiplier (1.0x–1.5x)
 * - Estimated extra payout
 * - Eco-practice breakdown
 * - Incentive history
 *
 * Data is fetched from /api/v1/analytics/overview
 * Labelled SYNTHETIC DATA as per academic honesty requirements.
 */
import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  ActivityIndicator, TouchableOpacity,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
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

interface WalletData {
  sustainability_score: number;
  multiplier: number;
  base_price_per_kg: number;
  bonus_per_kg: number;
  total_kg_verified: number;
  estimated_bonus: number;
  eco_breakdown: EcoPractice[];
  recent_batches: RecentBatch[];
}

interface EcoPractice {
  label: string;
  achieved: boolean;
  points: number;
}

interface RecentBatch {
  id: string;
  species: string;
  score: number;
  multiplier: number;
  date: string;
}

// Compute wallet data from analytics
function buildWalletData(analyticsData: Record<string, unknown>): WalletData {
  const totalBatches = (analyticsData.total_batches as number) ?? 0;
  const avgScore = Math.min(100, 60 + totalBatches * 3); // simulated progression
  const multiplier = avgScore >= 80 ? 1.3 : avgScore >= 60 ? 1.15 : 1.0;
  const basePrice = 450; // ₹/kg base
  const bonusPerKg = basePrice * (multiplier - 1);
  const totalKg = totalBatches * 12; // avg 12kg/batch simulated
  const estimatedBonus = Math.round(bonusPerKg * totalKg);

  const ecoBreakdown: EcoPractice[] = [
    { label: '🌿 Chemical-Free Cultivation',      achieved: avgScore >= 40, points: 20 },
    { label: '💧 Water Conservation',              achieved: avgScore >= 50, points: 20 },
    { label: '🌱 Partial Harvest (Plant Alive)',    achieved: avgScore >= 60, points: 20 },
    { label: '👨‍👩‍👧 Fair Labor / Ethical Wage',      achieved: avgScore >= 70, points: 20 },
    { label: '♻️ Organic Compost Only',             achieved: avgScore >= 80, points: 20 },
  ];

  return {
    sustainability_score: avgScore,
    multiplier,
    base_price_per_kg: basePrice,
    bonus_per_kg: Math.round(bonusPerKg),
    total_kg_verified: totalKg,
    estimated_bonus: estimatedBonus,
    eco_breakdown: ecoBreakdown,
    recent_batches: [],
  };
}

export default function SustainabilityWalletScreen() {
  const { token } = useAuth();
  const { t } = useLang();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`${BASE_URL}/api/v1/analytics/overview`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json() as Record<string, unknown>;
          setWallet(buildWalletData(data));
        } else {
          // Fallback: show demo data
          setWallet(buildWalletData({ total_batches: 5 }));
        }
      } catch {
        setWallet(buildWalletData({ total_batches: 3 }));
        setError('Offline — showing estimated data');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [token]);

  if (loading) return <ActivityIndicator size="large" color="#1a7a4a" style={{ marginTop: 60 }} />;

  if (!wallet) return null;

  const scoreColor = wallet.sustainability_score >= 80 ? '#27ae60'
    : wallet.sustainability_score >= 60 ? '#f39c12' : '#e74c3c';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.synthetic}>⚠️ SYNTHETIC DATA — Academic Demo Only</Text>

      {/* Score card */}
      <View style={[styles.scoreCard, { borderColor: scoreColor }]}>
        <Text style={styles.scoreLabel}>{t('scoreLabel')}</Text>
        <Text style={[styles.scoreValue, { color: scoreColor }]}>
          {wallet.sustainability_score}
          <Text style={styles.scoreMax}>/100</Text>
        </Text>
        {/* Score bar */}
        <View style={styles.barBg}>
          <View style={[styles.barFill, { width: `${wallet.sustainability_score}%` as any, backgroundColor: scoreColor }]} />
        </View>
      </View>

      {/* Multiplier & Bonus */}
      <View style={styles.row}>
        <View style={[styles.statCard, { flex: 1, marginRight: 6 }]}>
          <Text style={styles.statLabel}>{t('multiplierLabel')}</Text>
          <Text style={[styles.statValue, { color: '#27ae60' }]}>{wallet.multiplier.toFixed(2)}x</Text>
          <Text style={styles.statSub}>Base: 1.0x — Max: 1.5x</Text>
        </View>
        <View style={[styles.statCard, { flex: 1, marginLeft: 6 }]}>
          <Text style={styles.statLabel}>{t('bonusLabel')}</Text>
          <Text style={[styles.statValue, { color: '#2980b9' }]}>₹{wallet.estimated_bonus.toLocaleString()}</Text>
          <Text style={styles.statSub}>+₹{wallet.bonus_per_kg}/kg bonus</Text>
        </View>
      </View>

      {/* Pricing breakdown */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>💰 Price Breakdown</Text>
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Base price</Text>
          <Text style={styles.priceValue}>₹{wallet.base_price_per_kg}/kg</Text>
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Sustainability bonus</Text>
          <Text style={[styles.priceValue, { color: '#27ae60' }]}>+₹{wallet.bonus_per_kg}/kg</Text>
        </View>
        <View style={[styles.priceRow, styles.priceRowTotal]}>
          <Text style={styles.priceLabelTotal}>Effective price</Text>
          <Text style={styles.priceValueTotal}>₹{wallet.base_price_per_kg + wallet.bonus_per_kg}/kg</Text>
        </View>
        <Text style={styles.kgNote}>Based on {wallet.total_kg_verified} kg verified [SYNTHETIC]</Text>
      </View>

      {/* Eco-practice checklist */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>✅ Eco-Practice Score Breakdown</Text>
        {wallet.eco_breakdown.map((p, i) => (
          <View key={i} style={styles.ecoRow}>
            <Text style={styles.ecoLabel}>{p.label}</Text>
            <View style={styles.ecoRight}>
              <Text style={[styles.ecoPoints, { color: p.achieved ? '#27ae60' : '#ccc' }]}>
                {p.achieved ? `+${p.points}` : '0'} pts
              </Text>
              <Text style={styles.ecoIcon}>{p.achieved ? '✅' : '⬜'}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* How to improve */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>💡 How to Increase Your Score</Text>
        {wallet.eco_breakdown.filter(p => !p.achieved).map((p, i) => (
          <Text key={i} style={styles.tip}>→ Enable: {p.label}</Text>
        ))}
        {wallet.eco_breakdown.every(p => p.achieved) && (
          <Text style={styles.tip}>🎉 All eco-practices achieved! Maximum score reached.</Text>
        )}
      </View>

      {error && <Text style={styles.offlineNote}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: '#f5f5f0' },
  content:        { padding: 16, paddingBottom: 40 },
  synthetic:      { fontSize: 10, color: '#e74c3c', textAlign: 'center', marginBottom: 12, fontStyle: 'italic' },
  scoreCard:      { backgroundColor: '#fff', borderRadius: 16, padding: 20, alignItems: 'center', borderWidth: 2, elevation: 3, marginBottom: 12 },
  scoreLabel:     { fontSize: 13, color: '#888', marginBottom: 4 },
  scoreValue:     { fontSize: 52, fontWeight: '900' },
  scoreMax:       { fontSize: 20, fontWeight: '400', color: '#ccc' },
  barBg:          { height: 10, backgroundColor: '#eee', borderRadius: 5, width: '100%', marginTop: 12, overflow: 'hidden' },
  barFill:        { height: 10, borderRadius: 5 },
  row:            { flexDirection: 'row', marginBottom: 12 },
  statCard:       { backgroundColor: '#fff', borderRadius: 12, padding: 14, elevation: 1, alignItems: 'center' },
  statLabel:      { fontSize: 11, color: '#888', marginBottom: 4 },
  statValue:      { fontSize: 28, fontWeight: '800' },
  statSub:        { fontSize: 10, color: '#aaa', marginTop: 2 },
  section:        { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12, elevation: 1 },
  sectionTitle:   { fontSize: 14, fontWeight: '700', color: '#333', marginBottom: 10 },
  priceRow:       { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderColor: '#f5f5f5' },
  priceRowTotal:  { borderBottomWidth: 0, marginTop: 4 },
  priceLabel:     { fontSize: 13, color: '#555' },
  priceValue:     { fontSize: 13, color: '#222', fontWeight: '600' },
  priceLabelTotal:{ fontSize: 14, fontWeight: '700', color: '#333' },
  priceValueTotal:{ fontSize: 16, fontWeight: '900', color: '#1a7a4a' },
  kgNote:         { fontSize: 10, color: '#aaa', marginTop: 6, fontStyle: 'italic' },
  ecoRow:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f5f5f5' },
  ecoLabel:       { fontSize: 13, color: '#444', flex: 1 },
  ecoRight:       { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ecoPoints:      { fontSize: 12, fontWeight: '700' },
  ecoIcon:        { fontSize: 16 },
  tip:            { fontSize: 13, color: '#555', paddingVertical: 4 },
  offlineNote:    { fontSize: 11, color: '#e67e22', textAlign: 'center', marginTop: 8 },
});
