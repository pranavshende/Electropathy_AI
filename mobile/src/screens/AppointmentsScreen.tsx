import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorPatientSummary } from '../types';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../components/UiPrimitives';

export const AppointmentsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tokens } = useTheme();
  const { tr } = useTranslation();

  const [items, setItems] = useState<any[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [filter, setFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const [schedOpen, setSchedOpen] = useState(false);
  const [patientId, setPatientId] = useState('');
  const [apptType, setApptType] = useState<'follow_up' | 'appointment'>('follow_up');
  const [dateStr, setDateStr] = useState(() => new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState('10:30');
  const [purpose, setPurpose] = useState('');
  const [saving, setSaving] = useState(false);

  const [reschedItem, setReschedItem] = useState<any | null>(null);
  const [reschedDate, setReschedDate] = useState('');
  const [reschedTime, setReschedTime] = useState('');

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [aRes, pRes] = await Promise.all([api.getAppointments('all'), api.getPatients({ limit: 40 })]);
      if (aRes.success) setItems(aRes.followUps || []);
      if (pRes.success) setPatients(pRes.patients || []);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (route.params?.openSchedule) setSchedOpen(true);
  }, [route.params]);

  const filtered = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return items.filter((f) => {
      const d = f.scheduledDate ? new Date(f.scheduledDate).toISOString().slice(0, 10) : '';
      const isCompleted = f.status === 'completed';
      const isCancelled = f.status === 'cancelled';
      const isOverdue = !isCompleted && !isCancelled && d && d < today;
      if (filter === 'today') return d === today && !isCancelled;
      if (filter === 'upcoming') return d >= today && !isCompleted && !isCancelled;
      if (filter === 'pending') return !isCompleted && !isCancelled;
      if (filter === 'overdue') return isOverdue;
      if (filter === 'completed') return isCompleted;
      return true;
    });
  }, [items, filter]);

  const handleSchedule = async () => {
    if (!patientId || !dateStr.trim() || !purpose.trim()) {
      Alert.alert('Required', 'Please select a patient, date (YYYY-MM-DD), and purpose.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.scheduleAppointment({
        patientId,
        scheduledDate: dateStr.trim(),
        scheduledTime: timeStr.trim() || undefined,
        appointmentType: apptType,
        purpose: purpose.trim(),
      });
      if (res.success) {
        setSchedOpen(false);
        setPurpose('');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Unable to schedule appointment.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (id: string, status: string) => {
    const res = await api.updateAppointment(id, { status });
    if (res.success) void load();
    else Alert.alert('Error', res.message || 'Failed to update status.');
  };

  const handleReschedule = async () => {
    if (!reschedItem || !reschedDate.trim()) return;
    setSaving(true);
    try {
      const res = await api.updateAppointment(reschedItem.id, {
        scheduledDate: reschedDate.trim(),
        scheduledTime: reschedTime.trim() || undefined,
        status: 'scheduled',
      });
      if (res.success) {
        setReschedItem(null);
        void load();
      } else {
        Alert.alert('Error', res.message || 'Failed to reschedule.');
      }
    } finally {
      setSaving(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title={tr('Appointments & Follow-ups', 'अपॉइंटमेंट और फॉलो-अप', 'भेटी आणि फॉलो-अप')}
          subtitle={tr('Manage clinic visits, overdue follow-ups & schedules', 'क्लिनिक विजिट और फॉलो-अप प्रबंधित करें', 'क्लिनिक भेटी व फॉलो-अप व्यवस्थापित करा')}
          right={<PrimaryButton label={tr('+ Schedule', '+ शेड्यूल', '+ वेळापत्रक')} compact onPress={() => setSchedOpen(true)} />}
        />
        <ChipRow
          items={[
            { id: 'all', label: `${tr('All', 'सभी', 'सर्व')} (${items.length})` },
            { id: 'today', label: tr('Today', 'आज', 'आज') },
            { id: 'upcoming', label: tr('Upcoming', 'आगामी', 'आगामी') },
            { id: 'pending', label: tr('Pending', 'लंबित', 'प्रलंबित') },
            { id: 'overdue', label: tr('Overdue', 'अतिदेय', 'थकित') },
            { id: 'completed', label: tr('Completed', 'पूर्ण', 'पूर्ण') },
          ]}
          selectedId={filter}
          onSelect={setFilter}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {filtered.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>{tr('No appointments in this filter.', 'इस फ़िल्टर में कोई अपॉइंटमेंट नहीं।', 'या फिल्टरमध्ये कोणत्याही भेटी नाहीत.')}</Text></Card>
        ) : (
          filtered.map((f) => {
            const dStr = f.scheduledDate ? new Date(f.scheduledDate).toISOString().slice(0, 10) : '';
            const isOverdue = f.status !== 'completed' && f.status !== 'cancelled' && dStr && dStr < today;
            return (
              <Card
                key={f.id}
                style={{
                  gap: 8,
                  borderColor: isOverdue ? tokens.danger : tokens.borderLight,
                }}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 15 }}>
                      {f.patient?.fullName || 'Patient'}{' '}
                      <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '600' }}>
                        ({f.patient?.patientCode || ''})
                      </Text>
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 5 }}>
                    <Badge label={f.appointmentType === 'appointment' ? 'Visit' : 'Follow-up'} tone="primary" />
                    {isOverdue && <Badge label="Overdue" tone="danger" />}
                  </View>
                </View>

                <Text style={{ color: tokens.textMain, fontSize: 13 }}>{f.purpose || 'Clinical follow-up'}</Text>
                <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
                  📅 {dStr} {f.scheduledTime || ''} • Status: {f.status || 'scheduled'}
                </Text>

                <View style={styles.actionsWrap}>
                  {f.consultationId ? (
                    <PrimaryButton
                      label="Open Visit"
                      variant="outline"
                      compact
                      onPress={() => navigation.navigate('ConsultationDetail', { consultationId: f.consultationId })}
                    />
                  ) : null}
                  {f.status !== 'completed' && f.status !== 'cancelled' ? (
                    <>
                      <PrimaryButton
                        label="✓ Complete"
                        variant="accent"
                        compact
                        onPress={() => void handleStatusUpdate(f.id, 'completed')}
                      />
                      <PrimaryButton
                        label="Reschedule"
                        variant="outline"
                        compact
                        onPress={() => {
                          setReschedItem(f);
                          setReschedDate(dStr);
                          setReschedTime(f.scheduledTime || '10:30');
                        }}
                      />
                      <PrimaryButton
                        label="Cancel"
                        variant="danger"
                        compact
                        onPress={() => void handleStatusUpdate(f.id, 'cancelled')}
                      />
                    </>
                  ) : null}
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <SheetModal visible={schedOpen} title={tr('Schedule Appointment', 'अपॉइंटमेंट शेड्यूल करें', 'भेट निश्चित करा')} onClose={() => setSchedOpen(false)}>
        <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '700' }}>Select Patient *</Text>
        <View style={{ gap: 6 }}>
          {patients.slice(0, 10).map((p) => (
            <Card
              key={p.id}
              onPress={() => setPatientId(p.id)}
              style={{
                padding: 10,
                borderColor: patientId === p.id ? tokens.primary : tokens.borderLight,
                backgroundColor: patientId === p.id ? tokens.primaryLight : tokens.bgElevated,
              }}
            >
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 13 }}>{p.fullName} ({p.patientCode})</Text>
            </Card>
          ))}
        </View>
        <ChipRow
          items={[
            { id: 'follow_up', label: 'Follow-up' },
            { id: 'appointment', label: 'Clinic Appointment' },
          ]}
          selectedId={apptType}
          onSelect={(id) => setApptType(id as any)}
        />
        <FormField label="Date (YYYY-MM-DD) *" value={dateStr} onChangeText={setDateStr} placeholder="2026-12-31" />
        <FormField label="Time (HH:MM)" value={timeStr} onChangeText={setTimeStr} placeholder="10:30" />
        <FormField label="Purpose *" value={purpose} onChangeText={setPurpose} placeholder="Review lab work & dosage response" />
        <PrimaryButton label={tr('Save Appointment', 'अपॉइंटमेंट सहेजें', 'भेट जतन करा')} loading={saving} onPress={() => void handleSchedule()} />
      </SheetModal>

      <SheetModal visible={Boolean(reschedItem)} title="Reschedule Appointment" onClose={() => setReschedItem(null)}>
        <FormField label="New Date (YYYY-MM-DD)" value={reschedDate} onChangeText={setReschedDate} placeholder="2027-01-05" />
        <FormField label="Time (HH:MM)" value={reschedTime} onChangeText={setReschedTime} placeholder="11:00" />
        <PrimaryButton label="Update Schedule" loading={saving} onPress={() => void handleReschedule()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
});
