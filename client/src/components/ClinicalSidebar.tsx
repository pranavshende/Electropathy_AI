import React, { useState } from 'react';
import {
  LayoutDashboard,
  MessageSquareHeart,
  Users,
  Stethoscope,
  History,
  CalendarClock,
  BookOpen,
  Settings,
  Sun,
  Moon,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Activity,
} from 'lucide-react';
import { User } from '../types';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';

export type DoctorNavTab =
  | 'overview'
  | 'ai_assistant'
  | 'patients'
  | 'consultations'
  | 'history'
  | 'appointments'
  | 'library'
  | 'settings';

interface ClinicalSidebarProps {
  user: User;
  activeTab: DoctorNavTab;
  onSelectTab: (tab: DoctorNavTab) => void;
  onLogout: () => void;
  onLanguageChange: (lang: string) => void;
}

const NAV_ITEMS: Array<{ id: DoctorNavTab; label: string; icon: any }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ai_assistant', label: 'AI Assistant', icon: MessageSquareHeart },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'consultations', label: 'Consultations', icon: Stethoscope },
  { id: 'history', label: 'Patient History', icon: History },
  { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  { id: 'library', label: 'Medical Library', icon: BookOpen },
  { id: 'settings', label: 'My Profile & Settings', icon: Settings },
];

export const ClinicalSidebar: React.FC<ClinicalSidebarProps> = ({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onLanguageChange,
}) => {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useTranslation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLangChange = (val: Language) => {
    setLanguage(val);
    onLanguageChange(val);
  };

  const handleSelect = (tab: DoctorNavTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const initials = (user.fullName || 'Doctor')
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'DR';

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
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: '#0D9488',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Activity size={18} />
            </div>
            {(!collapsed || isMobileDrawer) && (
              <div style={{ overflow: 'hidden' }}>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#FFFFFF', whiteSpace: 'nowrap' }}>
                  Electropathy AI
                </div>
                <div style={{ fontSize: '0.7rem', color: '#94A3B8', fontWeight: 500 }}>Doctor workspace</div>
              </div>
            )}
          </div>

          {!isMobileDrawer && (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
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

        {/* Navigation Links */}
        <nav aria-label="Doctor navigation" style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed && !isMobileDrawer ? item.label : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: collapsed && !isMobileDrawer ? 'center' : 'flex-start',
                  gap: '10px',
                  padding: collapsed && !isMobileDrawer ? '10px' : '10px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 700 : 500,
                  background: active ? '#157A8C' : 'transparent',
                  color: active ? '#FFFFFF' : '#CBD5E1',
                  textAlign: 'left',
                  transition: 'background 0.15s ease, color 0.15s ease',
                  width: '100%',
                }}
              >
                <Icon size={17} style={{ flexShrink: 0, opacity: active ? 1 : 0.85 }} />
                {(!collapsed || isMobileDrawer) && <span style={{ whiteSpace: 'nowrap' }}>{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls + Doctor Badge + Sign Out */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '12px' }}>
        {(!collapsed || isMobileDrawer) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', background: 'rgba(255,255,255,0.08)', padding: '2px', borderRadius: '8px', flex: 1 }}>
              {(['en', 'hi', 'mr'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLangChange(lang)}
                  style={{
                    flex: 1,
                    border: 'none',
                    borderRadius: '6px',
                    padding: '4px 0',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: language === lang ? '#157A8C' : 'transparent',
                    color: language === lang ? '#FFFFFF' : '#94A3B8',
                  }}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              style={{
                width: '32px',
                height: '28px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.14)',
                background: 'rgba(255,255,255,0.06)',
                color: '#E2E8F0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          </div>
        )}

        {(!collapsed || isMobileDrawer) && (
          <div
            onClick={() => handleSelect('settings')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px',
              borderRadius: '10px',
              background: 'rgba(255,255,255,0.06)',
              cursor: 'pointer',
            }}
          >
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
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.fullName || 'Doctor'}
              </div>
              <div style={{ fontSize: '0.68rem', color: '#94A3B8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.doctorProfile?.clinicName || 'Verified Clinician'}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onLogout}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed && !isMobileDrawer ? 'center' : 'flex-start',
            gap: '8px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.05)',
            color: '#FCA5A5',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: 'pointer',
            width: '100%',
          }}
        >
          <LogOut size={15} />
          {(!collapsed || isMobileDrawer) && <span>Sign out</span>}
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
          width: collapsed ? '74px' : '240px',
          flexShrink: 0,
          background: '#0B2D3E',
          minHeight: '100vh',
          position: 'sticky',
          top: 0,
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
          background: '#0B2D3E',
          color: '#FFFFFF',
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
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
          <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>Electropathy AI</div>
        </div>
        <button
          type="button"
          onClick={() => handleSelect('ai_assistant')}
          style={{
            background: '#157A8C',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            padding: '6px 10px',
            fontSize: '0.75rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          AI Assistant
        </button>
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
            style={{ width: '260px', background: '#0B2D3E', height: '100%', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              style={{
                position: 'absolute',
                top: '14px',
                right: '12px',
                background: 'rgba(255,255,255,0.12)',
                border: 'none',
                borderRadius: '8px',
                padding: '5px',
                color: '#FFFFFF',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
