import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { Badge, Card, ChipRow, PrimaryButton, ScreenHeader } from '../../components/UiPrimitives';

export const AdminReportsScreen: React.FC = () => {
  const { tokens } = useTheme();
  const [range, setRange] = useState('30d');
  const [stats, setStats] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (r = range) => {
    setRefreshing(true);
    try {
      const res = await api.adminGetOutcomeAnalytics(r);
      if (res.success) setStats(res);
    } finally {
      setRefreshing(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [range]);

  const handleExportCsv = async () => {
    const res = await api.adminExportAnalyticsCsv(range);
    if (res.success && res.csv) {
      await Share.share({ message: res.csv, title: `electropathy-admin-report-${range}.csv` });
    } else {
      Alert.alert('Export Failed', res.message || 'Could not export CSV report.');
    }
  };

  const aiUsage = Object.entries(stats?.aiAdoption || {});
  const outcomes = Object.entries(stats?.byOutcome || {});
  const knowledgeSummary = Object.entries(stats?.knowledgeSummary || {});
  const doctors = stats?.doctorActivity || [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title="Reports & Analytics"
          subtitle="Anonymized clinical adoption & non-PHI doctor activity"
          right={<PrimaryButton label="Export CSV" compact onPress={() => void handleExportCsv()} />}
        />
        <ChipRow
          items={[
            { id: '7d', label: 'Last 7 Days' },
            { id: '30d', label: 'Last 30 Days' },
            { id: '90d', label: 'Last 90 Days' },
            { id: 'all', label: 'All Time' },
          ]}
          selectedId={range}
          onSelect={setRange}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <Card style={{ gap: 8 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>AI Assistant Usage</Text>
          {aiUsage.length === 0 ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No AI usage recorded in this window.</Text>
          ) : (
            aiUsage.map(([k, v]) => (
              <View key={k} style={styles.rowBetween}>
                <Text style={{ color: tokens.textMain, fontSize: 13 }}>{k}</Text>
                <Badge label={String(v)} tone="primary" />
              </View>
            ))
          )}
        </Card>

        <Card style={{ gap: 8 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Aggregate Clinical Outcomes</Text>
          {outcomes.length === 0 ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No consultation outcomes recorded.</Text>
          ) : (
            outcomes.map(([k, v]) => (
              <View key={k} style={styles.rowBetween}>
                <Text style={{ color: tokens.textMain, fontSize: 13 }}>{k}</Text>
                <Badge label={String(v)} tone="accent" />
              </View>
            ))
          )}
        </Card>

        <Card style={{ gap: 8 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Reference Verification Summary</Text>
          {knowledgeSummary.map(([k, v]) => (
            <View key={k} style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontSize: 13 }}>{k}</Text>
              <Badge label={String(v)} tone="neutral" />
            </View>
          ))}
        </Card>

        <Text style={[styles.secTitle, { color: tokens.textMain }]}>Doctor Activity Summary ({doctors.length})</Text>
        {doctors.map((d: any, idx: number) => (
          <Card key={d.doctorId || idx} style={{ gap: 6 }}>
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 14.5 }}>{d.doctorName}</Text>
              <Badge label={d.verificationStatus || 'verified'} tone="success" />
            </View>
            <View style={styles.metricsRow}>
              <Badge label={`Patients: ${d.totalPatientsManaged ?? 0}`} tone="neutral" />
              <Badge label={`Visits: ${d.consultationsInRange ?? 0}`} tone="primary" />
              <Badge label={`AI Chats: ${d.aiChatsInRange ?? 0}`} tone="accent" />
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
  secTitle: { fontSize: 15, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metricsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
