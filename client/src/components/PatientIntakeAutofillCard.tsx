import React from 'react';
import { CheckCircle2, Sparkles, CircleDashed, CheckCheck } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

export interface IntakeSlotItem {
  key: string;
  label: string;
  status: 'confirmed' | 'pending_autofill' | 'missing';
  critical: boolean;
  summary: string | null;
}

interface PatientIntakeAutofillCardProps {
  slots: IntakeSlotItem[];
  completenessPercent: number;
  pendingCount: number;
  confirmingAll: boolean;
  onConfirmAll: () => void;
}

export const PatientIntakeAutofillCard: React.FC<PatientIntakeAutofillCardProps> = ({
  slots,
  completenessPercent,
  pendingCount,
  confirmingAll,
  onConfirmAll,
}) => {
  const { tr } = useTranslation();

  const labelForSlot = (s: IntakeSlotItem) => {
    const map: Record<string, [string, string, string]> = {
      demographics: ['Age & Gender', 'आयु और लिंग', 'वय आणि लिंग'],
      chiefComplaint: ['Chief Complaint', 'मुख्य शिकायत', 'मुख्य तक्रार'],
      symptoms: ['Symptoms & Duration', 'लक्षण व अवधि', 'लक्षणे व कालावधी'],
      vitals: ['Baseline Vitals', 'वाइटल्स', 'वाइटल्स'],
      allergies: ['Allergies', 'एलर्जी', 'अ‍ॅलर्जी'],
      medicalHistory: ['Medical History', 'पिछला इतिहास', 'वैद्यकीय इतिहास'],
      medications: ['Medications', 'दवाएं', 'औषधे'],
      lifestyle: ['Lifestyle', 'जीवनशैली', 'जीवनशैली'],
    };
    const m = map[s.key];
    return m ? tr(m[0], m[1], m[2]) : s.label;
  };

  if (!slots || slots.length === 0) return null;

  return (
    <div
      data-testid="patient-intake-autofill-card"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-light)',
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-main)' }}>
            {tr('Patient Info Autofill', 'रोगी जानकारी ऑटोफ़िल', 'रुग्ण माहिती ऑटोफिल')}
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '999px',
              background: completenessPercent === 100 ? 'rgba(16,185,129,0.14)' : 'rgba(15,76,92,0.1)',
              color: completenessPercent === 100 ? '#059669' : 'var(--primary)',
            }}
          >
            {completenessPercent}%
          </span>
        </div>

        {pendingCount > 0 && (
          <button
            type="button"
            disabled={confirmingAll}
            onClick={onConfirmAll}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.7rem',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '6px',
              border: 'none',
              background: '#059669',
              color: '#FFFFFF',
              cursor: confirmingAll ? 'wait' : 'pointer',
            }}
          >
            <CheckCheck size={12} />
            <span>
              {confirmingAll
                ? tr('Saving...', 'सहेजा जा रहा...', 'जतन होत आहे...')
                : tr(
                    `Confirm All (${pendingCount})`,
                    `सभी की पुष्टि करें (${pendingCount})`,
                    `सर्व मंजूर करा (${pendingCount})`
                  )}
            </span>
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div style={{ width: '100%', height: '5px', borderRadius: '999px', background: 'var(--bg-elevated)', overflow: 'hidden' }}>
        <div
          style={{
            width: `${Math.min(100, Math.max(0, completenessPercent))}%`,
            height: '100%',
            background: completenessPercent === 100 ? '#10B981' : '#0F4C5C',
            transition: 'width 0.25s ease',
          }}
        />
      </div>

      {/* Compact Slot Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {slots.map((slot) => {
          const isConfirmed = slot.status === 'confirmed';
          const isPending = slot.status === 'pending_autofill';
          const bg = isConfirmed
            ? 'rgba(16, 185, 129, 0.1)'
            : isPending
              ? 'rgba(245, 158, 11, 0.14)'
              : 'var(--bg-elevated)';
          const border = isConfirmed
            ? '1px solid rgba(16, 185, 129, 0.35)'
            : isPending
              ? '1px solid rgba(245, 158, 11, 0.45)'
              : '1px dashed var(--border-medium)';
          const color = isConfirmed ? '#059669' : isPending ? '#B45309' : 'var(--text-muted)';

          return (
            <div
              key={slot.key}
              title={slot.summary || tr('Missing — reply in chat to autofill', 'अपूर्ण — भरने के लिए चैट में उत्तर दें', 'अपूर्ण — भरण्यासाठी चॅटमध्ये उत्तर द्या')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 8px',
                borderRadius: '999px',
                background: bg,
                border,
                color,
                fontSize: '0.68rem',
                fontWeight: 600,
              }}
            >
              {isConfirmed ? <CheckCircle2 size={11} /> : isPending ? <Sparkles size={11} /> : <CircleDashed size={11} />}
              <span>{labelForSlot(slot)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
