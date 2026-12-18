import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import {
  Lock,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  Stethoscope,
  ShieldCheck,
  Loader2,
  Eye,
  EyeOff,
  Mail,
  ShieldAlert,
  RefreshCw,
  Fingerprint,
} from 'lucide-react';
import {
  getBiometricAvailability,
  isBiometricUnlockEnabled,
  promptBiometricUnlock,
  setBiometricUnlockEnabled,
} from '../native/biometrics';

interface LoginModalProps {
  onSuccess: (user: User) => void;
  onAdminSuccess?: (admin: User) => void;
  initialPortal?: 'doctor' | 'admin';
}

export const LoginModal: React.FC<LoginModalProps> = ({
  onSuccess,
  onAdminSuccess,
  initialPortal = 'doctor',
}) => {
  const { t, tr } = useTranslation();

  const [portal, setPortal] = useState<'doctor' | 'admin'>(initialPortal);
  const [step, setStep] = useState<'credentials' | 'otp_2fa' | 'recovery'>(() => {
    const p = new URLSearchParams(window.location.search);
    return p.get('resetToken') ? 'recovery' : 'credentials';
  });
  const [recoveryToken, setRecoveryToken] = useState(() => new URLSearchParams(window.location.search).get('resetToken') || '');
  const [recoveryPassword, setRecoveryPassword] = useState('');
  const [recoveryConfirm, setRecoveryConfirm] = useState('');

  // Step 1: Credentials
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: BlackSMS 2FA OTP
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [isSampleOtp, setIsSampleOtp] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [biometricType, setBiometricType] = useState<'face' | 'fingerprint' | 'none'>('none');

  useEffect(() => {
    void getBiometricAvailability().then((res) => {
      if (res.available) setBiometricType(res.biometryType);
    });
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (cooldown > 0) {
      timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resetToCredentials = (nextPortal?: 'doctor' | 'admin') => {
    if (nextPortal && nextPortal !== portal) {
      setPortal(nextPortal);
      setIdentifier('');
      setPassword('');
      setShowPassword(false);
    } else if (nextPortal) {
      setPortal(nextPortal);
    }
    setStep('credentials');
    setChallengeToken('');
    setMaskedMobile('');
    setOtp('');
    setDevOtp(null);
    setIsSampleOtp(false);
    setError(null);
    setInfoMessage(null);
  };

  const handleStep1Login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!identifier.trim() || !password) {
      setError('Please enter your email or mobile number and password.');
      return;
    }

    setLoading(true);
    try {
      const trustedToken = api.getTrustedDeviceToken(portal);
      const res =
        portal === 'admin'
          ? await api.adminLogin(identifier.trim(), password, trustedToken)
          : await api.loginWithPassword(identifier.trim(), password, 'doctor', trustedToken);

      if (res.success && res.requires2FA && res.challengeToken) {
        api.clearTrustedDeviceToken(portal);
        const sampleCode = res.devOtp || (res.isSampleOtp ? '123456' : null);
        const sampleActive = Boolean(res.isSampleOtp || res.devOtp);
        setChallengeToken(res.challengeToken);
        setMaskedMobile(res.maskedMobile || 'registered mobile');
        setDevOtp(sampleCode);
        setIsSampleOtp(sampleActive);
        setCooldown(15);
        setStep('otp_2fa');
        setInfoMessage(
          sampleActive
            ? tr(
                'Password verified. Use the sample 6-digit 2FA OTP shown below to sign in.',
                'पासवर्ड सत्यापित हो गया। साइन इन करने के लिए नीचे दिखाया गया सैंपल 6-अंकीय 2FA OTP दर्ज करें।',
                'पासवर्ड पडताळला गेला. साइन इन करण्यासाठी खाली दाखवलेला नमुना ६-अंकी 2FA OTP वापरा.'
              )
            : 'Password verified. Enter the 6-digit 2FA OTP sent via BlackSMS.'
        );
      } else if (res.success && res.user) {
        if (res.user.role === 'admin' && onAdminSuccess) {
          onAdminSuccess(res.user);
        } else {
          onSuccess(res.user);
        }
      } else {
        setError(res.message || 'Authentication failed. Please check your credentials.');
      }
    } catch {
      setError('Unable to reach clinical authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit OTP code sent to your mobile.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.verify2fa(challengeToken, cleanOtp, trustDevice);
      if (res.success && res.user) {
        if (trustDevice && biometricType !== 'none') {
          await setBiometricUnlockEnabled(true);
        }
        if (res.user.role === 'admin' && onAdminSuccess) {
          onAdminSuccess(res.user);
        } else {
          onSuccess(res.user);
        }
      } else {
        setError(res.message || 'Invalid or expired 2FA OTP.');
      }
    } catch {
      setError('2FA verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend2fa = async () => {
    if (cooldown > 0 || !challengeToken) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.resend2fa(challengeToken);
      if (res.success) {
        setCooldown(15);
        const sampleCode = res.devOtp || (res.isSampleOtp ? '123456' : null);
        if (sampleCode) setDevOtp(sampleCode);
        if (res.isSampleOtp || res.devOtp) setIsSampleOtp(true);
        setInfoMessage(
          res.isSampleOtp || res.devOtp
            ? tr('Sample 2FA OTP refreshed.', 'सैंपल 2FA OTP रीफ्रेश हो गया।', 'नमुना 2FA OTP रीफ्रेश झाला.')
            : `New 2FA OTP dispatched to ${res.maskedMobile || maskedMobile}.`
        );
      } else {
        setError(res.message || 'Could not resend 2FA OTP.');
      }
    } catch {
      setError('Failed to resend 2FA OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    if (!recoveryToken.trim() || recoveryPassword.trim().length < 8) {
      setError('Recovery token and a new password (minimum 8 characters) are required.');
      return;
    }
    if (recoveryPassword !== recoveryConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.completePasswordReset(recoveryToken.trim(), recoveryPassword.trim());
      if (res.success) {
        setInfoMessage(res.message || 'Password updated. You may now sign in with your new password.');
        setRecoveryPassword('');
        setRecoveryConfirm('');
        setRecoveryToken('');
        window.history.replaceState({}, '', window.location.pathname);
        setStep('credentials');
      } else {
        setError(res.message || 'Recovery link is invalid or expired.');
      }
    } catch {
      setError('Unable to complete password recovery.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="hero-container-responsive">
      <div className="hero-grid-responsive">
        {/* LEFT COLUMN: CLASSIC EDITORIAL CLINICAL BRIEFING */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px', paddingTop: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '76px',
                height: '72px',
                padding: '4px',
                borderRadius: '14px',
                backgroundColor: '#08142E',
                border: '1px solid rgba(15, 76, 92, 0.25)',
                overflow: 'hidden',
                boxShadow: '0 6px 16px rgba(8, 20, 46, 0.14)',
                flexShrink: 0,
              }}
            >
              <img
                src="/logo.png"
                alt="Electropathy AI Logo"
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--primary)' }}>
                <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#2A6F68' }} />
                <span>{tr('Doctor & Clinic Clinical Workspace', 'चिकित्सक और क्लिनिक कार्यक्षेत्र', 'डॉक्टर आणि क्लिनिक क्लिनिकल कार्यक्षेत्र')}</span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {tr('Electropathy Clinical Decision Support Platform', 'इलेक्ट्रोपैथी क्लिनिकल निर्णय सहायता मंच', 'इलेक्ट्रोपॅथी क्लिनिकल निर्णय सहाय्य व्यासपीठ')}
              </span>
            </div>
          </div>

          <div>
            <h1
              className="font-editorial"
              style={{
                fontSize: 'clamp(2.15rem, 3.8vw, 3rem)',
                fontWeight: 700,
                color: 'var(--primary)',
                lineHeight: 1.15,
                margin: '0 0 14px',
                letterSpacing: '-0.02em',
              }}
            >
              {t.hero.title1}
            </h1>
            <p
              style={{
                fontSize: '0.92rem',
                color: 'var(--text-muted)',
                lineHeight: 1.65,
                maxWidth: '520px',
                margin: 0,
              }}
            >
              {tr(
                'Calm, evidence-grounded Electropathy and clinical decision support built exclusively for verified physicians and authorized clinic administrators. Differential guidance, longitudinal charting, and clinician-approved care plans.',
                'सत्यापित चिकित्सकों और अधिकृत क्लिनिक प्रशासकों के लिए निर्मित साक्ष्य-आधारित इलेक्ट्रोपैथी एवं क्लिनिकल निर्णय सहायता मंच। संभावित निदान मार्गदर्शन, रोगी चार्टिंग और चिकित्सक-स्वीकृत उपचार योजनाएं।',
                'प्रमाणित डॉक्टर आणि अधिकृत क्लिनिक प्रशासकांसाठी खास तयार केलेले पुराव्यांवर आधारित इलेक्ट्रोपॅथी व क्लिनिकल निर्णय सहाय्य व्यासपीठ. निदान मार्गदर्शन, रुग्ण नोंदी आणि डॉक्टरांनी मंजूर केलेल्या उपचार योजना.'
              )}
            </p>
          </div>

          <div
            className="theme-card"
            style={{
              borderRadius: '12px',
              border: '1px solid var(--border-light)',
              backgroundColor: 'var(--bg-surface)',
              padding: '20px 22px',
            }}
          >
            <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#9A7B3E', marginBottom: '6px' }}>
              {tr('Clinical Governance & Privacy', 'क्लिनिकल शासन एवं गोपनीयता', 'क्लिनिकल प्रशासन व गोपनीयता')}
            </div>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
              {tr('Clinician-Exclusive Access with 2FA Verification', '2FA सत्यापन के साथ केवल चिकित्सक पहुंच', '2FA पडताळणीसह केवळ डॉक्टरांसाठी प्रवेश')}
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: '14px' }}>
              {tr(
                'Independent patient sign-ups remain disabled. All doctor accounts are provisioned and credential-verified by clinic administrators and secured with password + mobile verification code authentication.',
                'स्वतंत्र रोगी साइन-अप बंद है। सभी डॉक्टर खाते क्लिनिक प्रशासकों द्वारा सत्यापित किए जाते हैं और पासवर्ड + मोबाइल OTP से सुरक्षित हैं।',
                'स्वतंत्र रुग्ण नोंदणी बंद आहे. सर्व डॉक्टर खाती क्लिनिक प्रशासकांकडून प्रमाणित केली जातात आणि पासवर्ड + मोबाइल OTP द्वारे सुरक्षित असतात.'
              )}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <span className="classic-badge">
                {tr('Doctor-Only Workspace', 'केवल डॉक्टरों के लिए', 'केवळ डॉक्टरांसाठी')}
              </span>
              <span className="classic-badge">
                {tr('SMS 2FA Protected', 'SMS 2FA सुरक्षित', 'SMS 2FA सुरक्षित')}
              </span>
              <span className="classic-badge">
                {tr('Admin Credential Verified', 'प्रशासक द्वारा सत्यापित', 'प्रशासकाद्वारे प्रमाणित')}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: CLEAN PAPER AUTH CARD */}
        <div
          className="theme-card"
          style={{
            borderRadius: '12px',
            border: '1px solid var(--border-light)',
            backgroundColor: 'var(--bg-surface)',
            padding: '26px 24px',
          }}
        >
          {/* Role Switcher: Doctor Portal vs Admin Portal */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              backgroundColor: 'var(--bg-subtle)',
              padding: '3px',
              borderRadius: '10px',
              marginBottom: '20px',
              border: '1px solid var(--border-light)',
            }}
          >
            <button
              type="button"
              id="login-switcher-doctor"
              onClick={() => resetToCredentials('doctor')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: portal === 'doctor' ? 700 : 500,
                color: portal === 'doctor' ? 'var(--primary)' : 'var(--text-muted)',
                backgroundColor: portal === 'doctor' ? 'var(--bg-surface)' : 'transparent',
                border: portal === 'doctor' ? '1px solid var(--border-light)' : '1px solid transparent',
                cursor: 'pointer',
              }}
            >
              <Stethoscope size={15} color={portal === 'doctor' ? 'var(--primary)' : 'currentColor'} />
              <span>{tr('Doctor Sign In', 'चिकित्सक साइन इन', 'डॉक्टर साइन इन')}</span>
            </button>

            <button
              type="button"
              id="login-switcher-admin"
              onClick={() => resetToCredentials('admin')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: portal === 'admin' ? 700 : 500,
                color: portal === 'admin' ? 'var(--primary)' : 'var(--text-muted)',
                backgroundColor: portal === 'admin' ? 'var(--bg-surface)' : 'transparent',
                border: portal === 'admin' ? '1px solid var(--border-light)' : '1px solid transparent',
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={15} color={portal === 'admin' ? 'var(--primary)' : 'currentColor'} />
              <span>{tr('Admin Portal', 'एडमिन पोर्टल', 'अ‍ॅडमिन पोर्टल')}</span>
            </button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '18px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                margin: '0 auto 10px',
                borderRadius: '12px',
                backgroundColor: '#08142E',
                border: '1px solid var(--border-medium)',
                overflow: 'hidden',
                boxShadow: '0 4px 12px rgba(8, 20, 46, 0.12)',
              }}
            >
              <img
                src="/logo-mark.png"
                alt="Electropathy AI"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </div>
            <h2 className="font-editorial" style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
              {step === 'recovery'
                ? tr('Set New Password', 'नया पासवर्ड सेट करें', 'नवीन पासवर्ड सेट करा')
                : step === 'credentials'
                  ? portal === 'doctor'
                    ? tr('Authorized Doctor Sign In', 'अधिकृत चिकित्सक साइन इन', 'अधिकृत डॉक्टर साइन इन')
                    : tr('System Administrator Sign In', 'सिस्टम प्रशासक साइन इन', 'सिस्टम प्रशासक साइन इन')
                  : tr('2FA Mobile Verification', '2FA मोबाइल सत्यापन', '2FA मोबाइल पडताळणी')}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: 0 }}>
              {step === 'recovery'
                ? tr('Complete your single-use administrator-issued password recovery link.', 'प्रशासक द्वारा जारी एकल-उपयोग पासवर्ड रिकवरी लिंक पूरा करें।', 'प्रशासकांनी दिलेली एक-वेळची पासवर्ड पुनर्प्राप्ती लिंक पूर्ण करा.')
                : step === 'credentials'
                  ? portal === 'doctor'
                    ? tr('Sign in with your verified credentials to access patient charts and clinical tools.', 'रोगी चार्ट और क्लिनिकल टूल्स के लिए अपने सत्यापित क्रेडेंशियल से साइन इन करें।', 'रुग्ण नोंदी आणि क्लिनिकल साधनांसाठी तुमच्या प्रमाणित तपशीलासह साइन इन करा.')
                    : tr('Operational portal for doctor verification, medical library, and platform governance.', 'डॉक्टर सत्यापन, चिकित्सा पुस्तकालय और प्लेटफ़ॉर्म शासन के लिए पोर्टल।', 'डॉक्टर पडताळणी, वैद्यकीय ग्रंथालय आणि व्यासपीठ व्यवस्थापनासाठी पोर्टल.')
                  : tr(`Enter the 6-digit verification code sent to ${maskedMobile}.`, `${maskedMobile} पर भेजा गया 6-अंकीय सत्यापन कोड दर्ज करें।`, `${maskedMobile} वर पाठवलेला ६-अंकी पडताळणी कोड प्रविष्ट करा.`)}
            </p>
          </div>

          {error && (
            <div
              style={{
                backgroundColor: '#FEE2E2',
                border: '1px solid #FCA5A5',
                color: '#991B1B',
                padding: '9px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ShieldAlert size={15} />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div
              style={{
                backgroundColor: '#DEF7EC',
                border: '1px solid #84E1BC',
                color: '#03543F',
                padding: '9px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <CheckCircle2 size={14} />
              <span>{infoMessage}</span>
            </div>
          )}

          {step === 'recovery' ? (
            <form onSubmit={handleCompleteRecovery} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>Recovery Token</label>
                <input
                  type="text"
                  className="input-field"
                  value={recoveryToken}
                  onChange={(e) => setRecoveryToken(e.target.value)}
                  required
                  style={{ borderRadius: '8px', height: '38px', fontSize: '0.84rem' }}
                />
              </div>
              <div>
                <label className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>New Password (min 8 chars)</label>
                <input
                  type="password"
                  className="input-field"
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  required
                  minLength={8}
                  style={{ borderRadius: '8px', height: '38px', fontSize: '0.84rem' }}
                />
              </div>
              <div>
                <label className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>Confirm New Password</label>
                <input
                  type="password"
                  className="input-field"
                  value={recoveryConfirm}
                  onChange={(e) => setRecoveryConfirm(e.target.value)}
                  required
                  minLength={8}
                  style={{ borderRadius: '8px', height: '38px', fontSize: '0.84rem' }}
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary" style={{ width: '100%', height: '40px', borderRadius: '10px', fontSize: '0.88rem', fontWeight: 700 }}>
                {loading ? 'Updating Password...' : 'Save New Password'}
              </button>
              <button type="button" onClick={() => resetToCredentials()} style={{ background: 'none', border: 'none', color: '#64748B', fontSize: '0.78rem', cursor: 'pointer' }}>
                ← Back to Sign In
              </button>
            </form>
          ) : step === 'credentials' ? (
            <form onSubmit={handleStep1Login} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="login-identifier" className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {portal === 'admin'
                    ? tr('Administrator Email', 'प्रशासक ईमेल', 'प्रशासक ईमेल')
                    : tr('Email or Mobile Number', 'ईमेल या मोबाइल नंबर', 'ईमेल किंवा मोबाइल क्रमांक')}
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail
                    size={15}
                    style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }}
                  />
                  <input
                    id="login-identifier"
                    name="identifier"
                    type={portal === 'admin' ? 'email' : 'text'}
                    autoComplete="username"
                    className="input-field"
                    placeholder={
                      portal === 'admin'
                        ? 'admin@electropathy.ai'
                        : tr('doctor@clinic.com or 10-digit mobile', 'doctor@clinic.com या 10-अंकीय मोबाइल नंबर', 'doctor@clinic.com किंवा १०-अंकी मोबाइल क्रमांक')
                    }
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoFocus
                    required
                    style={{ paddingLeft: '34px', borderRadius: '8px', height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {tr('Password', 'पासवर्ड', 'पासवर्ड')}
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={15}
                    style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }}
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="input-field"
                    placeholder={tr('Enter your password', 'अपना पासवर्ड दर्ज करें', 'तुमचा पासवर्ड टाका')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    style={{ paddingLeft: '34px', paddingRight: '36px', borderRadius: '8px', height: '38px', fontSize: '0.85rem' }}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary"
                style={{
                  width: '100%',
                  height: '40px',
                  borderRadius: '10px',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  marginTop: '4px',
                }}
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
                <span>{loading ? tr('Verifying...', 'सत्यापित हो रहा है...', 'पडताळणी सुरू आहे...') : tr('Continue to 2FA Verification', '2FA सत्यापन के लिए आगे बढ़ें', '2FA पडताळणीकडे पुढे जा')}</span>
              </button>

              {biometricType !== 'none' && api.hasSessionTokens() && isBiometricUnlockEnabled() && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError(null);
                    const ok = await promptBiometricUnlock();
                    if (!ok) {
                      setError(tr('Biometric verification failed. Please sign in with credentials.', 'बायोमेट्रिक सत्यापन विफल रहा।', 'बायोमेट्रिक पडताळणी अयशस्वी झाली.'));
                      return;
                    }
                    setLoading(true);
                    try {
                      const me = await api.getMe();
                      if (me.success && me.user) {
                        if (me.user.role === 'admin' && onAdminSuccess) onAdminSuccess(me.user);
                        else onSuccess(me.user);
                      } else {
                        setError(tr('Saved session expired. Please sign in with password.', 'सत्र समाप्त हो गया है। कृपया पासवर्ड से साइन इन करें।', 'सत्र कालबाह्य झाले आहे. कृपया पासवर्डसह साइन इन करा.'));
                      }
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="btn-secondary"
                  style={{
                    width: '100%',
                    height: '42px',
                    borderRadius: '10px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <Fingerprint size={17} />
                  <span>
                    {biometricType === 'face'
                      ? tr('Unlock with Face ID', 'Face ID से अनलॉक करें', 'Face ID ने अनलॉक करा')
                      : tr('Unlock with Fingerprint', 'फिंगरप्रिंट से अनलॉक करें', 'फिंगरप्रिंटने अनलॉक करा')}
                  </span>
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {devOtp && (
                <div
                  style={{
                    backgroundColor: '#EFF6FF',
                    border: '1px dashed #93C5FD',
                    color: '#1E40AF',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span>
                    {isSampleOtp
                      ? tr('Sample 2FA OTP (Testing):', 'सैंपल 2FA OTP (टेस्टिंग):', 'नमुना 2FA OTP (चाचणी):')
                      : tr('Development 2FA OTP:', 'विकास 2FA OTP:', 'डेव्हलपमेंट 2FA OTP:')}{' '}
                    <strong style={{ letterSpacing: '0.12em' }}>{devOtp}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtp(devOtp)}
                    style={{
                      backgroundColor: '#1D4ED8',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '4px 9px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tr('Use OTP', 'OTP भरें', 'OTP भरा')}
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="login-otp" className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {tr('6-Digit 2FA OTP', '6-अंकीय 2FA OTP', '६-अंकी 2FA OTP')}
                </label>
                <div style={{ position: 'relative' }}>
                  <KeyRound
                    size={15}
                    style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }}
                  />
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className="input-field"
                    placeholder={tr('Enter 6-digit OTP', '6-अंकीय OTP दर्ज करें', '६-अंकी OTP टाका')}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    autoFocus
                    required
                    style={{
                      paddingLeft: '34px',
                      borderRadius: '8px',
                      height: '40px',
                      fontSize: '1rem',
                      letterSpacing: '0.2em',
                      fontWeight: 700,
                    }}
                  />
                </div>
              </div>

              <label
                htmlFor="login-trust-device"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.78rem',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <input
                  id="login-trust-device"
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                  style={{ width: '15px', height: '15px', accentColor: 'var(--primary)', cursor: 'pointer' }}
                />
                <span>
                  {tr(
                    'Keep me logged in — trust this device for 30 days',
                    'मुझे लॉग इन रखें — इस डिवाइस पर 30 दिनों तक भरोसा करें',
                    'मला लॉग इन ठेवा — या डिव्हाइसवर ३० दिवसांसाठी विश्वास ठेवा'
                  )}
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary"
                style={{
                  width: '100%',
                  height: '40px',
                  borderRadius: '10px',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                <span>
                  {loading
                    ? tr('Verifying OTP...', 'OTP सत्यापित हो रहा है...', 'OTP पडताळत आहे...')
                    : portal === 'admin'
                      ? tr('Verify & Open Admin Portal', 'सत्यापित करें और एडमिन पोर्टल खोलें', 'पडताळणी करा व अ‍ॅडमिन पोर्टल उघडा')
                      : tr('Verify & Open Clinical Portal', 'सत्यापित करें और क्लिनिकल पोर्टल खोलें', 'पडताळणी करा व क्लिनिकल पोर्टल उघडा')}
                </span>
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                <button
                  type="button"
                  onClick={() => resetToCredentials()}
                  style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                >
                  ← {tr('Back to Sign In', 'साइन इन पर वापस जाएं', 'साइन इनवर परत जा')}
                </button>
                <button
                  type="button"
                  onClick={handleResend2fa}
                  disabled={cooldown > 0 || loading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: cooldown > 0 ? '#94A3B8' : 'var(--primary)',
                    fontWeight: 600,
                    cursor: cooldown > 0 ? 'default' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: 0,
                  }}
                >
                  <RefreshCw size={12} />
                  <span>{cooldown > 0 ? tr(`Resend in ${cooldown}s`, `${cooldown}s में पुनः भेजें`, `${cooldown}s मध्ये पुन्हा पाठवा`) : tr('Resend OTP', 'OTP पुनः भेजें', 'OTP पुन्हा पाठवा')}</span>
                </button>
              </div>
            </form>
          )}

          <div
            style={{
              marginTop: '16px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-light)',
              fontSize: '0.72rem',
              color: 'var(--text-muted)',
              textAlign: 'center',
            }}
          >
            {tr(
              'Authorized Clinical Staff Only — Public patient registration is disabled. Accounts must be provisioned and verified by an Administrator.',
              'केवल अधिकृत क्लिनिकल स्टाफ — सार्वजनिक रोगी पंजीकरण बंद है। खाते प्रशासक द्वारा सत्यापित होने आवश्यक हैं।',
              'केवळ अधिकृत क्लिनिकल कर्मचारी — सार्वजनिक रुग्ण नोंदणी बंद आहे. खाती प्रशासकाद्वारे प्रमाणित करणे आवश्यक आहे.'
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
