import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/ThemeContext';
import { api } from '../services/api';
import { Badge, Card, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../components/UiPrimitives';

export const PatientDetailScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { patientId } = route.params as { patientId: string; patientName?: string };
  const { tokens } = useTheme();

  const [patient, setPatient] = useState<any>(null);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [hr, setHr] = useState('');
  const [temp, setTemp] = useState('');
  const [spo2, setSpo2] = useState('');

  const [allergyOpen, setAllergyOpen] = useState(false);
  const [allergen, setAllergen] = useState('');
  const [reaction, setReaction] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.getPatientProfile(patientId);
      if (res.success && res.patient) {
        setPatient(res.patient);
        setConsultations(res.patient.consultations || []);
      }
    } finally {
      setRefreshing(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveVitals = async () => {
    setSaving(true);
    try {
      const res = await api.recordVitals(patientId, {
        bloodPressureSys: bpSys ? Number(bpSys) : undefined,
        bloodPressureDia: bpDia ? Number(bpDia) : undefined,
        heartRate: hr ? Number(hr) : undefined,
        temperatureC: temp ? Number(temp) : undefined,
        spo2: spo2 ? Number(spo2) : undefined,
      });
      if (res.success) {
        setVitalsOpen(false);
        setBpSys('');
        setBpDia('');
        setHr('');
        setTemp('');
        setSpo2('');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Unable to save vitals.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddAllergy = async () => {
    if (!allergen.trim()) return;
    setSaving(true);
    try {
      const res = await api.addAllergy(patientId, {
        allergen: allergen.trim(),
        reaction: reaction.trim() || undefined,
        severity: 'moderate',
      });
      if (res.success) {
        setAllergyOpen(false);
        setAllergen('');
        setReaction('');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Unable to add allergy.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStartVisit = async () => {
    const res = await api.startConsultation(patientId, { chiefComplaint: 'Follow-up Clinical Visit', status: 'in_progress' });
    if (res.success && res.consultation?.id) {
      navigation.navigate('ConsultationDetail', { consultationId: res.consultation.id });
    } else {
      Alert.alert('Error', res.message || 'Unable to start consultation.');
    }
  };

  const handleScanReport = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera access is required.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      const up = await api.uploadPatientDocument(patientId, result.assets[0].uri, result.assets[0].mimeType || 'image/jpeg', 'Chart scan');
      if (up.success) {
        Alert.alert('Uploaded', 'Document attached to patient chart.');
        void load();
      } else {
        Alert.alert('Error', up.message || 'Upload failed.');
      }
    }
  };

  const latestVitals = patient?.vitals?.[0];
  const allergies = patient?.allergies || [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <ScreenHeader
          title={patient?.fullName || route.params?.patientName || 'Patient Chart'}
          subtitle={`${patient?.patientCode || ''} • ${patient?.age ? `${patient.age} yrs` : 'Age N/A'} • ${patient?.gender || 'Unspecified'}`}
          right={<Badge label={patient?.isArchived ? 'Archived' : 'Active'} tone={patient?.isArchived ? 'neutral' : 'success'} />}
        />

        <View style={styles.actionsGrid}>
          <PrimaryButton label="+ Start Consultation" style={{ width: '48.3%' }} onPress={() => void handleStartVisit()} />
          <PrimaryButton label="Record Vitals" variant="accent" style={{ width: '48.3%' }} onPress={() => setVitalsOpen(true)} />
          <PrimaryButton label="Add Allergy" variant="outline" style={{ width: '48.3%' }} onPress={() => setAllergyOpen(true)} />
          <PrimaryButton label="Scan Document" variant="outline" style={{ width: '48.3%' }} onPress={() => void handleScanReport()} />
        </View>

        <Card style={{ gap: 6 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Latest Clinical Vitals</Text>
          {latestVitals ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>
              BP: {latestVitals.bloodPressureSys ?? '-'}/{latestVitals.bloodPressureDia ?? '-'} mmHg • HR: {latestVitals.heartRate ?? '-'} bpm • Temp: {latestVitals.temperatureC ?? '-'} °C • SpO₂: {latestVitals.spo2 ?? '-'}%
            </Text>
          ) : (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No vitals recorded yet.</Text>
          )}
        </Card>

        <Card style={{ gap: 6 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Allergies ({allergies.length})</Text>
          {allergies.length === 0 ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No known allergies recorded.</Text>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {allergies.map((a: any, i: number) => (
                <Badge key={a.id || i} label={`${a.allergen}${a.reaction ? ` (${a.reaction})` : ''}`} tone="danger" />
              ))}
            </View>
          )}
        </Card>

        <Text style={[styles.secTitle, { color: tokens.textMain, marginTop: 4 }]}>Consultations ({consultations.length})</Text>
        {consultations.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No consultations yet.</Text></Card>
        ) : (
          consultations.map((c) => (
            <Card key={c.id} onPress={() => navigation.navigate('ConsultationDetail', { consultationId: c.id })} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: tokens.textMain, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                  {c.chiefComplaint || 'Clinical Visit'}
                </Text>
                <Badge label={c.status || 'in_progress'} tone={c.status === 'completed' ? 'success' : 'primary'} />
              </View>
              <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
                {new Date(c.visitDate || c.createdAt).toLocaleDateString()} • Tap to open ›
              </Text>
            </Card>
          ))
        )}
      </ScrollView>

      <SheetModal visible={vitalsOpen} title="Record Vitals" onClose={() => setVitalsOpen(false)}>
        <FormField label="Systolic BP (mmHg)" value={bpSys} onChangeText={setBpSys} keyboardType="numeric" placeholder="120" />
        <FormField label="Diastolic BP (mmHg)" value={bpDia} onChangeText={setBpDia} keyboardType="numeric" placeholder="80" />
        <FormField label="Heart Rate (bpm)" value={hr} onChangeText={setHr} keyboardType="numeric" placeholder="76" />
        <FormField label="Temperature (°C)" value={temp} onChangeText={setTemp} keyboardType="decimal-pad" placeholder="37.0" />
        <FormField label="SpO₂ (%)" value={spo2} onChangeText={setSpo2} keyboardType="numeric" placeholder="98" />
        <PrimaryButton label="Save Vitals" loading={saving} onPress={() => void handleSaveVitals()} />
      </SheetModal>

      <SheetModal visible={allergyOpen} title="Add Patient Allergy" onClose={() => setAllergyOpen(false)}>
        <FormField label="Allergen *" value={allergen} onChangeText={setAllergen} placeholder="e.g. Penicillin / Dust" />
        <FormField label="Reaction" value={reaction} onChangeText={setReaction} placeholder="e.g. Skin rash" />
        <PrimaryButton label="Save Allergy" loading={saving} onPress={() => void handleAddAllergy()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  secTitle: { fontSize: 15, fontWeight: '800' },
});
