import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { DoctorPatientSummary } from '../types';

export const PatientsScreen: React.FC = () => {
  const { tokens } = useTheme();
  const { tr } = useTranslation();
  const [search, setSearch] = useState('');
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (q = search) => {
    setRefreshing(true);
    try {
      const res = await api.getPatients(q);
      if (res.success) setPatients(res.patients || []);
    } finally {
      setRefreshing(false);
    }
  }, [search]);

  useEffect(() => {
    void load('');
  }, []);

  const handleQuickScan = async (patientName: string) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Camera access is required to scan clinical reports.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      Alert.alert('Document Captured', `Ready to upload report for ${patientName}.`);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <View style={[styles.searchBar, { backgroundColor: tokens.bgSurface, borderBottomColor: tokens.borderLight }]}>
        <TextInput
          value={search}
          onChangeText={(t) => {
            setSearch(t);
            void load(t);
          }}
          placeholder={tr('Search patients by name or code...', 'नाम या कोड से खोजें...', 'नाव किंवा कोडने शोधा...')}
          placeholderTextColor={tokens.textLight}
          style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        {patients.map((p) => (
          <View key={p.id} style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 15 }}>{p.fullName}</Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12, marginTop: 2 }}>
                {p.patientCode} • {p.age ? `${p.age}y` : 'Age N/A'} • {p.city || 'Location N/A'}
              </Text>
            </View>
            <Pressable onPress={() => void handleQuickScan(p.fullName)} style={[styles.scanBtn, { backgroundColor: tokens.primaryLight }]}>
              <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }}>
                {tr('Scan', 'स्कैन', 'स्कॅन')}
              </Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  searchBar: { padding: 12, borderBottomWidth: 1 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  list: { padding: 14, gap: 10 },
  card: { borderRadius: 12, padding: 14, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  scanBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, minHeight: 36, justifyContent: 'center' },
});
