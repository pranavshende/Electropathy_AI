import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../../components/UiPrimitives';

export const AdminDoctorsScreen: React.FC = () => {
  const route = useRoute<any>();
  const { tokens } = useTheme();

  const [doctors, setDoctors] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [regNo, setRegNo] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [saving, setSaving] = useState(false);

  const [activityDoc, setActivityDoc] = useState<{ name: string; logs: any[] } | null>(null);

  const load = useCallback(async (st = statusFilter) => {
    setRefreshing(true);
    try {
      const res = await api.adminGetDoctors(st === 'all' ? '' : st);
      if (res.success) setDoctors(res.doctors || []);
    } finally {
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [statusFilter]);

  useEffect(() => {
    if (route.params?.filter) setStatusFilter(route.params.filter);
    if (route.params?.openAdd) setAddOpen(true);
  }, [route.params]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter((d) =>
      [d.user?.fullName, d.user?.email, d.user?.mobileNumber, d.clinicName, d.registrationNo]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [doctors, search]);

  const handleCreateDoctor = async () => {
    if (!fullName.trim() || !email.trim() || !mobile.trim()) {
      Alert.alert('Required', 'Full name, email, and mobile number are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminCreateDoctor({
        fullName: fullName.trim(),
        email: email.trim(),
        mobileNumber: mobile.trim(),
        password: password.trim() || undefined,
        registrationNo: regNo.trim() || undefined,
        clinicName: clinicName.trim() || undefined,
        autoVerify: true,
      });
      if (res.success) {
        setAddOpen(false);
        setFullName('');
        setEmail('');
        setMobile('');
        setPassword('');
        setRegNo('');
        setClinicName('');
        void load();
        Alert.alert('Onboarded', 'Doctor account provisioned.');
      } else {
        Alert.alert('Error', res.message || 'Unable to create doctor.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyToggle = async (doc: any) => {
    const next = doc.verificationStatus === 'verified' ? 'suspended' : 'verified';
    const res = await api.adminVerifyDoctor(doc.id, next);
    if (res.success) void load();
    else Alert.alert('Error', res.message || 'Failed to update verification status.');
  };

  const handleReviewerToggle = async (doc: any) => {
    const res = await api.adminSetDoctorReviewer(doc.id, !doc.canVerifyReferences);
    if (res.success) void load();
    else Alert.alert('Error', res.message || 'Failed to update reviewer permission.');
  };

  const handleOpenActivity = async (doc: any) => {
    const res = await api.adminGetDoctorActivity(doc.id);
    if (res.success) {
      setActivityDoc({ name: doc.user?.fullName || 'Doctor', logs: res.logs || res.activity || [] });
    } else {
      Alert.alert('Unavailable', res.message || 'Unable to fetch activity.');
    }
  };

  const handleSendRecovery = async (doc: any) => {
    const res = await api.adminResetDoctorPassword(doc.id);
    if (res.success) {
      Alert.alert('Recovery Link Issued', res.resetUrl ? `Reset link generated:\n${res.resetUrl}` : res.message || 'Single-use recovery link issued.');
    } else {
      Alert.alert('Error', res.message || 'Could not issue recovery link.');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title="Doctors"
          subtitle="Provision, verify registrations & reviewer authority"
          right={<PrimaryButton label="+ Add Doctor" compact onPress={() => setAddOpen(true)} />}
        />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, email, clinic, or reg..."
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
        <ChipRow
          items={[
            { id: 'all', label: 'All Statuses' },
            { id: 'verified', label: 'Verified' },
            { id: 'pending', label: 'Pending' },
            { id: 'suspended', label: 'Suspended' },
          ]}
          selectedId={statusFilter}
          onSelect={setStatusFilter}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {filtered.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No doctors match the current filter.</Text></Card>
        ) : (
          filtered.map((doc) => (
            <Card key={doc.id} style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 15 }}>
                    {doc.user?.fullName || 'Doctor'}
                  </Text>
                  <Text style={{ color: tokens.textMuted, fontSize: 12, marginTop: 2 }}>
                    {doc.user?.email || doc.user?.mobileNumber} • Reg: {doc.registrationNo || 'Not provided'}
                  </Text>
                  <Text style={{ color: tokens.textLight, fontSize: 11.5 }}>
                    {doc.qualification || 'Qualifications on file'} • {doc.clinicName || 'Clinic'}
                  </Text>
                </View>
                <Badge
                  label={doc.verificationStatus || 'pending'}
                  tone={doc.verificationStatus === 'verified' ? 'success' : doc.verificationStatus === 'suspended' ? 'danger' : 'warning'}
                />
              </View>

              <View style={styles.actionsWrap}>
                <PrimaryButton
                  label={doc.verificationStatus === 'verified' ? 'Suspend' : 'Approve'}
                  variant={doc.verificationStatus === 'verified' ? 'danger' : 'accent'}
                  compact
                  onPress={() => void handleVerifyToggle(doc)}
                />
                <PrimaryButton
                  label={doc.canVerifyReferences ? 'Revoke Reviewer' : 'Grant Reviewer'}
                  variant="outline"
                  compact
                  onPress={() => void handleReviewerToggle(doc)}
                />
                <PrimaryButton label="Activity" variant="outline" compact onPress={() => void handleOpenActivity(doc)} />
                <PrimaryButton label="Recovery Link" variant="outline" compact onPress={() => void handleSendRecovery(doc)} />
              </View>
            </Card>
          ))
        )}
      </ScrollView>

      <SheetModal visible={addOpen} title="Onboard New Doctor" onClose={() => setAddOpen(false)}>
        <FormField label="Full Name *" value={fullName} onChangeText={setFullName} placeholder="Dr. Full Name" />
        <FormField label="Email *" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="doctor@clinic.com" />
        <FormField label="Mobile Number *" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" placeholder="+91..." />
        <FormField label="Temporary Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Min 8 chars (optional)" />
        <FormField label="Registration No" value={regNo} onChangeText={setRegNo} placeholder="REG-..." />
        <FormField label="Clinic Name" value={clinicName} onChangeText={setClinicName} placeholder="Arogya Electropathy Clinic" />
        <PrimaryButton label="Create Doctor Account" loading={saving} onPress={() => void handleCreateDoctor()} />
      </SheetModal>

      <SheetModal visible={Boolean(activityDoc)} title={`Activity: ${activityDoc?.name || ''}`} onClose={() => setActivityDoc(null)}>
        {(activityDoc?.logs || []).length === 0 ? (
          <Text style={{ color: tokens.textMuted }}>No recent audit activity for this account.</Text>
        ) : (
          (activityDoc?.logs || []).map((l: any, idx: number) => (
            <Card key={l.id || idx} style={{ padding: 10, gap: 2 }}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 13 }}>{l.maskedSummary || l.action}</Text>
              <Text style={{ color: tokens.textMuted, fontSize: 11 }}>{new Date(l.createdAt).toLocaleString()}</Text>
            </Card>
          ))
        )}
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 },
  container: { padding: 14, gap: 10, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
