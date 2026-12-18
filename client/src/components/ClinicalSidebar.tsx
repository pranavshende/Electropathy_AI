import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  MessageSquareHeart,
  Users,
  Stethoscope,
  CalendarClock,
  BookOpen,
  User as UserIcon,
  Building2,
  Languages,
  Sun,
  Moon,
  ShieldCheck,
  Lock,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Menu,
  X,
} from 'lucide-react';
import { User } from '../types';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';
import { impactLight } from '../native/haptics';

export type DoctorNavTab =
  | 'overview'
  | 'ai_assistant'
  | 'patients'
  | 'consultations'
  | 'appointments'
  | 'library'
  | 'settings';

export type DoctorProfileSection = 'profile' | 'clinic' | 'security' | 'password';

interface ClinicalSidebarProps {
  user: User;
  activeTab: DoctorNavTab;
  onSelectTab: (tab: DoctorNavTab) => void;
  onOpenProfileSection: (section: DoctorProfileSection) => void;
  onLogout: () => void;
  onLanguageChange: (lang: string) => void;
}

// Exactly 6 primary Doctor navigation destinations per approved Phase 2 architecture
const PRIMARY_NAV_ITEMS: Array<{ id: Exclude<DoctorNavTab, 'settings'>; label: string; icon: any }> = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ai_assistant', label: 'AI Assistant', icon: MessageSquareHeart },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'consultations', label: 'Consultations', icon: Stethoscope },
  { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  { id: 'library', label: 'Medical Library', icon: BookOpen },
];

