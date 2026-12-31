import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorDashboardData, User } from '../types';
import { Badge, Card, KpiCard, PrimaryButton, ScreenHeader } from '../components/UiPrimitives';

export const DashboardScreen: React.FC<{ user: User }> = ({ user }) => {
  const navigation = useNavigation<any>();
  const { tokens } = useTheme();
  const { tr } = useTranslation();
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [statusInfo, setStatusInfo] = useState<{ db: string; rag: string }>({ db: '...', rag: '...' });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [res, sys] = await Promise.all([api.getDashboard(), api.getSystemStatus()]);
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
      if (sys.services) {
        setStatusInfo({
          db: sys.services.database?.status === 'active' ? 'DB Active' : 'DB Offline',
          rag: sys.services.ragModel?.status === 'active' ? 'RAG Active' : 'RAG Standby',
        });
      }
    } catch {
      // Keep cached/previous state on transient errors
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const overdueCount = data?.kpis?.overdueFollowUps ?? 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <ScreenHeader
          title={`${tr('Welcome', 'स्वागत है', 'स्वागत आहे')}, ${user.fullName || 'Doctor'}`}
          subtitle={user.doctorProfile?.clinicName || tr('Clinical Workspace Overview', 'क्लिनिकल कार्यक्षेत्र', 'क्लिनिकल कार्यक्षेत्र')}
          right={<PrimaryButton label={tr('Refresh', 'रीफ्रेश', 'रिफ्रेश')} variant="outline" compact onPress={() => void load()} />}
        />

        <View style={styles.statusRow}>
          <Badge label={statusInfo.db} tone={statusInfo.db.includes('Active') ? 'success' : 'warning'} />
          <Badge label={statusInfo.rag} tone={statusInfo.rag.includes('Active') ? 'primary' : 'neutral'} />
        </View>

        <View style={styles.kpiGrid}>
          <KpiCard label={tr('Active Patients', 'सक्रिय रोगी', 'सक्रिय रुग्ण')} value={data?.kpis?.totalPatients ?? 0} onPress={() => navigation.navigate('Patients')} />
          <KpiCard label={tr("Today's Visits", 'आज के परामर्श', 'आजच्या भेटी')} value={data?.kpis?.todayConsultations ?? 0} onPress={() => navigation.navigate('Visits')} />
          <KpiCard
            label={tr('Pending Follow-ups', 'बकाया फॉलो-अप', 'प्रलंबित फॉलो-अप')}
            value={data?.kpis?.pendingFollowUps ?? data?.upcomingFollowUps?.length ?? 0}
            accentColor={overdueCount > 0 ? tokens.danger : tokens.primary}
            onPress={() => navigation.navigate('Appointments')}
          />
          <KpiCard label={tr('AI Threads', 'एआई संवाद', 'एआय संभाषणे')} value={data?.kpis?.activeAiThreads ?? data?.recentAiConversations?.length ?? 0} onPress={() => navigation.navigate('AI')} />
        </View>

        <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
          {tr('Quick Actions', 'त्वरित कार्य', 'त्वरित कृती')}
        </Text>
        <View style={styles.quickGrid}>
          <PrimaryButton label={tr('Quick Consult & AI', 'त्वरित परामर्श व AI', 'त्वरित सल्ला व AI')} style={{ width: '48.3%' }} onPress={() => navigation.navigate('Visits', { openStart: true })} />
          <PrimaryButton label={tr('+ Add Patient', '+ नया रोगी', '+ नवीन रुग्ण')} variant="accent" style={{ width: '48.3%' }} onPress={() => navigation.navigate('Patients', { openAdd: true })} />
          <PrimaryButton label={tr('AI Clinical Chat', 'AI क्लिनिकल चैट', 'AI क्लिनिकल चॅट')} variant="outline" style={{ width: '48.3%' }} onPress={() => navigation.navigate('AI', { mode: 'general' })} />
          <PrimaryButton label={tr('Schedule Appt', 'अपॉइंटमेंट तय करें', 'भेट निश्चित करा')} variant="outline" style={{ width: '48.3%' }} onPress={() => navigation.navigate('Appointments', { openSchedule: true })} />
        </View>

        <Card style={{ gap: 10 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardHeading, { color: tokens.textMain }]}>
              {tr('AI Clinical Assistant', 'एआई क्लिनिकल असिस्टेंट', 'एआय क्लिनिकल असिस्टंट')}
            </Text>
            <Pressable onPress={() => navigation.navigate('AI')}>
              <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }}>
                {tr('Open Chat →', 'चैट खोलें →', 'चॅट उघडा →')}
              </Text>
            </Pressable>
          </View>
          <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
            {tr('1-tap patient context for differential & 4-bottle protocol, or general Electropathy reference.', 'विभेदक निदान या इलेक्ट्रोपैथी संदर्भ के लिए 1-टैप AI चैट।', 'निदान किंवा इलेक्ट्रोपॅथी संदर्भासाठी 1-टॅप AI चॅट.')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Pressable
              onPress={() => navigation.navigate('AI', { mode: 'general' })}
              style={[styles.pillChip, { backgroundColor: tokens.primaryLight, borderColor: tokens.primary }]}
            >
              <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }}>
                {tr('General Reference', 'सामान्य संदर्भ', 'सामान्य संदर्भ')}
              </Text>
            </Pressable>
            {(data?.recentPatients || []).slice(0, 4).map((p) => (
              <Pressable
                key={p.id}
                onPress={() => navigation.navigate('AI', { mode: 'patient', patientId: p.id, patientName: p.fullName })}
                style={[styles.pillChip, { backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
              >
                <Text style={{ color: tokens.textMain, fontWeight: '600', fontSize: 12 }}>{p.fullName}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Card>

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
            {tr('Recent Patients', 'हाल के रोगी', 'अलीकडील रुग्ण')}
          </Text>
          <Pressable onPress={() => navigation.navigate('Patients')}>
            <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12.5 }}>{tr('View all →', 'सभी देखें →', 'सर्व पहा →')}</Text>
          </Pressable>
        </View>
        {(data?.recentPatients || []).length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>{tr('No patients registered yet.', 'कोई रोगी पंजीकृत नहीं है।', 'अद्याप कोणतेही रुग्ण नोंदवलेले नाहीत.')}</Text></Card>
        ) : (
          (data?.recentPatients || []).slice(0, 4).map((p) => (
            <Card key={p.id} onPress={() => navigation.navigate('PatientDetail', { patientId: p.id, patientName: p.fullName })} style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 15 }}>{p.fullName}</Text>
                <Text style={{ color: tokens.textMuted, fontSize: 12, marginTop: 2 }}>
                  {p.patientCode} • {p.age ? `${p.age}y` : 'Age N/A'} • {p.gender || 'Unspecified'}
                </Text>
              </View>
              <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }}>{tr('View chart ›', 'चार्ट देखें ›', 'चार्ट पहा ›')}</Text>
            </Card>
          ))
        )}

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
            {tr('Upcoming Follow-ups', 'आगामी फॉलो-अप', 'आगामी फॉलो-अप')}
          </Text>
          <Pressable onPress={() => navigation.navigate('Appointments')}>
            <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12.5 }}>{tr('Schedule →', 'शेड्यूल →', 'वेळापत्रक →')}</Text>
          </Pressable>
        </View>
        {overdueCount > 0 && (
          <Card style={{ backgroundColor: tokens.dangerLight, borderColor: tokens.danger }} onPress={() => navigation.navigate('Appointments')}>
            <Text style={{ color: tokens.danger, fontWeight: '700', fontSize: 13 }}>
              ⚠ {overdueCount} {tr('overdue follow-up(s) need attention', 'अतिदेय फॉलो-अप पर ध्यान दें', 'थकित फॉलो-अपकडे लक्ष द्या')}
            </Text>
          </Card>
        )}
        {(data?.upcomingFollowUps || []).slice(0, 4).map((f) => (
          <Card key={f.id} onPress={() => navigation.navigate('Appointments')} style={{ gap: 4 }}>
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 14 }}>{f.patient?.fullName || 'Patient'}</Text>
              <Badge label={f.status || 'scheduled'} tone={f.status === 'completed' ? 'success' : 'primary'} />
            </View>
            <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
              {new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''} • {f.purpose || 'Follow-up'}
            </Text>
          </Card>
        ))}

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
            {tr('Recent Consultations', 'हाल के परामर्श', 'अलीकडील भेटी')}
          </Text>
          <Pressable onPress={() => navigation.navigate('Visits')}>
            <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12.5 }}>{tr('View all →', 'सभी देखें →', 'सर्व पहा →')}</Text>
          </Pressable>
        </View>
        {(data?.recentConsultations || []).slice(0, 4).map((c) => (
          <Card key={c.id} onPress={() => navigation.navigate('ConsultationDetail', { consultationId: c.id })} style={{ gap: 4 }}>
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 14.5 }}>{c.patient?.fullName || 'Patient'}</Text>
              <Badge label={c.status || 'in_progress'} tone={c.status === 'completed' ? 'success' : 'primary'} />
            </View>
            <Text style={{ color: tokens.textMuted, fontSize: 12 }} numberOfLines={2}>
              {c.chiefComplaint || tr('Clinical visit', 'क्लिनिकल विजिट', 'क्लिनिकल भेट')} • {new Date(c.visitDate || c.createdAt).toLocaleDateString()}
            </Text>
          </Card>
        ))}

        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: tokens.textMain }]}>
            {tr('Recent AI Conversations', 'हाल के एआई संवाद', 'अलीकडील एआय संभाषणे')}
          </Text>
          <Pressable onPress={() => navigation.navigate('AI')}>
            <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12.5 }}>{tr('Open Assistant →', 'खोलें →', 'उघडा →')}</Text>
          </Pressable>
        </View>
        {(data?.recentAiConversations || []).slice(0, 4).map((conv) => (
          <Card key={conv.id} onPress={() => navigation.navigate('AI', { conversationId: conv.id })} style={{ gap: 2 }}>
            <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>
              {conv.title || 'Clinical AI Thread'}
            </Text>
            <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
              {conv.mode === 'patient_consultation' ? 'Consultation Copilot' : 'General Medical Research'} • {new Date(conv.updatedAt || conv.createdAt).toLocaleDateString()}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 10, paddingBottom: 32 },
  statusRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', marginTop: 8 },
  cardHeading: { fontSize: 15, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pillChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
});
