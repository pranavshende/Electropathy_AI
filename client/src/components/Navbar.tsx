import React from 'react';
import { Activity, Stethoscope } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';

interface NavbarProps {
  currentLang: string;
  onLanguageChange: (lang: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentLang, onLanguageChange }) => {
  const { language, setLanguage } = useTranslation();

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
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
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

            <span className="nav-badge-pill">Clinical Workspace</span>
          </div>
        </div>

        {/* Access Notice */}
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

        {/* Language Selector */}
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
        </div>
      </div>
    </header>
  );
};
