import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Language, TranslationSchema, translations } from './translations';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationSchema;
  tr: (en: string, hi: string, mr: string) => string;
  trStatus: (status?: string | null) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  setLanguage: () => {},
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
      if (onLanguageChanged) {
        onLanguageChanged(lang);
      }
    },
    [onLanguageChanged]
  );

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
    <LanguageContext.Provider value={{ language, setLanguage, t, tr, trStatus }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useTranslation = () => useContext(LanguageContext);
