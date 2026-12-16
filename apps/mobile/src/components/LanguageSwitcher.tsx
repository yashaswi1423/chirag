/**
 * LanguageSwitcher — horizontal chip row for selecting app language.
 */
import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { useLang, LANGUAGE_LABELS, type Language } from '../context/LanguageContext';

export default function LanguageSwitcher() {
  const { lang, setLang } = useLang();
  const langs = Object.keys(LANGUAGE_LABELS) as Language[];

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>🌐</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {langs.map((l) => (
          <TouchableOpacity
            key={l}
            style={[styles.chip, lang === l && styles.chipActive]}
            onPress={() => setLang(l)}
          >
            <Text style={[styles.chipText, lang === l && styles.chipTextActive]}>
              {LANGUAGE_LABELS[l]}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper:       { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#f9f9f9', borderBottomWidth: 1, borderColor: '#eee' },
  label:         { fontSize: 16, marginRight: 8 },
  chip:          { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: '#ccc', marginRight: 6, backgroundColor: '#fff' },
  chipActive:    { backgroundColor: '#1a7a4a', borderColor: '#1a7a4a' },
  chipText:      { fontSize: 11, color: '#555' },
  chipTextActive:{ color: '#fff', fontWeight: '700' },
});
