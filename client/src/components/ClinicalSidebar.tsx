import React from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  Database,
  Sun,
  Moon,
  LogOut,
  Stethoscope,
  Activity,
} from 'lucide-react';
import { User } from '../types';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { Language } from '../i18n/translations';

export type DoctorNavTab = 'dashboard' | 'patients' | 'copilot' | 'verify_kb';

interface ClinicalSidebarProps {
  user: User;
  activeTab: DoctorNavTab;
  onSelectTab: (tab: DoctorNavTab) => void;
  onLogout: () => void;
  onLanguageChange: (lang: string) => void;
}

export const ClinicalSidebar: React.FC<ClinicalSidebarProps> = ({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  onLanguageChange,
}) => {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage } = useTranslation();

  const navItems: Array<{ id: DoctorNavTab; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'copilot', label: 'General AI Research', icon: BookOpen },
    { id: 'verify_kb', label: 'Verify Datasets', icon: Database },
  ];

  const handleLangChange = (val: Language) => {
    setLanguage(val);
    onLanguageChange(val);
  };

  return (
    <aside
      className="theme-card"
      style={{
        width: '240px',
        flexShrink: 0,
        backgroundColor: '#FFFFFF',
        borderRight: '1px solid var(--border-light)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '18px 14px',
        minHeight: '100vh',
        position: 'sticky',
        top: 0,
      }}
    >
      <div>
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 8px', marginBottom: '22px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #0284C7 0%, #00A896 100%)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Activity size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 900, fontSize: '0.96rem', lineHeight: 1.1 }}>Electropathy AI</div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>Doctor CDSS v3.0</div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: active ? 800 : 600,
                  fontSize: '0.84rem',
                  textAlign: 'left',
                  backgroundColor: active ? '#0F4C81' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-main)',
                }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Controls: Theme, Native Language Dropdown, Doctor Profile */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '14px', borderTop: '1px solid var(--border-light)' }}>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={toggleTheme}
            title="Toggle Light / Dark Theme"
            style={{
              flex: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-subtle)',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontSize: '0.76rem',
              fontWeight: 700,
            }}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>

          <select
            aria-label="Language"
            value={language}
            onChange={(e) => handleLangChange(e.target.value as Language)}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-subtle)',
              color: 'var(--text-main)',
              fontSize: '0.76rem',
              fontWeight: 700,
            }}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px', borderRadius: '10px', background: 'var(--bg-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <Stethoscope size={16} color="#0284C7" />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.fullName || 'Doctor'}
              </div>
              <div style={{ fontSize: '0.66rem', color: '#059669', fontWeight: 700 }}>Verified Practitioner</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', padding: '4px' }}
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
};
