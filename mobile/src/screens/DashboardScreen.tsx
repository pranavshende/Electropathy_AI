import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorDashboardData, User } from '../types';

export const DashboardScreen: React.FC<{ user: User }> = ({ user }) => {
  const { tokens } = useTheme();
  const { tr } = useTranslation();
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.getDashboard();
      if (res.success) {
        setData({
          kpis: res.kpis || { totalPatients: 0 },
          recentPatients: res.recentPatients || [],
          recentConsultations: res.recentConsultations || [],
          upcomingFollowUps: res.upcomingFollowUps || [],
          unreadNotifications: res.unreadNotifications || [],
          recentAiConversations: res.recentAiConversations || [],
        });
      }
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const kpis = [
    { label: tr('Patients', 'रोगी', 'रुग्ण'), value: data?.kpis?.totalPatients ?? 0 },
    { label: tr('Today Visits', 'आज की विजिट', 'आजच्या भेटी'), value: data?.kpis?.todayConsultations ?? 0 },
    { label: tr('Overdue', 'अतिदेय', 'थकित'), value: data?.kpis?.overdueFollowUps ?? 0 },
    { label: tr('AI Threads', 'एआई संवाद', 'एआय संभाषणे'), value: data?.kpis?.activeAiThreads ?? 0 },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={tokens.primary} />}
      >
        <Text style={[styles.greeting, { color: tokens.textMain }]}>
          {user.doctorProfile?.clinicName || 'ElectropathyAI'}
        </Text>
        <Text style={{ color: tokens.textMuted, fontSize: 13, marginBottom: 14 }}>
          {user.fullName || 'Clinician'}
        </Text>

        <View style={styles.kpiGrid}>
          {kpis.map((item) => (
            <View key={item.label} style={[styles.kpiCard, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
              <Text style={[styles.kpiVal, { color: tokens.primary }]}>{item.value}</Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '600' }}>{item.label}</Text>
            </View>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
          {tr('Recent Patients', 'हाल के रोगी', 'अलीकडील रुग्ण')}
        </Text>
        {(data?.recentPatients || []).slice(0, 5).map((p) => (
          <View key={p.id} style={[styles.rowCard, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
            <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 15 }}>{p.fullName}</Text>
            <Text style={{ color: tokens.textMuted, fontSize: 12, marginTop: 2 }}>
              {p.patientCode} • {p.age ? `${p.age}y` : 'Age N/A'} • {p.gender || 'Unspecified'}
            </Text>
          </View>
        ))}

        <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
          {tr('Upcoming Follow-ups', 'आगामी फॉलो-अप', 'आगामी फॉलो-अप')}
        </Text>
        {(data?.upcomingFollowUps || []).length === 0 ? (
          <Text style={{ color: tokens.textMuted, fontSize: 13 }}>
            {tr('No upcoming follow-ups.', 'कोई आगामी फॉलो-अप नहीं।', 'कोणतेही आगामी फॉलो-अप नाहीत.')}
          </Text>
        ) : (
          (data?.upcomingFollowUps || []).slice(0, 5).map((f) => (
            <View key={f.id} style={[styles.rowCard, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 14 }}>
                {f.patient?.fullName || 'Patient'}
              </Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12, marginTop: 2 }}>
                {new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''} • {f.purpose || 'Follow-up'}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, paddingBottom: 32 },
  greeting: { fontSize: 22, fontWeight: '800' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  kpiCard: { width: '48%', borderRadius: 12, padding: 14, borderWidth: 1 },
  kpiVal: { fontSize: 24, fontWeight: '800', marginBottom: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginTop: 10, marginBottom: 8 },
  rowCard: { borderRadius: 12, padding: 12, borderWidth: 1, marginBottom: 8 },
});
