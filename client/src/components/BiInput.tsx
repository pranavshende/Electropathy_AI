import React, { useState } from 'react';
import { BiLabel } from './BiLabel';
import { useTranslation } from '../i18n/LanguageContext';
import {
  BilingualClinicalOption,
  formatBilingualValue,
  transliterateRomanToDevanagari,
} from '../utils/transliteration';

interface BiInputBaseProps {
  en: string;
  hi: string;
  mr: string;
  value: string;
  onChange: (nextValue: string) => void;
  placeholderEn?: string;
  placeholderHi?: string;
  placeholderMr?: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  compact?: boolean;
  quickChips?: BilingualClinicalOption[];
  chipDelimiter?: string;
}

/**
 * Bilingual form input allowing doctors to type in English or phonetic regional script
 * (Hindi / Marathi Devanagari), preview live transliteration, and insert either or both.
 */
export const BiInput: React.FC<BiInputBaseProps> = ({
  en,
  hi,
  mr,
  value,
  onChange,
  placeholderEn,
  placeholderHi,
  placeholderMr,
  required = false,
  multiline = false,
  rows = 2,
  compact = false,
  quickChips,
  chipDelimiter = ', ',
}) => {
  const { effectiveFormRegionalLang, tr } = useTranslation();
  const defaultScript: 'en' | 'hi' | 'mr' =
    effectiveFormRegionalLang === 'hi' || effectiveFormRegionalLang === 'mr'
      ? effectiveFormRegionalLang
      : 'en';

  const [inputScript, setInputScript] = useState<'en' | 'hi' | 'mr'>(defaultScript);

  const activeRegional: 'hi' | 'mr' =
    inputScript === 'hi' || inputScript === 'mr'
      ? inputScript
      : effectiveFormRegionalLang === 'hi' || effectiveFormRegionalLang === 'mr'
        ? effectiveFormRegionalLang
        : 'mr';

  const translitPreview =
    inputScript !== 'en' && value.trim() && /[a-zA-Z]/.test(value)
      ? transliterateRomanToDevanagari(value, activeRegional)
      : '';

  const placeholder =
    inputScript === 'hi' && placeholderHi
      ? `${placeholderEn ? `${placeholderEn} / ` : ''}${placeholderHi}`
      : inputScript === 'mr' && placeholderMr
        ? `${placeholderEn ? `${placeholderEn} / ` : ''}${placeholderMr}`
        : placeholderEn || '';

  const appendChip = (chip: BilingualClinicalOption, includeRegional: boolean) => {
    const regionalLabel = activeRegional === 'hi' ? chip.hi : chip.mr;
    const token = includeRegional ? `${chip.en} (${regionalLabel})` : chip.en;
    const trimmed = value.trim();
    if (!trimmed) {
      onChange(token);
      return;
    }
    if (trimmed.toLowerCase().includes(chip.en.toLowerCase())) {
      return;
    }
    onChange(`${trimmed}${chipDelimiter}${token}`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
        <BiLabel en={en} hi={hi} mr={mr} required={required} compact={compact} />
        <div
          style={{
            display: 'inline-flex',
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border-light)',
            borderRadius: '6px',
            padding: '1px',
          }}
          title={tr('Choose input script', 'इनपुट भाषा चुनें', 'इनपुट भाषा निवडा')}
        >
          {(['en', 'hi', 'mr'] as const).map((langKey) => {
            const active = inputScript === langKey;
            const text = langKey === 'en' ? 'EN' : langKey === 'hi' ? 'हिं' : 'मरा';
            return (
              <button
                key={langKey}
                type="button"
                onClick={() => setInputScript(langKey)}
                style={{
                  border: 'none',
                  borderRadius: '5px',
                  padding: '1px 6px',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: active ? 'var(--primary)' : 'transparent',
                  color: active ? '#FFFFFF' : 'var(--text-muted)',
                }}
              >
                {text}
              </button>
            );
          })}
        </div>
      </div>

      {multiline ? (
        <textarea
          className="input-field"
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          style={{ width: '100%', height: 'auto', padding: '8px' }}
        />
      ) : (
        <input
          className="input-field"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
        />
      )}

      {translitPreview && translitPreview !== value.trim() && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            padding: '4px 8px',
            borderRadius: '7px',
            background: 'var(--primary-light)',
            border: '1px solid var(--border-light)',
            fontSize: '0.72rem',
          }}
        >
          <span style={{ color: 'var(--text-main)' }}>
            {activeRegional === 'hi' ? 'हिन्दी:' : 'मराठी:'}{' '}
            <strong style={{ color: 'var(--primary)' }}>{translitPreview}</strong>
          </span>
          <div style={{ display: 'inline-flex', gap: '4px' }}>
            <button
              type="button"
              onClick={() => onChange(translitPreview)}
              style={{
                border: '1px solid var(--primary)',
                background: 'var(--bg-surface)',
                color: 'var(--primary)',
                borderRadius: '5px',
                padding: '1px 7px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {activeRegional === 'hi' ? 'देवनागरी उपयोग करें' : 'देवनागरी वापरा'}
            </button>
            <button
              type="button"
              onClick={() => onChange(formatBilingualValue(value, translitPreview))}
              style={{
                border: 'none',
                background: 'var(--primary)',
                color: '#FFFFFF',
                borderRadius: '5px',
                padding: '2px 7px',
                fontSize: '0.68rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {tr('Keep Both', 'दोनों रखें', 'दोन्ही ठेवा')}
            </button>
          </div>
        </div>
      )}

      {quickChips && quickChips.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
          {quickChips.map((chip) => {
            const regText = activeRegional === 'hi' ? chip.hi : chip.mr;
            return (
              <button
                key={chip.en}
                type="button"
                onClick={() => appendChip(chip, effectiveFormRegionalLang !== 'off')}
                style={{
                  border: '1px solid var(--border-light)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-muted)',
                  borderRadius: '999px',
                  padding: '2px 8px',
                  fontSize: '0.68rem',
                  cursor: 'pointer',
                }}
              >
                + {chip.en}
                {effectiveFormRegionalLang !== 'off' ? ` / ${regText}` : ''}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
