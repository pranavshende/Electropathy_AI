import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { LanguageProvider, useTranslation } from './src/i18n/LanguageContext';
import { api } from './src/services/api';
import { isBiometricEnabled, promptBiometric } from './src/services/biometrics';
import { User } from './src/types';
import { AdminTabParamList, DoctorStackParamList, DoctorTabParamList } from './src/types/navigation';
import { Card, PrimaryButton } from './src/components/UiPrimitives';

import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { AiCopilotScreen } from './src/screens/AiCopilotScreen';
import { PatientsScreen } from './src/screens/PatientsScreen';
import { ConsultationsScreen } from './src/screens/ConsultationsScreen';
import { AppointmentsScreen } from './src/screens/AppointmentsScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { PatientDetailScreen } from './src/screens/PatientDetailScreen';
import { ConsultationDetailScreen } from './src/screens/ConsultationDetailScreen';
import { MedicalLibraryScreen } from './src/screens/MedicalLibraryScreen';

import { AdminDashboardScreen } from './src/screens/admin/AdminDashboardScreen';
import { AdminDoctorsScreen } from './src/screens/admin/AdminDoctorsScreen';
import { AdminKnowledgeScreen } from './src/screens/admin/AdminKnowledgeScreen';
import { AdminAiQualityScreen } from './src/screens/admin/AdminAiQualityScreen';
import { AdminReportsScreen } from './src/screens/admin/AdminReportsScreen';
import { AdminActivityScreen } from './src/screens/admin/AdminActivityScreen';

const DoctorTab = createBottomTabNavigator<DoctorTabParamList>();
const DoctorStack = createNativeStackNavigator<DoctorStackParamList>();
const AdminTab = createBottomTabNavigator<AdminTabParamList>();

const DoctorTabs: React.FC<{
  user: User;
  onUserUpdated: (u: User) => void;
  onLoggedOut: () => void;
}> = ({ user, onUserUpdated, onLoggedOut }) => {
  const { tokens } = useTheme();
  const { tr } = useTranslation();

  return (
    <DoctorTab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: tokens.sidebarBg,
          borderTopColor: 'rgba(255,255,255,0.12)',
          height: 62,
          paddingBottom: 6,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarActiveTintColor: '#5EEAD4',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarIcon: ({ color, size }) => {
          const map: Record<keyof DoctorTabParamList, keyof typeof Ionicons.glyphMap> = {
            Home: 'grid-outline',
            AI: 'sparkles-outline',
            Patients: 'people-outline',
            Visits: 'medkit-outline',
            Appointments: 'calendar-outline',
            More: 'menu-outline',
          };
          return <Ionicons name={map[route.name] || 'ellipse-outline'} size={size - 2} color={color} />;
        },
      })}
    >
      <DoctorTab.Screen name="Home" options={{ tabBarLabel: tr('Home', 'होम', 'होम') }}>
        {() => <DashboardScreen user={user} />}
      </DoctorTab.Screen>
      <DoctorTab.Screen name="AI" component={AiCopilotScreen} options={{ tabBarLabel: tr('AI', 'एआई', 'एआय') }} />
      <DoctorTab.Screen name="Patients" component={PatientsScreen} options={{ tabBarLabel: tr('Patients', 'रोगी', 'रुग्ण') }} />
      <DoctorTab.Screen name="Visits" component={ConsultationsScreen} options={{ tabBarLabel: tr('Visits', 'परामर्श', 'भेटी') }} />
      <DoctorTab.Screen name="Appointments" component={AppointmentsScreen} options={{ tabBarLabel: tr('Appts', 'अपॉइंटमेंट', 'नियोजित') }} />
      <DoctorTab.Screen name="More" options={{ tabBarLabel: tr('More', 'अधिक', 'इतर') }}>
        {() => <MoreScreen user={user} onUserUpdated={onUserUpdated} onLoggedOut={onLoggedOut} />}
      </DoctorTab.Screen>
    </DoctorTab.Navigator>
  );
};

const DoctorNavigator: React.FC<{
  user: User;
  onUserUpdated: (u: User) => void;
  onLoggedOut: () => void;
}> = ({ user, onUserUpdated, onLoggedOut }) => {
  const { tokens } = useTheme();

  return (
    <DoctorStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: tokens.bgSurface },
        headerTintColor: tokens.textMain,
        headerTitleStyle: { fontWeight: '800', fontSize: 16 },
      }}
    >
      <DoctorStack.Screen name="DoctorTabs" options={{ headerShown: false }}>
        {() => <DoctorTabs user={user} onUserUpdated={onUserUpdated} onLoggedOut={onLoggedOut} />}
      </DoctorStack.Screen>
      <DoctorStack.Screen
        name="PatientDetail"
        component={PatientDetailScreen}
        options={({ route }) => ({ title: route.params?.patientName || 'Patient Chart' })}
      />
      <DoctorStack.Screen
        name="ConsultationDetail"
        component={ConsultationDetailScreen}
        options={{ title: 'Consultation Workspace' }}
      />
      <DoctorStack.Screen
        name="MedicalLibrary"
        component={MedicalLibraryScreen}
        options={{ title: 'Medical Reference Library' }}
      />
    </DoctorStack.Navigator>
  );
};

