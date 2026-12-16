import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { AdminOverview, AuditLogItem, GraphIndexJobItem, GraphRagRolloutMode } from '../types';
import {
  Users,
  History,
  Lock,
  Mail,
  Search,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  LogOut,
  ShieldAlert,
  BookOpen,
  RefreshCw,
  UserPlus,
  KeyRound,
  ArrowLeft,
  Upload,
  Sliders,
  BarChart3,
  Sun,
  Moon,
  LayoutDashboard,
  Settings,
  Download,
  Archive,
  RotateCcw,
  Menu,
  X,
  Copy,
  Check,
  Award,
  Activity,
  ChevronDown,
  MessageSquareHeart,
  FileClock,
  GitBranch,
} from 'lucide-react';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { ServiceStatusBar } from './ServiceStatusBar';

interface AdminPortalProps {
  onBackToApp: () => void;
}

type AdminTab = 'overview' | 'doctors' | 'library' | 'ai_quality' | 'reports' | 'activity' | 'settings';
type SettingsSection = 'profile' | 'branding' | 'notifications' | 'security';

const CATEGORY_IDS = [
  'diseases_conditions',
  'symptoms_findings',
  'electropathy_literature',
  'clinical_guidelines',
  'contraindications_interactions',
  'medical_investigations',
  'diagnostic_criteria',
  'emergency_red_flags',
] as const;

const DOC_TYPE_IDS = [
  'reference_book',
  'clinical_guideline',
  'formulation_compendium',
  'research_paper',
] as const;

