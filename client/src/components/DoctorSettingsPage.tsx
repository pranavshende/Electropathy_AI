import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { DoctorProfileSection } from './ClinicalSidebar';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { BiLabel, BilingualFormBar } from './BiLabel';
import { Settings, ShieldCheck, Lock, Bell, Save, Camera, Sun, Moon, Fingerprint } from 'lucide-react';
import {
  getBiometricAvailability,
  isBiometricUnlockEnabled,
  setBiometricUnlockEnabled,
} from '../native/biometrics';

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
  const { setLanguage, tr } = useTranslation();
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
  const [biometricType, setBiometricType] = useState<'face' | 'fingerprint' | 'none'>('none');
  const [biometricOn, setBiometricOn] = useState(() => isBiometricUnlockEnabled());

  useEffect(() => {
    void getBiometricAvailability().then((res) => {
      if (res.available) setBiometricType(res.biometryType);
    });
  }, []);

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
        setLanguage((res.user.preferredLang as any) || preferredLang);
        onUserUpdated(res.user);
        setProfileMsg(tr('Profile and clinic preferences saved.', 'प्रोफ़ाइल और क्लिनिक प्राथमिकताएं सहेजी गईं।', 'प्रोफाइल आणि क्लिनिक प्राधान्ये जतन केली.'));
      } else {
        setProfileErr(res.message || tr('Could not update profile.', 'प्रोफ़ाइल अपडेट नहीं हो सकी।', 'प्रोफाइल अद्यतनित करता आली नाही.'));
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
      setPwdErr(tr('New passwords do not match.', 'नए पासवर्ड मेल नहीं खाते।', 'नवीन पासवर्ड जुळत नाहीत.'));
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.changePassword(currentPassword, newPassword);
      if (res.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwdMsg(tr('Password changed successfully.', 'पासवर्ड सफलतापूर्वक बदल दिया गया।', 'पासवर्ड यशस्वीरित्या बदलला गेला.'));
      } else {
        setPwdErr(res.message || tr('Failed to change password.', 'पासवर्ड बदलने में विफल।', 'पासवर्ड बदलण्यात अयशस्वी.'));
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
          <span>{tr('My Profile & Settings', 'मेरी प्रोफ़ाइल और सेटिंग्स', 'माझी प्रोफाइल आणि सेटिंग्ज')}</span>
        </h2>
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          {tr(
            'Manage your profile, clinic information, language, notifications, and account security',
            'अपनी प्रोफ़ाइल, क्लिनिक जानकारी, भाषा, सूचनाएं और खाता सुरक्षा प्रबंधित करें',
            'तुमची प्रोफाइल, क्लिनिक माहिती, भाषा, सूचना आणि खाते सुरक्षा व्यवस्थापित करा'
          )}
        </div>
      </div>

      {/* Verified Credentials & Security Notice */}
      <div ref={securityRef} className="theme-card" style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '14px', padding: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ShieldCheck size={22} color="#0F766E" />
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#115E59' }}>
              {tr('Verified Clinical Account', 'सत्यापित क्लिनिकल खाता', 'प्रमाणित क्लिनिकल खाते')}{' '}
              {user.doctorProfile?.canVerifyReferences ? tr('• Authorized Reference Reviewer', '• अधिकृत संदर्भ समीक्षक', '• अधिकृत संदर्भ समीक्षक') : ''}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#0F766E' }}>
              {tr('Reg No:', 'पंजीकरण क्र.:', 'नोंदणी क्र.:')} <strong>{user.doctorProfile?.registrationNo || tr('On file', 'दर्ज', 'नोंदवलेले')}</strong> • {tr('Qualifications:', 'योग्यता:', 'पात्रता:')} <strong>{user.doctorProfile?.qualification || tr('Verified', 'सत्यापित', 'प्रमाणित')}</strong> • 2FA SMS: <strong>{tr('Enabled', 'सक्रिय', 'सक्रिय')}</strong>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={toggleTheme}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid #5EEAD4', background: 'var(--bg-surface)', color: 'var(--primary)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{theme === 'dark' ? tr('Switch to Light', 'लाइट मोड', 'लाइट मोड') : tr('Switch to Dark', 'डार्क मोड', 'डार्क मोड')}</span>
          </button>
        </div>
      </div>

      {/* Profile & Preferences Form */}
      <form ref={profileRef} onSubmit={handleSaveProfile} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <BilingualFormBar compact />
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
              <Camera size={14} /> {tr('Upload Photo', 'फ़ोटो अपलोड करें', 'फोटो अपलोड करा')}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoSelect} style={{ display: 'none' }} />
            </label>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>{tr('PNG, JPG or WEBP under 300 KB', '300 KB से कम PNG, JPG या WEBP', '300 KB पेक्षा लहान PNG, JPG किंवा WEBP')}</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <BiLabel en="Full Name" hi="पूरा नाम" mr="पूर्ण नाव" compact />
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <BiLabel en="Email Address" hi="ईमेल पता" mr="ईमेल पत्ता" compact />
            <input value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <BiLabel en="Registered Mobile (2FA Login)" hi="पंजीकृत मोबाइल (2FA लॉगिन)" mr="नोंदणीकृत मोबाइल (2FA लॉगिन)" compact />
            <input value={user.displayMobile || user.mobileNumber} disabled className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)', opacity: 0.7 }} />
          </div>
          <div ref={clinicRef}>
            <BiLabel en="Clinic / Hospital Name" hi="क्लिनिक / अस्पताल का नाम" mr="क्लिनिक / रुग्णालयाचे नाव" compact />
            <input value={clinicName} onChange={(e) => setClinicName(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <BiLabel en="Specialization" hi="विशेषज्ञता" mr="विशेषज्ञता" compact />
            <input value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          </div>
          <div>
            <BiLabel en="Preferred Clinical Language" hi="पसंदीदा क्लिनिकल भाषा" mr="पसंतीची क्लिनिकल भाषा" compact />
            <select value={preferredLang} onChange={(e) => { const v = e.target.value as 'en' | 'hi' | 'mr'; setPreferredLang(v); setLanguage(v); }} className="input-field" style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="mr">Marathi (मराठी)</option>
            </select>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '12px' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
            <Bell size={14} color="#0D9488" /> {tr('Notification Preferences', 'सूचना प्राथमिकताएं', 'सूचना प्राधान्ये')}
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', marginBottom: '6px', cursor: 'pointer' }}>
            <input type="checkbox" checked={followUpReminders} onChange={(e) => setFollowUpReminders(e.target.checked)} />
            <span>{tr('Follow-up & appointment reminders on Overview dashboard', 'डैशबोर्ड पर फॉलो-अप और अपॉइंटमेंट रिमाइंडर दिखाएं', 'डॅशबोर्डवर फॉलो-अप व अपॉइंटमेंट स्मरणपत्रे दाखवा')}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={libraryReviewAlerts} onChange={(e) => setLibraryReviewAlerts(e.target.checked)} />
            <span>{tr('Alert me when new Medical References await Doctor review', 'जब नए चिकित्सा संदर्भ समीक्षा के लिए प्रतीक्षारत हों तो सूचित करें', 'नवीन वैद्यकीय संदर्भ डॉक्टरांच्या पुनरावलोकनासाठी असतील तेव्हा सूचित करा')}</span>
          </label>
        </div>

        {profileMsg && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem' }}>{profileMsg}</div>}
        {profileErr && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem' }}>{profileErr}</div>}

        <div>
          <button type="submit" disabled={savingProfile} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 18px', fontWeight: 700, cursor: 'pointer' }}>
            <Save size={15} /> {savingProfile ? tr('Saving...', 'सहेजा जा रहा है...', 'जतन करत आहे...') : tr('Save Profile & Settings', 'प्रोफ़ाइल व सेटिंग्स सहेजें', 'प्रोफाइल आणि सेटिंग्ज जतन करा')}
          </button>
        </div>
      </form>

      {/* Password & Account Security */}
      <form ref={passwordRef} onSubmit={handleChangePassword} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontSize: '0.95rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Lock size={16} color="var(--primary)" /> {tr('Password & Account Security', 'पासवर्ड व खाता सुरक्षा', 'पासवर्ड आणि खाते सुरक्षा')}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
          <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={tr('Current password', 'वर्तमान पासवर्ड', 'सध्याचा पासवर्ड')} required className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={tr('New password (min 8 chars)', 'नया पासवर्ड (न्यूनतम 8 अक्षर)', 'नवीन पासवर्ड (किमान ८ अक्षरे)')} required minLength={8} className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder={tr('Confirm new password', 'नए पासवर्ड की पुष्टि करें', 'नवीन पासवर्डची खात्री करा')} required minLength={8} className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
        </div>
        {pwdMsg && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem' }}>{pwdMsg}</div>}
        {pwdErr && <div style={{ padding: '8px 12px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem' }}>{pwdErr}</div>}
        <div>
          <button type="submit" disabled={savingPassword} className="btn-primary" style={{ padding: '9px 16px', fontWeight: 700, cursor: 'pointer' }}>
            {savingPassword ? tr('Updating...', 'अपडेट हो रहा है...', 'अद्यतनित करत आहे...') : tr('Update Password', 'पासवर्ड अपडेट करें', 'पासवर्ड अद्यतनित करा')}
          </button>
        </div>
      </form>

      {biometricType !== 'none' && (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Fingerprint size={20} color="var(--primary)" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                {biometricType === 'face'
                  ? tr('Face ID Quick Unlock', 'Face ID त्वरित अनलॉक', 'Face ID जलद अनलॉक')
                  : tr('Fingerprint Quick Unlock', 'फिंगरप्रिंट त्वरित अनलॉक', 'फिंगरप्रिंट जलद अनलॉक')}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {tr('Require biometric verification when opening or resuming the app.', 'ऐप खोलने या फिर से शुरू करने पर बायोमेट्रिक सत्यापन की आवश्यकता है।', 'अ‍ॅप उघडताना किंवा पुन्हा सुरू करताना बायोमेट्रिक पडताळणी आवश्यक.')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const next = !biometricOn;
              await setBiometricUnlockEnabled(next);
              setBiometricOn(next);
            }}
            className={biometricOn ? 'btn-primary' : 'btn-secondary'}
            style={{ minWidth: '88px', minHeight: '40px', fontSize: '0.8rem' }}
          >
            {biometricOn ? tr('Enabled', 'सक्रिय', 'सक्रिय') : tr('Disabled', 'निष्क्रिय', 'निष्क्रिय')}
          </button>
        </div>
      )}
    </div>
  );
};
