import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { api } from '../services/api';
import { Badge, Card, ChipRow, PrimaryButton, ScreenHeader } from '../components/UiPrimitives';

const CATEGORIES = [
  { id: 'all', label: 'All References' },
  { id: 'Diseases & Conditions', label: 'Diseases' },
  { id: 'Symptoms', label: 'Symptoms' },
  { id: 'Electropathy Remedies', label: 'Remedies' },
  { id: 'Clinical Guidelines', label: 'Guidelines' },
  { id: 'Contraindications', label: 'Contraindications' },
  { id: 'Medical Investigations', label: 'Investigations' },
  { id: 'Emergency Warning Signs', label: 'Red Flags' },
];

export const MedicalLibraryScreen: React.FC = () => {
  const { tokens } = useTheme();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (q = query, cat = category, pg = page) => {
    setRefreshing(true);
    try {
      const res = await api.searchMedicalLibrary({ q, category: cat, page: pg, limit: 15 });
      if (res.success) {
        setItems(res.items || res.references || []);
        setTotal(res.total || (res.items || res.references || []).length);
        setTotalPages(res.totalPages || 1);
      }
    } finally {
      setRefreshing(false);
    }
  }, [query, category, page]);

  useEffect(() => {
    void load(query, category, page);
  }, [category, page]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['bottom']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title="Medical Reference Library"
          subtitle={`${total} verified clinical references`}
        />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search remedies, symptoms, guidelines..."
            placeholderTextColor={tokens.textLight}
            style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
          />
          <PrimaryButton
            label="Search"
            compact
            onPress={() => {
              setPage(1);
              void load(query, category, 1);
            }}
          />
        </View>
        <ChipRow
          items={CATEGORIES}
          selectedId={category}
          onSelect={(c) => {
            setCategory(c);
            setPage(1);
          }}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {items.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No verified references matched your search.</Text></Card>
        ) : (
          items.map((item, idx) => (
            <Card key={item.id || idx} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {item.category ? <Badge label={item.category} tone="accent" /> : null}
                {item.evidenceClass ? <Badge label={item.evidenceClass} tone="neutral" /> : null}
              </View>
              <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 14 }}>
                {item.title || item.documentTitle || 'Verified Reference'}
              </Text>
              <Text style={{ color: tokens.textMuted, fontSize: 13, lineHeight: 19 }}>
                {item.content || item.summary || ''}
              </Text>
              {item.sourceName ? (
                <Text style={{ color: tokens.textLight, fontSize: 11 }}>Source: {item.sourceName}</Text>
              ) : null}
            </Card>
          ))
        )}

        {totalPages > 1 && (
          <View style={styles.pagination}>
            <PrimaryButton label="Previous" variant="outline" compact disabled={page <= 1} onPress={() => setPage((p) => Math.max(1, p - 1))} />
            <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '700' }}>Page {page} of {totalPages}</Text>
            <PrimaryButton label="Next" variant="outline" compact disabled={page >= totalPages} onPress={() => setPage((p) => Math.min(totalPages, p + 1))} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { flex: 1, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
  pagination: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
});