export const AdminPortal: React.FC<AdminPortalProps> = ({ onBackToApp }) => {
  const { theme, toggleTheme } = useTheme();
  const { language, setLanguage, t, tr, trStatus } = useTranslation();

  const friendlyActionLabel = (action: string, maskedSummary?: string | null) => {
    const map: Record<string, string> = {
      ADMIN_PROVISIONED_DOCTOR: tr('Doctor account created', 'चिकित्सक खाता बनाया गया', 'डॉक्टर खाते तयार केले'),
      ADMIN_CREATED_DOCTOR: tr('Doctor account created', 'चिकित्सक खाता बनाया गया', 'डॉक्टर खाते तयार केले'),
      ADMIN_VERIFIED_DOCTOR: tr('Doctor verification updated', 'चिकित्सक सत्यापन अपडेट किया गया', 'डॉक्टर पडताळणी अद्यतनित केली'),
      ADMIN_UPDATED_REVIEWER_ACCESS: tr('Reference reviewer access updated', 'संदर्भ समीक्षक पहुंच अपडेट की गई', 'संदर्भ समीक्षक प्रवेश अद्यतनित केला'),
      ADMIN_UPDATED_USER_STATUS: tr('Account access status updated', 'खाता पहुंच स्थिति अपडेट की गई', 'खाते प्रवेश स्थिती अद्यतनित केली'),
      ADMIN_ISSUED_PASSWORD_RESET_LINK: tr('Single-use password recovery link generated', 'एक-उपयोग पासवर्ड रिकवरी लिंक जनरेट किया गया', 'एक-वेळचा पासवर्ड पुनर्प्राप्ती दुवा तयार केला'),
      ADMIN_RESET_DOCTOR_PASSWORD: tr('Doctor account recovery password updated', 'चिकित्सक खाता रिकवरी पासवर्ड अपडेट किया गया', 'डॉक्टर खाते पुनर्प्राप्ती पासवर्ड अद्यतनित केला'),
      ADMIN_STAGED_DATASET: tr('Medical reference uploaded for review', 'समीक्षा के लिए चिकित्सा संदर्भ अपलोड किया गया', 'पडताळणीसाठी वैद्यकीय संदर्भ अपलोड केला'),
      ADMIN_ROLLED_BACK_DATASET: tr('Medical reference rolled back', 'चिकित्सा संदर्भ रोल बैक किया गया', 'वैद्यकीय संदर्भ मागील आवृत्तीवर आणला'),
      ADMIN_ARCHIVE_REFERENCE: tr('Medical reference archived', 'चिकित्सा संदर्भ संग्रहीत किया गया', 'वैद्यकीय संदर्भ संग्रहित केला'),
      ADMIN_RESTORE_REFERENCE: tr('Medical reference restored for review', 'समीक्षा के लिए चिकित्सा संदर्भ बहाल किया गया', 'पडताळणीसाठी वैद्यकीय संदर्भ पुनर्स्थापित केला'),
      ADMIN_RESOLVED_AI_FEEDBACK: tr('Doctor AI feedback updated', 'चिकित्सक एआई प्रतिक्रिया अपडेट की गई', 'डॉक्टर एआय अभिप्राय अद्यतनित केला'),
      ADMIN_UPDATED_KNOWLEDGE_REQUEST: tr('Knowledge improvement request updated', 'ज्ञान सुधार अनुरोध अपडेट किया गया', 'माहिती सुधारणा विनंती अद्यतनित केली'),
      ADMIN_UPDATED_PLATFORM_SETTING: tr('Platform preferences saved', 'प्लेटफ़ॉर्म प्राथमिकताएँ सहेजी गईं', 'प्लॅटफॉर्म प्राधान्ये जतन केली'),
      USER_PROFILE_UPDATED: tr('Account profile updated', 'खाता प्रोफ़ाइल अपडेट किया गया', 'खाते प्रोफाइल अद्यतनित केले'),
      USER_PASSWORD_CHANGED: tr('Account password changed', 'खाता पासवर्ड बदला गया', 'खाते पासवर्ड बदलला'),
      DOCTOR_REGISTERED_PATIENT: tr('New patient registered by doctor', 'चिकित्सक द्वारा नया रोगी पंजीकृत किया गया', 'डॉक्टरांनी नवीन रुग्णाची नोंदणी केली'),
      ADMIN_LOGIN_2FA: tr('Administrator signed in (2FA verified)', 'प्रशासक ने साइन इन किया (2FA सत्यापित)', 'प्रशासक साइन इन झाले (2FA सत्यापित)'),
      DOCTOR_LOGIN_2FA: tr('Doctor signed in (2FA verified)', 'चिकित्सक ने साइन इन किया (2FA सत्यापित)', 'डॉक्टर साइन इन झाले (2FA सत्यापित)'),
      LOGIN_SUCCESS: tr('Account sign-in completed', 'खाता साइन-इन पूरा हुआ', 'खाते साइन-इन पूर्ण झाले'),
    };
    return map[action] || maskedSummary || action.replace(/_/g, ' ');
  };

  const friendlyCategory = (cat: string) => {
    const map: Record<string, string> = {
      diseases_conditions: tr('Diseases & Conditions', 'रोग और स्थितियाँ', 'रोग व स्थिती'),
      symptoms_findings: tr('Symptoms', 'लक्षण', 'लक्षणे'),
      electropathy_literature: tr('Electropathy Remedies', 'इलेक्ट्रोपैथी औषधियाँ', 'इलेक्ट्रोपॅथी औषधे'),
      clinical_guidelines: tr('Clinical Guidelines', 'क्लिनिकल दिशानिर्देश', 'क्लिनिकल मार्गदर्शक तत्त्वे'),
      contraindications_interactions: tr('Contraindications', 'सावधानियाँ व निषेध', 'प्रतिबंध व काळजी'),
      medical_investigations: tr('Medical Investigations', 'चिकित्सा जांच', 'वैद्यकीय तपासण्या'),
      diagnostic_criteria: tr('Treatment References', 'उपचार संदर्भ', 'उपचार संदर्भ'),
      emergency_red_flags: tr('Emergency Warning Signs', 'आपातकालीन चेतावनी संकेत', 'आणीबाणीची चेतावणी चिन्हे'),
    };
    return map[cat] || cat;
  };

  const docTypeLabel = (dt: string) => {
    const map: Record<string, string> = {
      reference_book: tr('Reference Book', 'संदर्भ पुस्तक', 'संदर्भ ग्रंथ'),
      clinical_guideline: tr('Clinical Guideline', 'क्लिनिकल दिशानिर्देश', 'क्लिनिकल मार्गदर्शक तत्त्व'),
      formulation_compendium: tr('Formulation Compendium', 'फ़ॉर्मूलेशन संग्रह', 'फॉर्म्युलेशन संग्रह'),
      research_paper: tr('Research Paper', 'शोध पत्र', 'संशोधन निबंध'),
    };
    return map[dt] || dt;
  };

  const refStatusInfo = (reviewStatus: string): { label: string; bg: string; color: string } => {
    if (reviewStatus === 'verified') return { label: tr('Approved', 'अनुमोदित', 'मंजूर'), bg: '#D1FAE5', color: '#047857' };
    if (reviewStatus === 'pending_review') return { label: tr('Awaiting Review', 'समीक्षा प्रतीक्षारत', 'तपासणी प्रलंबित'), bg: '#FEF3C7', color: '#B45309' };
    if (reviewStatus === 'deprecated') return { label: tr('Archived', 'संग्रहीत', 'संग्रहित'), bg: '#E2E8F0', color: '#475569' };
    return { label: tr('Rejected', 'अस्वीकृत', 'नाकारलेले'), bg: '#FEE2E2', color: '#B91C1C' };
  };
  const [adminUser, setAdminUser] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login + 2FA State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStep, setLoginStep] = useState<'credentials' | 'otp_2fa'>('credentials');
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Overview
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Doctors Management
  const [doctors, setDoctors] = useState<any[]>([]);
  const [docSearch, setDocSearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState('all');
  const [showCreateDoctor, setShowCreateDoctor] = useState(false);
  const [doctorForm, setDoctorForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    password: '',
    registrationNo: '',
    specialization: 'Electropathy & Integrative Medicine',
    qualification: '',
    clinicName: '',
    autoVerify: false,
    canVerifyReferences: false,
    sendInvite: false,
  });
  const [doctorMsg, setDoctorMsg] = useState<string | null>(null);
  const [recoveryModal, setRecoveryModal] = useState<{ doctorName: string; resetUrl: string; expiresAt: string } | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [activityModal, setActivityModal] = useState<any | null>(null);

  // Medical Knowledge Library
  const [references, setReferences] = useState<any[]>([]);
  const [refFilter, setRefFilter] = useState('all');
  const [refDocTypeFilter, setRefDocTypeFilter] = useState('all');
  const [refSearch, setRefSearch] = useState('');
  const [refMeta, setRefMeta] = useState({
    collectionType: 'clinical_guidelines',
    evidenceClass: 'Class_I_Evidence_Based',
    documentType: 'clinical_guideline',
    sourceName: '',
    title: '',
    publicationDate: '',
  });
  const [refMsg, setRefMsg] = useState<string | null>(null);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [versionModal, setVersionModal] = useState<{ title: string; versions: any[] } | null>(null);

  // AI Quality & Feedback
  const [aiPrefs, setAiPrefs] = useState({
    citationRequired: true,
    responseTone: 'balanced',
    defaultLanguage: 'en',
    includeSafetyWarnings: true,
    maxReferencesPerReply: 5,
  });
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [feedbackSummary, setFeedbackSummary] = useState<Record<string, number>>({});
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState('all');
  const [knowledgeRequests, setKnowledgeRequests] = useState<any[]>([]);
  const [krStatusFilter, setKrStatusFilter] = useState('all');
  const [aiMsg, setAiMsg] = useState<string | null>(null);
  const [graphRagMode, setGraphRagMode] = useState<GraphRagRolloutMode>('on');
  const [graphStats, setGraphStats] = useState<{
    entities: number;
    relations: number;
    communities: number;
    indexedChunks: number;
    activeVersion: number;
  }>({ entities: 0, relations: 0, communities: 0, indexedChunks: 0, activeVersion: 1 });
  const [ragJobs, setRagJobs] = useState<GraphIndexJobItem[]>([]);
  const [reindexingMode, setReindexingMode] = useState<'incremental' | 'full_leiden' | null>(null);
  const [savingGraphMode, setSavingGraphMode] = useState(false);

  // Reports
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | '90d' | 'custom' | 'all'>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Activity & Security
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [platformStatus, setPlatformStatus] = useState<'Available' | 'Temporarily Unavailable' | 'Maintenance Required'>('Available');

  // Platform & Admin Profile Settings
  const [brandingPrefs, setBrandingPrefs] = useState({
    platformName: 'Electropathy AI',
    organizationName: 'Electropathy Clinical Practice Network',
    supportEmail: 'support@electropathyai.local',
    supportPhone: '',
    maintenanceBanner: '',
  });
  const [notifPrefs, setNotifPrefs] = useState({
    enableInAppAlerts: true,
    followUpReminderHours: 24,
    requireConsentBeforeAiAnalysis: true,
  });
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminCurrPwd, setAdminCurrPwd] = useState('');
  const [adminNewPwd, setAdminNewPwd] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    const checkAdminSession = async () => {
      const token = localStorage.getItem('electropathy_admin_token') || localStorage.getItem('electropathy_token');
      if (!token) return;
      const me = await api.getMe();
      if (me.success && me.user?.role === 'admin') {
        setAdminUser(me.user);
        setAdminFullName(me.user.fullName || '');
        setAdminEmail(me.user.email || '');
      }
    };
    checkAdminSession();
  }, []);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await api.adminGetOverview();
      if (res.success) setOverview(res.overview);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadDoctors = useCallback(async () => {
    const res = await api.adminGetDoctors();
    if (res.success) setDoctors(res.doctors || []);
  }, []);

  const loadReferences = useCallback(async () => {
    const res = await api.adminListDatasets('all');
    if (res.success) setReferences(res.documents || []);
  }, []);

  const loadAiQuality = useCallback(async () => {
    const [sRes, fRes, kRes, jRes, stRes] = await Promise.all([
      api.adminGetPlatformSettings(),
      api.adminGetFeedbackReports({ status: feedbackStatusFilter }),
      api.adminListKnowledgeRequests(krStatusFilter),
      api.adminListRagJobs().catch(() => ({ success: false })),
      api.getSystemStatus(),
    ]);
    if (sRes.success && sRes.settings?.ai_quality_preferences) {
      setAiPrefs(sRes.settings.ai_quality_preferences);
    }
    if (sRes.success && sRes.settings?.graph_rag_mode?.mode) {
      setGraphRagMode(sRes.settings.graph_rag_mode.mode);
    }
    if (jRes.success) {
      setRagJobs(jRes.jobs || []);
    }
    if (stRes.reachable) {
      setGraphStats({
        entities: stRes.services.ragModel.graphEntities ?? 0,
        relations: stRes.services.ragModel.graphRelations ?? 0,
        communities: stRes.services.ragModel.graphCommunities ?? 0,
        indexedChunks: stRes.services.ragModel.indexedChunks ?? 0,
        activeVersion: stRes.services.ragModel.activeGraphVersion ?? 1,
      });
    }
    if (fRes.success) {
      setFeedbackList(fRes.feedback || []);
      setFeedbackSummary(fRes.summary || {});
    }
    if (kRes.success) {
      setKnowledgeRequests(kRes.requests || []);
    }
  }, [feedbackStatusFilter, krStatusFilter]);

  const loadReports = useCallback(async () => {
    const res = await api.adminGetOutcomeAnalytics({
      range: dateRange,
      dateFrom: dateRange === 'custom' ? customFrom : undefined,
      dateTo: dateRange === 'custom' ? customTo : undefined,
    });
    if (res.success) setAnalytics(res);
  }, [dateRange, customFrom, customTo]);

  const loadActivity = useCallback(async () => {
    const [aRes, hRes] = await Promise.all([
      api.adminGetAuditLogs(auditPage, 25, {
        search: auditSearch,
        category: auditCategory,
        dateFrom: auditFrom,
        dateTo: auditTo,
      }),
      api.adminGetSystemHealth(),
    ]);
    if (aRes.success) {
      setAuditLogs(aRes.logs || []);
      setAuditTotalPages(aRes.totalPages || 1);
    }
    if (hRes.success && hRes.health) {
      setPlatformStatus(hRes.health.database === 'connected' ? 'Available' : 'Temporarily Unavailable');
    } else {
      setPlatformStatus('Maintenance Required');
    }
  }, [auditPage, auditSearch, auditCategory, auditFrom, auditTo]);

  const loadPlatformSettings = useCallback(async () => {
    const res = await api.adminGetPlatformSettings();
    if (res.success && res.settings) {
      if (res.settings.platform_branding) setBrandingPrefs(res.settings.platform_branding);
      if (res.settings.notification_defaults) setNotifPrefs(res.settings.notification_defaults);
    }
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    if (activeTab === 'overview') loadOverview();
    if (activeTab === 'doctors') loadDoctors();
    if (activeTab === 'library') loadReferences();
    if (activeTab === 'ai_quality') loadAiQuality();
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'activity') loadActivity();
    if (activeTab === 'settings') loadPlatformSettings();
  }, [activeTab, adminUser, loadOverview, loadDoctors, loadReferences, loadAiQuality, loadReports, loadActivity, loadPlatformSettings]);

  const handleAdminStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.adminLogin(email.trim(), password);
      if (res.success && res.requires2FA && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setMaskedMobile(res.maskedMobile || 'registered mobile');
        setDevOtp(res.devOtp || (res.isSampleOtp ? '123456' : null));
        setLoginStep('otp_2fa');
      } else if (res.success && res.user) {
        setAdminUser(res.user);
        setAdminFullName(res.user.fullName || '');
        setAdminEmail(res.user.email || '');
      } else {
        setLoginError(res.message || tr('Invalid administrator credentials.', 'अमान्य व्यवस्थापक क्रेडेंशियल।', 'अवैध प्रशासक तपशील.'));
      }
    } catch {
      setLoginError(tr('Unable to reach administration server.', 'प्रशासन सर्वर से संपर्क नहीं हो सका।', 'प्रशासन सर्व्हरशी संपर्क होऊ शकला नाही.'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.verify2fa(challengeToken, otp.trim());
      if (res.success && res.user && res.user.role === 'admin') {
        setAdminUser(res.user);
        setAdminFullName(res.user.fullName || '');
        setAdminEmail(res.user.email || '');
      } else {
        setLoginError(res.message || tr('2FA verification failed.', '2FA सत्यापन विफल रहा।', '2FA पडताळणी अयशस्वी झाली.'));
      }
    } catch {
      setLoginError(tr('Unable to verify verification code.', 'सत्यापन कोड की पुष्टि करने में असमर्थ।', 'पडताळणी कोड तपासता आला नाही.'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoctorMsg(null);
    const res = await api.adminCreateDoctor({
      fullName: doctorForm.fullName,
      email: doctorForm.email,
      mobileNumber: doctorForm.mobileNumber,
      password: doctorForm.sendInvite ? undefined : doctorForm.password,
      registrationNo: doctorForm.registrationNo,
      specialization: doctorForm.specialization,
      qualification: doctorForm.qualification,
      clinicName: doctorForm.clinicName,
      autoVerify: doctorForm.autoVerify,
      canVerifyReferences: doctorForm.canVerifyReferences,
      sendInvite: doctorForm.sendInvite,
    });
    if (res.success) {
      setDoctorMsg(
        doctorForm.autoVerify
          ? tr('Doctor account created and verified.', 'चिकित्सक खाता बनाया गया और सत्यापित किया गया।', 'डॉक्टर खाते तयार केले आणि पडताळणी केली.')
          : tr(
              'Doctor account created (Pending verification — approve when credentials are checked).',
              'चिकित्सक खाता बनाया गया (सत्यापन लंबित — प्रमाणपत्र जांचने के बाद अनुमोदित करें)।',
              'डॉक्टर खाते तयार केले (पडताळणी प्रलंबित — प्रमाणपत्र तपासल्यानंतर मंजूर करा).'
            )
      );
      if (res.recoveryLink?.resetUrl) {
        setRecoveryModal({
          doctorName: doctorForm.fullName,
          resetUrl: res.recoveryLink.resetUrl,
          expiresAt: res.recoveryLink.expiresAt,
        });
      }
      setShowCreateDoctor(false);
      setDoctorForm({
        fullName: '',
        email: '',
        mobileNumber: '',
        password: '',
        registrationNo: '',
        specialization: 'Electropathy & Integrative Medicine',
        qualification: '',
        clinicName: '',
        autoVerify: false,
        canVerifyReferences: false,
        sendInvite: false,
      });
      loadDoctors();
    } else {
      setDoctorMsg(res.message || tr('Failed to create doctor account.', 'चिकित्सक खाता बनाने में विफल।', 'डॉक्टर खाते तयार करण्यात अयशस्वी.'));
    }
  };

  const handleVerifyDoctor = async (doctorId: string, status: 'verified' | 'pending' | 'suspended') => {
    const res = await api.adminVerifyDoctor(doctorId, status);
    if (res.success) {
      setDoctorMsg(
        tr(
          `Doctor status updated to ${trStatus(status)}.`,
          `चिकित्सक की स्थिति ${trStatus(status)} में अपडेट की गई।`,
          `डॉक्टरांची स्थिती ${trStatus(status)} अशी अद्यतनित केली.`
        )
      );
      loadDoctors();
    }
  };

  const handleToggleReviewer = async (doc: any) => {
    const next = !doc.canVerifyReferences;
    const res = await api.adminSetDoctorReviewer(doc.id, next);
    if (res.success) {
      setDoctorMsg(
        next
          ? tr(
              `${doc.user?.fullName || 'Doctor'} authorized to review Medical Library references.`,
              `${doc.user?.fullName || 'चिकित्सक'} को चिकित्सा पुस्तकालय संदर्भों की समीक्षा करने के लिए अधिकृत किया गया।`,
              `${doc.user?.fullName || 'डॉक्टर'} यांना वैद्यकीय ग्रंथालय संदर्भ तपासण्यासाठी अधिकृत केले.`
            )
          : tr(
              `Reference review access revoked for ${doc.user?.fullName || 'Doctor'}.`,
              `${doc.user?.fullName || 'चिकित्सक'} के लिए संदर्भ समीक्षा पहुंच रद्द की गई।`,
              `${doc.user?.fullName || 'डॉक्टर'} यांचा संदर्भ तपासणी प्रवेश रद्द केला.`
            )
      );
      loadDoctors();
    }
  };

  const handleGenerateRecoveryLink = async (doc: any) => {
    setDoctorMsg(null);
    const res = await api.adminResetDoctorPassword(doc.id);
    if (res.success && res.resetUrl) {
      setCopiedRecovery(false);
      setRecoveryModal({
        doctorName: doc.user?.fullName || tr('Doctor', 'चिकित्सक', 'डॉक्टर'),
        resetUrl: res.resetUrl,
        expiresAt: res.expiresAt,
      });
      setDoctorMsg(
        tr(
          'Single-use 24-hour password recovery link generated and prior sessions signed out.',
          'एक-उपयोग 24-घंटे का पासवर्ड रिकवरी लिंक जनरेट किया गया और पिछले सत्र साइन आउट कर दिए गए।',
          '२४ तासांचा एक-वेळचा पासवर्ड पुनर्प्राप्ती दुवा तयार केला आणि मागील सत्रे साइन आउट केली.'
        )
      );
    } else {
      setDoctorMsg(res.message || tr('Could not generate recovery link.', 'रिकवरी लिंक जनरेट नहीं हो सका।', 'पुनर्प्राप्ती दुवा तयार करता आला नाही.'));
    }
  };

  const handleOpenDoctorActivity = async (docId: string) => {
    const res = await api.adminGetDoctorActivity(docId);
    if (res.success) setActivityModal(res.activity);
  };

  const handleUploadReference = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRef(true);
    setRefMsg(null);
    try {
      const res = await api.adminUploadDataset(file, {
        collectionType: refMeta.collectionType,
        evidenceClass: refMeta.evidenceClass,
        documentType: refMeta.documentType,
        sourceName: refMeta.sourceName || 'Clinic Medical Editorial Team',
        title: refMeta.title || undefined,
        publicationDate: refMeta.publicationDate || undefined,
      });
      if (res.success) {
        setRefMsg(
          tr(
            'Medical reference uploaded and placed in Awaiting Review for authorized Reviewer approval.',
            'चिकित्सा संदर्भ अपलोड किया गया और अधिकृत समीक्षक के अनुमोदन के लिए समीक्षा प्रतीक्षारत में रखा गया।',
            'वैद्यकीय संदर्भ अपलोड केला आणि अधिकृत समीक्षकाच्या मंजुरीसाठी तपासणी प्रलंबित ठेवला.'
          )
        );
        await loadReferences();
      } else {
        setRefMsg(res.message || tr('Reference upload failed.', 'संदर्भ अपलोड विफल रहा।', 'संदर्भ अपलोड अयशस्वी झाले.'));
      }
    } finally {
      setUploadingRef(false);
      e.target.value = '';
    }
  };

  const handleArchiveRestore = async (docId: string, action: 'archive' | 'restore') => {
    const res = await api.adminArchiveDataset(docId, action);
    if (res.success) {
      setRefMsg(
        action === 'archive'
          ? tr('Medical reference archived.', 'चिकित्सा संदर्भ संग्रहीत किया गया।', 'वैद्यकीय संदर्भ संग्रहित केला.')
          : tr('Medical reference restored to Awaiting Review.', 'चिकित्सा संदर्भ समीक्षा प्रतीक्षारत में बहाल किया गया।', 'वैद्यकीय संदर्भ तपासणी प्रलंबितमध्ये पुनर्स्थापित केला.')
      );
      loadReferences();
    }
  };

  const handleViewVersions = async (doc: any) => {
    const res = await api.adminGetDatasetVersions(doc.id);
    if (res.success) {
      setVersionModal({ title: doc.title || doc.fileName, versions: res.versions || [] });
    }
  };

  const handleRollbackVersion = async (docId: string) => {
    const res = await api.adminRollbackDataset(docId);
    if (res.success) {
      setRefMsg(
        tr(
          'Selected version rolled back and placed in Awaiting Review for reviewer verification.',
          'चयनित संस्करण रोल बैक किया गया और समीक्षक सत्यापन के लिए समीक्षा प्रतीक्षारत में रखा गया।',
          'निवडलेली आवृत्ती मागे आणली आणि समीक्षक पडताळणीसाठी तपासणी प्रलंबित ठेवली.'
        )
      );
      setVersionModal(null);
      loadReferences();
    } else {
      setRefMsg(res.message || tr('Rollback failed.', 'रोल बैक विफल रहा।', 'मागील आवृत्तीवर आणणे अयशस्वी झाले.'));
    }
  };

  const handleSaveGraphRagMode = async (nextMode: GraphRagRolloutMode) => {
    setSavingGraphMode(true);
    setAiMsg(null);
    try {
      const res = await api.adminUpdatePlatformSettings('graph_rag_mode', { mode: nextMode });
      if (res.success) {
        setGraphRagMode(nextMode);
        setAiMsg(tr(`GraphRAG rollout mode set to "${nextMode}".`, `GraphRAG मोड "${nextMode}" पर सेट किया गया।`, `GraphRAG मोड "${nextMode}" वर सेट केले.`));
      } else {
        setAiMsg(res.message || tr('Could not update GraphRAG rollout mode.', 'GraphRAG मोड अपडेट नहीं हो सका।', 'GraphRAG मोड अद्यतनित करता आले नाही.'));
      }
    } finally {
      setSavingGraphMode(false);
    }
  };

  const handleTriggerRagReindex = async (mode: 'incremental' | 'full_leiden') => {
    setReindexingMode(mode);
    setAiMsg(null);
    try {
      const res = await api.adminTriggerRagReindex(mode, true);
      if (!res.success || !res.jobId) {
        setAiMsg(res.message || tr('Failed to trigger GraphRAG reindex.', 'GraphRAG रीइंडेक्स शुरू करने में विफल।', 'GraphRAG रीइंडेक्स सुरू करण्यात अयशस्वी.'));
        setReindexingMode(null);
        return;
      }
      setAiMsg(tr(`Started GraphRAG ${mode} job (${res.jobId}). Monitoring status...`, `GraphRAG ${mode} जॉब (${res.jobId}) शुरू किया गया।`, `GraphRAG ${mode} कार्य (${res.jobId}) सुरू केले.`));
      const jobId = res.jobId;
      for (let attempt = 0; attempt < 15; attempt++) {
        await new Promise((r) => setTimeout(r, 1500));
        const st = await api.adminGetRagJobStatus(jobId).catch(() => null);
        if (st?.success && st.job && st.job.status !== 'running') {
          setAiMsg(
            st.job.status === 'completed'
              ? tr(`GraphRAG ${mode} rebuild completed.`, `GraphRAG ${mode} रीबिल्ड पूरा हुआ।`, `GraphRAG ${mode} पुनर्बांधणी पूर्ण झाली.`)
              : tr(`GraphRAG ${mode} job failed: ${st.job.errorMessage || 'Unknown error'}`, `GraphRAG ${mode} जॉब विफल रहा।`, `GraphRAG ${mode} कार्य अयशस्वी झाले.`)
          );
          break;
        }
      }
      await loadAiQuality();
    } finally {
      setReindexingMode(null);
    }
  };

  const handleSaveAiPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiMsg(null);
    const res = await api.adminUpdatePlatformSettings('ai_quality_preferences', aiPrefs);
    if (res.success) {
      setAiMsg(tr('Structured AI quality preferences saved.', 'संरचित एआई गुणवत्ता प्राथमिकताएँ सहेजी गईं।', 'संरचित एआय गुणवत्ता प्राधान्ये जतन केली.'));
    } else {
      setAiMsg(res.message || tr('Could not save AI preferences.', 'एआई प्राथमिकताएँ सहेजी नहीं जा सकीं।', 'एआय प्राधान्ये जतन करता आली नाहीत.'));
    }
  };

  const handleResolveFeedback = async (id: string, resolutionStatus: 'open' | 'reviewed' | 'resolved') => {
    const res = await api.adminResolveFeedback(id, resolutionStatus);
    if (res.success) {
      setAiMsg(
        tr(
          `Feedback marked as ${trStatus(resolutionStatus)}.`,
          `प्रतिक्रिया ${trStatus(resolutionStatus)} के रूप में चिह्नित की गई।`,
          `अभिप्राय ${trStatus(resolutionStatus)} म्हणून चिन्हांकित केला.`
        )
      );
      loadAiQuality();
    }
  };

  const handleResolveKnowledgeReq = async (
    id: string,
    status: 'submitted' | 'under_review' | 'resolved' | 'rejected'
  ) => {
    const res = await api.adminResolveKnowledgeRequest(id, status);
    if (res.success) {
      setAiMsg(
        tr(
          `Knowledge improvement request updated to ${trStatus(status)}.`,
          `ज्ञान सुधार अनुरोध ${trStatus(status)} में अपडेट किया गया।`,
          `माहिती सुधारणा विनंती ${trStatus(status)} अशी अद्यतनित केली.`
        )
      );
      loadAiQuality();
    }
  };

  const handleDownloadCsvReport = async () => {
    try {
      const blob = await api.adminDownloadOutcomeAnalyticsCsv({
        range: dateRange,
        dateFrom: dateRange === 'custom' ? customFrom : undefined,
        dateTo: dateRange === 'custom' ? customTo : undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `electropathy-admin-report-${dateRange}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download errors
    }
  };

  const handleAdminLogout = async () => {
    await api.logout();
    setAdminUser(null);
    onBackToApp();
  };

  const openProfileSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setActiveTab('settings');
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
  };

  if (!adminUser) {
    return (
      <div style={{ maxWidth: '460px', margin: '48px auto', width: '100%', padding: '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '8px' }}>
          <button
            type="button"
            onClick={onBackToApp}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer' }}
          >
            <ArrowLeft size={16} /> {tr('Back to Doctor Sign-In', 'चिकित्सक साइन-इन पर वापस जाएं', 'डॉक्टर साइन-इनवर परत जा')}
          </button>

          <div style={{ display: 'flex', gap: '4px' }}>
            {(['en', 'hi', 'mr'] as const).map((langOpt) => (
              <button
                key={langOpt}
                type="button"
                onClick={() => setLanguage(langOpt)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-medium)',
                  background: language === langOpt ? 'var(--primary)' : 'var(--bg-surface)',
                  color: language === langOpt ? '#FFFFFF' : 'var(--text-main)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {langOpt === 'en' ? 'EN' : langOpt === 'hi' ? 'हिं' : 'मरा'}
              </button>
            ))}
          </div>
        </div>

        <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: '#08142E',
                border: '1px solid rgba(15, 76, 92, 0.2)',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <img src="/logo-mark.png" alt="Electropathy AI Logo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </div>
            <div>
              <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.3rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {tr('Admin Dashboard Sign-In', 'प्रशासक डैशबोर्ड साइन-इन', 'प्रशासक डॅशबोर्ड साइन-इन')}
              </h2>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                {tr('Electropathy AI Governance Portal', 'इलेक्ट्रोपैथी एआई शासन पोर्टल', 'इलेक्ट्रोपॅथी एआय प्रशासन पोर्टल')}
              </div>
            </div>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '18px' }}>
            {tr(
              'Sign in with administrator credentials and 2-step mobile verification.',
              'प्रशासक क्रेडेंशियल और 2-चरणीय मोबाइल सत्यापन के साथ साइन इन करें।',
              'प्रशासक तपशील आणि २-टप्प्यांच्या मोबाइल पडताळणीसह साइन इन करा.'
            )}
          </p>

          {loginError && (
            <div style={{ backgroundColor: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '9px 12px', borderRadius: '8px', fontSize: '0.78rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={15} /> {loginError}
            </div>
          )}

          {loginStep === 'credentials' ? (
            <form onSubmit={handleAdminStep1} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="admin-portal-email" className="input-label">
                  {tr('Administrator Email', 'प्रशासक ईमेल', 'प्रशासक ईमेल')}
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input id="admin-portal-email" name="email" type="email" autoComplete="username" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@electropathy.ai" required style={{ paddingLeft: '34px' }} />
                </div>
              </div>
              <div>
                <label htmlFor="admin-portal-password" className="input-label">
                  {tr('Password', 'पासवर्ड', 'पासवर्ड')}
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input id="admin-portal-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tr('Enter password', 'पासवर्ड दर्ज करें', 'पासवर्ड टाका')} required style={{ paddingLeft: '34px', paddingRight: '36px' }} />
                  <button type="button" aria-label={showPassword ? tr('Hide password', 'पासवर्ड छिपाएं', 'पासवर्ड लपवा') : tr('Show password', 'पासवर्ड दिखाएं', 'पासवर्ड दाखवा')} onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '8px', top: '8px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loginLoading} className="btn-primary" style={{ height: '40px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}>
                {loginLoading
                  ? tr('Checking...', 'जांच की जा रही है...', 'तपासत आहे...')
                  : tr('Continue to Verification', 'सत्यापन पर आगे बढ़ें', 'पडताळणीसाठी पुढे जा')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-main)' }}>
                {tr(
                  `Enter the 6-digit verification code sent to ${maskedMobile}.`,
                  `${maskedMobile} पर भेजा गया 6-अंकीय सत्यापन कोड दर्ज करें।`,
                  `${maskedMobile} वर पाठवलेला ६-अंकी पडताळणी कोड प्रविष्ट करा.`
                )}
              </div>
              {devOtp && (
                <div
                  style={{
                    backgroundColor: '#EFF6FF',
                    border: '1px dashed #93C5FD',
                    color: '#1E40AF',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '0.76rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px',
                  }}
                >
                  <span>
                    {tr('Sample 2FA OTP (Testing):', 'सैंपल 2FA OTP (टेस्टिंग):', 'नमुना 2FA OTP (चाचणी):')}{' '}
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
                      padding: '4px 8px',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tr('Use OTP', 'OTP भरें', 'OTP भरा')}
                  </button>
                </div>
              )}
              <div style={{ position: 'relative' }}>
                <KeyRound size={15} style={{ position: 'absolute', left: '11px', top: '12px', color: '#94A3B8' }} />
                <input type="text" inputMode="numeric" maxLength={6} className="input-field" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder={tr('6-digit code', '6-अंकीय कोड', '६-अंकी कोड')} required style={{ paddingLeft: '34px', letterSpacing: '0.2em', fontWeight: 700 }} />
              </div>
              <button type="submit" disabled={loginLoading} style={{ height: '40px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {loginLoading
                  ? tr('Verifying...', 'सत्यापित हो रहा है...', 'पडताळत आहे...')
                  : tr('Verify & Open Admin Dashboard', 'सत्यापित करें और एडमिन डैशबोर्ड खोलें', 'पडताळा आणि प्रशासक डॅशबोर्ड उघडा')}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // Exact 6 primary Admin destinations
  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: t.adminNav.overview, icon: LayoutDashboard },
    { id: 'doctors', label: t.adminNav.doctors, icon: Users },
    { id: 'library', label: t.adminNav.library, icon: BookOpen },
    { id: 'ai_quality', label: t.adminNav.ai_quality, icon: Sliders },
    { id: 'reports', label: t.adminNav.reports, icon: BarChart3 },
    { id: 'activity', label: t.adminNav.activity, icon: History },
  ];

  const filteredDoctors = doctors.filter((d) => {
    if (docStatusFilter !== 'all' && d.verificationStatus !== docStatusFilter) return false;
    if (docSearch.trim()) {
      const q = docSearch.toLowerCase();
      return (
        d.user?.fullName?.toLowerCase().includes(q) ||
        d.user?.email?.toLowerCase().includes(q) ||
        d.registrationNo?.toLowerCase().includes(q) ||
        d.clinicName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredRefs = references.filter((r) => {
    if (refFilter !== 'all' && r.reviewStatus !== refFilter) return false;
    if (refDocTypeFilter !== 'all' && r.documentType !== refDocTypeFilter) return false;
    if (refSearch.trim()) {
      const q = refSearch.toLowerCase();
      return (
        String(r.title || '').toLowerCase().includes(q) ||
        String(r.fileName || '').toLowerCase().includes(q) ||
        String(r.sourceName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const sidebarContent = (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', padding: '18px 12px', color: '#E2E8F0', position: 'relative' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 6px', marginBottom: '22px' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '9px', background: '#08142E', border: '1px solid rgba(255,255,255,0.16)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img src="/logo-mark.png" alt="Electropathy AI Logo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <div>
            <div className="font-editorial" style={{ fontWeight: 600, fontSize: '1.05rem', color: '#F8FAFC' }}>{brandingPrefs.platformName || 'Electropathy AI'}</div>
            <div style={{ fontSize: '0.68rem', color: '#93A1B1' }}>{tr('Admin Portal', 'एडमिन पोर्टल', 'प्रशासक पोर्टल')}</div>
          </div>
        </div>

        <nav aria-label="Admin primary navigation" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  borderLeft: `2.5px solid ${active ? '#5EEAD4' : 'transparent'}`,
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 600 : 400,
                  background: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                  color: active ? '#FFFFFF' : '#B4C0CC',
                  textAlign: 'left',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                <Icon size={16} style={{ color: active ? '#5EEAD4' : 'currentColor', opacity: active ? 1 : 0.8 }} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Admin Profile Menu in Footer */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '12px', position: 'relative' }}>
        {profileMenuOpen && (
          <div
            style={{
              position: 'absolute',
              bottom: '64px',
              left: '0',
              right: '0',
              background: '#0F172A',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: '12px',
              padding: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              boxShadow: '0 14px 30px rgba(0,0,0,0.35)',
              zIndex: 50,
            }}
          >
            <button type="button" onClick={() => openProfileSettings('profile')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={14} /> {tr('My Profile', 'मेरा प्रोफ़ाइल', 'माझे प्रोफाइल')}
            </button>
            <button type="button" onClick={() => openProfileSettings('branding')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Settings size={14} /> {tr('Branding & Platform Settings', 'ब्रांडिंग और प्लेटफ़ॉर्म सेटिंग्स', 'ब्रँडिंग व प्लॅटफॉर्म सेटिंग्ज')}
            </button>
            <button type="button" onClick={() => openProfileSettings('notifications')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquareHeart size={14} /> {tr('Notifications & Privacy', 'सूचनाएं और गोपनीयता', 'सूचना व गोपनीयता')}
            </button>
            <button type="button" onClick={() => openProfileSettings('security')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={14} /> {tr('Account Security & Password', 'खाता सुरक्षा और पासवर्ड', 'खाते सुरक्षा व पासवर्ड')}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', borderRadius: '8px', color: '#E2E8F0', fontSize: '0.78rem' }}>
              <span>{tr('Language', 'भाषा', 'भाषा')}</span>
              <div style={{ display: 'flex', gap: '3px' }}>
                {(['en', 'hi', 'mr'] as const).map((langOpt) => (
                  <button
                    key={langOpt}
                    type="button"
                    onClick={() => setLanguage(langOpt)}
                    style={{
                      padding: '2px 6px',
                      borderRadius: '5px',
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: language === langOpt ? '#0F766E' : 'transparent',
                      color: '#FFFFFF',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {langOpt === 'en' ? 'EN' : langOpt === 'hi' ? 'हिं' : 'मरा'}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={toggleTheme} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>
                {theme === 'dark'
                  ? tr('Switch to Light Mode', 'लाइट मोड पर स्विच करें', 'लाइट मोडवर स्विच करा')
                  : tr('Switch to Dark Mode', 'डार्क मोड पर स्विच करें', 'डार्क मोडवर स्विच करा')}
              </span>
            </button>
            <button type="button" onClick={handleAdminLogout} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'rgba(239,68,68,0.14)', color: '#FCA5A5', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              <LogOut size={14} /> {t.common.signOut}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen(!profileMenuOpen)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '8px 10px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: '#F8FAFC',
            cursor: 'pointer',
          }}
        >
          <div style={{ textAlign: 'left', minWidth: 0 }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {adminUser.fullName || tr('Administrator', 'प्रशासक', 'प्रशासक')}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>{tr('Profile & Settings', 'प्रोफ़ाइल और सेटिंग्स', 'प्रोफाइल आणि सेटिंग्ज')}</div>
          </div>
          <ChevronDown size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Mobile Header */}
      <div className="hide-on-desktop" style={{ position: 'sticky', top: 0, zIndex: 40, background: '#111C26', color: '#FFFFFF', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <button type="button" onClick={() => setMobileMenuOpen(true)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '6px', color: '#FFF', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img
            src="/logo-mark.png"
            alt="Electropathy AI"
            style={{ width: '28px', height: '28px', borderRadius: '7px', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.16)' }}
          />
          <span className="font-editorial" style={{ fontWeight: 600, fontSize: '1rem', color: '#F8FAFC' }}>
            {tr('Admin Portal', 'एडमिन पोर्टल', 'प्रशासक पोर्टल')}
          </span>
        </div>
        <button type="button" onClick={() => openProfileSettings('profile')} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '6px 10px', color: '#FFF', fontSize: '0.76rem', fontWeight: 600 }}>
          {tr('Settings', 'सेटिंग्स', 'सेटिंग्ज')}
        </button>
      </div>

      {mobileMenuOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', background: 'rgba(15,23,42,0.5)' }} onClick={() => setMobileMenuOpen(false)}>
          <div style={{ width: '260px', background: '#111C26', height: '100%', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setMobileMenuOpen(false)} style={{ position: 'absolute', top: '12px', right: '10px', background: 'rgba(255,255,255,0.12)', border: 'none', borderRadius: '8px', padding: '4px', color: '#FFF' }}>
              <X size={16} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex' }}>
        <aside className="hide-on-mobile" style={{ width: '240px', flexShrink: 0, background: '#111C26', borderRight: '1px solid rgba(255,255,255,0.06)', height: '100vh', maxHeight: '100vh', alignSelf: 'flex-start', position: 'sticky', top: 0, overflowY: 'auto', zIndex: 20 }}>
          {sidebarContent}
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <header
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 30,
              background: 'var(--bg-surface)',
              borderBottom: '1px solid var(--border-light)',
              padding: '8px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
            }}
          >
            <div className="hide-on-mobile" style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              {tr('Governance & System Health', 'शासन और सिस्टम स्वास्थ्य', 'प्रशासन आणि सिस्टम आरोग्य')}
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>
              <ServiceStatusBar compact />
            </div>
          </header>
          <main style={{ flex: 1, minWidth: 0, padding: '24px', maxWidth: '1260px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* 1. DASHBOARD OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.65rem', fontWeight: 600 }}>
                    {tr('Admin Dashboard', 'एडमिन डैशबोर्ड', 'प्रशासक डॅशबोर्ड')}
                  </h2>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    {tr(
                      'Clinic operations, doctor verification, and medical knowledge governance (patient records remain restricted to treating Doctors)',
                      'क्लिनिक संचालन, चिकित्सक सत्यापन और चिकित्सा ज्ञान शासन (रोगी रिकॉर्ड केवल उपचार करने वाले चिकित्सकों तक सीमित रहते हैं)',
                      'क्लिनिक कामकाज, डॉक्टर पडताळणी आणि वैद्यकीय ज्ञान प्रशासन (रुग्ण नोंदी केवळ उपचार करणाऱ्या डॉक्टरांपुरत्या मर्यादित राहतात)'
                    )}
                  </div>
                </div>
                <button type="button" onClick={loadOverview} className="btn-secondary" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
                  <RefreshCw size={14} /> {tr('Refresh', 'रीफ्रेश करें', 'रीफ्रेश करा')}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px' }}>
                {[
                  { label: tr('Total Doctors', 'कुल चिकित्सक', 'एकूण डॉक्टर'), value: overview?.doctors?.total ?? 0 },
                  { label: tr('Verified Doctors', 'सत्यापित चिकित्सक', 'सत्यापित डॉक्टर'), value: overview?.doctors?.verified ?? 0 },
                  { label: tr('Pending Approvals', 'लंबित अनुमोदन', 'प्रलंबित मंजुरी'), value: overview?.doctors?.pending ?? 0 },
                  { label: tr('Active Accounts', 'सक्रिय खाते', 'सक्रिय खाती'), value: overview?.users?.active ?? 0 },
                  { label: tr('Total Patients (Aggregate)', 'कुल रोगी (समग्र)', 'एकूण रुग्ण (एकत्रित)'), value: overview?.patients?.totalRecords ?? 0 },
                  { label: tr('Total Consultations', 'कुल परामर्श', 'एकूण सल्लामसलती'), value: overview?.consultations?.total ?? 0 },
                  { label: tr('Approved References', 'अनुमोदित संदर्भ', 'मंजूर संदर्भ'), value: overview?.knowledgeBase?.approved ?? 0 },
                  { label: tr('Awaiting Review', 'समीक्षा प्रतीक्षारत', 'तपासणी प्रलंबित'), value: overview?.knowledgeBase?.awaitingReview ?? 0 },
                ].map((kpi, idx) => (
                  <div key={idx} className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '16px 18px' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{kpi.label}</div>
                    <div className="kpi-number" style={{ fontSize: '1.75rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px' }}>
                      {loadingOverview ? '—' : kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button type="button" onClick={() => { setActiveTab('doctors'); setShowCreateDoctor(true); }} className="btn-primary" style={{ padding: '9px 16px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem' }}>
                  <UserPlus size={15} /> {tr('Add Doctor', 'चिकित्सक जोड़ें', 'डॉक्टर जोडा')}
                </button>
                <button type="button" onClick={() => { setDocStatusFilter('pending'); setActiveTab('doctors'); }} className="btn-accent" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  {tr('Review Doctor Approvals', 'चिकित्सक अनुमोदन की समीक्षा करें', 'डॉक्टर मंजुरी तपासा')} ({overview?.doctors?.pending ?? 0})
                </button>
                <button type="button" onClick={() => setActiveTab('library')} className="btn-secondary" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  {tr('Upload Medical Reference', 'चिकित्सा संदर्भ अपलोड करें', 'वैद्यकीय संदर्भ अपलोड करा')}
                </button>
                <button type="button" onClick={() => setActiveTab('reports')} className="btn-secondary" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  {tr('View Reports', 'रिपोर्ट देखें', 'अहवाल पहा')}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem', fontWeight: 600 }}>
                    {tr('Items Requiring Attention', 'ध्यान देने योग्य आइटम', 'लक्ष देण्याजोग्या बाबी')}
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.84rem' }}>
                    <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--warning-light)', border: '1px solid var(--border-light)', color: 'var(--warning)' }}>
                      <strong>{overview?.doctors?.pending ?? 0}</strong>{' '}
                      {tr('Doctor account(s) awaiting credential verification', 'चिकित्सक खाता प्रमाणपत्र सत्यापन की प्रतीक्षा में हैं', 'डॉक्टर खाती प्रमाणपत्र पडताळणीच्या प्रतीक्षेत आहेत')}
                    </div>
                    <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--primary-light)', border: '1px solid var(--border-light)', color: 'var(--primary)' }}>
                      <strong>{overview?.knowledgeBase?.awaitingReview ?? 0}</strong>{' '}
                      {tr('Medical Reference(s) awaiting Reviewer approval', 'चिकित्सा संदर्भ समीक्षक के अनुमोदन की प्रतीक्षा में हैं', 'वैद्यकीय संदर्भ समीक्षकाच्या मंजुरीच्या प्रतीक्षेत आहेत')}
                    </div>
                  </div>
                </div>

                <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 800 }}>
                    {tr('Recent Activity', 'हाल की गतिविधि', 'अलीकडील घडामोडी')}
                  </h3>
                  {(!overview?.recentActivities || overview.recentActivities.length === 0) ? (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      {tr('No recent activity recorded.', 'कोई हालिया गतिविधि दर्ज नहीं।', 'अलीकडील कोणतीही घडामोड नोंदलेली नाही.')}
                    </div>
                  ) : (
                    overview.recentActivities.slice(0, 6).map((act) => (
                      <div key={act.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>{friendlyActionLabel(act.action, act.maskedSummary)}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{new Date(act.createdAt).toLocaleDateString()}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* 2. DOCTORS */}
          {activeTab === 'doctors' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t.adminNav.doctors}</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {tr(
                      'Provision doctor accounts, verify registrations, grant reference reviewer authority, and issue single-use recovery links',
                      'चिकित्सक खाते बनाएँ, पंजीकरण सत्यापित करें, संदर्भ समीक्षक अधिकार दें और एक-उपयोग रिकवरी लिंक जारी करें',
                      'डॉक्टर खाती तयार करा, नोंदणी पडताळा, संदर्भ समीक्षक अधिकार द्या आणि एक-वेळचे पुनर्प्राप्ती दुवे द्या'
                    )}
                  </div>
                </div>
                <button type="button" onClick={() => setShowCreateDoctor(!showCreateDoctor)} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={15} /> {tr('+ Add Doctor', '+ चिकित्सक जोड़ें', '+ डॉक्टर जोडा')}
                </button>
              </div>

              {doctorMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{doctorMsg}</div>}

              {showCreateDoctor && (
                <form onSubmit={handleCreateDoctor} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                    <input className="input-field" placeholder={tr('Doctor Full Name *', 'चिकित्सक का पूरा नाम *', 'डॉक्टरांचे पूर्ण नाव *')} value={doctorForm.fullName} onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })} required />
                    <input className="input-field" type="email" placeholder={tr('Email *', 'ईमेल *', 'ईमेल *')} value={doctorForm.email} onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })} required />
                    <input className="input-field" placeholder={tr('Mobile (+91...) *', 'मोबाइल (+91...) *', 'मोबाइल (+91...) *')} value={doctorForm.mobileNumber} onChange={(e) => setDoctorForm({ ...doctorForm, mobileNumber: e.target.value })} required />
                    {!doctorForm.sendInvite && (
                      <input className="input-field" type="password" placeholder={tr('Initial Password (min 8 chars) *', 'प्रारंभिक पासवर्ड (न्यूनतम 8 अक्षर) *', 'सुरुवातीचा पासवर्ड (किमान ८ अक्षरे) *')} value={doctorForm.password} onChange={(e) => setDoctorForm({ ...doctorForm, password: e.target.value })} required={!doctorForm.sendInvite} minLength={8} />
                    )}
                    <input className="input-field" placeholder={tr('Registration Number', 'पंजीकरण संख्या', 'नोंदणी क्रमांक')} value={doctorForm.registrationNo} onChange={(e) => setDoctorForm({ ...doctorForm, registrationNo: e.target.value })} />
                    <input className="input-field" placeholder={tr('Qualifications (e.g., BEMS, MD)', 'योग्यता (उदा., BEMS, MD)', 'पात्रता (उदा., BEMS, MD)')} value={doctorForm.qualification} onChange={(e) => setDoctorForm({ ...doctorForm, qualification: e.target.value })} />
                    <input className="input-field" placeholder={tr('Clinic Name', 'क्लिनिक का नाम', 'क्लिनिकचे नाव')} value={doctorForm.clinicName} onChange={(e) => setDoctorForm({ ...doctorForm, clinicName: e.target.value })} />
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.8rem' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.sendInvite} onChange={(e) => setDoctorForm({ ...doctorForm, sendInvite: e.target.checked })} />
                      {tr('Generate single-use setup link (no preset password)', 'एक-उपयोग सेटअप लिंक जनरेट करें (कोई पूर्व पासवर्ड नहीं)', 'एक-वेळचा सेटअप दुवा तयार करा (पूर्व पासवर्डशिवाय)')}
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.autoVerify} onChange={(e) => setDoctorForm({ ...doctorForm, autoVerify: e.target.checked })} />
                      {tr('Mark credentials verified immediately', 'प्रमाणपत्र तुरंत सत्यापित के रूप में चिह्नित करें', 'प्रमाणपत्र त्वरित पडताळलेले म्हणून चिन्हांकित करा')}
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.canVerifyReferences} onChange={(e) => setDoctorForm({ ...doctorForm, canVerifyReferences: e.target.checked })} />
                      {tr('Authorize as Medical Reference Reviewer', 'चिकित्सा संदर्भ समीक्षक के रूप में अधिकृत करें', 'वैद्यकीय संदर्भ समीक्षक म्हणून अधिकृत करा')}
                    </label>
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      {tr('Create Doctor Account', 'चिकित्सक खाता बनाएं', 'डॉक्टर खाते तयार करा')}
                    </button>
                  </div>
                </form>
              )}

              <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', gap: '8px', padding: '0 10px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
                  <Search size={15} color="#64748B" />
                  <input value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder={tr('Search by name, email, clinic, or registration...', 'नाम, ईमेल, क्लिनिक या पंजीकरण से खोजें...', 'नाव, ईमेल, क्लिनिक किंवा नोंदणी क्रमांकाने शोधा...')} style={{ flex: 1, border: 'none', background: 'transparent', padding: '8px 0', outline: 'none', fontSize: '0.84rem', color: 'var(--text-main)' }} />
                </div>
                <select value={docStatusFilter} onChange={(e) => setDocStatusFilter(e.target.value)} className="input-field" style={{ padding: '8px 12px', borderRadius: '10px' }}>
                  <option value="all">{tr('All Verification Statuses', 'सभी सत्यापन स्थितियाँ', 'सर्व पडताळणी स्थिती')}</option>
                  <option value="verified">{trStatus('verified')}</option>
                  <option value="pending">{tr('Pending Approval', 'अनुमोदन लंबित', 'मंजुरी प्रलंबित')}</option>
                  <option value="suspended">{trStatus('suspended')}</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredDoctors.map((d) => (
                  <div key={d.id} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.96rem' }}>{d.user?.fullName || tr('Doctor', 'चिकित्सक', 'डॉक्टर')}</strong>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: d.verificationStatus === 'verified' ? '#D1FAE5' : d.verificationStatus === 'pending' ? '#FEF3C7' : '#FEE2E2', color: d.verificationStatus === 'verified' ? '#047857' : d.verificationStatus === 'pending' ? '#B45309' : '#B91C1C' }}>
                          {d.verificationStatus === 'verified'
                            ? trStatus('verified')
                            : d.verificationStatus === 'pending'
                              ? tr('Pending Approval', 'अनुमोदन लंबित', 'मंजुरी प्रलंबित')
                              : trStatus('suspended')}
                        </span>
                        {d.canVerifyReferences && (
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: '#E0F2FE', color: '#0369A1', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Award size={11} /> {tr('Reference Reviewer', 'संदर्भ समीक्षक', 'संदर्भ समीक्षक')}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                        {d.user?.email} • {d.user?.mobileNumber} • {tr('Reg:', 'पंजीकरण:', 'नोंदणी:')} {d.registrationNo || tr('Not provided', 'प्रदान नहीं किया गया', 'दिलेले नाही')} • {d.qualification || tr('Qualifications on file', 'योग्यता दर्ज है', 'पात्रता नोंदीत आहे')} • {d.clinicName || tr('Clinic', 'क्लिनिक', 'क्लिनिक')}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {d.verificationStatus !== 'verified' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'verified')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#10B981', color: '#FFF', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <CheckCircle size={13} /> {tr('Verify', 'सत्यापित करें', 'पडताळा')}
                        </button>
                      )}
                      {d.verificationStatus !== 'suspended' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'suspended')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <XCircle size={13} /> {tr('Suspend', 'निलंबित करें', 'निलंबित करा')}
                        </button>
                      )}
                      <button type="button" onClick={() => handleToggleReviewer(d)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #BAE6FD', background: d.canVerifyReferences ? '#E0F2FE' : 'var(--bg-elevated)', color: '#0369A1', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                        <Award size={13} /> {d.canVerifyReferences ? tr('Revoke Reviewer', 'समीक्षक अधिकार हटाएं', 'समीक्षक अधिकार काढा') : tr('Grant Reviewer', 'समीक्षक बनाएं', 'समीक्षक अधिकार द्या')}
                      </button>
                      <button type="button" onClick={() => handleOpenDoctorActivity(d.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.76rem', cursor: 'pointer' }}>
                        <Activity size={13} /> {tr('Activity', 'गतिविधि', 'घडामोडी')}
                      </button>
                      <button type="button" onClick={() => handleGenerateRecoveryLink(d)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.76rem', cursor: 'pointer' }}>
                        {tr('Send Recovery Link', 'रिकवरी लिंक भेजें', 'पुनर्प्राप्ती दुवा पाठवा')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {recoveryModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setRecoveryModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                      {tr('Single-Use Password Recovery Link', 'एक-उपयोग पासवर्ड रिकवरी लिंक', 'एक-वेळचा पासवर्ड पुनर्प्राप्ती दुवा')}
                    </h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {tr(
                        `Share this single-use link with ${recoveryModal.doctorName}. Prior sessions have been signed out. Expires ${new Date(recoveryModal.expiresAt).toLocaleString()}.`,
                        `यह एक-उपयोग लिंक ${recoveryModal.doctorName} के साथ साझा करें। पिछले सत्र साइन आउट कर दिए गए हैं। समाप्ति: ${new Date(recoveryModal.expiresAt).toLocaleString()}।`,
                        `हा एक-वेळचा दुवा ${recoveryModal.doctorName} यांना पाठवा. मागील सत्रे साइन आउट केली आहेत. मुदत: ${new Date(recoveryModal.expiresAt).toLocaleString()}.`
                      )}
                    </div>
                    <input readOnly value={recoveryModal.resetUrl} className="input-field" style={{ fontSize: '0.78rem', fontFamily: 'monospace' }} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(recoveryModal.resetUrl);
                          setCopiedRecovery(true);
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {copiedRecovery ? <Check size={14} /> : <Copy size={14} />}
                        {copiedRecovery ? tr('Copied', 'कॉपी किया गया', 'कॉपी झाले') : tr('Copy Link', 'लिंक कॉपी करें', 'दुवा कॉपी करा')}
                      </button>
                      <button type="button" onClick={() => setRecoveryModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>
                        {tr('Close', 'बंद करें', 'बंद करा')}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activityModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setActivityModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                      {tr('Doctor Operational Activity', 'चिकित्सक परिचालन गतिविधि', 'डॉक्टर कामकाज माहिती')} — {activityModal.doctorName}
                    </h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {tr('Aggregate operational counts only; patient records remain private.', 'केवल समग्र परिचालन संख्या; रोगी रिकॉर्ड निजी रहते हैं।', 'केवल एकत्रित कामकाज आकडेवारी; रुग्णांच्या नोंदी गोपनीय राहतात.')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', fontSize: '0.82rem' }}>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('Active Patients:', 'सक्रिय रोगी:', 'सक्रिय रुग्ण:')} <strong>{activityModal.activePatients}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('Archived Patients:', 'संग्रहीत रोगी:', 'संग्रहित रुग्ण:')} <strong>{activityModal.archivedPatients}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('Consultations:', 'परामर्श:', 'सल्लामसलती:')} <strong>{activityModal.totalConsultations}</strong> ({activityModal.draftConsultations} {tr('drafts', 'ड्राफ्ट', 'मसुदे')})</div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('AI Conversations:', 'एआई बातचीत:', 'एआय संभाषणे:')} <strong>{activityModal.aiConversations}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('References Reviewed:', 'समीक्षित संदर्भ:', 'तपासलेले संदर्भ:')} <strong>{activityModal.reviewedKnowledgeDocs}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>{tr('Last Visit:', 'अंतिम विज़िट:', 'शेवटची भेट:')} <strong>{activityModal.lastConsultationAt ? new Date(activityModal.lastConsultationAt).toLocaleDateString() : '—'}</strong></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" onClick={() => setActivityModal(null)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>
                        {tr('Close', 'बंद करें', 'बंद करा')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 3. MEDICAL KNOWLEDGE */}
          {activeTab === 'library' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t.adminNav.library}</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {tr(
                    'Upload clinical references with document metadata; authorized Reference Reviewers approve items before live AI use',
                    'दस्तावेज़ मेटाडेटा के साथ क्लिनिकल संदर्भ अपलोड करें; लाइव एआई उपयोग से पहले अधिकृत संदर्भ समीक्षक उन्हें अनुमोदित करते हैं',
                    'दस्तऐवज माहितीसह क्लिनिकल संदर्भ अपलोड करा; थेट एआय वापरापूर्वी अधिकृत संदर्भ समीक्षक त्यांना मंजुरी देतात'
                  )}
                </div>
              </div>

              {refMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{refMsg}</div>}

              <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', alignItems: 'center' }}>
                <input className="input-field" placeholder={tr('Reference Title *', 'संदर्भ शीर्षक *', 'संदर्भ शीर्षक *')} value={refMeta.title} onChange={(e) => setRefMeta({ ...refMeta, title: e.target.value })} />
                <input className="input-field" placeholder={tr('Author / Source *', 'लेखक / स्रोत *', 'लेखक / स्रोत *')} value={refMeta.sourceName} onChange={(e) => setRefMeta({ ...refMeta, sourceName: e.target.value })} />
                <input className="input-field" type="date" title={tr('Publication Date', 'प्रकाशन तिथि', 'प्रकाशन तारीख')} value={refMeta.publicationDate} onChange={(e) => setRefMeta({ ...refMeta, publicationDate: e.target.value })} />
                <select className="input-field" value={refMeta.documentType} onChange={(e) => setRefMeta({ ...refMeta, documentType: e.target.value })}>
                  {DOC_TYPE_IDS.map((k) => (
                    <option key={k} value={k}>{docTypeLabel(k)}</option>
                  ))}
                </select>
                <select className="input-field" value={refMeta.collectionType} onChange={(e) => setRefMeta({ ...refMeta, collectionType: e.target.value })}>
                  {CATEGORY_IDS.map((id) => (
                    <option key={id} value={id}>{friendlyCategory(id)}</option>
                  ))}
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px 14px', borderRadius: '10px', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: uploadingRef ? 'wait' : 'pointer' }}>
                  <Upload size={15} /> {uploadingRef ? tr('Uploading...', 'अपलोड हो रहा है...', 'अपलोड होत आहे...') : tr('Upload Reference', 'संदर्भ अपलोड करें', 'संदर्भ अपलोड करा')}
                  <input type="file" accept=".json,.csv,.xlsx,.xls,.txt" onChange={handleUploadReference} disabled={uploadingRef} style={{ display: 'none' }} />
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: tr('All', 'सभी', 'सर्व') },
                    { id: 'pending_review', label: tr('Awaiting Review', 'समीक्षा प्रतीक्षारत', 'तपासणी प्रलंबित') },
                    { id: 'verified', label: tr('Approved', 'अनुमोदित', 'मंजूर') },
                    { id: 'rejected', label: tr('Rejected', 'अस्वीकृत', 'नाकारलेले') },
                    { id: 'deprecated', label: tr('Archived', 'संग्रहीत', 'संग्रहित') },
                  ].map((f) => (
                    <button key={f.id} type="button" onClick={() => setRefFilter(f.id)} style={{ padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--border-medium)', background: refFilter === f.id ? '#0B2D3E' : 'var(--bg-surface)', color: refFilter === f.id ? '#FFF' : 'var(--text-main)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                      {f.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input className="input-field" placeholder={tr('Search title or source...', 'शीर्षक या स्रोत खोजें...', 'शीर्षक किंवा स्रोत शोधा...')} value={refSearch} onChange={(e) => setRefSearch(e.target.value)} style={{ width: '200px' }} />
                  <select className="input-field" value={refDocTypeFilter} onChange={(e) => setRefDocTypeFilter(e.target.value)}>
                    <option value="all">{tr('All Types', 'सभी प्रकार', 'सर्व प्रकार')}</option>
                    {DOC_TYPE_IDS.map((k) => (
                      <option key={k} value={k}>{docTypeLabel(k)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredRefs.map((doc) => {
                  const st = refStatusInfo(doc.reviewStatus);
                  return (
                    <div key={doc.id} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <strong>{doc.title || doc.fileName}</strong>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: st.bg, color: st.color }}>{st.label}</span>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', background: '#EFF6FF', color: '#1E40AF', fontWeight: 600 }}>
                            {friendlyCategory(doc.collectionType)}
                          </span>
                          {doc.documentType && (
                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', background: '#F1F5F9', color: '#334155', fontWeight: 600 }}>
                              {docTypeLabel(doc.documentType)}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                          {tr('Source:', 'स्रोत:', 'स्रोत:')} {doc.sourceName || tr('Clinical Team', 'क्लिनिकल टीम', 'क्लिनिकल टीम')} • {tr('Version', 'संस्करण', 'आवृत्ती')} {doc.version || 1} {doc.publicationDate ? `• ${tr('Published', 'प्रकाशित', 'प्रकाशित')} ${doc.publicationDate}` : ''} • {tr('Uploaded', 'अपलोड तिथि', 'अपलोड तारीख')} {new Date(doc.createdAt).toLocaleDateString()}
                        </div>
                        {doc.reviewComments && (
                          <div style={{ fontSize: '0.75rem', color: '#B45309', marginTop: '4px' }}>
                            {tr('Reviewer Notes:', 'समीक्षक टिप्पणियाँ:', 'समीक्षक नोंदी:')} {doc.reviewComments}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => handleViewVersions(doc)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                          <FileClock size={13} /> {tr('History', 'इतिहास', 'इतिहास')}
                        </button>
                        {doc.reviewStatus !== 'deprecated' ? (
                          <button type="button" onClick={() => handleArchiveRestore(doc.id, 'archive')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                            <Archive size={13} /> {tr('Archive', 'संग्रहीत करें', 'संग्रहित करा')}
                          </button>
                        ) : (
                          <button type="button" onClick={() => handleArchiveRestore(doc.id, 'restore')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #0F766E', background: '#F0FDFA', color: '#0F766E', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                            <RotateCcw size={13} /> {tr('Restore for Review', 'समीक्षा के लिए बहाल करें', 'तपासणीसाठी पुनर्स्थापित करा')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {versionModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setVersionModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '520px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                      {tr('Version History', 'संस्करण इतिहास', 'आवृत्ती इतिहास')} — {versionModal.title}
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                      {versionModal.versions.map((v) => {
                        const st = refStatusInfo(v.reviewStatus);
                        return (
                          <div key={v.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <div style={{ fontSize: '0.8rem' }}>
                              <strong>{tr('Version', 'संस्करण', 'आवृत्ती')} {v.version}</strong> <span style={{ padding: '1px 7px', borderRadius: '999px', fontSize: '0.68rem', background: st.bg, color: st.color, fontWeight: 700 }}>{st.label}</span>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {tr('Uploaded', 'अपलोड तिथि', 'अपलोड तारीख')} {new Date(v.createdAt).toLocaleDateString()}
                              </div>
                            </div>
                            {v.reviewStatus !== 'pending_review' && (
                              <button type="button" onClick={() => handleRollbackVersion(v.id)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}>
                                {tr('Restore Version', 'संस्करण बहाल करें', 'आवृत्ती पुनर्स्थापित करा')}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" onClick={() => setVersionModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>
                        {tr('Close', 'बंद करें', 'बंद करा')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 4. AI QUALITY & FEEDBACK */}
          {activeTab === 'ai_quality' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t.adminNav.ai_quality}</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  {tr(
                    'Structured clinical assistant preferences, sanitized Doctor feedback triage, and knowledge improvement requests',
                    'संरचित क्लिनिकल सहायक प्राथमिकताएँ, अनाम चिकित्सक प्रतिक्रिया समीक्षा और ज्ञान सुधार अनुरोध',
                    'संरचित क्लिनिकल सहाय्यक प्राधान्ये, डॉक्टरांचा अभिप्राय तपासणी आणि माहिती सुधारणा विनंत्या'
                  )}
                </div>
              </div>

              {aiMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{aiMsg}</div>}

              <form onSubmit={handleSaveAiPrefs} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--primary-light)', border: '1px solid var(--border-medium)', fontSize: '0.8rem', color: 'var(--primary)' }}>
                  <strong>{tr('Clinical Safety Guardrails Locked:', 'क्लिनिकल सुरक्षा नियम लॉक हैं:', 'क्लिनिकल सुरक्षितता नियम लॉक आहेत:')}</strong>{' '}
                  {tr(
                    'Clinician-only access, source grounding, and separation between Doctor decisions and AI suggestions are permanently enforced.',
                    'केवल चिकित्सक पहुंच, स्रोत आधार और चिकित्सक निर्णय व एआई सुझावों के बीच अलगाव स्थायी रूप से लागू है।',
                    'केवळ डॉक्टरांचा प्रवेश, स्रोताधारित उत्तरे आणि डॉक्टरांचे निर्णय व एआय सूचना यांतील वेगळेपण कायमस्वरूपी लागू आहे.'
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                      {tr('Default Language', 'डिफ़ॉल्ट भाषा', 'डीफॉल्ट भाषा')}
                    </label>
                    <select value={aiPrefs.defaultLanguage} onChange={(e) => setAiPrefs({ ...aiPrefs, defaultLanguage: e.target.value })} className="input-field" style={{ width: '100%' }}>
                      <option value="en">English</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                      <option value="mr">मराठी (Marathi)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                      {tr('Response Detail Style', 'उत्तर विवरण शैली', 'उत्तर तपशील शैली')}
                    </label>
                    <select value={aiPrefs.responseTone} onChange={(e) => setAiPrefs({ ...aiPrefs, responseTone: e.target.value })} className="input-field" style={{ width: '100%' }}>
                      <option value="concise">{tr('Concise Summary', 'संक्षिप्त सारांश', 'थोडक्यात सारांश')}</option>
                      <option value="balanced">{tr('Balanced Clinical Guidance', 'संतुलित क्लिनिकल मार्गदर्शन', 'संतुलित क्लिनिकल मार्गदर्शन')}</option>
                      <option value="detailed">{tr('Detailed Clinical Rationale', 'विस्तृत क्लिनिकल तर्क', 'सविस्तर क्लिनिकल स्पष्टीकरण')}</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                      {tr('Max Citations Shown', 'अधिकतम दिखाए जाने वाले संदर्भ', 'कमाल दाखवलेले संदर्भ')}
                    </label>
                    <input type="number" min={1} max={10} value={aiPrefs.maxReferencesPerReply} onChange={(e) => setAiPrefs({ ...aiPrefs, maxReferencesPerReply: Number(e.target.value) || 5 })} className="input-field" style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.82rem' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={aiPrefs.citationRequired} onChange={(e) => setAiPrefs({ ...aiPrefs, citationRequired: e.target.checked })} />
                    {tr('Always display medical source citations', 'हमेशा चिकित्सा स्रोत उद्धरण दिखाएं', 'नेहमी वैद्यकीय स्रोत संदर्भ दाखवा')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={aiPrefs.includeSafetyWarnings} onChange={(e) => setAiPrefs({ ...aiPrefs, includeSafetyWarnings: e.target.checked })} />
                    {tr('Highlight contraindication & red-flag warnings', 'निषेध और आपातकालीन चेतावनी संकेतों को हाइलाइट करें', 'प्रतिबंध व धोक्याची चेतावणी चिन्हे ठळक करा')}
                  </label>
                </div>
                <div>
                  <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                    {tr('Save AI Quality Preferences', 'एआई गुणवत्ता प्राथमिकताएँ सहेजें', 'एआय गुणवत्ता प्राधान्ये जतन करा')}
                  </button>
                </div>
              </form>

              {/* GraphRAG Governance, Rollout Mode & Index Ops */}
              <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <GitBranch size={16} color="#157A8C" />
                      {tr('GraphRAG Knowledge Graph & Rollout Control', 'GraphRAG नॉलेज ग्राफ और रोलआउट नियंत्रण', 'GraphRAG नॉलेज ग्राफ व रोलआउट नियंत्रण')}
                    </h4>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {tr(
                        `Active Graph v${graphStats.activeVersion} • ${graphStats.entities} verified entities • ${graphStats.relations} relations • ${graphStats.communities} Leiden communities • ${graphStats.indexedChunks} chunks`,
                        `सक्रिय ग्राफ v${graphStats.activeVersion} • ${graphStats.entities} इकाइयाँ • ${graphStats.relations} संबंध • ${graphStats.communities} कम्युनिटी • ${graphStats.indexedChunks} चंक्स`,
                        `सक्रिय ग्राफ v${graphStats.activeVersion} • ${graphStats.entities} घटक • ${graphStats.relations} संबंध • ${graphStats.communities} गट • ${graphStats.indexedChunks} संदर्भ`
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {(['on', 'shadow', 'off'] as GraphRagRolloutMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={savingGraphMode}
                        onClick={() => void handleSaveGraphRagMode(m)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-medium)',
                          background: graphRagMode === m ? '#0F766E' : 'var(--bg-page)',
                          color: graphRagMode === m ? '#FFFFFF' : 'var(--text-main)',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          cursor: savingGraphMode ? 'wait' : 'pointer',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    disabled={reindexingMode !== null}
                    onClick={() => void handleTriggerRagReindex('incremental')}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '9px',
                      border: 'none',
                      background: '#157A8C',
                      color: '#FFFFFF',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: reindexingMode !== null ? 'wait' : 'pointer',
                    }}
                  >
                    {reindexingMode === 'incremental'
                      ? tr('Running Incremental Sync...', 'इंक्रीमेंटल सिंक चल रहा है...', 'वाढीव सिंक सुरू आहे...')
                      : tr('Run Incremental Delta Sync', 'इंक्रीमेंटल डेल्टा सिंक चलाएं', 'वाढीव डेल्टा सिंक चालवा')}
                  </button>
                  <button
                    type="button"
                    disabled={reindexingMode !== null}
                    onClick={() => void handleTriggerRagReindex('full_leiden')}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '9px',
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-page)',
                      color: 'var(--text-main)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: reindexingMode !== null ? 'wait' : 'pointer',
                    }}
                  >
                    {reindexingMode === 'full_leiden'
                      ? tr('Running Blue/Green Leiden Rebuild...', 'लेडेन रीबिल्ड चल रहा है...', 'लेडेन पुनर्बांधणी सुरू आहे...')
                      : tr('Full Blue/Green Leiden Rebuild', 'पूर्ण ब्लू/ग्रीन लेडेन रीबिल्ड', 'पूर्ण ब्लू/ग्रीन लेडेन पुनर्बांधणी')}
                  </button>
                </div>

                {ragJobs.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {tr('Recent Graph Index Runs:', 'हाल के ग्राफ इंडेक्स जॉब्स:', 'अलीकडील ग्राफ इंडेक्स कामे:')}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px' }}>
                      {ragJobs.slice(0, 6).map((job, idx) => (
                        <div key={job.id || job.jobId || idx} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-page)', fontSize: '0.74rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                            <span>{job.triggerType || job.mode || 'reindex'}</span>
                            <span style={{ color: job.status === 'completed' ? '#059669' : job.status === 'failed' ? '#DC2626' : '#D97706' }}>
                              {job.status}
                            </span>
                          </div>
                          <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>
                            v{job.graphVersion ?? job.activeGraphVersion ?? graphStats.activeVersion} • {job.tokensUsed ?? 0} tok (${Number(job.estimatedCostUsd ?? 0).toFixed(4)})
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontWeight: 800 }}>
                      {tr('Doctor Feedback', 'चिकित्सक प्रतिक्रिया', 'डॉक्टर अभिप्राय')} ({feedbackList.length})
                    </h4>
                    <select value={feedbackStatusFilter} onChange={(e) => setFeedbackStatusFilter(e.target.value)} className="input-field" style={{ padding: '4px 8px', fontSize: '0.76rem' }}>
                      <option value="all">{tr('All', 'सभी', 'सर्व')} ({(feedbackSummary.open || 0) + (feedbackSummary.reviewed || 0) + (feedbackSummary.resolved || 0)})</option>
                      <option value="open">{trStatus('open')} ({feedbackSummary.open || 0})</option>
                      <option value="reviewed">{trStatus('reviewed')} ({feedbackSummary.reviewed || 0})</option>
                      <option value="resolved">{trStatus('resolved')} ({feedbackSummary.resolved || 0})</option>
                    </select>
                  </div>
                  {feedbackList.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {tr('No doctor feedback matching filter (patient details excluded).', 'फ़िल्टर से मेल खाती कोई चिकित्सक प्रतिक्रिया नहीं (रोगी विवरण अलग रखा गया)।', 'फिल्टरशी जुळणारा कोणताही डॉक्टर अभिप्राय नाही (रुग्ण तपशील वगळले आहेत).')}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {feedbackList.slice(0, 12).map((fb) => (
                        <div key={fb.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                            <strong>{fb.doctorFeedback} {fb.feedbackCategory ? `• ${fb.feedbackCategory}` : ''}</strong>
                            <span style={{ fontSize: '0.7rem', textTransform: 'capitalize', padding: '1px 7px', borderRadius: '999px', background: fb.resolutionStatus === 'resolved' ? '#D1FAE5' : '#FEF3C7', color: fb.resolutionStatus === 'resolved' ? '#047857' : '#B45309', fontWeight: 700 }}>
                              {trStatus(fb.resolutionStatus || 'open')}
                            </span>
                          </div>
                          {fb.feedbackReason && <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>{fb.feedbackReason}</div>}
                          {fb.resolutionStatus !== 'resolved' && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                              {fb.resolutionStatus === 'open' && (
                                <button type="button" onClick={() => handleResolveFeedback(fb.id, 'reviewed')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', fontSize: '0.72rem', cursor: 'pointer' }}>
                                  {tr('Mark Reviewed', 'समीक्षित चिह्नित करें', 'तपासलेले चिन्हांकित करा')}
                                </button>
                              )}
                              <button type="button" onClick={() => handleResolveFeedback(fb.id, 'resolved')} style={{ padding: '3px 8px', borderRadius: '6px', border: 'none', background: '#0F766E', color: '#FFF', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>
                                {tr('Mark Resolved', 'हल चिह्नित करें', 'निराकरण झाले')}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontWeight: 800 }}>
                      {tr('Knowledge Improvement Requests', 'ज्ञान सुधार अनुरोध', 'माहिती सुधारणा विनंत्या')} ({knowledgeRequests.length})
                    </h4>
                    <select value={krStatusFilter} onChange={(e) => setKrStatusFilter(e.target.value)} className="input-field" style={{ padding: '4px 8px', fontSize: '0.76rem' }}>
                      <option value="all">{tr('All', 'सभी', 'सर्व')}</option>
                      <option value="submitted">{trStatus('submitted')}</option>
                      <option value="under_review">{trStatus('under_review')}</option>
                      <option value="resolved">{trStatus('resolved')}</option>
                      <option value="rejected">{trStatus('rejected')}</option>
                    </select>
                  </div>
                  {knowledgeRequests.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {tr('No doctor knowledge improvement requests yet.', 'अभी तक चिकित्सकों से कोई ज्ञान सुधार अनुरोध नहीं।', 'अद्याप डॉक्टरांकडून कोणतीही माहिती सुधारणा विनंती नाही.')}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {knowledgeRequests.slice(0, 12).map((kr) => (
                        <div key={kr.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                            <strong>{kr.topic}</strong>
                            <span style={{ fontSize: '0.7rem', textTransform: 'capitalize', padding: '1px 7px', borderRadius: '999px', background: '#EFF6FF', color: '#1E40AF', fontWeight: 700 }}>
                              {trStatus(kr.status)}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>{kr.details || kr.description}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                            {tr('Requested by', 'अनुरोधकर्ता:', 'विनंतीकर्ते:')} {kr.doctor?.user?.fullName || tr('Clinician', 'चिकित्सक', 'डॉक्टर')}
                          </div>
                          {kr.status !== 'resolved' && kr.status !== 'rejected' && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'under_review')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', fontSize: '0.72rem', cursor: 'pointer' }}>
                                {tr('In Review', 'समीक्षा में', 'तपासणीत')}
                              </button>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'resolved')} style={{ padding: '3px 8px', borderRadius: '6px', border: 'none', background: '#0F766E', color: '#FFF', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>
                                {tr('Mark Resolved', 'हल चिह्नित करें', 'निराकरण झाले')}
                              </button>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'rejected')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: 'transparent', color: '#B91C1C', fontSize: '0.72rem', cursor: 'pointer' }}>
                                {tr('Reject', 'अस्वीकार करें', 'नाकारा')}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* 5. REPORTS */}
          {activeTab === 'reports' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
                    {tr('Reports & Analytics', 'रिपोर्ट और विश्लेषण', 'अहवाल व विश्लेषण')}
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {tr('Date-filtered aggregate adoption, clinical outcome distribution, and non-PHI doctor activity', 'तिथि-फ़िल्टर किए गए समग्र उपयोग, क्लिनिकल परिणाम वितरण और गैर-PHI चिकित्सक गतिविधि', 'तारीख-फिल्टर केलेला एकत्रित वापर, क्लिनिकल परिणाम वितरण आणि गैर-PHI डॉक्टर कार्य')}
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <select value={dateRange} onChange={(e) => setDateRange(e.target.value as any)} className="input-field" style={{ padding: '8px 10px', borderRadius: '10px' }}>
                    <option value="today">{tr('Today', 'आज', 'आज')}</option>
                    <option value="7d">{tr('Last 7 Days', 'पिछले 7 दिन', 'मागील ७ दिवस')}</option>
                    <option value="30d">{tr('Last 30 Days', 'पिछले 30 दिन', 'मागील ३० दिवस')}</option>
                    <option value="90d">{tr('Last 90 Days', 'पिछले 90 दिन', 'मागील ९० दिवस')}</option>
                    <option value="custom">{tr('Custom Range', 'कस्टम अवधि', 'सानुकूल कालावधी')}</option>
                    <option value="all">{tr('All Time', 'सभी समय', 'सर्व काळ')}</option>
                  </select>
                  {dateRange === 'custom' && (
                    <>
                      <input type="date" className="input-field" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                      <input type="date" className="input-field" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                    </>
                  )}
                  <button type="button" onClick={handleDownloadCsvReport} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                    <Download size={14} /> {tr('Download CSV', 'CSV डाउनलोड करें', 'CSV डाउनलोड करा')}
                  </button>
                </div>
              </div>

              {analytics && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
                    <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                      <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>
                        {tr('AI Assistant Usage', 'एआई सहायक उपयोग', 'एआय सहाय्यक वापर')} ({dateRange.toUpperCase()})
                      </h4>
                      {[
                        { label: tr('General Medical Assistant', 'सामान्य चिकित्सा सहायक', 'सामान्य वैद्यकीय सहाय्यक'), count: analytics.aiAdoption?.general_knowledge || 0, color: '#0F766E' },
                        { label: tr('Patient Consultation Assistant', 'रोगी परामर्श सहायक', 'रुग्ण सल्लामसलत सहाय्यक'), count: analytics.aiAdoption?.patient_consultation || 0, color: '#0F4C81' },
                      ].map((row) => {
                        const max = Math.max(1, (analytics.aiAdoption?.general_knowledge || 0) + (analytics.aiAdoption?.patient_consultation || 0));
                        return (
                          <div key={row.label} style={{ marginBottom: '10px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600 }}>
                              <span>{row.label}</span>
                              <span>{row.count}</span>
                            </div>
                            <div style={{ height: '8px', background: 'var(--border-light)', borderRadius: '999px', marginTop: '4px', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.round((row.count / max) * 100)}%`, height: '100%', background: row.color }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                      <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>
                        {tr('Aggregate Clinical Outcomes', 'समग्र क्लिनिकल परिणाम', 'एकत्रित क्लिनिकल परिणाम')} ({analytics.totalConsultations || 0})
                      </h4>
                      {Object.entries(analytics.byOutcome || {}).length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {tr('No consultation outcomes recorded in selected window.', 'चयनित अवधि में कोई परामर्श परिणाम दर्ज नहीं।', 'निवडलेल्या कालावधीत कोणतेही सल्लामसलत परिणाम नोंदवलेले नाहीत.')}
                        </div>
                      ) : (
                        Object.entries(analytics.byOutcome || {}).map(([status, count]) => (
                          <div key={status} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem' }}>
                            <span style={{ textTransform: 'capitalize' }}>{trStatus(status)}</span>
                            <strong>{String(count)}</strong>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                      <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>
                        {tr('Reference Verification Summary', 'संदर्भ सत्यापन सारांश', 'संदर्भ पडताळणी सारांश')}
                      </h4>
                      {Object.entries(analytics.knowledgeSummary || {}).map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem' }}>
                          <span>{refStatusInfo(k).label}</span>
                          <strong>{String(v)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Non-PHI Doctor Activity Table */}
                  <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                    <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>
                      {tr('Doctor Activity Summary (Selected Window)', 'चिकित्सक गतिविधि सारांश (चयनित अवधि)', 'डॉक्टर कार्य सारांश (निवडलेला कालावधी)')}
                    </h4>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                        <thead>
                          <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)' }}>
                            <th style={{ padding: '8px' }}>{tr('Doctor', 'चिकित्सक', 'डॉक्टर')}</th>
                            <th style={{ padding: '8px' }}>{tr('Status', 'स्थिति', 'स्थिती')}</th>
                            <th style={{ padding: '8px' }}>{tr('Reviewer', 'समीक्षक', 'समीक्षक')}</th>
                            <th style={{ padding: '8px' }}>{tr('Patients Managed', 'प्रबंधित रोगी', 'व्यवस्थापित रुग्ण')}</th>
                            <th style={{ padding: '8px' }}>{tr('Consultations (Range)', 'परामर्श (अवधि)', 'सल्लामसलती (कालावधी)')}</th>
                            <th style={{ padding: '8px' }}>{tr('AI Chats (Range)', 'एआई चैट (अवधि)', 'एआय चॅट्स (कालावधी)')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(analytics.doctorActivity || []).map((row: any) => (
                            <tr key={row.doctorId} style={{ borderBottom: '1px solid var(--border-light)' }}>
                              <td style={{ padding: '8px', fontWeight: 600 }}>{row.doctorName}</td>
                              <td style={{ padding: '8px', textTransform: 'capitalize' }}>{trStatus(row.verificationStatus)}</td>
                              <td style={{ padding: '8px' }}>{row.canVerifyReferences ? tr('Authorized', 'अधिकृत', 'अधिकृत') : '—'}</td>
                              <td style={{ padding: '8px' }}>{row.totalPatientsManaged}</td>
                              <td style={{ padding: '8px' }}>{row.consultationsInRange}</td>
                              <td style={{ padding: '8px' }}>{row.aiChatsInRange}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* 6. ACTIVITY & SECURITY */}
          {activeTab === 'activity' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{t.adminNav.activity}</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {tr('Searchable administrative security log & service availability (clinical records masked)', 'खोजने योग्य प्रशासनिक सुरक्षा लॉग और सेवा उपलब्धता (क्लिनिकल रिकॉर्ड छिपाए गए)', 'शोधता येण्याजोगा प्रशासकीय सुरक्षा लॉग व सेवा उपलब्धता (क्लिनिकल नोंदी लपवलेल्या)')}
                  </div>
                </div>
                <span style={{ padding: '6px 14px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: platformStatus === 'Available' ? '#D1FAE5' : '#FEF3C7', color: platformStatus === 'Available' ? '#047857' : '#B45309' }}>
                  {tr('Platform Status:', 'प्लेटफ़ॉर्म स्थिति:', 'प्लॅटफॉर्म स्थिती:')}{' '}
                  {platformStatus === 'Available'
                    ? tr('Available', 'उपलब्ध', 'उपलब्ध')
                    : platformStatus === 'Temporarily Unavailable'
                      ? tr('Temporarily Unavailable', 'अस्थायी रूप से अनुपलब्ध', 'तात्पुरते अनुपलब्ध')
                      : tr('Maintenance Required', 'रखरखाव आवश्यक', 'देखभाल आवश्यक')}
                </span>
              </div>

              <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
                <input className="input-field" placeholder={tr('Search action or actor...', 'क्रिया या उपयोगकर्ता खोजें...', 'कृती किंवा वापरकर्ता शोधा...')} value={auditSearch} onChange={(e) => { setAuditPage(1); setAuditSearch(e.target.value); }} />
                <select className="input-field" value={auditCategory} onChange={(e) => { setAuditPage(1); setAuditCategory(e.target.value); }}>
                  <option value="all">{tr('All Categories', 'सभी श्रेणियाँ', 'सर्व श्रेणी')}</option>
                  <option value="auth">{tr('Sign-In & Passwords', 'साइन-इन और पासवर्ड', 'साइन-इन व पासवर्ड')}</option>
                  <option value="doctor">{tr('Doctor Governance', 'चिकित्सक शासन', 'डॉक्टर प्रशासन')}</option>
                  <option value="knowledge">{tr('Medical Knowledge', 'चिकित्सा ज्ञान', 'वैद्यकीय ज्ञान')}</option>
                  <option value="clinical">{tr('Clinical Activity', 'क्लिनिकल गतिविधि', 'क्लिनिकल घडामोडी')}</option>
                  <option value="settings">{tr('Settings', 'सेटिंग्स', 'सेटिंग्ज')}</option>
                </select>
                <input type="date" className="input-field" value={auditFrom} onChange={(e) => { setAuditPage(1); setAuditFrom(e.target.value); }} />
                <input type="date" className="input-field" value={auditTo} onChange={(e) => { setAuditPage(1); setAuditTo(e.target.value); }} />
              </div>

              <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
                {auditLogs.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                    {tr('No administrative events matching filters.', 'फ़िल्टर से मेल खाती कोई प्रशासनिक घटना नहीं।', 'फिल्टरशी जुळणारी कोणतीही प्रशासकीय नोंद नाही.')}
                  </div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
                      <div>
                        <strong>{friendlyActionLabel(log.action, log.maskedSummary)}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {tr('Performed by', 'निष्पादित द्वारा', 'यांच्याद्वारे केले:')}{' '}
                          {log.admin?.fullName || log.actorRole || tr('Administrator', 'प्रशासक', 'प्रशासक')}
                        </div>
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))
                )}

                {auditTotalPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', fontSize: '0.8rem' }}>
                    <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))} style={{ padding: '5px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: auditPage <= 1 ? 'not-allowed' : 'pointer' }}>
                      {tr('Previous', 'पिछला', 'मागील')}
                    </button>
                    <span>{tr(`Page ${auditPage} of ${auditTotalPages}`, `पृष्ठ ${auditPage} / ${auditTotalPages}`, `पान ${auditPage} / ${auditTotalPages}`)}</span>
                    <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))} style={{ padding: '5px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: auditPage >= auditTotalPages ? 'not-allowed' : 'pointer' }}>
                      {tr('Next', 'अगला', 'पुढील')}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* PROFILE MENU SETTINGS VIEW (NOT IN PRIMARY 6-ITEM NAV) */}
          {activeTab === 'settings' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>
                    {tr('Admin Profile & Platform Settings', 'एडमिन प्रोफ़ाइल और प्लेटफ़ॉर्म सेटिंग्स', 'प्रशासक प्रोफाइल व प्लॅटफॉर्म सेटिंग्ज')}
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {tr('Manage persisted branding, notification defaults, administrator profile, and security', 'सहेजी गई ब्रांडिंग, सूचना डिफ़ॉल्ट, प्रशासक प्रोफ़ाइल और सुरक्षा प्रबंधित करें', 'ब्रँडिंग, सूचना प्राधान्ये, प्रशासक प्रोफाइल आणि सुरक्षा व्यवस्थापित करा')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'profile', label: tr('My Profile', 'मेरा प्रोफ़ाइल', 'माझे प्रोफाइल') },
                    { id: 'branding', label: tr('Branding & Support', 'ब्रांडिंग और सहायता', 'ब्रँडिंग व सहाय्य') },
                    { id: 'notifications', label: tr('Notifications', 'सूचनाएं', 'सूचना') },
                    { id: 'security', label: tr('Password & Security', 'पासवर्ड और सुरक्षा', 'पासवर्ड व सुरक्षा') },
                  ].map((s) => (
                    <button key={s.id} type="button" onClick={() => setSettingsSection(s.id as SettingsSection)} style={{ padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--border-medium)', background: settingsSection === s.id ? '#0B2D3E' : 'var(--bg-surface)', color: settingsSection === s.id ? '#FFF' : 'var(--text-main)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {settingsMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{settingsMsg}</div>}

              {settingsSection === 'profile' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.updateProfile({ fullName: adminFullName, email: adminEmail });
                    if (res.success) setSettingsMsg(tr('Administrator profile updated.', 'प्रशासक प्रोफ़ाइल अपडेट की गई।', 'प्रशासक प्रोफाइल अद्यतनित केले.'));
                  }}
                  className="theme-card"
                  style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Administrator Full Name', 'प्रशासक का पूरा नाम', 'प्रशासकाचे पूर्ण नाव')}
                      </label>
                      <input className="input-field" value={adminFullName} onChange={(e) => setAdminFullName(e.target.value)} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Administrator Email', 'प्रशासक ईमेल', 'प्रशासक ईमेल')}
                      </label>
                      <input className="input-field" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      {tr('Save My Profile', 'मेरा प्रोफ़ाइल सहेजें', 'माझे प्रोफाइल जतन करा')}
                    </button>
                  </div>
                </form>
              )}

              {settingsSection === 'branding' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.adminUpdatePlatformSettings('platform_branding', brandingPrefs);
                    if (res.success) setSettingsMsg(tr('Branding & support settings persisted.', 'ब्रांडिंग और सहायता सेटिंग्स सहेजी गईं।', 'ब्रँडिंग व सहाय्य सेटिंग्ज जतन केल्या.'));
                  }}
                  className="theme-card"
                  style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Platform Display Name', 'प्लेटफ़ॉर्म प्रदर्शन नाम', 'प्लॅटफॉर्म प्रदर्शनाचे नाव')}
                      </label>
                      <input className="input-field" value={brandingPrefs.platformName} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, platformName: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Organization Name', 'संगठन का नाम', 'संस्थेचे नाव')}
                      </label>
                      <input className="input-field" value={brandingPrefs.organizationName} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, organizationName: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Support Contact Email', 'सहायता संपर्क ईमेल', 'सहाय्य संपर्क ईमेल')}
                      </label>
                      <input className="input-field" value={brandingPrefs.supportEmail} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, supportEmail: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                        {tr('Support Phone', 'सहायता फ़ोन', 'सहाय्य फोन')}
                      </label>
                      <input className="input-field" value={brandingPrefs.supportPhone} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, supportPhone: e.target.value })} style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      {tr('Save Branding Settings', 'ब्रांडिंग सेटिंग्स सहेजें', 'ब्रँडिंग सेटिंग्ज जतन करा')}
                    </button>
                  </div>
                </form>
              )}

              {settingsSection === 'notifications' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.adminUpdatePlatformSettings('notification_defaults', notifPrefs);
                    if (res.success) setSettingsMsg(tr('Notification and consent defaults saved.', 'सूचना और सहमति डिफ़ॉल्ट सहेजे गए।', 'सूचना व संमती डीफॉल्ट जतन केले.'));
                  }}
                  className="theme-card"
                  style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                    <input type="checkbox" checked={notifPrefs.enableInAppAlerts} onChange={(e) => setNotifPrefs({ ...notifPrefs, enableInAppAlerts: e.target.checked })} />
                    {tr('Enable in-app clinical follow-up alerts for Doctors', 'चिकित्सकों के लिए इन-ऐप क्लिनिकल फ़ॉलो-अप अलर्ट सक्षम करें', 'डॉक्टरांसाठी अ‍ॅपमधील क्लिनिकल पाठपुरावा सूचना सुरू करा')}
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                    <input type="checkbox" checked={notifPrefs.requireConsentBeforeAiAnalysis} onChange={(e) => setNotifPrefs({ ...notifPrefs, requireConsentBeforeAiAnalysis: e.target.checked })} />
                    {tr('Require documented patient AI consent prior to external report analysis', 'बाहरी रिपोर्ट विश्लेषण से पहले रोगी की प्रलेखित एआई सहमति आवश्यक करें', 'बाह्य अहवाल विश्लेषणापूर्वी रुग्णाची नोंदवलेली एआय संमती अनिवार्य करा')}
                  </label>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>
                      {tr('Follow-Up Reminder Lead Time (Hours)', 'फ़ॉलो-अप रिमाइंडर अग्रिम समय (घंटे)', 'पाठपुरावा स्मरणपत्र आगाऊ वेळ (तास)')}
                    </label>
                    <input type="number" min={1} max={168} className="input-field" value={notifPrefs.followUpReminderHours} onChange={(e) => setNotifPrefs({ ...notifPrefs, followUpReminderHours: Number(e.target.value) || 24 })} />
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      {tr('Save Notification Defaults', 'सूचना डिफ़ॉल्ट सहेजें', 'सूचना डीफॉल्ट जतन करा')}
                    </button>
                  </div>
                </form>
              )}

              {settingsSection === 'security' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.changePassword(adminCurrPwd, adminNewPwd);
                    if (res.success) {
                      setAdminCurrPwd('');
                      setAdminNewPwd('');
                      setSettingsMsg(tr('Administrator password updated and active sessions rotated.', 'प्रशासक पासवर्ड अपडेट किया गया और सक्रिय सत्र नवीनीकृत किए गए।', 'प्रशासक पासवर्ड अद्यतनित केला आणि सक्रिय सत्रे सुरक्षित केली.'));
                    } else {
                      setSettingsMsg(res.message || tr('Could not update password.', 'पासवर्ड अपडेट नहीं हो सका।', 'पासवर्ड अद्यतनित करता आला नाही.'));
                    }
                  }}
                  className="theme-card"
                  style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}
                >
                  <h4 style={{ margin: 0, fontWeight: 800 }}>
                    {tr('Update Administrator Password', 'प्रशासक पासवर्ड अपडेट करें', 'प्रशासक पासवर्ड अद्यतनित करा')}
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <input type="password" className="input-field" placeholder={tr('Current Password', 'वर्तमान पासवर्ड', 'सध्याचा पासवर्ड')} value={adminCurrPwd} onChange={(e) => setAdminCurrPwd(e.target.value)} required />
                    <input type="password" className="input-field" placeholder={tr('New Password (min 8 chars)', 'नया पासवर्ड (न्यूनतम 8 अक्षर)', 'नवीन पासवर्ड (किमान ८ अक्षरे)')} value={adminNewPwd} onChange={(e) => setAdminNewPwd(e.target.value)} required minLength={8} />
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      {tr('Change Password', 'पासवर्ड बदलें', 'पासवर्ड बदला')}
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </main>
        </div>
      </div>
    </div>
  );
};
