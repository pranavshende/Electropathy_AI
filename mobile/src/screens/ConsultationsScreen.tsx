import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorPatientSummary } from '../types';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../components/UiPrimitives';

export const ConsultationsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tokens } = useTheme();
  const { tr } = useTranslation();

  const [items, setItems] = useState<any[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const [startOpen, setStartOpen] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [starting, setStarting] = useState(false);

  const load = useCallback(async (q = search, st = statusFilter) => {
    setRefreshing(true);
    try {
      const [cRes, pRes] = await Promise.all([
        api.getConsultations({ search: q, status: st, limit: 35 }),
        api.getPatients({ limit: 40 }),
      ]);
      if (cRes.success) setItems(cRes.consultations || []);
      if (pRes.success) setPatients(pRes.patients || []);
    } catch {
      // ignore transient error
    } finally {
      setRefreshing(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void load();
  }, [statusFilter]);

  useEffect(() => {
    if (route.params?.openStart) setStartOpen(true);
  }, [route.params]);

  const handleStartConsultation = async () => {
    if (!selectedPatientId) {
      Alert.alert('Select Patient', 'Please choose a patient first.');
      return;
    }
    setStarting(true);
    try {
      const res = await api.startConsultation(selectedPatientId, {
        chiefComplaint: chiefComplaint.trim() || 'Clinical Consultation',
        status: 'in_progress',
      });
      if (res.success && res.consultation?.id) {
        setStartOpen(false);
        setChiefComplaint('');
        void load();
        navigation.navigate('ConsultationDetail', { consultationId: res.consultation.id });
      } else {
        Alert.alert('Error', res.message || 'Could not start consultation.');
      }
    } finally {
      setStarting(false);
    }
  };

  const handleShareReport = async (consultationId: string) => {
    const res = await api.getConsultationReport(consultationId);
    if (!res.success || !res.report) {
      Alert.alert('Unavailable', res.message || 'Report not available.');
      return;
    }
    const r = res.report;
    const summary = [
      `ElectropathyAI Consultation Summary`,
      `Patient: ${r.patient?.fullName} (${r.patient?.patientCode})`,
      `Chief Complaint: ${r.consultation?.chiefComplaint || 'N/A'}`,
      `Provisional Diagnosis: ${r.consultation?.provisionalDiagnosis || 'N/A'}`,
      `Confirmed Diagnoses: ${(r.confirmedDiagnoses || []).map((d: any) => d.diagnosisName).join(', ') || 'None'}`,
    ].join('\n');
    await Share.share({ message: summary });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title={tr('Consultations', 'परामर्श', 'सल्लामसलत')}
          subtitle={tr('Tap any visit to manage diagnosis, notes & AI', 'निदान व नोट्स खोलने के लिए टैप करें', 'निदान व नोंदी पाहण्यासाठी टॅप करा')}
          right={<PrimaryButton label={tr('+ Start Visit', '+ नया परामर्श', '+ नवीन भेट')} compact onPress={() => setStartOpen(true)} />}
        />
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            void load(t, statusFilter);
          }}
          placeholder={tr('Search patient, symptom, or diagnosis...', 'रोगी, लक्षण या निदान खोजें...', 'रुग्ण, लक्षणे किंवा निदान शोधा...')}
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
        <ChipRow
          items={[
            { id: 'all', label: tr('All', 'सभी', 'सर्व') },
            { id: 'in_progress', label: tr('In Progress', 'जारी', 'सुरू') },
            { id: 'active', label: tr('Active', 'सक्रिय', 'सक्रिय') },
            { id: 'completed', label: tr('Completed', 'पूर्ण', 'पूर्ण') },
          ]}
          selectedId={statusFilter}
          onSelect={setStatusFilter}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {items.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>{tr('No consultations found.', 'कोई परामर्श नहीं मिला।', 'कोणतीही सल्लामसलत आढळली नाही.')}</Text></Card>
        ) : (
          items.map((c) => {
            const confirmed = (c.confirmedDiagnoses || []).map((d: any) => d.diagnosisName).filter(Boolean);
            return (
              <Card
                key={c.id}
                onPress={() => navigation.navigate('ConsultationDetail', { consultationId: c.id })}
                style={{ gap: 6 }}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 15 }}>
                      {c.patient?.fullName || 'Patient'}{' '}
                      <Text style={{ color: tokens.textMuted, fontWeight: '600', fontSize: 12 }}>
                        ({c.patient?.patientCode || ''})
                      </Text>
                    </Text>
                  </View>
                  <Badge label={c.status || 'in_progress'} tone={c.status === 'completed' ? 'success' : 'primary'} />
                </View>

                <Text style={{ color: tokens.textMuted, fontSize: 13 }} numberOfLines={2}>
                  {c.chiefComplaint || tr('Clinical visit', 'क्लिनिकल विजिट', 'क्लिनिकल भेट')}
                </Text>

                {confirmed.length > 0 && (
                  <Text style={{ color: tokens.success, fontSize: 12, fontWeight: '700' }} numberOfLines={2}>
                    Confirmed: {confirmed.join(', ')}
                  </Text>
                )}

                <View style={[styles.rowBetween, { marginTop: 4 }]}>
                  <Text style={{ color: tokens.textLight, fontSize: 11.5 }}>
                    {new Date(c.visitDate || c.createdAt).toLocaleDateString()}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <PrimaryButton label="Share Summary" variant="outline" compact onPress={() => void handleShareReport(c.id)} />
                    <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }}>Open ›</Text>
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <SheetModal visible={startOpen} title={tr('Start New Consultation', 'नया परामर्श शुरू करें', 'नवीन सल्लामसलत सुरू करा')} onClose={() => setStartOpen(false)}>
        <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '700' }}>Select Patient *</Text>
        <View style={{ gap: 6 }}>
          {patients.slice(0, 12).map((p) => (
            <Card
              key={p.id}
              onPress={() => setSelectedPatientId(p.id)}
              style={{
                padding: 10,
                borderColor: selectedPatientId === p.id ? tokens.primary : tokens.borderLight,
                backgroundColor: selectedPatientId === p.id ? tokens.primaryLight : tokens.bgElevated,
              }}
            >
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 13.5 }}>{p.fullName} ({p.patientCode})</Text>
            </Card>
          ))}
        </View>
        <FormField
          label="Chief Complaint"
          value={chiefComplaint}
          onChangeText={setChiefComplaint}
          placeholder="e.g. Epigastric burning & fatigue for 3 days"
          multiline
        />
        <PrimaryButton label={tr('Start Consultation', 'परामर्श शुरू करें', 'भेट सुरू करा')} loading={starting} onPress={() => void handleStartConsultation()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