export const ClinicalSidebar: React.FC<ClinicalSidebarProps> = ({
  user,
  activeTab,
  onSelectTab,
  onOpenProfileSection,
  onLogout,
  onLanguageChange,
}) => {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t, tr } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLangChange = (val: Language) => {
    setLanguage(val);
    onLanguageChange(val);
  };

  const handleSelect = (tab: DoctorNavTab) => {
    void impactLight();
    onSelectTab(tab);
    setMobileOpen(false);
    setProfileMenuOpen(false);
  };

  const openSection = (section: DoctorProfileSection) => {
    onOpenProfileSection(section);
    setProfileMenuOpen(false);
    setMobileOpen(false);
  };

  const initials =
    (user.fullName || 'Doctor')
      .replace(/^Dr\.?\s*/i, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'DR';

  const profileMenuPanel = (isMobileDrawer: boolean) => (
    <div
      role="menu"
      aria-label="Doctor profile menu"
      style={{
        position: isMobileDrawer ? 'static' : 'absolute',
        bottom: isMobileDrawer ? undefined : '100%',
        left: isMobileDrawer ? undefined : 0,
        right: isMobileDrawer ? undefined : 0,
        marginBottom: '8px',
        background: '#103A4F',
        border: '1px solid rgba(255,255,255,0.16)',
        borderRadius: '12px',
        padding: '8px',
        boxShadow: '0 14px 32px rgba(0, 0, 0, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        zIndex: 60,
        minWidth: collapsed && !isMobileDrawer ? '220px' : undefined,
      }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => openSection('profile')}
        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#F1F5F9', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
      >
        <UserIcon size={14} color="#5EEAD4" />
        <span>{tr('My Profile', 'मेरी प्रोफ़ाइल', 'माझी प्रोफाइल')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => openSection('clinic')}
        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#F1F5F9', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
      >
        <Building2 size={14} color="#5EEAD4" />
        <span>{tr('Clinic Information', 'क्लिनिक जानकारी', 'क्लिनिक माहिती')}</span>
      </button>

      <div style={{ padding: '6px 10px', display: 'flex', flexDirection: 'column', gap: '5px', borderTop: '1px solid rgba(255,255,255,0.08)', borderBottom: '1px solid rgba(255,255,255,0.08)', margin: '2px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: '#CBD5E1', fontWeight: 600 }}>
          <Languages size={13} color="#5EEAD4" />
          <span>{tr('Language', 'भाषा', 'भाषा')}</span>
        </div>
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.08)', padding: '2px', borderRadius: '7px' }}>
          {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => handleLangChange(lang)}
              style={{
                flex: 1,
                border: 'none',
                borderRadius: '5px',
                padding: '4px 0',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: language === lang ? '#157A8C' : 'transparent',
                color: language === lang ? '#FFFFFF' : '#94A3B8',
              }}
            >
              {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मरा'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          style={{
            marginTop: '2px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 8px',
            borderRadius: '7px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: '#F1F5F9',
            fontSize: '0.74rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {theme === 'dark' ? <Sun size={13} color="#FDE047" /> : <Moon size={13} color="#BAE6FD" />}
            <span>{tr('Appearance', 'थीम', 'थीम')}</span>
          </span>
          <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
            {theme === 'dark' ? tr('Dark', 'डार्क', 'गडद') : tr('Light', 'लाइट', 'प्रकाशमान')}
          </span>
        </button>
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => openSection('security')}
        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#F1F5F9', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
      >
        <ShieldCheck size={14} color="#5EEAD4" />
        <span>{tr('Account Security', 'खाता सुरक्षा', 'खाते सुरक्षा')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => openSection('password')}
        style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#F1F5F9', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}
      >
        <Lock size={14} color="#5EEAD4" />
        <span>{tr('Change Password', 'पासवर्ड बदलें', 'पासवर्ड बदला')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setProfileMenuOpen(false);
          setMobileOpen(false);
          onLogout();
        }}
        style={{
          marginTop: '2px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          paddingTop: '8px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '7px 10px',
          borderRadius: '8px',
          border: 'none',
          background: 'rgba(239, 68, 68, 0.12)',
          color: '#FCA5A5',
          fontSize: '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <LogOut size={14} />
        <span>{t.common.signOut}</span>
      </button>
    </div>
  );

  const sidebarContent = (isMobileDrawer = false) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        height: '100%',
        padding: isMobileDrawer ? '20px 14px' : '18px 12px',
        color: '#E2E8F0',
      }}
    >
      <div>
        {/* Brand Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed && !isMobileDrawer ? 'center' : 'space-between',
            padding: '4px 6px',
            marginBottom: '22px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '9px',
                background: '#08142E',
                border: '1px solid rgba(255,255,255,0.16)',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <img src="/logo-mark.png" alt="Electropathy AI Logo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </div>
            {(!collapsed || isMobileDrawer) && (
              <div style={{ overflow: 'hidden' }}>
                <div className="font-editorial" style={{ fontWeight: 600, fontSize: '1.08rem', color: '#F8FAFC', whiteSpace: 'nowrap', letterSpacing: '-0.01em' }}>
                  {t.common.appTitle}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#93A1B1', fontWeight: 500, letterSpacing: '0.03em' }}>{t.nav.workspace}</div>
              </div>
            )}
          </div>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                background: 'rgba(255,255,255,0.08)',
                border: 'none',
                borderRadius: '8px',
                width: '26px',
                height: '26px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#CBD5E1',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            </button>
          )}
        </div>

        {/* 6 Primary Navigation Links */}
        <nav aria-label="Doctor navigation" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const label = t.nav[item.id];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed && !isMobileDrawer ? label : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed && !isMobileDrawer ? 'center' : 'flex-start',
                  gap: '10px',
                  padding: collapsed && !isMobileDrawer ? '10px' : '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  borderLeft: !collapsed || isMobileDrawer ? `2.5px solid ${active ? '#5EEAD4' : 'transparent'}` : 'none',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 600 : 400,
                  background: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                  color: active ? '#FFFFFF' : '#B4C0CC',
                  textAlign: 'left',
                  transition: 'background 0.15s ease, color 0.15s ease',
                  width: '100%',
                }}
              >
                <Icon size={16} style={{ flexShrink: 0, color: active ? '#5EEAD4' : 'currentColor', opacity: active ? 1 : 0.8 }} />
                {(!collapsed || isMobileDrawer) && <span style={{ whiteSpace: 'nowrap' }}>{label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Doctor Profile Menu Anchor */}
      <div
        ref={!isMobileDrawer ? menuRef : undefined}
        style={{
          position: 'relative',
          borderTop: '1px solid rgba(255,255,255,0.1)',
          paddingTop: '12px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {profileMenuOpen && profileMenuPanel(isMobileDrawer)}

        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={profileMenuOpen}
          onClick={() => setProfileMenuOpen((o) => !o)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed && !isMobileDrawer ? 'center' : 'space-between',
            gap: '10px',
            padding: '8px',
            borderRadius: '10px',
            border: profileMenuOpen ? '1px solid #157A8C' : '1px solid rgba(255,255,255,0.1)',
            background: activeTab === 'settings' ? 'rgba(21,122,140,0.35)' : 'rgba(255,255,255,0.06)',
            cursor: 'pointer',
            width: '100%',
            color: '#FFFFFF',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            {user.profilePhotoUrl ? (
              <img
                src={user.profilePhotoUrl}
                alt={user.fullName || 'Doctor'}
                style={{ width: '32px', height: '32px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: '#1E4E68',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
            )}
            {(!collapsed || isMobileDrawer) && (
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.fullName || 'Doctor'}
                </div>
                <div style={{ fontSize: '0.68rem', color: '#94A3B8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.doctorProfile?.clinicName || tr('Profile & Preferences', 'प्रोफ़ाइल व प्राथमिकताएं', 'प्रोफाइल व प्राधान्ये')}
                </div>
              </div>
            )}
          </div>
          {(!collapsed || isMobileDrawer) && <ChevronUp size={15} color="#94A3B8" />}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className="hide-on-mobile"
        style={{
          width: collapsed ? '72px' : '236px',
          flexShrink: 0,
          background: '#111C26',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          height: '100vh',
          maxHeight: '100vh',
          alignSelf: 'flex-start',
          position: 'sticky',
          top: 0,
          overflowY: 'auto',
          transition: 'width 0.18s ease',
          zIndex: 20,
        }}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Top Header & Slide-Over Navigation Drawer */}
      <div
        className="hide-on-desktop"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: '#111C26',
          color: '#FFFFFF',
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '8px',
              padding: '6px',
              color: '#FFFFFF',
              cursor: 'pointer',
              display: 'flex',
            }}
          >
            <Menu size={20} />
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img
              src="/logo-mark.png"
              alt="Electropathy AI"
              style={{ width: '28px', height: '28px', borderRadius: '7px', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.16)' }}
            />
            <div className="font-editorial" style={{ fontWeight: 700, fontSize: '1rem', color: '#F8FAFC' }}>{t.common.appTitle}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => handleSelect('ai_assistant')}
            style={{
              background: '#0F4C5C',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.nav.ai_assistant}
          </button>
          <button
            type="button"
            aria-label="Open profile menu"
            onClick={() => {
              setMobileOpen(true);
              setProfileMenuOpen(true);
            }}
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.2)',
              background: '#1E4E68',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.72rem',
              cursor: 'pointer',
            }}
          >
            {initials}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            display: 'flex',
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
          }}
          onClick={() => setMobileOpen(false)}
        >
          <div
            style={{ width: '264px', background: '#111C26', height: '100%', position: 'relative', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                width: '44px',
                height: '44px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(255,255,255,0.12)',
                border: 'none',
                borderRadius: '10px',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
            {sidebarContent(true)}
          </div>
        </div>
      )}

      {/* Handy Sticky Mobile Bottom Navigation Bar (360px+ thumb-friendly) */}
      <nav
        aria-label="Mobile quick navigation"
        className="hide-on-desktop mobile-bottom-bar"
      >
        {[
          { id: 'overview' as const, label: tr('Home', 'होम', 'होम'), icon: LayoutDashboard },
          { id: 'ai_assistant' as const, label: tr('AI', 'एआई', 'एआय'), icon: MessageSquareHeart },
          { id: 'patients' as const, label: tr('Patients', 'रोगी', 'रुग्ण'), icon: Users },
          { id: 'consultations' as const, label: tr('Visits', 'परामर्श', 'भेटी'), icon: Stethoscope },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`mobile-bottom-btn ${active ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            void impactLight();
            setMobileOpen(true);
          }}
          className={`mobile-bottom-btn ${mobileOpen || activeTab === 'appointments' || activeTab === 'library' || activeTab === 'settings' ? 'active' : ''}`}
        >
          <Menu size={18} />
          <span>{tr('More', 'अधिक', 'इतर')}</span>
        </button>
      </nav>
    </>
  );
};
