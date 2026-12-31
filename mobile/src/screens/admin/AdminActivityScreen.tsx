import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { Badge, Card, ChipRow, PrimaryButton, ScreenHeader } from '../../components/UiPrimitives';

export const AdminActivityScreen: React.FC<{ onLoggedOut: () => void }> = ({ onLoggedOut }) => {
  const { tokens } = useTheme();
  const [logs, setLogs] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [platformOk, setPlatformOk] = useState<boolean | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (q = search, cat = category) => {
    setRefreshing(true);
    try {
      const [lRes, sys] = await Promise.all([
        api.adminGetAuditLogs(1, 40, { search: q, category: cat }),
        api.getSystemStatus(),
      ]);
      if (lRes.success) setLogs(lRes.logs || []);
      setPlatformOk(sys.reachable && sys.services?.database?.status === 'active');
    } finally {
      setRefreshing(false);
    }
  }, [search, category]);

  useEffect(() => {
    void load();
  }, [category]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title="Activity & Security"
          subtitle="Searchable audit log (clinical records masked)"
          right={
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <Badge
                label={platformOk === null ? 'Checking...' : platformOk ? 'Platform Available' : 'Degraded'}
                tone={platformOk ? 'success' : 'warning'}
              />
              <PrimaryButton label="Sign Out" variant="danger" compact onPress={async () => { await api.logout(); onLoggedOut(); }} />
            </View>
          }
        />
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            void load(t, category);
          }}
          placeholder="Search action or actor..."
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
        <ChipRow
          items={[
            { id: 'all', label: 'All Categories' },
            { id: 'auth', label: 'Auth & 2FA' },
            { id: 'doctor', label: 'Doctors' },
            { id: 'knowledge', label: 'Knowledge' },
            { id: 'admin', label: 'Admin' },
          ]}
          selectedId={category}
          onSelect={setCategory}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {logs.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No audit events matched.</Text></Card>
        ) : (
          logs.map((log, idx) => (
            <Card key={log.id || idx} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 13.5, flex: 1 }}>
                  {log.maskedSummary || log.action}
                </Text>
                <Badge label={log.actorRole || 'system'} tone="neutral" />
              </View>
              <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
                Performed by {log.admin?.fullName || log.actorName || 'System'} • {new Date(log.createdAt).toLocaleString()}
              </Text>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  container: { padding: 14, gap: 8, paddingBottom: 32 },
});
