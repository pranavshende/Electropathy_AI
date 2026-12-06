import React from 'react';
import { Stethoscope, Sun, Moon } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';
import { useTheme } from './ThemeContext';

interface NavbarProps {
  currentLang: string;
  onLanguageChange: (lang: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentLang, onLanguageChange }) => {
  const { language, setLanguage, t, tr } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const handleLangSelect = (lang: Language) => {
    setLanguage(lang);
    onLanguageChange(lang);
  };

  const activeLanguage = (language || currentLang || 'en') as Language;

  return (
    <header className="nav-header">
      <div className="nav-capsule">
        {/* Classic Brand Wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0, userSelect: 'none' }}>
          <div className="nav-logo-icon">
            <img src="/logo-mark.png" alt="Electropathy AI Logo" />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="nav-logo-text">
              {activeLanguage === 'hi' ? 'इलेक्ट्रोपैथी' : activeLanguage === 'mr' ? 'इलेक्ट्रोपॅथी' : 'Electropathy'}{' '}
              <span style={{ color: 'var(--primary)' }}>
                {activeLanguage === 'hi' ? 'एआई' : activeLanguage === 'mr' ? 'एआय' : 'AI'}
              </span>
            </span>

            <span className="nav-badge-pill">{t.nav.workspace}</span>
          </div>
        </div>

        {/* Access Notice */}
        <div className="hide-on-mobile" style={{ alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.74rem',
              fontWeight: 500,
              color: 'var(--text-muted)',
            }}
          >
            <Stethoscope size={13} color="#0F4C5C" />
            <span>{tr('Authorized Doctors & Clinic Administrators Only', 'केवल अधिकृत चिकित्सकों और क्लिनिक प्रशासकों के लिए', 'फक्त अधिकृत डॉक्टर आणि क्लिनिक प्रशासकांसाठी')}</span>
          </span>
        </div>

        {/* Theme & Language Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              border: '1px solid var(--border-light)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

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
