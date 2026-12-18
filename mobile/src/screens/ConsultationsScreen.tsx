import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';

export const ConsultationsScreen: React.FC = () => {
  const { tokens } = useTheme();
  const { tr } = useTranslation();
  const [items, setItems] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.getConsultations();
      if (res.success) setItems(res.consultations || []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={tokens.primary} />}
      >
        <Text style={[styles.header, { color: tokens.textMain }]}>
          {tr('Consultations', 'परामर्श', 'सल्लामसलत')}
        </Text>
        {items.length === 0 ? (
          <Text style={{ color: tokens.textMuted, fontSize: 13 }}>
            {tr('No consultations found.', 'कोई परामर्श नहीं मिला।', 'कोणतीही सल्लामसलत आढळली नाही.')}
          </Text>
        ) : (
          items.map((c) => (
            <View key={c.id} style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 15 }}>
                {c.patient?.fullName || 'Patient'}
              </Text>
              <Text style={{ color: tokens.textMuted, fontSize: 13, marginTop: 2 }}>
                {c.chiefComplaint || tr('Clinical visit', 'क्लिनिकल विजिट', 'क्लिनिकल भेट')}
              </Text>
              <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: '700', marginTop: 6 }}>
                {c.status || 'in_progress'} • {new Date(c.createdAt).toLocaleDateString()}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10 },
  header: { fontSize: 20, fontWeight: '800', marginBottom: 6 },
  card: { borderRadius: 12, padding: 14, borderWidth: 1 },
});
