/**
 * MINIMAL TEST APP - Strip everything to find crash point
 */
import React from 'react';
import { View, Text } from 'react-native';

export default function App() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f0f0' }}>
      <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#1a7a4a' }}>
        🌿 AyuVerify
      </Text>
      <Text style={{ fontSize: 14, color: '#666', marginTop: 8 }}>
        Minimal test - If you see this, the app bundle works!
      </Text>
    </View>
  );
}
