import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { isBiometricEnabled, isBiometricSupported, promptBiometric, setBiometricEnabled } from '../services/biometrics';
import { User } from '../types';

interface LoginScreenProps {
  onAuthenticated: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const { tokens } = useTheme();
  const { language, setLanguage, tr } = useTranslation();

  const [portal, setPortal] = useState<'doctor' | 'admin'>('doctor');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canBiometric, setCanBiometric] = useState(false);

  useEffect(() => {
    void (async () => {
      const supported = await isBiometricSupported();
      const enabled = await isBiometricEnabled();
      const hasTokens = await api.hasSessionTokens();
      setCanBiometric(supported && enabled && hasTokens);
    })();
  }, []);

  const handleLogin = async () => {
    if (loading) return;
    if (!identifier.trim() || !password) {
      setError(tr('Enter email/mobile and password.', 'ईमेल/मोबाइल और पासवर्ड दर्ज करें।', 'ईमेल/मोबाइल आणि पासवर्ड टाका.'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.loginWithPassword(identifier.trim(), password, portal);
      if (res.success && res.requires2FA && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setMaskedMobile(res.maskedMobile || 'registered mobile');
        setDevOtp(res.devOtp || null);
        setStep('otp');
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else if (res.success && res.user) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onAuthenticated(res.user);
      } else {
        setError(res.message || 'Authentication failed.');
      }
    } catch {
      setError('Unable to reach server. Check network or EXPO_PUBLIC_API_URL.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (loading) return;
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit 2FA OTP.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.verify2fa(challengeToken, otp.trim(), true);
      if (res.success && res.user) {
        if (await isBiometricSupported()) {
          await setBiometricEnabled(true);
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onAuthenticated(res.user);
      } else {
        setError(res.message || 'Invalid or expired OTP.');
      }
    } catch {
      setError('2FA verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricUnlock = async () => {
    if (loading) return;
    const ok = await promptBiometric();
    if (!ok) return;
    setLoading(true);
    try {
      const me = await api.getMe();
      if (me.success && me.user) {
        onAuthenticated(me.user);
      } else {
        setError(me.message || 'Saved session expired. Sign in with credentials.');
      }
    } catch {
      setError('Unable to reach server. Check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bgPage }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.topRow}>
            <Text style={[styles.brand, { color: tokens.primary }]}>ElectropathyAI</Text>
            <View style={[styles.langPill, { backgroundColor: tokens.bgSubtle, borderColor: tokens.borderLight }]}>
              {(['en', 'hi', 'mr'] as const).map((l) => (
                <Pressable
                  key={l}
                  onPress={() => setLanguage(l)}
                  style={[styles.langBtn, language === l && { backgroundColor: tokens.primary }]}
                >
                  <Text style={{ color: language === l ? '#FFFFFF' : tokens.textMuted, fontWeight: '700', fontSize: 12 }}>
                    {l === 'en' ? 'EN' : l === 'hi' ? 'हिं' : 'मरा'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
            <View style={[styles.segmentRow, { backgroundColor: tokens.bgSubtle }]}>
              {(['doctor', 'admin'] as const).map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    setPortal(p);
                    setStep('credentials');
                    setError(null);
                  }}
                  style={[styles.segmentBtn, portal === p && { backgroundColor: tokens.primary }]}
                >
                  <Text style={{ color: portal === p ? '#FFFFFF' : tokens.textMuted, fontWeight: '700', fontSize: 13 }}>
                    {p === 'doctor' ? tr('Doctor Portal', 'डॉक्टर पोर्टल', 'डॉक्टर पोर्टल') : tr('Admin Portal', 'एडमिन पोर्टल', 'अ‍ॅडमिन पोर्टल')}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={[styles.title, { color: tokens.textMain }]}>
              {step === 'credentials'
                ? tr('Clinical Sign In', 'क्लिनिकल साइन इन', 'क्लिनिकल साइन इन')
                : tr('2FA Verification', '2FA सत्यापन', '2FA पडताळणी')}
            </Text>

            {error && (
              <View style={[styles.alert, { backgroundColor: tokens.dangerLight }]}>
                <Text style={{ color: tokens.danger, fontSize: 13, fontWeight: '600' }}>{error}</Text>
              </View>
            )}

            {step === 'credentials' ? (
              <>
                <TextInput
                  value={identifier}
                  onChangeText={setIdentifier}
                  placeholder={tr('Email or Mobile (+91)', 'ईमेल या मोबाइल', 'ईमेल किंवा मोबाइल')}
                  placeholderTextColor={tokens.textLight}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={[styles.input, { borderColor: tokens.borderMedium, color: tokens.textMain, backgroundColor: tokens.bgElevated }]}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={tr('Password', 'पासवर्ड', 'पासवर्ड')}
                  placeholderTextColor={tokens.textLight}
                  secureTextEntry
                  style={[styles.input, { borderColor: tokens.borderMedium, color: tokens.textMain, backgroundColor: tokens.bgElevated }]}
                />
                <Pressable
                  onPress={handleLogin}
                  disabled={loading}
                  style={[styles.primaryBtn, { backgroundColor: tokens.primary }]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>{tr('Sign In & Send OTP', 'साइन इन करें', 'साइन इन करा')}</Text>
                  )}
                </Pressable>

                {canBiometric && (
                  <Pressable
                    onPress={handleBiometricUnlock}
                    disabled={loading}
                    style={[styles.secondaryBtn, { borderColor: tokens.borderMedium }]}
                  >
                    <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 14 }}>
                      {tr('Unlock with Biometrics', 'बायोमेट्रिक अनलॉक', 'बायोमेट्रिक अनलॉक')}
                    </Text>
                  </Pressable>
                )}
              </>
            ) : (
              <>
                <Text style={{ color: tokens.textMuted, fontSize: 13, marginBottom: 10 }}>
                  {tr(`Enter 6-digit OTP sent to ${maskedMobile}`, `${maskedMobile} पर भेजा गया OTP दर्ज करें`, `${maskedMobile} वर पाठवलेला OTP टाका`)}
                </Text>
                {devOtp && (
                  <Text style={{ color: tokens.accent, fontWeight: '700', marginBottom: 8 }}>Dev OTP: {devOtp}</Text>
                )}
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  placeholder="123456"
                  placeholderTextColor={tokens.textLight}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[styles.input, { borderColor: tokens.borderMedium, color: tokens.textMain, backgroundColor: tokens.bgElevated, textAlign: 'center', letterSpacing: 6, fontSize: 18, fontWeight: '700' }]}
                />
                <Pressable onPress={handleVerifyOtp} disabled={loading} style={[styles.primaryBtn, { backgroundColor: tokens.primary }]}>
                  {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>{tr('Verify & Enter', 'सत्यापित करें', 'पडताळणी करा')}</Text>}
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 20, flexGrow: 1, justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  brand: { fontSize: 24, fontWeight: '800' },
  langPill: { flexDirection: 'row', borderRadius: 10, padding: 3, borderWidth: 1, gap: 4 },
  langBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7 },
  card: { borderRadius: 16, padding: 20, borderWidth: 1, gap: 12 },
  segmentRow: { flexDirection: 'row', borderRadius: 10, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', marginTop: 4 },
  alert: { padding: 10, borderRadius: 10 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 },
  primaryBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  secondaryBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, minHeight: 46 },
});
