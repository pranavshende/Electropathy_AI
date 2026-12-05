import { useState, useEffect, lazy, Suspense } from 'react';
import { Navbar } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { ClinicalSidebar, DoctorNavTab } from './components/ClinicalSidebar';
import { DoctorDashboard } from './components/DoctorDashboard';
import { MedicalDisclaimer } from './components/MedicalDisclaimer';
import { ThemeProvider } from './components/ThemeContext';
import { api } from './services/api';
import { User } from './types';
import { LanguageProvider } from './i18n/LanguageContext';
import { Language } from './i18n/translations';

const AdminPortal = lazy(() => import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal })));
const DoctorPatientsDirectory = lazy(() =>
  import('./components/DoctorPatientsDirectory').then((m) => ({ default: m.DoctorPatientsDirectory }))
);
const ClinicalCopilotPanel = lazy(() =>
  import('./components/ClinicalCopilotPanel').then((m) => ({ default: m.ClinicalCopilotPanel }))
);
const DoctorKnowledgeVerifyView = lazy(() =>
  import('./components/DoctorKnowledgeVerifyView').then((m) => ({ default: m.DoctorKnowledgeVerifyView }))
);

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [currentLang, setCurrentLang] = useState('en');
  const [activeTab, setActiveTab] = useState<DoctorNavTab>('dashboard');
  const [isAdminRoute, setIsAdminRoute] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkRoute = () => {
      const path = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      setIsAdminRoute(path === '/admin' || search.includes('admin') || hash === '#admin');
    };

    checkRoute();
    window.addEventListener('popstate', checkRoute);
    return () => window.removeEventListener('popstate', checkRoute);
  }, []);

  useEffect(() => {
    const checkAuth = async () => {
      const token = localStorage.getItem('electropathy_token');
      if (token) {
        try {
          const res = await api.getMe();
          if (res.success && res.user && (res.user.role === 'doctor' || res.user.role === 'admin')) {
            setUser(res.user);
            setCurrentLang(res.user.preferredLang || 'en');
            if (res.user.role === 'admin') {
              setIsAdminRoute(true);
            }
          } else {
            await api.logout();
            setUser(null);
          }
        } catch {
          await api.logout();
          setUser(null);
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  const handleDoctorLoginSuccess = (authenticatedUser: User) => {
    if (authenticatedUser.role !== 'doctor' && authenticatedUser.role !== 'admin') {
      return;
    }
    setUser(authenticatedUser);
    setCurrentLang(authenticatedUser.preferredLang || 'en');
    if (authenticatedUser.role === 'admin') {
      setIsAdminRoute(true);
    } else {
      setActiveTab('dashboard');
    }
  };

  const handleAdminSuccess = (adminUser: User) => {
    setUser(adminUser);
    setIsAdminRoute(true);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setIsAdminRoute(false);
    setActiveTab('dashboard');
  };

  const handleExitAdmin = () => {
    setIsAdminRoute(false);
    if (
      window.location.pathname === '/admin' ||
      window.location.search.includes('admin') ||
      window.location.hash === '#admin'
    ) {
      window.history.pushState({}, '', '/');
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: '#0F4C81', fontWeight: 600 }}>Loading Electropathy AI Clinical Portal...</div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <LanguageProvider initialLang={currentLang as Language} onLanguageChanged={(lang) => setCurrentLang(lang)}>
        {isAdminRoute || user?.role === 'admin' ? (
          <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <main style={{ flex: 1, padding: '8px 16px 40px', display: 'flex', flexDirection: 'column' }}>
              <Suspense fallback={<div style={{ padding: 24, color: '#0F4C81' }}>Loading Admin Governance Portal...</div>}>
                <AdminPortal onBackToApp={handleExitAdmin} />
              </Suspense>
            </main>
          </div>
        ) : !user ? (
          <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <Navbar
              user={null}
              currentLang={currentLang}
              onLanguageChange={(lang) => setCurrentLang(lang)}
              onLogout={handleLogout}
              activeTab="dashboard"
              onTabChange={() => {}}
            />
            <main style={{ flex: 1, padding: '8px 16px 0' }}>
              <LoginModal onSuccess={handleDoctorLoginSuccess} onAdminSuccess={handleAdminSuccess} />
            </main>
            <MedicalDisclaimer compact />
          </div>
        ) : (
          <div style={{ minHeight: '100vh', display: 'flex' }}>
            <div className="hide-on-mobile">
              <ClinicalSidebar
                user={user}
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                onLogout={handleLogout}
                onLanguageChange={(lang) => setCurrentLang(lang)}
              />
            </div>

            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <div className="hide-on-desktop">
                <Navbar
                  user={user}
                  currentLang={currentLang}
                  onLanguageChange={(lang) => setCurrentLang(lang)}
                  onLogout={handleLogout}
                  activeTab={activeTab === 'verify_kb' ? 'dashboard' : activeTab}
                  onTabChange={(tab) => setActiveTab(tab)}
                />
              </div>

              <main style={{ flex: 1, padding: '20px' }}>
                <Suspense fallback={<div style={{ padding: 24, color: '#0F4C81' }}>Loading Clinical Module...</div>}>
                  {activeTab === 'dashboard' && (
                    <DoctorDashboard onOpenPatientsDirectory={() => setActiveTab('patients')} />
                  )}
                  {activeTab === 'patients' && <DoctorPatientsDirectory />}
                  {activeTab === 'copilot' && <ClinicalCopilotPanel mode="general_knowledge" />}
                  {activeTab === 'verify_kb' && <DoctorKnowledgeVerifyView />}
                </Suspense>
              </main>

              <MedicalDisclaimer compact />
            </div>
          </div>
        )}
      </LanguageProvider>
    </ThemeProvider>
  );
}
