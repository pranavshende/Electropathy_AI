import { useState, useEffect, lazy, Suspense } from 'react';
import { Navbar } from './components/Navbar';
import { LoginModal } from './components/LoginModal';
import { ClinicalSidebar, DoctorNavTab, DoctorProfileSection } from './components/ClinicalSidebar';
import { DoctorDashboard } from './components/DoctorDashboard';
import { MedicalDisclaimer } from './components/MedicalDisclaimer';
import { ServiceStatusBar } from './components/ServiceStatusBar';
import { ThemeProvider } from './components/ThemeContext';
import { api } from './services/api';
import { User } from './types';
import { LanguageProvider } from './i18n/LanguageContext';
import { Language } from './i18n/translations';
import { ShieldAlert, LogOut, RefreshCw } from 'lucide-react';
import { hideNativeSplash, subscribeAppState } from './native/lifecycle';
import { isBiometricUnlockEnabled, promptBiometricUnlock } from './native/biometrics';
import { isNative } from './native/platform';
import { initPushNotifications } from './native/push';

const AdminPortal = lazy(() => import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal })));
const DoctorAiAssistantPage = lazy(() =>
  import('./components/DoctorAiAssistantPage').then((m) => ({ default: m.DoctorAiAssistantPage }))
);
const DoctorPatientsDirectory = lazy(() =>
  import('./components/DoctorPatientsDirectory').then((m) => ({ default: m.DoctorPatientsDirectory }))
);
const DoctorConsultationsPage = lazy(() =>
  import('./components/DoctorConsultationsPage').then((m) => ({ default: m.DoctorConsultationsPage }))
);
const DoctorAppointmentsPage = lazy(() =>
  import('./components/DoctorAppointmentsPage').then((m) => ({ default: m.DoctorAppointmentsPage }))
);
const DoctorMedicalLibraryPage = lazy(() =>
  import('./components/DoctorMedicalLibraryPage').then((m) => ({ default: m.DoctorMedicalLibraryPage }))
);
const DoctorSettingsPage = lazy(() =>
  import('./components/DoctorSettingsPage').then((m) => ({ default: m.DoctorSettingsPage }))
);

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [currentLang, setCurrentLang] = useState<string>(() => {
    const saved = localStorage.getItem('electropathy_lang');
    return saved === 'hi' || saved === 'mr' ? saved : 'en';
  });
  const [activeTab, setActiveTab] = useState<DoctorNavTab>('overview');
  const [profileSection, setProfileSection] = useState<DoctorProfileSection>('profile');
  const [isAdminRoute, setIsAdminRoute] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);

  // Cross-tab context links (Patient Profile, Consultation, AI Assistant thread)
  const [targetPatientId, setTargetPatientId] = useState<string | null>(null);
  const [targetPatientTab, setTargetPatientTab] = useState<string | undefined>(undefined);
  const [targetConsultationId, setTargetConsultationId] = useState<string | null>(null);
  const [targetAiConvId, setTargetAiConvId] = useState<string | null>(null);

  useEffect(() => {
    const checkRoute = () => {
      const path = window.location.pathname.toLowerCase();
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      setIsAdminRoute(path === '/admin' || search.includes('admin') || hash === '#admin');
      // Safe deep-link redirect: legacy /history -> patients (merging Patient History into Patient Profile)
      if (path.includes('history') || hash === '#history') {
        setActiveTab('patients');
        setTargetPatientTab('history');
      }
    };

    checkRoute();
    window.addEventListener('popstate', checkRoute);
    const onSessionEnded = () => {
      setUser(null);
      setIsAdminRoute(false);
      setReconnecting(false);
      setActiveTab('overview');
    };
    const onStorageChange = (e: StorageEvent) => {
      if (e.key === 'electropathy_token' || e.key === 'electropathy_refresh_token') {
        if (!api.hasSessionTokens()) {
          setUser(null);
          setIsAdminRoute(false);
          setReconnecting(false);
          setActiveTab('overview');
        }
      }
    };
    window.addEventListener('electropathy:session-ended', onSessionEnded);
    window.addEventListener('storage', onStorageChange);
    return () => {
      window.removeEventListener('popstate', checkRoute);
      window.removeEventListener('electropathy:session-ended', onSessionEnded);
      window.removeEventListener('storage', onStorageChange);
    };
  }, []);

  const refreshMe = async (): Promise<'ok' | 'rejected' | 'transient'> => {
    const res = await api.getMe();
    if (res.success && res.user && (res.user.role === 'doctor' || res.user.role === 'admin')) {
      setUser(res.user);
      setCurrentLang(res.user.preferredLang || 'en');
      setReconnecting(false);
      if (res.user.role === 'admin') {
        setIsAdminRoute(true);
      }
      return 'ok';
    }
    if (res.authRejected) {
      setUser(null);
      setReconnecting(false);
      return 'rejected';
    }
    setReconnecting(true);
    return 'transient';
  };

  useEffect(() => {
    const checkAuth = async () => {
      await api.hydrateStorage();
      if (api.hasSessionTokens()) {
        if (isNative() && isBiometricUnlockEnabled()) {
          const verified = await promptBiometricUnlock();
          if (!verified) {
            setLoading(false);
            void hideNativeSplash();
            return;
          }
        }
        const cachedUser = api.getCachedUser();
        if (cachedUser && (cachedUser.role === 'doctor' || cachedUser.role === 'admin')) {
          setUser(cachedUser);
          setCurrentLang(cachedUser.preferredLang || 'en');
          if (cachedUser.role === 'admin') {
            setIsAdminRoute(true);
          }
          setLoading(false);
          void hideNativeSplash();
          await refreshMe();
          return;
        }
        await refreshMe();
      }
      setLoading(false);
      void hideNativeSplash();
    };

    checkAuth();
  }, []);

  useEffect(() => {
    let backgroundedAt: number | null = null;
    const unsubscribe = subscribeAppState(async (isActive) => {
      if (!isActive) {
        backgroundedAt = Date.now();
        return;
      }
      if (
        backgroundedAt &&
        Date.now() - backgroundedAt > 5 * 60 * 1000 &&
        user &&
        isBiometricUnlockEnabled()
      ) {
        const verified = await promptBiometricUnlock('Re-verify identity to resume session');
        if (!verified) {
          setUser(null);
        }
      }
      backgroundedAt = null;
    });
    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void initPushNotifications();
    const onDeepLink = (e: Event) => {
      const detail = (e as CustomEvent<{ consultationId?: string | null; tab?: DoctorNavTab }>).detail;
      if (detail?.consultationId) {
        setTargetConsultationId(detail.consultationId);
        setActiveTab('consultations');
      } else if (detail?.tab) {
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener('electropathy:navigate-deep-link', onDeepLink);
    return () => window.removeEventListener('electropathy:navigate-deep-link', onDeepLink);
  }, [user]);

  useEffect(() => {
    if (!reconnecting) return;
    const timer = window.setInterval(() => {
      if (api.hasSessionTokens()) {
        void refreshMe();
      } else {
        setReconnecting(false);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [reconnecting]);

  const handleDoctorLoginSuccess = (authenticatedUser: User) => {
    if (authenticatedUser.role !== 'doctor' && authenticatedUser.role !== 'admin') {
      return;
    }
    setUser(authenticatedUser);
    setCurrentLang(authenticatedUser.preferredLang || 'en');
    if (authenticatedUser.role === 'admin') {
      setIsAdminRoute(true);
    } else {
      setActiveTab('overview');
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
    setActiveTab('overview');
    setTargetPatientId(null);
    setTargetConsultationId(null);
    setTargetAiConvId(null);
  };

  const handleExitAdmin = () => {
    setIsAdminRoute(false);
    setUser((prev) => (prev?.role === 'admin' ? null : prev));
    setActiveTab('overview');
    if (
      window.location.pathname === '/admin' ||
      window.location.search.includes('admin') ||
      window.location.hash === '#admin'
    ) {
      window.history.pushState({}, '', '/');
    }
  };

  if (loading) {
    const langNow = currentLang === 'hi' ? 'hi' : currentLang === 'mr' ? 'mr' : 'en';
    const loadingMsg =
      langNow === 'hi'
        ? 'इलेक्ट्रोपैथी एआई कार्यक्षेत्र लोड हो रहा है...'
        : langNow === 'mr'
          ? 'इलेक्ट्रोपॅथी एआय कार्यक्षेत्र लोड होत आहे...'
          : 'Loading Electropathy AI Workspace...';
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '14px', background: 'var(--bg-page)' }}>
        <img
          src="/logo.png"
          alt="Electropathy AI"
          style={{ width: '96px', height: '91px', padding: '6px', borderRadius: '18px', objectFit: 'contain', backgroundColor: '#08142E', boxShadow: '0 8px 24px rgba(8, 20, 46, 0.16)' }}
        />
        <div className="font-editorial" style={{ color: 'var(--primary)', fontWeight: 600, fontSize: '1.05rem' }}>{loadingMsg}</div>
      </div>
    );
  }

  const isDoctorPendingOrSuspended =
    user && user.role === 'doctor' && user.doctorProfile?.verificationStatus !== 'verified';

  return (
    <ThemeProvider>
      <LanguageProvider initialLang={currentLang as Language} onLanguageChanged={(lang) => setCurrentLang(lang)}>
        {isAdminRoute || user?.role === 'admin' ? (
          <Suspense fallback={<div style={{ padding: 28, color: '#0B2D3E', fontWeight: 600 }}>Loading Admin Dashboard...</div>}>
            <AdminPortal onBackToApp={handleExitAdmin} />
          </Suspense>
        ) : !user && reconnecting ? (
          <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', background: 'var(--bg-page)' }}>
            <div className="theme-card" style={{ maxWidth: '460px', width: '100%', background: 'var(--bg-surface)', borderRadius: '18px', border: '1px solid var(--border-light)', padding: '28px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <img
                src="/logo.png"
                alt="ElectropathyAI"
                style={{ width: '72px', height: '68px', padding: '4px', borderRadius: '14px', objectFit: 'contain', backgroundColor: '#08142E', margin: '0 auto' }}
              />
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {currentLang === 'hi'
                  ? 'सर्वर से पुनः कनेक्ट हो रहा है...'
                  : currentLang === 'mr'
                    ? 'सर्व्हरशी पुन्हा जोडले जात आहे...'
                    : 'Reconnecting to ElectropathyAI...'}
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {currentLang === 'hi'
                  ? 'आपका सत्र सुरक्षित है। जैसे ही सर्वर उपलब्ध होगा, आपका खाता अपने आप खुल जाएगा।'
                  : currentLang === 'mr'
                    ? 'तुमचे सत्र सुरक्षित आहे. सर्व्हर उपलब्ध होताच तुमचे खाते आपोआप उघडेल.'
                    : 'Your login session is preserved. We will restore your workspace automatically as soon as the server responds.'}
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => void refreshMe()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontWeight: 700, cursor: 'pointer' }}
                >
                  <RefreshCw size={14} /> {currentLang === 'hi' ? 'पुनः प्रयास करें' : currentLang === 'mr' ? 'पुन्हा प्रयत्न करा' : 'Retry'}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
                >
                  <LogOut size={14} /> {currentLang === 'hi' ? 'साइन आउट' : currentLang === 'mr' ? 'साइन आउट' : 'Sign Out'}
                </button>
              </div>
            </div>
          </div>
        ) : !user ? (
          <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <Navbar
              currentLang={currentLang}
              onLanguageChange={(lang) => setCurrentLang(lang)}
            />
            <main style={{ flex: 1, padding: '8px 16px 0' }}>
              <LoginModal onSuccess={handleDoctorLoginSuccess} onAdminSuccess={handleAdminSuccess} />
            </main>
            <MedicalDisclaimer compact />
          </div>
        ) : isDoctorPendingOrSuspended ? (
          <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', background: 'var(--bg-page)' }}>
            <div className="theme-card" style={{ maxWidth: '500px', width: '100%', background: 'var(--bg-surface)', borderRadius: '18px', border: '1px solid var(--border-light)', padding: '28px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <img
                src="/logo.png"
                alt="Electropathy AI"
                style={{ width: '76px', height: '72px', padding: '4px', borderRadius: '14px', objectFit: 'contain', backgroundColor: '#08142E', margin: '0 auto 2px' }}
              />
              <ShieldAlert size={34} color={user.doctorProfile?.verificationStatus === 'suspended' ? '#DC2626' : '#D97706'} style={{ margin: '0 auto' }} />
              <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800 }}>
                {user.doctorProfile?.verificationStatus === 'suspended'
                  ? currentLang === 'hi'
                    ? 'क्लिनिकल खाता निलंबित है'
                    : currentLang === 'mr'
                      ? 'क्लिनिकल खाते निलंबित आहे'
                      : 'Clinical Account Suspended'
                  : currentLang === 'hi'
                    ? 'चिकित्सक खाता सत्यापन की प्रतीक्षा में'
                    : currentLang === 'mr'
                      ? 'डॉक्टर खाते पडताळणीच्या प्रतीक्षेत आहे'
                      : 'Doctor Account Awaiting Verification'}
              </h2>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {user.doctorProfile?.verificationStatus === 'suspended'
                  ? currentLang === 'hi'
                    ? 'एडमिनिस्ट्रेटर द्वारा आपकी क्लिनिकल पहुंच अस्थायी रूप से निलंबित कर दी गई है। सहायता के लिए क्लिनिक एडमिन से संपर्क करें।'
                    : currentLang === 'mr'
                      ? 'अ‍ॅडमिनिस्ट्रेटरने तुमचा क्लिनिकल प्रवेश तात्पुरता निलंबित केला आहे. कृपया क्लिनिक अ‍ॅडमिनशी संपर्क साधा.'
                      : 'Your practitioner access has been temporarily suspended by an Administrator. Please contact your clinic administrator for assistance.'
                  : currentLang === 'hi'
                    ? 'साइन इन करने के लिए धन्यवाद। क्लिनिकल टूल्स और रोगी रिकॉर्ड अनलॉक होने से पहले आपके चिकित्सा पंजीकरण की एडमिन द्वारा समीक्षा की जा रही है।'
                    : currentLang === 'mr'
                      ? 'साइन इन केल्याबद्दल धन्यवाद. क्लिनिकल टूल्स आणि रुग्ण नोंदी अनलॉक करण्यापूर्वी अ‍ॅडमिनकडून तुमच्या वैद्यकीय नोंदणीची पडताळणी सुरू आहे.'
                      : 'Thank you for signing in. Your medical registration credentials are currently awaiting Administrator verification before clinical tools and patient records can be unlocked.'}
              </p>
              <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-page)', fontSize: '0.8rem', textAlign: 'left' }}>
                <div><strong>{currentLang === 'hi' ? 'नाम:' : currentLang === 'mr' ? 'नाव:' : 'Name:'}</strong> {user.fullName || 'Clinician'}</div>
                <div><strong>{currentLang === 'hi' ? 'ईमेल:' : currentLang === 'mr' ? 'ईमेल:' : 'Email:'}</strong> {user.email || '—'}</div>
                <div><strong>{currentLang === 'hi' ? 'पंजीकरण संख्या:' : currentLang === 'mr' ? 'नोंदणी क्रमांक:' : 'Registration No:'}</strong> {user.doctorProfile?.registrationNo || 'Pending review'}</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => refreshMe()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontWeight: 700, cursor: 'pointer' }}
                >
                  <RefreshCw size={14} /> {currentLang === 'hi' ? 'अनुमोदन स्थिति जांचें' : currentLang === 'mr' ? 'मंजुरी स्थिती तपासा' : 'Check Approval Status'}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
                >
                  <LogOut size={14} /> {currentLang === 'hi' ? 'साइन आउट' : currentLang === 'mr' ? 'साइन आउट' : 'Sign Out'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ flex: 1, display: 'flex' }} className="doctor-shell">
              <ClinicalSidebar
                user={user}
                activeTab={activeTab}
                onSelectTab={(tab) => {
                  setActiveTab(tab);
                  if (tab !== 'patients') {
                    setTargetPatientId(null);
                    setTargetPatientTab(undefined);
                  }
                  if (tab !== 'consultations') setTargetConsultationId(null);
                }}
                onOpenProfileSection={(section) => {
                  setProfileSection(section);
                  setActiveTab('settings');
                }}
                onLogout={handleLogout}
                onLanguageChange={(lang) => setCurrentLang(lang)}
              />

              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <header
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 30,
                    background: 'var(--bg-surface)',
                    borderBottom: '1px solid var(--border-light)',
                    padding: '8px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div className="hide-on-mobile" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {user.doctorProfile?.clinicName || (currentLang === 'hi' ? 'चिकित्सक क्लिनिकल कार्यक्षेत्र' : currentLang === 'mr' ? 'डॉक्टर क्लिनिकल कार्यक्षेत्र' : 'Doctor Clinical Workspace')}
                  </div>
                  <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {reconnecting && (
                      <button
                        type="button"
                        onClick={() => void refreshMe()}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '4px 10px',
                          borderRadius: '999px',
                          border: '1px solid #F59E0B',
                          background: '#FEF3C7',
                          color: '#92400E',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <RefreshCw size={12} />
                        <span>{currentLang === 'hi' ? 'पुनः कनेक्ट हो रहा है…' : currentLang === 'mr' ? 'पुन्हा जोडत आहे…' : 'Reconnecting…'}</span>
                      </button>
                    )}
                    <ServiceStatusBar compact />
                  </div>
                </header>
                <main style={{ flex: 1, padding: '20px' }}>
                  <Suspense fallback={<div style={{ padding: 28, color: '#0B2D3E', fontWeight: 600 }}>Loading section...</div>}>
                    {activeTab === 'overview' && (
                      <DoctorDashboard
                        user={user}
                        onNavigateTab={(tab) => setActiveTab(tab)}
                        onOpenPatientProfile={(pid) => {
                          setTargetPatientId(pid);
                          setTargetPatientTab(undefined);
                          setActiveTab('patients');
                        }}
                        onOpenConsultationId={(cid) => {
                          setTargetConsultationId(cid);
                          setActiveTab('consultations');
                        }}
                        onOpenAiConversation={(convId, pid, cid) => {
                          setTargetAiConvId(convId);
                          setTargetPatientId(pid || null);
                          setTargetConsultationId(cid || null);
                          setActiveTab('ai_assistant');
                        }}
                      />
                    )}
                    {activeTab === 'ai_assistant' && (
                      <DoctorAiAssistantPage
                        initialConversationId={targetAiConvId}
                        initialPatientId={targetPatientId}
                        initialConsultationId={targetConsultationId}
                        onClearInitial={() => {
                          setTargetAiConvId(null);
                          setTargetConsultationId(null);
                        }}
                      />
                    )}
                    {activeTab === 'patients' && (
                      <DoctorPatientsDirectory
                        initialPatientId={targetPatientId}
                        initialProfileTab={targetPatientTab}
                        onClearInitial={() => {
                          setTargetPatientId(null);
                          setTargetPatientTab(undefined);
                        }}
                        onAskAiAboutPatient={(pid, cid) => {
                          setTargetPatientId(pid);
                          setTargetConsultationId(cid || null);
                          setTargetAiConvId(null);
                          setActiveTab('ai_assistant');
                        }}
                      />
                    )}
                    {activeTab === 'consultations' && (
                      <DoctorConsultationsPage
                        initialConsultationId={targetConsultationId}
                        onClearInitial={() => setTargetConsultationId(null)}
                      />
                    )}
                    {activeTab === 'appointments' && (
                      <DoctorAppointmentsPage
                        onOpenConsultation={(cid) => {
                          setTargetConsultationId(cid);
                          setActiveTab('consultations');
                        }}
                      />
                    )}
                    {activeTab === 'library' && <DoctorMedicalLibraryPage user={user} />}
                    {activeTab === 'settings' && (
                      <DoctorSettingsPage
                        user={user}
                        initialSection={profileSection}
                        onUserUpdated={(updated) => {
                          setUser(updated);
                          setCurrentLang(updated.preferredLang || 'en');
                        }}
                      />
                    )}
                  </Suspense>
                </main>

                <MedicalDisclaimer compact />
              </div>
            </div>
          </div>
        )}
      </LanguageProvider>
    </ThemeProvider>
  );
}
