import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorPatientSummary } from '../types';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader, SheetModal } from '../components/UiPrimitives';

export const PatientsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tokens } = useTheme();
  const { tr } = useTranslation();

  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('all');
  const [archived, setArchived] = useState<'active' | 'archived'>('active');
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [newGender, setNewGender] = useState('Female');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (q = search, g = gender, arch = archived) => {
    setRefreshing(true);
    try {
      const res = await api.getPatients({ search: q, gender: g, archived: arch, limit: 40 });
      if (res.success) setPatients(res.patients || []);
    } catch {
      // ignore transient error
    } finally {
      setRefreshing(false);
    }
  }, [search, gender, archived]);

  useEffect(() => {
    void load();
  }, [gender, archived]);

  useEffect(() => {
    if (route.params?.openAdd) setAddOpen(true);
  }, [route.params]);

  const handleRegister = async () => {
    if (!fullName.trim()) {
      Alert.alert('Required', 'Patient full name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.registerPatient({
        fullName: fullName.trim(),
        age: age ? Number(age) : undefined,
        gender: newGender,
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
      });
      if (res.success) {
        setAddOpen(false);
        setFullName('');
        setAge('');
        setPhone('');
        setCity('');
        void load();
      } else {
        Alert.alert('Error', res.message || 'Unable to register patient.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleQuickScan = async (patientId: string, patientName: string) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera access is required to scan clinical reports.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      const up = await api.uploadPatientDocument(patientId, result.assets[0].uri, result.assets[0].mimeType || 'image/jpeg', 'Mobile camera scan');
      if (up.success) Alert.alert('Uploaded', `Report attached to ${patientName}.`);
      else Alert.alert('Upload Failed', up.message || 'Could not upload report.');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.topPanel, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <ScreenHeader
          title={`${tr('Patients', 'रोगी', 'रुग्ण')} (${patients.length})`}
          subtitle={tr('Tap a patient to open clinical chart', 'चार्ट खोलने के लिए रोगी पर टैप करें', 'चार्ट उघडण्यासाठी रुग्णावर टॅप करा')}
          right={<PrimaryButton label={tr('+ Add Patient', '+ नया रोगी', '+ नवीन रुग्ण')} compact onPress={() => setAddOpen(true)} />}
        />
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            void load(t, gender, archived);
          }}
          placeholder={tr('Search name, PAT code, or phone...', 'नाम, PAT कोड या फोन खोजें...', 'नाव, PAT कोड किंवा फोन शोधा...')}
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
        <View style={styles.filterRow}>
          <View style={{ flex: 1 }}>
            <ChipRow
              items={[
                { id: 'all', label: tr('All Genders', 'सभी', 'सर्व') },
                { id: 'Male', label: tr('Male', 'पुरुष', 'पुरुष') },
                { id: 'Female', label: tr('Female', 'महिला', 'महिला') },
              ]}
              selectedId={gender}
              onSelect={setGender}
            />
          </View>
          <View style={[styles.archToggle, { backgroundColor: tokens.bgSubtle }]}>
            {(['active', 'archived'] as const).map((a) => (
              <Pressable
                key={a}
                onPress={() => setArchived(a)}
                style={[styles.archBtn, archived === a && { backgroundColor: tokens.primary }]}
              >
                <Text style={{ color: archived === a ? '#FFFFFF' : tokens.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {a === 'active' ? tr('Active', 'सक्रिय', 'सक्रिय') : tr('Archived', 'संग्रहीत', 'संग्रहित')}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {patients.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>{tr('No matching patients.', 'कोई रोगी नहीं मिला।', 'कोणतेही रुग्ण आढळले नाहीत.')}</Text></Card>
        ) : (
          patients.map((p) => (
            <Card
              key={p.id}
              onPress={() => navigation.navigate('PatientDetail', { patientId: p.id, patientName: p.fullName })}
              style={{ gap: 8 }}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 16 }}>{p.fullName}</Text>
                  <Text style={{ color: tokens.primary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                    {p.patientCode} • {p.age ? `${p.age} yrs` : 'Age N/A'} • {p.gender || 'Unspecified'}{p.city ? ` • ${p.city}` : ''}
                  </Text>
                </View>
                <Text style={{ color: tokens.textMuted, fontSize: 18, fontWeight: '700' }}>›</Text>
              </View>
              <View style={styles.badgeRow}>
                <Badge label={p.isArchived ? 'Archived' : 'Active'} tone={p.isArchived ? 'neutral' : 'success'} />
                {p.allergyCount ? <Badge label={`${p.allergyCount} Allergy`} tone="danger" /> : null}
                {p.latestVitals?.bloodPressureSys ? (
                  <Badge label={`BP ${p.latestVitals.bloodPressureSys}/${p.latestVitals.bloodPressureDia || '-'}`} tone="primary" />
                ) : null}
                <Badge label={`${p.reportCount ?? 0} Reports`} tone="neutral" />
                <Pressable onPress={() => void handleQuickScan(p.id, p.fullName)} style={[styles.scanPill, { backgroundColor: tokens.primaryLight }]}>
                  <Text style={{ color: tokens.primary, fontSize: 11, fontWeight: '700' }}>{tr('Scan Report', 'स्कैन', 'स्कॅन')}</Text>
                </Pressable>
              </View>
            </Card>
          ))
        )}
      </ScrollView>

      <SheetModal visible={addOpen} title={tr('Register New Patient', 'नया रोगी पंजीकृत करें', 'नवीन रुग्ण नोंदणी')} onClose={() => setAddOpen(false)}>
        <FormField label="Full Name *" value={fullName} onChangeText={setFullName} placeholder="e.g. Aarav Sharma" />
        <FormField label="Age (years)" value={age} onChangeText={setAge} keyboardType="numeric" placeholder="e.g. 38" />
        <View style={{ gap: 6 }}>
          <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '700' }}>Gender</Text>
          <ChipRow
            items={[
              { id: 'Female', label: 'Female' },
              { id: 'Male', label: 'Male' },
              { id: 'Other', label: 'Other' },
            ]}
            selectedId={newGender}
            onSelect={setNewGender}
          />
        </View>
        <FormField label="Mobile Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+91..." />
        <FormField label="City / Town" value={city} onChangeText={setCity} placeholder="e.g. Pune" />
        <PrimaryButton label={tr('Register Patient', 'पंजीकृत करें', 'नोंदणी करा')} loading={saving} onPress={() => void handleRegister()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  topPanel: { padding: 14, gap: 10, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  archToggle: { flexDirection: 'row', borderRadius: 9, padding: 3, gap: 2 },
  archBtn: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  list: { padding: 14, gap: 10, paddingBottom: 32 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  scanPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, marginLeft: 'auto' },
});
