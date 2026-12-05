import React from 'react';
import { User } from '../types';
import { Activity, Stethoscope, ShieldCheck, LogOut, Brain, Users, LayoutDashboard } from 'lucide-react';
import { formatDisplayPhone } from '../utils/phone';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';

interface NavbarProps {
  user: User | null;
  currentLang: string;
  onLanguageChange: (lang: string) => void;
  onLogout: () => void;
  activeTab: 'dashboard' | 'copilot' | 'patients';
  onTabChange: (tab: 'dashboard' | 'copilot' | 'patients') => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  currentLang,
  onLanguageChange,
  onLogout,
  activeTab,
  onTabChange,
}) => {
  const { t, language, setLanguage } = useTranslation();

  const handleLangSelect = (lang: Language) => {
    setLanguage(lang);
    onLanguageChange(lang);
  };

  const activeLanguage = (language || currentLang || 'en') as Language;

  return (
    <header className="nav-header">
      <div className="nav-capsule">
        {/* Brand Logo */}
        <div
          onClick={() => onTabChange('dashboard')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            cursor: 'pointer',
            flexShrink: 0,
            userSelect: 'none',
          }}
        >
          <div className="nav-logo-icon">
            <Activity size={18} />
            <span
              style={{
                position: 'absolute',
                bottom: '-1px',
                right: '-1px',
                width: '9px',
                height: '9px',
                borderRadius: '50%',
                backgroundColor: '#10B981',
                border: '1.5px solid #FFFFFF',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="nav-logo-text">
              {activeLanguage === 'hi' ? 'इलेक्ट्रोपैथी' : activeLanguage === 'mr' ? 'इलेक्ट्रोपॅथी' : 'Electropathy'}
              <span
                style={{
                  background: 'linear-gradient(135deg, #0284C7 0%, #00A896 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                {activeLanguage === 'en' ? 'AI' : ' एआई'}
              </span>
            </span>

            <span className="nav-badge-pill">Clinical CDSS</span>
          </div>
        </div>

        {/* Doctor Clinical Workspace Tabs */}
        {user && user.role === 'doctor' ? (
          <nav
            className="hide-on-mobile"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              backgroundColor: 'rgba(241, 245, 249, 0.9)',
              padding: '3px',
              borderRadius: '999px',
              border: '1px solid rgba(226, 232, 240, 0.8)',
            }}
          >
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className="medical-pill-btn"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderRadius: '999px',
                padding: '6px 14px',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                backgroundColor: activeTab === 'dashboard' ? '#090D16' : 'transparent',
                color: activeTab === 'dashboard' ? '#FFFFFF' : '#475569',
                boxShadow: activeTab === 'dashboard' ? '0 2px 8px rgba(9, 13, 22, 0.2)' : 'none',
              }}
            >
              <LayoutDashboard size={14} color={activeTab === 'dashboard' ? '#38BDF8' : '#64748B'} />
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('copilot')}
              className="medical-pill-btn"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderRadius: '999px',
                padding: '6px 14px',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                backgroundColor: activeTab === 'copilot' ? '#090D16' : 'transparent',
                color: activeTab === 'copilot' ? '#FFFFFF' : '#475569',
                boxShadow: activeTab === 'copilot' ? '0 2px 8px rgba(9, 13, 22, 0.2)' : 'none',
              }}
            >
              <Brain size={14} color={activeTab === 'copilot' ? '#38BDF8' : '#64748B'} />
              <span>Clinical Copilot</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('patients')}
              className="medical-pill-btn"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderRadius: '999px',
                padding: '6px 14px',
                fontSize: '0.76rem',
                fontWeight: 800,
                cursor: 'pointer',
                border: 'none',
                backgroundColor: activeTab === 'patients' ? '#090D16' : 'transparent',
                color: activeTab === 'patients' ? '#FFFFFF' : '#475569',
                boxShadow: activeTab === 'patients' ? '0 2px 8px rgba(9, 13, 22, 0.2)' : 'none',
              }}
            >
              <Users size={14} color={activeTab === 'patients' ? '#38BDF8' : '#64748B'} />
              <span>Patient Records</span>
            </button>
          </nav>
        ) : (
          <div className="hide-on-mobile" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                borderRadius: '999px',
                backgroundColor: 'rgba(240, 249, 255, 0.9)',
                border: '1px solid #BAE6FD',
                padding: '5px 12px',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#0369A1',
              }}
            >
              <Stethoscope size={12} color="#0284C7" />
              <span>Authorized Doctors &amp; Admins Only</span>
            </div>
          </div>
        )}

        {/* Language Selector & Clinician Profile */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <div className="nav-lang-switcher">
            {(['en', 'hi', 'mr'] as const).map((lang) => {
              const isSelected = activeLanguage === lang;
              const label = lang === 'en' ? 'English' : lang === 'hi' ? 'हिन्दी' : 'मराठी';
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => handleLangSelect(lang)}
                  className={`nav-lang-btn ${isSelected ? 'active' : ''}`}
                  title={label}
                >
                  {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिं' : 'मरा'}
                </button>
              );
            })}
          </div>

          {user && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '999px',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  padding: '3px 10px 3px 4px',
                }}
              >
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #0284C7 0%, #00A896 100%)',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {user.role === 'admin' ? <ShieldCheck size={14} /> : <Stethoscope size={14} />}
                </div>
                <div className="hide-on-mobile" style={{ textAlign: 'left', lineHeight: 1.15 }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#090D16' }}>
                    {user.fullName || formatDisplayPhone(user.mobileNumber)}
                  </div>
                  <div style={{ fontSize: '0.62rem', fontWeight: 700, color: '#059669' }}>
                    {user.role === 'admin' ? 'System Administrator' : 'Verified Practitioner'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                title={t.common.signOut}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: '1px solid rgba(203, 213, 225, 0.8)',
                  backgroundColor: '#FFFFFF',
                  color: '#64748B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
