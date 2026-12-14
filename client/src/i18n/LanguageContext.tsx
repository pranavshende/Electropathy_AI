import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Language, TranslationSchema, translations } from './translations';

export type BilingualFormMode = 'off' | 'hi' | 'mr';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  formBilingualMode: BilingualFormMode;
  setFormBilingualMode: (mode: BilingualFormMode) => void;
  effectiveFormRegionalLang: BilingualFormMode;
  t: TranslationSchema;
  tr: (en: string, hi: string, mr: string) => string;
  trStatus: (status?: string | null) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
  formBilingualMode: 'mr',
  setFormBilingualMode: () => {},
  effectiveFormRegionalLang: 'mr',
  t: translations.en,
  tr: (en) => en,
  trStatus: (s) => (s ? String(s) : ''),
});

export const LanguageProvider: React.FC<{
  children: React.ReactNode;
  initialLang?: Language;
  onLanguageChanged?: (lang: Language) => void;
}> = ({ children, initialLang, onLanguageChanged }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('electropathy_lang') as Language;
    if (saved === 'en' || saved === 'hi' || saved === 'mr') {
      return saved;
    }
    if (initialLang === 'en' || initialLang === 'hi' || initialLang === 'mr') {
      return initialLang;
    }
    return 'en';
  });

  const [formBilingualMode, setFormBilingualModeState] = useState<BilingualFormMode>(() => {
    const saved = localStorage.getItem('electropathy_form_bilingual');
    if (saved === 'off' || saved === 'hi' || saved === 'mr') {
      return saved;
    }
    // Default to showing English + regional together when regional language is active, or Hindi/Marathi option ready
    const langSaved = localStorage.getItem('electropathy_lang');
    if (langSaved === 'hi' || langSaved === 'mr') return langSaved;
    return 'mr';
  });

  useEffect(() => {
    const saved = localStorage.getItem('electropathy_lang');
    if (saved === 'en' || saved === 'hi' || saved === 'mr') {
      return;
    }
    if (initialLang && (initialLang === 'en' || initialLang === 'hi' || initialLang === 'mr')) {
      setLanguageState(initialLang);
    }
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('electropathy_lang', language);
  }, [language]);

  const setLanguage = useCallback(
    (lang: Language) => {
      setLanguageState(lang);
      localStorage.setItem('electropathy_lang', lang);
      if (lang === 'hi' || lang === 'mr') {
        setFormBilingualModeState(lang);
        localStorage.setItem('electropathy_form_bilingual', lang);
      }
      if (onLanguageChanged) {
        onLanguageChanged(lang);
      }
    },
    [onLanguageChanged]
  );

  const setFormBilingualMode = useCallback((mode: BilingualFormMode) => {
    setFormBilingualModeState(mode);
    localStorage.setItem('electropathy_form_bilingual', mode);
  }, []);

  // When UI language is Hindi or Marathi, always keep English + that regional language unless explicitly turned off
  const effectiveFormRegionalLang: BilingualFormMode =
    formBilingualMode === 'off'
      ? 'off'
      : language === 'hi' || language === 'mr'
        ? language
        : formBilingualMode;

  const t = translations[language] || translations.en;

  const tr = useCallback(
    (en: string, hi: string, mr: string) => {
      if (language === 'hi') return hi;
      if (language === 'mr') return mr;
      return en;
    },
    [language]
  );

  const trStatus = useCallback(
    (status?: string | null) => {
      if (!status) return '';
      const key = String(status).trim().toLowerCase().replace(/[\s-]+/g, '_');
      if (t.status[key]) return t.status[key];
      return String(status).replace(/_/g, ' ');
    },
    [t]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        formBilingualMode,
        setFormBilingualMode,
        effectiveFormRegionalLang,
        t,
        tr,
        trStatus,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => useContext(LanguageContext);
