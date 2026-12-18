import React, { useState, useEffect } from 'react';
import { Zap, Droplets, Sparkles, AlertCircle, Layers } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { impactLight, notifySuccess, notifyWarning } from '../native/haptics';

export interface ProtocolBottleItem {
  bottleNumber: 1 | 2 | 3 | 4;
  bottleName: string;
  bottlePurpose: string;
  remedies: Array<{
    code: string;
    name: string;
    group: string;
    role: string;
    convergenceCategory: string;
  }>;
  electricity?: {
    code: string;
    name: string;
    polarity: string;
    role: string;
  };
  recommendedDilution: string;
  dosageSchedule: string;
}

export interface OptimizedElectropathyProtocol {
  protocolId: string;
  patientName: string;
  primaryConditionState: string;
  chronicityStage: string;
  optionLabel: 'Option A (Primary)' | 'Option B (Alternative)';
  bottles: ProtocolBottleItem[];
  totalUniqueRemedies: number;
  totalUniqueElectricities: number;
  externalLocalApplications: string[];
  constitutionalGuidance: string;
  practitionerNotice: string;
  insufficientData?: boolean;
}

export interface DualProtocolOptimizationOutput {
  optimizationId: string;
  convergenceId: string;
  patientName: string;
  primaryState: string;
  optionA: OptimizedElectropathyProtocol;
  optionB?: OptimizedElectropathyProtocol;
}

interface FourBottleProtocolCardProps {
  dualProtocol: DualProtocolOptimizationOutput;
  onAdoptProtocol?: (protocol: OptimizedElectropathyProtocol) => void;
}