const AdminNavigator: React.FC<{ user: User; onLoggedOut: () => void }> = ({ user, onLoggedOut }) => {
  const { tokens } = useTheme();
  return (
    <AdminTab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: tokens.sidebarBg,
          borderTopColor: 'rgba(255,255,255,0.12)',
          height: 62,
          paddingBottom: 6,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 9.5, fontWeight: '700' },
        tabBarActiveTintColor: '#5EEAD4',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarIcon: ({ color, size }) => {
          const map: Record<keyof AdminTabParamList, keyof typeof Ionicons.glyphMap> = {
            AdminDashboard: 'grid-outline',
            AdminDoctors: 'medkit-outline',
            AdminKnowledge: 'book-outline',
            AdminAiQuality: 'sparkles-outline',
            AdminReports: 'bar-chart-outline',
            AdminActivity: 'shield-checkmark-outline',
          };
          return <Ionicons name={map[route.name] || 'ellipse-outline'} size={size - 2} color={color} />;
        },
      })}
    >
      <AdminTab.Screen name="AdminDashboard" options={{ tabBarLabel: 'Dashboard' }}>
        {() => <AdminDashboardScreen user={user} onLoggedOut={onLoggedOut} />}
      </AdminTab.Screen>
      <AdminTab.Screen name="AdminDoctors" component={AdminDoctorsScreen} options={{ tabBarLabel: 'Doctors' }} />
      <AdminTab.Screen name="AdminKnowledge" component={AdminKnowledgeScreen} options={{ tabBarLabel: 'Knowledge' }} />
      <AdminTab.Screen name="AdminAiQuality" component={AdminAiQualityScreen} options={{ tabBarLabel: 'AI Quality' }} />
      <AdminTab.Screen name="AdminReports" component={AdminReportsScreen} options={{ tabBarLabel: 'Reports' }} />
      <AdminTab.Screen name="AdminActivity" options={{ tabBarLabel: 'Security' }}>
        {() => <AdminActivityScreen onLoggedOut={onLoggedOut} />}
      </AdminTab.Screen>
    </AdminTab.Navigator>
  );
};

const MainApp: React.FC = () => {
  const { tokens, isDark } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const unsub = api.onSessionEnded(() => setUser(null));
    void (async () => {
      try {
        if (await api.hasSessionTokens()) {
          if (await isBiometricEnabled()) {
            const ok = await promptBiometric();
            if (!ok) {
              setBooting(false);
              return;
            }
          }
          const cached = await api.getCachedUser();
          if (cached) setUser(cached);
          const me = await api.getMe();
          if (me.success && me.user) setUser(me.user);
          else if (me.authRejected) setUser(null);
        }
      } catch {
        // Keep cached user session if offline/unreachable at startup
      } finally {
        setBooting(false);
      }
    })();
    return unsub;
  }, []);

  if (booting) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: tokens.bgPage }}>
        <ActivityIndicator size="large" color={tokens.primary} />
      </View>
    );
  }

  const isDoctorPendingOrSuspended =
    user && user.role === 'doctor' && user.doctorProfile?.verificationStatus !== 'verified';

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {!user ? (
        <LoginScreen onAuthenticated={setUser} />
      ) : isDoctorPendingOrSuspended ? (
        <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage, justifyContent: 'center', padding: 20 }}>
          <Card style={{ gap: 12 }}>
            <Text style={{ color: tokens.textMain, fontSize: 18, fontWeight: '800' }}>
              {user.doctorProfile?.verificationStatus === 'suspended'
                ? 'Clinical Account Suspended'
                : 'Doctor Account Awaiting Verification'}
            </Text>
            <Text style={{ color: tokens.textMuted, fontSize: 13.5, lineHeight: 20 }}>
              {user.doctorProfile?.verificationStatus === 'suspended'
                ? 'Your clinical access is temporarily suspended. Please contact your clinic administrator.'
                : 'Your registration credentials are awaiting Administrator verification before clinical tools unlock.'}
            </Text>
            <PrimaryButton
              label="Check Approval Status"
              onPress={async () => {
                const me = await api.getMe();
                if (me.success && me.user) setUser(me.user);
              }}
            />
            <PrimaryButton
              label="Sign Out"
              variant="danger"
              onPress={async () => {
                await api.logout();
                setUser(null);
              }}
            />
          </Card>
        </SafeAreaView>
      ) : (
        <NavigationContainer>
          {user.role === 'admin' ? (
            <AdminNavigator user={user} onLoggedOut={() => setUser(null)} />
          ) : (
            <DoctorNavigator user={user} onUserUpdated={setUser} onLoggedOut={() => setUser(null)} />
          )}
        </NavigationContainer>
      )}
    </>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <MainApp />
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
