import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { api } from '../services/api';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../components/UiPrimitives';

export const ConsultationDetailScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { consultationId } = route.params as { consultationId: string };
  const { tokens } = useTheme();

  const [consultation, setConsultation] = useState<any>(null);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [provisionalDiagnosis, setProvisionalDiagnosis] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [status, setStatus] = useState('in_progress');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [dxOpen, setDxOpen] = useState(false);
  const [dxName, setDxName] = useState('');
  const [dxJust, setDxJust] = useState('');

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await api.getConsultation(consultationId);
      if (res.success && res.consultation) {
        const c = res.consultation;
        setConsultation(c);
        setChiefComplaint(c.chiefComplaint || '');
        setProvisionalDiagnosis(c.provisionalDiagnosis || '');
        setClinicalNotes(c.clinicalNotes || '');
        setStatus(c.status || 'in_progress');
      }
    } finally {
      setRefreshing(false);
    }
  }, [consultationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.updateConsultation(consultationId, {
        chiefComplaint: chiefComplaint.trim(),
        provisionalDiagnosis: provisionalDiagnosis.trim(),
        clinicalNotes: clinicalNotes.trim(),
        status,
      });
      if (res.success) {
        Alert.alert('Saved', 'Consultation record updated.');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Unable to update consultation.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDx = async () => {
    if (!dxName.trim()) return;
    setSaving(true);
    try {
      const res = await api.confirmDiagnosis(consultationId, {
        diagnosisName: dxName.trim(),
        clinicalJustification: dxJust.trim() || undefined,
      });
      if (res.success) {
        setDxOpen(false);
        setDxName('');
        setDxJust('');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Could not confirm diagnosis.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    const res = await api.getConsultationReport(consultationId);
    if (!res.success || !res.report) {
      Alert.alert('Error', res.message || 'Report unavailable.');
      return;
    }
    const r = res.report;
    await Share.share({
      message: `ElectropathyAI Visit Summary\nPatient: ${r.patient?.fullName} (${r.patient?.patientCode})\nComplaint: ${r.consultation?.chiefComplaint || 'N/A'}\nProvisional Dx: ${r.consultation?.provisionalDiagnosis || 'N/A'}\nConfirmed: ${(r.confirmedDiagnoses || []).map((d: any) => d.diagnosisName).join(', ') || 'None'}`,
    });
  };

  const confirmedDx = consultation?.confirmedDiagnoses || [];
  const plans = consultation?.treatmentPlans || [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <ScreenHeader
          title={consultation?.patient?.fullName || 'Consultation'}
          subtitle={`${consultation?.patient?.patientCode || ''} • ${consultation?.visitDate ? new Date(consultation.visitDate).toLocaleDateString() : ''}`}
          right={<Badge label={status} tone={status === 'completed' ? 'success' : 'primary'} />}
        />

        <View style={styles.actionsRow}>
          <PrimaryButton
            label="Ask AI Copilot"
            variant="accent"
            style={{ flex: 1 }}
            onPress={() =>
              navigation.navigate('DoctorTabs', {
                screen: 'AI',
                params: {
                  mode: 'patient',
                  consultationId,
                  patientName: consultation?.patient?.fullName || 'Patient',
                },
              })
            }
          />
          <PrimaryButton label="Share Report" variant="outline" style={{ flex: 1 }} onPress={() => void handleShare()} />
        </View>

        <Card style={{ gap: 10 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Clinical Intake & Notes</Text>
          <ChipRow
            items={[
              { id: 'in_progress', label: 'In Progress' },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
            ]}
            selectedId={status}
            onSelect={setStatus}
          />
          <FormField label="Chief Complaint" value={chiefComplaint} onChangeText={setChiefComplaint} multiline />
          <FormField label="Provisional Diagnosis" value={provisionalDiagnosis} onChangeText={setProvisionalDiagnosis} />
          <FormField label="Clinical Notes" value={clinicalNotes} onChangeText={setClinicalNotes} multiline />
          <PrimaryButton label="Save Consultation Notes" loading={saving} onPress={() => void handleSave()} />
        </Card>

        <Card style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.secTitle, { color: tokens.textMain }]}>Confirmed Diagnoses ({confirmedDx.length})</Text>
            <PrimaryButton label="+ Confirm Dx" variant="outline" compact onPress={() => setDxOpen(true)} />
          </View>
          {confirmedDx.length === 0 ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No confirmed diagnoses yet.</Text>
          ) : (
            confirmedDx.map((d: any) => (
              <View key={d.id} style={[styles.subRow, { borderColor: tokens.borderLight }]}>
                <Text style={{ color: tokens.success, fontWeight: '700' }}>✓ {d.diagnosisName}</Text>
                {d.clinicalJustification ? (
                  <Text style={{ color: tokens.textMuted, fontSize: 12 }}>{d.clinicalJustification}</Text>
                ) : null}
              </View>
            ))
          )}
        </Card>

        <Card style={{ gap: 8 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>Treatment Plans ({plans.length})</Text>
          {plans.length === 0 ? (
            <Text style={{ color: tokens.textMuted, fontSize: 13 }}>No treatment plan saved for this visit.</Text>
          ) : (
            plans.map((tp: any) => (
              <View key={tp.id} style={{ gap: 4 }}>
                <Badge label={tp.approvalStatus || 'draft'} tone={tp.approvalStatus === 'approved' ? 'success' : 'warning'} />
                {(tp.items || []).map((it: any, idx: number) => (
                  <Text key={it.id || idx} style={{ color: tokens.textMain, fontSize: 13 }}>
                    • {it.itemName} {it.remedyCode || ''} {it.dilution || ''} {it.dosage || ''}
                  </Text>
                ))}
              </View>
            ))
          )}
        </Card>
      </ScrollView>

      <SheetModal visible={dxOpen} title="Confirm Clinical Diagnosis" onClose={() => setDxOpen(false)}>
        <FormField label="Diagnosis Name *" value={dxName} onChangeText={setDxName} placeholder="e.g. Peptic Dyspepsia / GERD" />
        <FormField label="Clinical Justification" value={dxJust} onChangeText={setDxJust} multiline placeholder="Supporting symptoms & exam findings..." />
        <PrimaryButton label="Confirm Diagnosis" loading={saving} onPress={() => void handleConfirmDx()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  secTitle: { fontSize: 15, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  subRow: { paddingVertical: 6, borderTopWidth: 1, gap: 2 },
});
