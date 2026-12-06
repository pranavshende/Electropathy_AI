import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { DoctorProfileSection } from './ClinicalSidebar';
import { useTheme } from './ThemeContext';
import { Settings, ShieldCheck, Lock, Bell, Save, Camera, Sun, Moon } from 'lucide-react';

interface DoctorSettingsPageProps {
  user: User;
  initialSection?: DoctorProfileSection;
  onUserUpdated: (updated: User) => void;
}

export const DoctorSettingsPage: React.FC<DoctorSettingsPageProps> = ({
  user,
  initialSection = 'profile',
  onUserUpdated,
}) => {
  const { theme, toggleTheme } = useTheme();
  const profileRef = useRef<HTMLFormElement | null>(null);
  const clinicRef = useRef<HTMLDivElement | null>(null);
  const securityRef = useRef<HTMLDivElement | null>(null);
  const passwordRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    const map: Record<DoctorProfileSection, HTMLElement | null> = {
      profile: profileRef.current,
      clinic: clinicRef.current,
      security: securityRef.current,
      password: passwordRef.current,
    };
    map[initialSection]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [initialSection]);
  const [fullName, setFullName] = useState(user.fullName || '');
  const [email, setEmail] = useState(user.email || '');
  const [clinicName, setClinicName] = useState(user.doctorProfile?.clinicName || '');
  const [specialization, setSpecialization] = useState(user.doctorProfile?.specialization || 'Electropathy & Integrative Medicine');
  const [preferredLang, setPreferredLang] = useState<'en' | 'hi' | 'mr'>(user.preferredLang || 'en');
  const [profilePhotoUrl, setProfilePhotoUrl] = useState(user.profilePhotoUrl || '');

  const prefs = user.notificationPrefs || {};
  const [followUpReminders, setFollowUpReminders] = useState(prefs.followUpReminders !== false);
  const [libraryReviewAlerts, setLibraryReviewAlerts] = useState(prefs.libraryReviewAlerts !== false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);
  const [pwdErr, setPwdErr] = useState<string | null>(null);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300_000) {
      setProfileErr('Please select an image smaller than 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProfilePhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    setProfileErr(null);
    try {
      const res = await api.updateProfile({
        fullName,
        email,
        preferredLang,
        clinicName,
        specialization,
        profilePhotoUrl: profilePhotoUrl || null,
        notificationPrefs: { followUpReminders, libraryReviewAlerts },
      });
      if (res.success && res.user) {
        onUserUpdated(res.user);
        setProfileMsg('Profile and clinic preferences saved.');
      } else {
        setProfileErr(res.message || 'Could not update profile.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    setPwdErr(null);
    if (newPassword !== confirmPassword) {
      setPwdErr('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      if (res.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwdMsg('Password changed successfully.');
      } else {
        setPwdErr(res.message || 'Failed to change password.');
      }
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div style={{ maxWidth: '960px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div>
        <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Settings size={22} color="#0D9488" />
          <span>My Profile & Settings</span>
        </h2>
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Manage your profile, clinic information, language, notifications, and account security
        </div>
      </div>

      {/* Verified Credentials & Security Notice */}
      <div ref={securityRef} className="theme-card" style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '14px', padding: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ShieldCheck size={22} color="#0F766E" />
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#115E59' }}>
              Verified Clinical Account {user.doctorProfile?.canVerifyReferences ? '• Authorized Reference Reviewer' : ''}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#0F766E' }}>
              Reg No: <strong>{user.doctorProfile?.registrationNo || 'On file'}</strong> • Qualifications: <strong>{user.doctorProfile?.qualification || 'Verified'}</strong> • 2FA SMS: <strong>Enabled</strong>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={toggleTheme}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #5EEAD4', background: '#FFFFFF', color: '#0F766E', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}</span>
          </button>
        </div>
      </div>

      {/* Profile & Preferences Form */}
      <form ref={profileRef} onSubmit={handleSaveProfile} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: '#0B2D3E', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '1.1rem', overflow: 'hidden' }}>
            {profilePhotoUrl ? (
              <img src={profilePhotoUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              (fullName || 'DR').replace(/^Dr\.?\s*/i, '').slice(0, 2).toUpperCase()
            )}
          </div>
          <div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700 }}>
              <Camera size={14} /> Upload Photo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoSelect} style={{ display: 'none' }} />
            </label>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>PNG, JPG or WEBP under 300 KB</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Email Address</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Registered Mobile (2FA Login)</label>
            <input value={user.displayMobile || user.mobileNumber} disabled className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)', opacity: 0.7 }} />
          </div>
          <div ref={clinicRef}>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Clinic / Hospital Name</label>
            <input value={clinicName} onChange={(e) => setClinicName(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Specialization</label>
            <input value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Preferred Clinical Language</label>
            <select value={preferredLang} onChange={(e) => setPreferredLang(e.target.value as any)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="mr">Marathi (मराठी)</option>
            </select>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '12px' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <Bell size={14} color="#0D9488" /> Notification Preferences
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', marginBottom: '6px', cursor: 'pointer' }}>
            <input type="checkbox" checked={followUpReminders} onChange={(e) => setFollowUpReminders(e.target.checked)} />
            <span>Follow-up & appointment reminders on Overview dashboard</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={libraryReviewAlerts} onChange={(e) => setLibraryReviewAlerts(e.target.checked)} />
            <span>Alert me when new Medical References await Doctor review</span>
          </label>
        </div>

        {profileMsg && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem' }}>{profileMsg}</div>}
        {profileErr && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem' }}>{profileErr}</div>}

        <div>
          <button type="submit" disabled={savingProfile} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
            <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Profile & Settings'}
          </button>
        </div>
      </form>

      {/* Password & Account Security */}
      <form ref={passwordRef} onSubmit={handleChangePassword} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Lock size={16} color="#0F4C81" /> Password & Account Security
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" required className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 8 chars)" required minLength={8} className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" required minLength={8} className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
        </div>
        {pwdMsg && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem' }}>{pwdMsg}</div>}
        {pwdErr && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem' }}>{pwdErr}</div>}
        <div>
          <button type="submit" disabled={savingPassword} style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
            {savingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
};
