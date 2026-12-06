export type Language = 'en' | 'hi' | 'mr';

export interface TranslationSchema {
  common: {
    appTitle: string;
    loading: string;
    save: string;
    cancel: string;
    close: string;
    back: string;
    submit: string;
    signOut: string;
    refresh: string;
    search: string;
  };
  hero: {
    title1: string;
  };
  nav: {
    workspace: string;
    overview: string;
    ai_assistant: string;
    patients: string;
    consultations: string;
    appointments: string;
    library: string;
  };
  adminNav: {
    portal: string;
    overview: string;
    doctors: string;
    library: string;
    ai_quality: string;
    reports: string;
    activity: string;
  };
  status: Record<string, string>;
  disclaimer: {
    noticeTitle: string;
    compactText: string;
    fullNoticeTitle: string;
    fullText: string;
    copyright: string;
  };
  protocol: {
    safetyIntercept: string;
    optionA: string;
    optionB: string;
    bottleTitle: string;
    dilution: string;
    dosageSchedule: string;
    polarity: string;
    externalApplications: string;
    temperamentGuidance: string;
    practitionerNotice: string;
    uniqueRemedies: string;
    uniqueElectricities: string;
  };
}

export const translations: Record<Language, TranslationSchema> = {
  en: {
    common: {
      appTitle: 'Electropathy AI',
      loading: 'Loading Electropathy AI Workspace...',
      save: 'Save',
      cancel: 'Cancel',
      close: 'Close',
      back: 'Back',
      submit: 'Submit',
      signOut: 'Sign Out',
      refresh: 'Refresh',
      search: 'Search...',
    },
    hero: {
      title1: 'Next Era Of Medical',
    },
    nav: {
      workspace: 'Clinical Workspace',
      overview: 'Dashboard',
      ai_assistant: 'AI Assistant',
      patients: 'Patients',
      consultations: 'Consultations',
      appointments: 'Appointments',
      library: 'Medical Library',
    },
    adminNav: {
      portal: 'Admin Portal',
      overview: 'Dashboard',
      doctors: 'Doctors',
      library: 'Medical Knowledge',
      ai_quality: 'AI Quality & Feedback',
      reports: 'Reports',
      activity: 'Activity & Security',
    },
    status: {
      in_progress: 'In Progress',
      completed: 'Completed',
      confirmed: 'Confirmed',
      pending: 'Pending',
      verified: 'Verified',
      suspended: 'Suspended',
      active: 'Active',
      archived: 'Archived',
      routine: 'Routine',
      priority: 'Priority',
      urgent: 'Urgent',
      emergency: 'Emergency',
      immediate: 'Immediate',
      cancelled: 'Cancelled',
      scheduled: 'Scheduled',
      approved: 'Approved',
      rejected: 'Rejected',
      ai_draft: 'AI Draft',
      inactive: 'Inactive',
      draft: 'Draft',
      follow_up_required: 'Follow-up Required',
      ongoing: 'Ongoing',
      improved: 'Improved',
      resolved: 'Resolved',
      unchanged: 'Unchanged',
      worsened: 'Worsened',
      open: 'Open',
      reviewed: 'Reviewed',
      submitted: 'Submitted',
      under_review: 'Under Review',
      doctor_approved: 'Doctor Approved',
      doctor_modified: 'Doctor Modified',
      male: 'Male',
      female: 'Female',
      other: 'Other',
      ordered: 'Ordered',
      mild: 'Mild',
      moderate: 'Moderate',
      severe: 'Severe',
      low: 'Low',
      high: 'High',
      critical: 'Critical',
    },
    disclaimer: {
      noticeTitle: 'Medical Notice:',
      compactText:
        'Electropathy AI is an informational decision-support platform built exclusively from verified datasets authorized by Dr. Ashish Wandhare. Final medical judgment resides solely with the licensed practitioner.',
      fullNoticeTitle: 'Clinical Practice Notice:',
      fullText:
        'Electropathy AI is an informational clinical decision-support application built exclusively from verified datasets authorized by Dr. Ashish Wandhare. It does not provide autonomous diagnosis or unsupervised prescription. Final medical judgment resides solely with the licensed practitioner.',
      copyright:
        '© 2026 Electropathy AI • Developed by NKSKILLEDGE PRIVATE LIMITED for Dr. Ashish Wandhare • All Rights Reserved.',
    },
    protocol: {
      safetyIntercept: 'Clinical Safety Intercept Active',
      optionA: 'Option A (Primary Formulation)',
      optionB: 'Option B (Alternative Formulation)',
      bottleTitle: 'Bottle',
      dilution: 'Recommended Dilution',
      dosageSchedule: 'Dosage Schedule',
      polarity: 'Bioelectric Polarity',
      externalApplications: 'External Local Applications',
      temperamentGuidance: 'Constitutional Temperament Guidance',
      practitionerNotice: 'Practitioner Clinical Notice',
      uniqueRemedies: 'Unique Remedies',
      uniqueElectricities: 'Unique Electricities',
    },
  },
  hi: {
    common: {
      appTitle: 'इलेक्ट्रोपैथी एआई',
      loading: 'इलेक्ट्रोपैथी एआई कार्यक्षेत्र लोड हो रहा है...',
      save: 'सहेजें',
      cancel: 'रद्द करें',
      close: 'बंद करें',
      back: 'वापस',
      submit: 'जमा करें',
      signOut: 'साइन आउट',
      refresh: 'रिफ्रेश करें',
      search: 'खोजें...',
    },
    hero: {
      title1: 'चिकित्सा क्षेत्र का नया युग',
    },
    nav: {
      workspace: 'क्लिनिकल कार्यक्षेत्र',
      overview: 'डैशबोर्ड',
      ai_assistant: 'एआई सहायक',
      patients: 'रोगी',
      consultations: 'परामर्श',
      appointments: 'अपॉइंटमेंट्स',
      library: 'मेडिकल लाइब्रेरी',
    },
    adminNav: {
      portal: 'एडमिन पोर्टल',
      overview: 'डैशबोर्ड',
      doctors: 'चिकित्सक',
      library: 'चिकित्सा ज्ञान',
      ai_quality: 'एआई गुणवत्ता व प्रतिक्रिया',
      reports: 'रिपोर्ट्स',
      activity: 'गतिविधि व सुरक्षा',
    },
    status: {
      in_progress: 'प्रगति पर',
      completed: 'पूर्ण',
      confirmed: 'पुष्ट',
      pending: 'लंबित',
      verified: 'सत्यापित',
      suspended: 'निलंबित',
      active: 'सक्रिय',
      archived: 'संग्रहीत',
      routine: 'सामान्य',
      priority: 'प्राथमिकता',
      urgent: 'तत्काल',
      emergency: 'आपातकालीन',
      immediate: 'तुरंत',
      cancelled: 'रद्द',
      scheduled: 'निर्धारित',
      approved: 'स्वीकृत',
      rejected: 'अस्वीकृत',
      ai_draft: 'एआई ड्राफ्ट',
      inactive: 'निष्क्रिय',
      draft: 'ड्राफ्ट',
      follow_up_required: 'फ़ॉलो-अप आवश्यक',
      ongoing: 'जारी',
      improved: 'सुधार हुआ',
      resolved: 'ठीक हो गया',
      unchanged: 'अपरिवर्तित',
      worsened: 'बिगड़ा हुआ',
      open: 'खुला',
      reviewed: 'समीक्षित',
      submitted: 'प्रस्तुत',
      under_review: 'समीक्षाधीन',
      doctor_approved: 'चिकित्सक अनुमोदित',
      doctor_modified: 'चिकित्सक संशोधित',
      male: 'पुरुष',
      female: 'महिला',
      other: 'अन्य',
      ordered: 'आदेशित',
      mild: 'हल्का',
      moderate: 'मध्यम',
      severe: 'गंभीर',
      low: 'कम',
      high: 'उच्च',
      critical: 'अति गंभीर',
    },
    disclaimer: {
      noticeTitle: 'चिकित्सा सूचना:',
      compactText:
        'इलेक्ट्रोपैथी एआई डॉ. आशीष वांधारे द्वारा अधिकृत सत्यापित डेटासेट से निर्मित एक सूचनात्मक निर्णय-समर्थन मंच है। अंतिम चिकित्सा निर्णय केवल लाइसेंस प्राप्त चिकित्सक का है।',
      fullNoticeTitle: 'क्लिनिकल अभ्यास सूचना:',
      fullText:
        'इलेक्ट्रोपैथी एआई डॉ. आशीष वांधारे द्वारा अधिकृत सत्यापित डेटासेट से निर्मित एक सूचनात्मक नैदानिक निर्णय-समर्थन एप्लिकेशन है। यह स्वायत्त निदान या अप्रशिक्षित नुस्खा प्रदान नहीं करता है। अंतिम चिकित्सा निर्णय केवल लाइसेंस प्राप्त चिकित्सक का है।',
      copyright:
        '© 2026 इलेक्ट्रोपैथी एआई • डॉ. आशीष वांधारे के लिए NKSKILLEDGE PRIVATE LIMITED द्वारा विकसित • सर्वाधिकार सुरक्षित।',
    },
    protocol: {
      safetyIntercept: 'क्लिनिकल सुरक्षा इंटरसेप्ट सक्रिय',
      optionA: 'विकल्प ए (प्राथमिक फॉर्म्युलेशन)',
      optionB: 'विकल्प बी (वैकल्पिक फॉर्म्युलेशन)',
      bottleTitle: 'बॉटल',
      dilution: 'अनुशंसित डायल्यूशन',
      dosageSchedule: 'खुराक अनुसूची',
      polarity: 'जैव-विद्युत ध्रुवीयता',
      externalApplications: 'बाहरी स्थानीय अनुप्रयोग',
      temperamentGuidance: 'संवैधानिक स्वभाव मार्गदर्शन',
      practitionerNotice: 'चिकित्सक क्लिनिकल सूचना',
      uniqueRemedies: 'अद्वितीय रेमेडीज',
      uniqueElectricities: 'अद्वितीय विद्युत',
    },
  },
  mr: {
    common: {
      appTitle: 'इलेक्ट्रोपॅथी एआय',
      loading: 'इलेक्ट्रोपॅथी एआय कार्यक्षेत्र लोड होत आहे...',
      save: 'जतन करा',
      cancel: 'रद्द करा',
      close: 'बंद करा',
      back: 'मागे',
      submit: 'सबमिट करा',
      signOut: 'साइन आउट',
      refresh: 'रिफ्रेश करा',
      search: 'शोधा...',
    },
    hero: {
      title1: 'वैद्यकीय क्षेत्रातील नवे पर्व',
    },
    nav: {
      workspace: 'क्लिनिकल कार्यक्षेत्र',
      overview: 'डॅशबोर्ड',
      ai_assistant: 'एआय सहाय्यक',
      patients: 'रुग्ण',
      consultations: 'सल्लामसलत',
      appointments: 'अपॉइंटमेंट्स',
      library: 'मेडिकल लायब्ररी',
    },
    adminNav: {
      portal: 'अ‍ॅडमिन पोर्टल',
      overview: 'डॅशबोर्ड',
      doctors: 'डॉक्टर्स',
      library: 'वैद्यकीय ज्ञान',
      ai_quality: 'एआय गुणवत्ता व अभिप्राय',
      reports: 'अहवाल',
      activity: 'क्रियाकलाप व सुरक्षा',
    },
    status: {
      in_progress: 'सुरू आहे',
      completed: 'पूर्ण झाले',
      confirmed: 'निश्चित',
      pending: 'प्रलंबित',
      verified: 'प्रमाणित',
      suspended: 'निलंबित',
      active: 'सक्रिय',
      archived: 'संग्रहित',
      routine: 'नियमित',
      priority: 'प्राधान्य',
      urgent: 'तातडीचे',
      emergency: 'आणीबाणी',
      immediate: 'तात्काळ',
      cancelled: 'रद्द केले',
      scheduled: 'नियोजित',
      approved: 'मंजूर',
      rejected: 'नाकारले',
      ai_draft: 'एआय मसुदा',
      inactive: 'निष्क्रिय',
      draft: 'मसुदा',
      follow_up_required: 'पाठपुरावा आवश्यक',
      ongoing: 'सुरू आहे',
      improved: 'सुधारणा झाली',
      resolved: 'बरे झाले',
      unchanged: 'बदल नाही',
      worsened: 'वाढले / बिघडले',
      open: 'उघडे',
      reviewed: 'तपासलेले',
      submitted: 'सादर केलेले',
      under_review: 'तपासणी अंतर्गत',
      doctor_approved: 'डॉक्टर मंजूर',
      doctor_modified: 'डॉक्टर सुधारित',
      male: 'पुरुष',
      female: 'स्त्री',
      other: 'इतर',
      ordered: 'नोंदवलेली',
      mild: 'सौम्य',
      moderate: 'मध्यम',
      severe: 'तीव्र',
      low: 'कमी',
      high: 'जास्त',
      critical: 'गंभीर',
    },
    disclaimer: {
      noticeTitle: 'वैद्यकीय सूचना:',
      compactText:
        'इलेक्ट्रोपॅथी एआय हे डॉ. आशिष वांधारे यांनी अधिकृत केलेल्या प्रमाणित माहितीवर आधारित माहितीपूर्ण सल्लागार व्यासपीठ आहे. अंतिम वैद्यकीय निर्णय परवानाधारक डॉक्टरांचाच राहील.',
      fullNoticeTitle: 'क्लिनिकल सराव सूचना:',
      fullText:
        'इलेक्ट्रोपॅथी एआय हे डॉ. आशिष वांधारे यांनी अधिकृत केलेल्या माहितीवर आधारित क्लिनिकल सल्लागार प्रणाली आहे. हे स्वतंत्र निदान किंवा थेट औषधोपचार सुचवत नाही. अंतिम वैद्यकीय निर्णय परवानाधारक डॉक्टरांचाच राहील.',
      copyright:
        '© 2026 इलेक्ट्रोपॅथी एआय • डॉ. आशिष वांधारे यांच्यासाठी NKSKILLEDGE PRIVATE LIMITED द्वारे विकसित • सर्व हक्क राखीव.',
    },
    protocol: {
      safetyIntercept: 'क्लिनिकल सुरक्षा इंटरसेप्ट सक्रिय',
      optionA: 'पर्याय ए (प्राथमिक फॉर्म्युलेशन)',
      optionB: 'पर्याय बी (पर्यायी फॉर्म्युलेशन)',
      bottleTitle: 'बाटली',
      dilution: 'शिफारस केलेले डायल्यूशन',
      dosageSchedule: 'औषध वेळापत्रक',
      polarity: 'जैव-विद्युत ध्रुवीयता',
      externalApplications: 'बाह्य स्थानिक लेप / अनुप्रयोग',
      temperamentGuidance: 'प्रकृती स्वभाव मार्गदर्शन',
      practitionerNotice: 'वैद्यकीय सल्लागार सूचना',
      uniqueRemedies: 'एकूण औषधे',
      uniqueElectricities: 'एकूण विद्युत घटक',
    },
  },
};