export const FourBottleProtocolCard: React.FC<FourBottleProtocolCardProps> = ({ dualProtocol, onAdoptProtocol }) => {
  const { t, tr } = useTranslation();
  const [activeOption, setActiveOption] = useState<'A' | 'B'>('A');

  const currentProtocol = activeOption === 'A' ? dualProtocol.optionA : (dualProtocol.optionB || dualProtocol.optionA);
  const isInsufficientData = Boolean(currentProtocol.insufficientData);
  const isEmergencyIntercept = currentProtocol.bottles.length === 0;

  useEffect(() => {
    if (isEmergencyIntercept && !isInsufficientData) {
      void notifyWarning();
    }
  }, [isEmergencyIntercept, isInsufficientData]);

  if (isEmergencyIntercept && isInsufficientData) {
    return (
      <div style={{ margin: '10px 0', borderRadius: '12px', border: '1px solid #93C5FD', backgroundColor: '#EFF6FF', padding: '14px', color: '#1E3A8A' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.86rem', color: '#1D4ED8' }}>
          <AlertCircle size={18} />
          <span>{tr('Clinical Intake Details Needed', 'क्लिनिकल इनटेक विवरण आवश्यक', 'क्लिनिकल माहिती आवश्यक')}</span>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: '#1E3A8A' }}>
          {currentProtocol.practitionerNotice}
        </p>
      </div>
    );
  }

  if (isEmergencyIntercept) {
    return (
      <div style={{ margin: '10px 0', borderRadius: '12px', border: '1px solid #DC2626', backgroundColor: '#FEF2F2', padding: '14px', color: '#7F1D1D' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.88rem', color: '#991B1B' }}>
          <AlertCircle size={18} />
          <span>{t.protocol.safetyIntercept}</span>
        </div>
        <p style={{ margin: '6px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: '#7F1D1D', fontWeight: 600 }}>
          {currentProtocol.practitionerNotice}
        </p>
      </div>
    );
  }

  return (
    <div
      className="theme-card"
      style={{
        margin: '10px 0',
        overflow: 'hidden',
        borderRadius: '12px',
        border: '1px solid var(--border-light)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      {/* Classic Editorial Header Banner */}
      <div
        style={{
          borderBottom: '1px solid var(--border-light)',
          backgroundColor: 'var(--bg-elevated)',
          padding: '14px 18px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: 'var(--primary-light)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Layers size={17} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: 'var(--text-main)' }}>
                {tr('Count Cesare Mattei 4-Bottle Protocol', 'काउंट सीज़र मैटी 4-बोतल प्रोटोकॉल', 'काउंट सिझर मॅटेई ४-बॉटल प्रोटोकॉल')}
              </h3>
              <span className="classic-badge" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                {tr('Electropathy Treatment Reference', 'इलेक्ट्रोपैथी उपचार संदर्भ', 'इलेक्ट्रोपॅथी उपचार संदर्भ')}
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {tr('Primary State:', 'प्राथमिक अवस्था:', 'प्राथमिक स्थिती:')}{' '}
              <strong style={{ color: 'var(--text-main)' }}>{currentProtocol.primaryConditionState}</strong> •{' '}
              {tr('Stage:', 'चरण:', 'टप्पा:')}{' '}
              <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{currentProtocol.chronicityStage}</span>
            </p>
          </div>
        </div>

        {/* Option A / Option B Switch */}
        {dualProtocol.optionB && (
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-subtle)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
            <button
              type="button"
              onClick={() => {
                void impactLight();
                setActiveOption('A');
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: activeOption === 'A' ? 'var(--primary)' : 'transparent',
                color: activeOption === 'A' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              {t.protocol.optionA}
            </button>
            <button
              type="button"
              onClick={() => {
                void impactLight();
                setActiveOption('B');
              }}
              style={{
                padding: '5px 10px',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.74rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: activeOption === 'B' ? 'var(--primary)' : 'transparent',
                color: activeOption === 'B' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              {t.protocol.optionB}
            </button>
          </div>
        )}
      </div>

      {/* 4 Bottles Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', padding: '16px' }}>
        {currentProtocol.bottles.map((bottle) => (
          <div
            key={bottle.bottleNumber}
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              borderRadius: '10px',
              border: '1px solid var(--border-light)',
              backgroundColor: 'var(--bg-elevated)',
              padding: '14px',
            }}
          >
            <div>
              {/* Bottle Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px' }}>
                <span className="classic-badge font-mono-clinical" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                  {t.protocol.bottleTitle} {bottle.bottleNumber}
                </span>
                <span className="font-mono-clinical" style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--accent)' }}>
                  {bottle.recommendedDilution}
                </span>
              </div>

              {/* Title & Purpose */}
              <div style={{ marginTop: '10px' }}>
                <h4 style={{ margin: 0, fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-main)' }}>{bottle.bottleName}</h4>
                <p style={{ margin: '3px 0 0', fontSize: '0.72rem', lineHeight: 1.4, color: 'var(--text-muted)' }}>{bottle.bottlePurpose}</p>
              </div>

              {/* Remedies List */}
              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
                  {tr('Remedies (Max 2)', 'औषधियाँ (अधिकतम 2)', 'औषधे (कमाल २)')}
                </div>
                {bottle.remedies.map((remedy) => (
                  <div
                    key={remedy.code}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-light)',
                      backgroundColor: 'var(--bg-surface)',
                      padding: '7px 9px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span className="font-mono-clinical" style={{ fontWeight: 700, fontSize: '0.78rem', color: 'var(--text-main)' }}>{remedy.code}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({remedy.name})</span>
                      </div>
                      <div style={{ marginTop: '2px', fontSize: '0.68rem', color: 'var(--text-muted)' }}>{remedy.group} • {remedy.role}</div>
                    </div>
                    <span className="classic-badge" style={{ fontSize: '0.64rem', flexShrink: 0 }}>
                      {remedy.convergenceCategory?.replace('Category_', 'Cat-') || 'Cat-C'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Electricity */}
              <div style={{ marginTop: '10px' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {tr('Electricity (Max 1)', 'इलेक्ट्रिसिटी (अधिकतम 1)', 'इलेक्ट्रिसिटी (कमाल १)')}
                </div>
                {bottle.electricity ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderRadius: '8px',
                      border: '1px solid var(--border-medium)',
                      backgroundColor: 'var(--bg-surface)',
                      padding: '6px 9px',
                      color: 'var(--text-main)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Zap size={13} color="#9A7B3E" />
                      <span className="font-mono-clinical" style={{ fontSize: '0.74rem', fontWeight: 700 }}>{bottle.electricity.code}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>({bottle.electricity.polarity})</span>
                    </div>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{bottle.electricity.name}</span>
                  </div>
                ) : (
                  <div style={{ borderRadius: '8px', border: '1px dashed var(--border-medium)', padding: '6px 8px', textAlign: 'center', fontSize: '0.7rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>
                    {tr('None (Equilibrium preserved)', 'कोई नहीं (संतुलन बनाए रखा गया)', 'काहीही नाही (समतोल राखला)')}
                  </div>
                )}
              </div>
            </div>

            {/* Dosage Schedule Footer */}
            <div style={{ marginTop: '12px', borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-main)' }}>
                <Droplets size={13} color="#0F4C5C" style={{ flexShrink: 0 }} />
                <span>{bottle.dosageSchedule}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* External Applications & Guidance Strip */}
      <div style={{ borderTop: '1px solid var(--border-light)', backgroundColor: 'var(--bg-elevated)', padding: '10px 18px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.74rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
            <Sparkles size={14} color="#9A7B3E" style={{ flexShrink: 0 }} />
            <span>
              <strong style={{ color: 'var(--text-main)' }}>{tr('External Compresses:', 'बाहरी सेक / लेप:', 'बाह्य लेप / शेक:')}</strong>{' '}
              {currentProtocol.externalLocalApplications.length > 0
                ? currentProtocol.externalLocalApplications.join(' • ')
                : tr('None required', 'आवश्यकता नहीं', 'आवश्यक नाही')}
            </span>
          </div>
          <div style={{ color: 'var(--text-muted)' }}>
            <strong style={{ color: 'var(--text-main)' }}>{tr('Constitutional:', 'संवैधानिक मार्गदर्शन:', 'प्रकृती मार्गदर्शन:')}</strong> {currentProtocol.constitutionalGuidance}
          </div>
        </div>
        {onAdoptProtocol && (
          <button
            type="button"
            onClick={() => {
              void notifySuccess();
              onAdoptProtocol(currentProtocol);
            }}
            className="btn-primary"
            style={{ marginTop: '10px', padding: '7px 14px', fontSize: '0.76rem' }}
          >
            {activeOption === 'A'
              ? tr('Adopt Option A Draft into Treatment Plan', 'उपचार योजना में विकल्प A ड्राफ्ट अपनाएं', 'उपचार योजनेत पर्याय A मसुदा स्वीकारा')
              : tr('Adopt Option B Draft into Treatment Plan', 'उपचार योजना में विकल्प B ड्राफ्ट अपनाएं', 'उपचार योजनेत पर्याय B मसुदा स्वीकारा')}
          </button>
        )}
      </div>
    </div>
  );
};
