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
} from 'lucide-react';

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
  const { t, language } = useTranslation();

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
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // UI feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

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
      const res =
        portal === 'admin'
          ? await api.adminLogin(identifier.trim(), password)
          : await api.loginWithPassword(identifier.trim(), password, 'doctor');

      if (res.success && res.requires2FA && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setMaskedMobile(res.maskedMobile || 'registered mobile');
        setDevOtp(res.devOtp || null);
        setCooldown(15);
        setStep('otp_2fa');
        setInfoMessage('Password verified. Enter the 6-digit 2FA OTP sent via BlackSMS.');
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
      const res = await api.verify2fa(challengeToken, cleanOtp);
      if (res.success && res.user) {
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
        if (res.devOtp) setDevOtp(res.devOtp);
        setInfoMessage(`New 2FA OTP dispatched to ${res.maskedMobile || maskedMobile}.`);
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
                <span>Doctor &amp; Clinic Clinical Workspace</span>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Electropathy Clinical Decision Support Platform
              </span>
            </div>
          </div>

          <div>
            <h1
              className="font-editorial"
              style={{
                fontSize: 'clamp(2rem, 3.6vw, 2.85rem)',
                fontWeight: 600,
                color: 'var(--text-main)',
                lineHeight: 1.15,
                margin: '0 0 14px',
              }}
            >
              {t.hero.title1}
              <br />
              <span style={{ color: 'var(--primary)' }}>Doctor &amp; Clinic Portal</span>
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
              Calm, evidence-grounded Electropathy and clinical decision support built exclusively for verified
              physicians and authorized clinic administrators. Differential guidance, longitudinal charting, and
              clinician-approved care plans.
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
              Clinical Governance &amp; Privacy
            </div>
            <h3 style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
              Clinician-Exclusive Access with 2FA Verification
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.55, marginBottom: '14px' }}>
              Independent patient sign-ups remain disabled. All doctor accounts are provisioned and credential-verified
              by clinic administrators and secured with password + mobile verification code authentication.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <span className="classic-badge">
                {language === 'hi' ? 'केवल डॉक्टरों के लिए' : language === 'mr' ? 'केवळ डॉक्टरांसाठी' : 'Doctor-Only Workspace'}
              </span>
              <span className="classic-badge">SMS 2FA Protected</span>
              <span className="classic-badge">Admin Credential Verified</span>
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
              <Stethoscope size={15} color={portal === 'doctor' ? '#0F4C5C' : 'currentColor'} />
              <span>Doctor Sign In</span>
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
              <ShieldCheck size={15} color={portal === 'admin' ? '#0F4C5C' : 'currentColor'} />
              <span>Admin Portal</span>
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
                ? 'Set New Password'
                : step === 'credentials'
                  ? portal === 'doctor'
                    ? 'Authorized Doctor Sign In'
                    : 'System Administrator Sign In'
                  : '2FA Mobile Verification'}
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: 0 }}>
              {step === 'recovery'
                ? 'Complete your single-use administrator-issued password recovery link.'
                : step === 'credentials'
                  ? portal === 'doctor'
                    ? 'Sign in with your verified credentials to access patient charts and clinical tools.'
                    : 'Operational portal for doctor verification, medical library, and platform governance.'
                  : `Enter the 6-digit verification code sent to ${maskedMobile}.`}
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
                  {portal === 'admin' ? 'Administrator Email' : 'Email or Mobile Number'}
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
                    placeholder={portal === 'admin' ? 'admin@electropathy.ai' : 'doctor@clinic.com or 10-digit mobile'}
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
                  Password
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
                    placeholder="Enter your password"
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
                <span>{loading ? 'Verifying...' : 'Continue to 2FA Verification'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {devOtp && (
                <div
                  style={{
                    backgroundColor: '#EFF6FF',
                    border: '1px dashed #93C5FD',
                    color: '#1E40AF',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    fontSize: '0.76rem',
                    textAlign: 'center',
                  }}
                >
                  Development 2FA OTP: <strong>{devOtp}</strong>
                </div>
              )}

              <div>
                <label className="input-label" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                  6-Digit 2FA OTP
                </label>
                <div style={{ position: 'relative' }}>
                  <KeyRound
                    size={15}
                    style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    className="input-field"
                    placeholder="Enter 6-digit OTP"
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
                <span>{loading ? 'Verifying OTP...' : 'Verify & Open Clinical Portal'}</span>
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                <button
                  type="button"
                  onClick={() => resetToCredentials()}
                  style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', padding: 0 }}
                >
                  ← Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={handleResend2fa}
                  disabled={cooldown > 0 || loading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: cooldown > 0 ? '#94A3B8' : '#0F4C81',
                    fontWeight: 600,
                    cursor: cooldown > 0 ? 'default' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: 0,
                  }}
                >
                  <RefreshCw size={12} />
                  <span>{cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}</span>
                </button>
              </div>
            </form>
          )}

          <div
            style={{
              marginTop: '16px',
              paddingTop: '12px',
              borderTop: '1px solid #E2E8F0',
              fontSize: '0.72rem',
              color: '#64748B',
              textAlign: 'center',
            }}
          >
            Authorized Clinical Staff Only — Public patient registration is disabled. Accounts must be provisioned
            and verified by an Administrator.
          </div>
        </div>
      </div>
    </div>
  );
};
