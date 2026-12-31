import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { AdminOverviewData, User } from '../../types';
import { Badge, Card, KpiCard, PrimaryButton, ScreenHeader } from '../../components/UiPrimitives';

export const AdminDashboardScreen: React.FC<{ user: User; onLoggedOut: () => void }> = ({ user, onLoggedOut }) => {
  const navigation = useNavigation<any>();
  const { tokens } = useTheme();
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.adminGetOverview();
      if (res.success && res.overview) setOverview(res.overview);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLogout = async () => {
    await api.logout();
    onLoggedOut();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <ScreenHeader
          title="Admin Dashboard"
          subtitle={`${user.fullName || 'Administrator'} • Non-Clinical Governance`}
          right={
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <PrimaryButton label="Refresh" variant="outline" compact onPress={() => void load()} />
              <PrimaryButton label="Sign Out" variant="danger" compact onPress={() => void handleLogout()} />
            </View>
          }
        />

        <View style={styles.kpiGrid}>
          <KpiCard label="Total Doctors" value={overview?.doctors.total ?? 0} onPress={() => navigation.navigate('AdminDoctors')} />
          <KpiCard label="Verified Doctors" value={overview?.doctors.verified ?? 0} accentColor={tokens.success} onPress={() => navigation.navigate('AdminDoctors', { filter: 'verified' })} />
          <KpiCard label="Pending Approvals" value={overview?.doctors.pending ?? 0} accentColor={tokens.warning} onPress={() => navigation.navigate('AdminDoctors', { filter: 'pending' })} />
          <KpiCard label="Active Accounts" value={overview?.users.active ?? 0} />
          <KpiCard label="Patients (Aggregate)" value={overview?.patients.totalRecords ?? 0} />
          <KpiCard label="Total Consultations" value={overview?.consultations.total ?? 0} />
          <KpiCard label="Approved Refs" value={overview?.knowledgeBase.approved ?? 0} accentColor={tokens.success} onPress={() => navigation.navigate('AdminKnowledge')} />
          <KpiCard label="Awaiting Review" value={overview?.knowledgeBase.awaitingReview ?? 0} accentColor={tokens.warning} onPress={() => navigation.navigate('AdminKnowledge')} />
        </View>

        <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>Quick Actions</Text>
        <View style={styles.quickGrid}>
          <PrimaryButton label="+ Add Doctor" style={{ width: '48.3%' }} onPress={() => navigation.navigate('AdminDoctors', { openAdd: true })} />
          <PrimaryButton label={`Review Doctors (${overview?.doctors.pending ?? 0})`} variant="accent" style={{ width: '48.3%' }} onPress={() => navigation.navigate('AdminDoctors', { filter: 'pending' })} />
          <PrimaryButton label="Upload Reference" variant="outline" style={{ width: '48.3%' }} onPress={() => navigation.navigate('AdminKnowledge', { openUpload: true })} />
          <PrimaryButton label="View Reports" variant="outline" style={{ width: '48.3%' }} onPress={() => navigation.navigate('AdminReports')} />
        </View>

        <Card style={{ gap: 8 }}>
          <Text style={[styles.cardHeading, { color: tokens.textMain }]}>Items Requiring Attention</Text>
          <Card
            onPress={() => navigation.navigate('AdminDoctors', { filter: 'pending' })}
            style={{ backgroundColor: tokens.warningLight, borderColor: tokens.warning, padding: 10 }}
          >
            <Text style={{ color: tokens.warning, fontWeight: '700', fontSize: 13 }}>
              {overview?.doctors.pending ?? 0} Doctor account(s) awaiting credential verification
            </Text>
          </Card>
          <Card
            onPress={() => navigation.navigate('AdminKnowledge')}
            style={{ backgroundColor: tokens.primaryLight, borderColor: tokens.primary, padding: 10 }}
          >
            <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 13 }}>
              {overview?.knowledgeBase.awaitingReview ?? 0} Medical Reference(s) awaiting Reviewer approval
            </Text>
          </Card>
        </Card>

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>Recent Activity</Text>
          <PrimaryButton label="All Logs" variant="outline" compact onPress={() => navigation.navigate('AdminActivity')} />
        </View>
        {(overview?.recentActivities || []).slice(0, 8).map((act) => (
          <Card key={act.id} style={{ padding: 11, gap: 4 }}>
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 13, flex: 1 }} numberOfLines={1}>
                {act.maskedSummary || act.action}
              </Text>
              <Badge label={act.actorRole || 'admin'} tone="neutral" />
            </View>
            <Text style={{ color: tokens.textMuted, fontSize: 11.5 }}>
              {act.admin?.fullName || act.action} • {new Date(act.createdAt).toLocaleString()}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 32 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginTop: 6 },
  cardHeading: { fontSize: 15, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
