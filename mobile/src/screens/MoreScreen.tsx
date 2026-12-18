import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { isBiometricEnabled, isBiometricSupported, setBiometricEnabled } from '../services/biometrics';
import { api } from '../services/api';
import { User } from '../types';

export const MoreScreen: React.FC<{ user: User; onLoggedOut: () => void }> = ({ user, onLoggedOut }) => {
  const { tokens, isDark, toggleTheme } = useTheme();
  const { language, setLanguage, tr } = useTranslation();
  const [bioSupported, setBioSupported] = useState(false);
  const [bioOn, setBioOn] = useState(false);

  useEffect(() => {
    void (async () => {
      setBioSupported(await isBiometricSupported());
      setBioOn(await isBiometricEnabled());
    })();
  }, []);

  const handleLogout = async () => {
    await api.logout();
    onLoggedOut();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.title, { color: tokens.textMain }]}>
          {tr('Settings & More', 'सेटिंग्स और अधिक', 'सेटिंग्ज आणि इतर')}
        </Text>

        <View style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
          <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 16 }}>{user.fullName || 'Doctor'}</Text>
          <Text style={{ color: tokens.textMuted, fontSize: 13 }}>{user.email || user.displayMobile}</Text>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
          <Text style={{ color: tokens.textMain, fontWeight: '600' }}>{tr('Dark Mode', 'डार्क मोड', 'डार्क मोड')}</Text>
          <Pressable onPress={toggleTheme} style={[styles.pillBtn, { backgroundColor: tokens.primary }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>{isDark ? 'ON' : 'OFF'}</Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
          <Text style={{ color: tokens.textMain, fontWeight: '600', marginBottom: 8 }}>{tr('Language', 'भाषा', 'भाषा')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['en', 'hi', 'mr'] as const).map((l) => (
              <Pressable
                key={l}
                onPress={() => setLanguage(l)}
                style={[styles.pillBtn, { backgroundColor: language === l ? tokens.primary : tokens.bgSubtle }]}
              >
                <Text style={{ color: language === l ? '#FFFFFF' : tokens.textMain, fontWeight: '700', fontSize: 12 }}>
                  {l === 'en' ? 'English' : l === 'hi' ? 'हिंदी' : 'मराठी'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {bioSupported && (
          <View style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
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

        <Pressable onPress={handleLogout} style={[styles.logoutBtn, { backgroundColor: tokens.dangerLight }]}>
          <Text style={{ color: tokens.danger, fontWeight: '800', fontSize: 15 }}>
            {tr('Sign Out', 'साइन आउट', 'साइन आउट')}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 4 },
  card: { borderRadius: 12, padding: 14, borderWidth: 1 },
  pillBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  logoutBtn: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 10 },
});
