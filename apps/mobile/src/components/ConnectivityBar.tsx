/**
 * ConnectivityBar — top status banner showing current network mode.
 *
 * Green  → Online: Full API sync active
 * Amber  → 2G / SMS Mode: Compressed packets queued for SMS gateway
 * Grey   → Offline: All records saved in local storage
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useConnectivity } from '../hooks/useConnectivity';

export default function ConnectivityBar() {
  const conn = useConnectivity();

  return (
    <View style={[styles.bar, { backgroundColor: conn.color }]}>
      <Text style={styles.text}>
        {conn.emoji}  {conn.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar:  { paddingVertical: 6, paddingHorizontal: 16, alignItems: 'center' },
  text: { color: '#fff', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
});
