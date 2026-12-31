import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { isBiometricEnabled, isBiometricSupported, setBiometricEnabled } from '../services/biometrics';
import { api } from '../services/api';
import { PreferredLang, User } from '../types';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader } from '../components/UiPrimitives';

export const MoreScreen: React.FC<{
  user: User;
  onUserUpdated?: (u: User) => void;
  onLoggedOut: () => void;
}> = ({ user, onUserUpdated, onLoggedOut }) => {
  const navigation = useNavigation<any>();
  const { tokens, isDark, toggleTheme } = useTheme();
  const { language, setLanguage, tr } = useTranslation();

  const [bioSupported, setBioSupported] = useState(false);
  const [bioOn, setBioOn] = useState(false);

  const [fullName, setFullName] = useState(user.fullName || '');
  const [email, setEmail] = useState(user.email || '');
  const [clinicName, setClinicName] = useState(user.doctorProfile?.clinicName || '');
  const [specialization, setSpecialization] = useState(user.doctorProfile?.specialization || '');
  const [prefLang, setPrefLang] = useState<PreferredLang>(user.preferredLang || 'en');
  const [followUpReminders, setFollowUpReminders] = useState(user.notificationPrefs?.followUpReminders ?? true);
  const [pendingAlerts, setPendingAlerts] = useState(user.notificationPrefs?.pendingReferenceAlerts ?? true);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    void (async () => {
      setBioSupported(await isBiometricSupported());
      setBioOn(await isBiometricEnabled());
    })();
  }, []);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        clinicName: clinicName.trim(),
        specialization: specialization.trim(),
        preferredLang: prefLang,
        notificationPrefs: {
          followUpReminders,
          pendingReferenceAlerts: pendingAlerts,
        },
      });
      if (res.success && res.user) {
        onUserUpdated?.(res.user);
        setLanguage(prefLang);
        Alert.alert('Saved', 'Profile & workspace settings updated.');
      } else {
        Alert.alert('Error', res.message || 'Unable to save profile.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || newPassword.length < 8) {
      Alert.alert('Validation', 'Enter current password and a new password (min 8 characters).');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New password and confirmation do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      if (res.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        Alert.alert('Updated', 'Password changed successfully.');
      } else {
        Alert.alert('Error', res.message || 'Unable to update password.');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    onLoggedOut();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <ScreenHeader
          title={tr('Profile, Settings & Security', 'प्रोफ़ाइल, सेटिंग्स और सुरक्षा', 'प्रोफाइल, सेटिंग्ज व सुरक्षा')}
          subtitle={tr('Manage clinic info, preferences & account security', 'क्लिनिक जानकारी व खाता सुरक्षा प्रबंधित करें', 'क्लिनिक माहिती व खाते सुरक्षा व्यवस्थापित करा')}
        />

        <Card style={{ gap: 6 }}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 16 }}>{user.fullName || 'Doctor'}</Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12.5 }}>{user.email || user.displayMobile || user.mobileNumber}</Text>
            </View>
            <Badge
              label={user.doctorProfile?.verificationStatus === 'verified' ? 'Verified Clinical' : user.role.toUpperCase()}
              tone="success"
            />
          </View>
          {user.role === 'doctor' && (
            <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
              Reg: {user.doctorProfile?.registrationNo || 'On file'} • 2FA SMS: Enabled
            </Text>
          )}
        </Card>

        {user.role === 'doctor' && (
          <Card onPress={() => navigation.navigate('MedicalLibrary')} style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 14.5 }}>
                {tr('Medical Reference Library', 'चिकित्सा संदर्भ पुस्तकालय', 'वैद्यकीय संदर्भ ग्रंथालय')}
              </Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12 }}>
                {tr('Search Electropathy remedies, criteria & guidelines', 'इलेक्ट्रोपैथी औषधियाँ व दिशानिर्देश खोजें', 'इलेक्ट्रोपॅथी औषधे व मार्गदर्शक तत्त्वे शोधा')}
              </Text>
            </View>
            <Text style={{ color: tokens.primary, fontWeight: '800' }}>Open ›</Text>
          </Card>
        )}

        <Card style={{ gap: 10 }}>
          <Text style={[styles.sectionHeading, { color: tokens.textMain }]}>
            {tr('Appearance & App Language', 'थीम और ऐप भाषा', 'थीम आणि अ‍ॅप भाषा')}
          </Text>
          <View style={styles.rowBetween}>
            <Text style={{ color: tokens.textMain, fontWeight: '600' }}>{tr('Dark Mode', 'डार्क मोड', 'डार्क मोड')}</Text>
            <Pressable onPress={toggleTheme} style={[styles.pillBtn, { backgroundColor: tokens.primary }]}>
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>{isDark ? 'ON' : 'OFF'}</Text>
            </Pressable>
          </View>
          <ChipRow
            items={[
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिंदी' },
              { id: 'mr', label: 'मराठी' },
            ]}
            selectedId={language}
            onSelect={(id) => {
              const l = id as PreferredLang;
              setLanguage(l);
              setPrefLang(l);
            }}
          />
        </Card>

        {user.role === 'doctor' && (
          <Card style={{ gap: 10 }}>
            <Text style={[styles.sectionHeading, { color: tokens.textMain }]}>
              {tr('Profile & Clinic Information', 'प्रोफ़ाइल व क्लिनिक जानकारी', 'प्रोफाइल व क्लिनिक माहिती')}
            </Text>
            <FormField label="Full Name" value={fullName} onChangeText={setFullName} />
            <FormField label="Email Address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <FormField label="Clinic / Hospital Name" value={clinicName} onChangeText={setClinicName} />
            <FormField label="Specialization" value={specialization} onChangeText={setSpecialization} />

            <Pressable onPress={() => setFollowUpReminders((v) => !v)} style={styles.checkRow}>
              <Badge label={followUpReminders ? '✓' : ' '} tone={followUpReminders ? 'primary' : 'neutral'} />
              <Text style={{ color: tokens.textMain, fontSize: 13, flex: 1 }}>Follow-up & appointment reminders</Text>
            </Pressable>
            <Pressable onPress={() => setPendingAlerts((v) => !v)} style={styles.checkRow}>
              <Badge label={pendingAlerts ? '✓' : ' '} tone={pendingAlerts ? 'primary' : 'neutral'} />
              <Text style={{ color: tokens.textMain, fontSize: 13, flex: 1 }}>Alert when new Medical References await review</Text>
            </Pressable>

            <PrimaryButton label={tr('Save Profile & Settings', 'प्रोफ़ाइल सहेजें', 'प्रोफाइल जतन करा')} loading={savingProfile} onPress={() => void handleSaveProfile()} />
          </Card>
        )}

        <Card style={{ gap: 10 }}>
          <Text style={[styles.sectionHeading, { color: tokens.textMain }]}>
            {tr('Account Security', 'खाता सुरक्षा', 'खाते सुरक्षा')}
          </Text>
          {bioSupported && (
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '600' }}>{tr('Biometric Unlock', 'बायोमेट्रिक अनलॉक', 'बायोमेट्रिक अनलॉक')}</Text>
              <Pressable
                onPress={async () => {
                  const next = !bioOn;
                  await setBiometricEnabled(next);
                  setBioOn(next);
                }}
                style={[styles.pillBtn, { backgroundColor: bioOn ? tokens.primary : tokens.bgSubtle }]}
              >
                <Text style={{ color: bioOn ? '#FFFFFF' : tokens.textMain, fontWeight: '700', fontSize: 12 }}>
                  {bioOn ? 'ON' : 'OFF'}
                </Text>
              </Pressable>
            </View>
          )}

          <FormField label="Current Password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry placeholder="Current password" />
          <FormField label="New Password (min 8 chars)" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="New password" />
          <FormField label="Confirm New Password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm password" />
          <PrimaryButton label={tr('Update Password', 'पासवर्ड बदलें', 'पासवर्ड बदला')} variant="outline" loading={savingPwd} onPress={() => void handleChangePassword()} />
        </Card>

        <PrimaryButton label={tr('Sign Out', 'साइन आउट', 'साइन आउट')} variant="danger" onPress={() => void handleLogout()} />
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sectionHeading: { fontSize: 15, fontWeight: '800' },
  pillBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
});
