import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { LanguageProvider, useTranslation } from './src/i18n/LanguageContext';
import { api } from './src/services/api';
import { isBiometricEnabled, promptBiometric } from './src/services/biometrics';
import { User } from './src/types';
import { LoginScreen } from './src/screens/LoginScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { AiCopilotScreen } from './src/screens/AiCopilotScreen';
import { PatientsScreen } from './src/screens/PatientsScreen';
import { ConsultationsScreen } from './src/screens/ConsultationsScreen';
import { MoreScreen } from './src/screens/MoreScreen';

const Tab = createBottomTabNavigator();

const MainApp: React.FC = () => {
  const { tokens, isDark } = useTheme();
  const { tr } = useTranslation();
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

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {!user ? (
        <LoginScreen onAuthenticated={setUser} />
      ) : (
        <NavigationContainer>
          <Tab.Navigator
            screenOptions={({ route }) => ({
              headerShown: false,
              tabBarStyle: {
                backgroundColor: tokens.sidebarBg,
                borderTopColor: 'rgba(255,255,255,0.12)',
              },
              tabBarActiveTintColor: '#5EEAD4',
              tabBarInactiveTintColor: '#94A3B8',
              tabBarIcon: ({ color, size }) => {
                const map: Record<string, keyof typeof Ionicons.glyphMap> = {
                  Home: 'grid-outline',
                  AI: 'sparkles-outline',
                  Patients: 'people-outline',
                  Visits: 'medkit-outline',
                  More: 'menu-outline',
                };
                return <Ionicons name={map[route.name] || 'ellipse-outline'} size={size} color={color} />;
              },
            })}
          >
            <Tab.Screen name="Home" options={{ tabBarLabel: tr('Home', 'होम', 'होम') }}>
              {() => <DashboardScreen user={user} />}
            </Tab.Screen>
            <Tab.Screen name="AI" component={AiCopilotScreen} options={{ tabBarLabel: tr('AI', 'एआई', 'एआय') }} />
            <Tab.Screen name="Patients" component={PatientsScreen} options={{ tabBarLabel: tr('Patients', 'रोगी', 'रुग्ण') }} />
            <Tab.Screen name="Visits" component={ConsultationsScreen} options={{ tabBarLabel: tr('Visits', 'परामर्श', 'भेटी') }} />
            <Tab.Screen name="More" options={{ tabBarLabel: tr('More', 'अधिक', 'इतर') }}>
              {() => <MoreScreen user={user} onLoggedOut={() => setUser(null)} />}
            </Tab.Screen>
          </Tab.Navigator>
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
