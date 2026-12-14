import React from 'react';
import { Languages } from 'lucide-react';
import { BilingualFormMode, useTranslation } from '../i18n/LanguageContext';

interface BiLabelProps {
  en: string;
  hi: string;
  mr: string;
  required?: boolean;
  htmlFor?: string;
  compact?: boolean;
}

/**
 * Displays English and the active regional language side-by-side so clinicians
 * always see both options while filling out forms.
 */
export const BiLabel: React.FC<BiLabelProps> = ({
  en,
  hi,
  mr,
  required = false,
  htmlFor,
  compact = false,
}) => {
  const { language, effectiveFormRegionalLang } = useTranslation();

  const regionalMode: 'hi' | 'mr' | null =
    effectiveFormRegionalLang !== 'off'
      ? effectiveFormRegionalLang
      : language === 'hi' || language === 'mr'
        ? language
        : null;

  const regionalText = regionalMode === 'hi' ? hi : regionalMode === 'mr' ? mr : null;
  const showBoth = Boolean(regionalText && regionalText.trim() !== en.trim());

  return (
    <label
      htmlFor={htmlFor}
      className="input-label"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'baseline',
        gap: '5px',
        fontSize: compact ? '0.72rem' : undefined,
        marginBottom: compact ? '3px' : undefined,
      }}
    >
      <span>
        {en}
        {required ? ' *' : ''}
      </span>
      {showBoth && (
        <span style={{ color: 'var(--primary)', fontWeight: 600, fontSize: compact ? '0.68rem' : '0.73rem' }}>
          / {regionalText}
        </span>
      )}
    </label>
  );
};

/**
 * Compact bar placed at the top of clinical forms so doctors can toggle
 * English-only or Bilingual (English + Hindi / English + Marathi) labels & input helpers.
 */
export const BilingualFormBar: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { effectiveFormRegionalLang, setFormBilingualMode, tr } = useTranslation();

  const options: Array<{ id: BilingualFormMode; label: string }> = [
    { id: 'mr', label: 'EN + मराठी' },
    { id: 'hi', label: 'EN + हिन्दी' },
    { id: 'off', label: 'EN' },
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: compact ? '6px 10px' : '8px 12px',
        borderRadius: '10px',
        border: '1px solid var(--border-light)',
        background: 'var(--bg-subtle)',
        fontSize: '0.74rem',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--text-main)' }}>
        <Languages size={14} color="var(--primary)" />
        <span>
          {tr(
            'Form Language Mode (Keep both options visible):',
            'फ़ॉर्म भाषा मोड (दोनों विकल्प एक साथ दिखाएं):',
            'फॉर्म भाषा मोड (दोन्ही पर्याय एकत्र दाखवा):'
          )}
        </span>
      </span>
      <div style={{ display: 'inline-flex', gap: '4px', background: 'var(--bg-surface)', padding: '2px', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
        {options.map((opt) => {
          const active = effectiveFormRegionalLang === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFormBilingualMode(opt.id)}
              style={{
                padding: '3px 9px',
                borderRadius: '6px',
                border: 'none',
                background: active ? 'var(--primary)' : 'transparent',
                color: active ? '#FFFFFF' : 'var(--text-muted)',
                fontWeight: 700,
                fontSize: '0.72rem',
                cursor: 'pointer',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
