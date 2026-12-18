import React, { useState, useEffect, useCallback } from 'react';
import { Server, Database, Cpu, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useTranslation } from '../i18n/LanguageContext';
import { subscribeAppState } from '../native/lifecycle';

type ServiceState = 'active' | 'inactive' | 'checking';

interface StatusSnapshot {
  backend: ServiceState;
  database: ServiceState;
  ragModel: ServiceState;
  uptimeSec?: number;
  dbLatencyMs?: number | null;
  indexedChunks?: number;
  graphEntities?: number;
  graphRelations?: number;
  graphCommunities?: number;
  activeGraphVersion?: number;
  llmConfigured?: boolean;
  checkedAt?: string;
}

interface ServiceStatusBarProps {
  compact?: boolean;
}

export const ServiceStatusBar: React.FC<ServiceStatusBarProps> = ({ compact = false }) => {
  const { tr } = useTranslation();
  const [status, setStatus] = useState<StatusSnapshot>({
    backend: 'checking',
    database: 'checking',
    ragModel: 'checking',
  });
  const [refreshing, setRefreshing] = useState(false);

  const checkServices = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    const res = await api.getSystemStatus();
    setStatus({
      backend: res.services.backend.status,
      database: res.services.database.status,
      ragModel: res.services.ragModel.status,
      uptimeSec: res.services.backend.uptimeSec,
      dbLatencyMs: res.services.database.latencyMs,
      indexedChunks: res.services.ragModel.indexedChunks,
      graphEntities: res.services.ragModel.graphEntities,
      graphRelations: res.services.ragModel.graphRelations,
      graphCommunities: res.services.ragModel.graphCommunities,
      activeGraphVersion: res.services.ragModel.activeGraphVersion,
      llmConfigured: res.services.ragModel.llmConfigured,
      checkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    });
    if (isManual) setRefreshing(false);
  }, []);

  useEffect(() => {
    let appActive = true;
    void checkServices(false);
    const intervalId = window.setInterval(() => {
      if (appActive) {
        void checkServices(false);
      }
    }, 30_000);
    const unsubscribeApp = subscribeAppState((isActive) => {
      appActive = isActive;
      if (isActive) {
        void checkServices(false);
      }
    });
    const onFocusOrOnline = () => {
      void checkServices(false);
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    return () => {
      window.clearInterval(intervalId);
      unsubscribeApp();
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    };
  }, [checkServices]);

  const activeWord = tr('Active', 'सक्रिय', 'सक्रिय');
  const inactiveWord = tr('Inactive', 'निष्क्रिय', 'निष्क्रिय');
  const checkingWord = tr('Checking', 'जाँच...', 'तपासत आहे');

  const items: Array<{
    key: 'backend' | 'database' | 'ragModel';
    label: string;
    state: ServiceState;
    icon: React.ReactNode;
    tooltip: string;
  }> = [
    {
      key: 'backend',
      label: tr('Backend', 'बैकएंड', 'बॅकएंड'),
      state: status.backend,
      icon: <Server size={12} />,
      tooltip:
        status.backend === 'active'
          ? `${tr('Backend API is Active', 'बैकएंड API सक्रिय है', 'बॅकएंड API सक्रिय आहे')}${status.uptimeSec !== undefined ? ` (${status.uptimeSec}s uptime)` : ''}`
          : tr('Backend API is Inactive / unreachable', 'बैकएंड API निष्क्रिय है', 'बॅकएंड API निष्क्रिय आहे'),
    },
    {
      key: 'database',
      label: tr('Database', 'डेटाबेस', 'डेटाबेस'),
      state: status.database,
      icon: <Database size={12} />,
      tooltip:
        status.database === 'active'
          ? `${tr('PostgreSQL Database is Active', 'PostgreSQL डेटाबेस सक्रिय है', 'PostgreSQL डेटाबेस सक्रिय आहे')}${status.dbLatencyMs !== null && status.dbLatencyMs !== undefined ? ` (${status.dbLatencyMs}ms)` : ''}`
          : tr('PostgreSQL Database is Inactive / unavailable', 'PostgreSQL डेटाबेस निष्क्रिय है', 'PostgreSQL डेटाबेस निष्क्रिय आहे'),
    },
    {
      key: 'ragModel',
      label: tr('RAG Model', 'RAG मॉडल', 'RAG मॉडेल'),
      state: status.ragModel,
      icon: <Cpu size={12} />,
      tooltip:
        status.ragModel === 'active'
          ? `${tr('GraphRAG & AI Model Active', 'GraphRAG व AI मॉडल सक्रिय है', 'GraphRAG व AI मॉडेल सक्रिय आहे')} (${status.indexedChunks ?? 0} ${tr('verified chunks', 'सत्यापित चंक्स', 'प्रमाणित संदर्भ')}${status.graphEntities ? `, ${status.graphEntities} entities / ${status.graphRelations ?? 0} links / v${status.activeGraphVersion ?? 1}` : ''})`
          : tr(
              'RAG Model Inactive (database offline, missing API key, or unindexed)',
              'RAG मॉडल निष्क्रिय है (डेटाबेस ऑफलाइन या मॉडल अनकॉन्फ़िगर)',
              'RAG मॉडेल निष्क्रिय आहे (डेटाबेस ऑफलाइन किंवा मॉडेल अनुपलब्ध)'
            ),
    },
  ];

  const getBadgeColors = (state: ServiceState) => {
    if (state === 'active') {
      return {
        dot: '#10B981',
        border: 'rgba(16, 185, 129, 0.32)',
        bg: 'rgba(16, 185, 129, 0.1)',
        text: '#059669',
      };
    }
    if (state === 'inactive') {
      return {
        dot: '#EF4444',
        border: 'rgba(239, 68, 68, 0.35)',
        bg: 'rgba(239, 68, 68, 0.1)',
        text: '#DC2626',
      };
    }
    return {
      dot: '#F59E0B',
      border: 'rgba(245, 158, 11, 0.32)',
      bg: 'rgba(245, 158, 11, 0.1)',
      text: '#D97706',
    };
  };

  return (
    <div
      data-testid="service-status-bar"
      aria-label={tr('System Services Status', 'सिस्टम सेवा स्थिति', 'सिस्टम सेवा स्थिती')}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: compact ? '6px' : '8px',
      }}
    >
      {items.map((item) => {
        const colors = getBadgeColors(item.state);
        const stateText =
          item.state === 'active' ? activeWord : item.state === 'inactive' ? inactiveWord : checkingWord;
        return (
          <div
            key={item.key}
            data-testid={`service-status-${item.key}`}
            data-status={item.state}
            title={item.tooltip}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: compact ? '3px 8px' : '4px 10px',
              borderRadius: '999px',
              border: `1px solid ${colors.border}`,
              background: colors.bg,
              fontSize: compact ? '0.69rem' : '0.72rem',
              fontWeight: 600,
              color: 'var(--text-main)',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: colors.dot,
                boxShadow: item.state === 'active' ? `0 0 0 2px rgba(16, 185, 129, 0.22)` : undefined,
                flexShrink: 0,
              }}
            />
            <span style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--text-muted)' }}>
              {item.icon}
            </span>
            <span>{item.label}:</span>
            <span style={{ color: colors.text, fontWeight: 700 }}>{stateText}</span>
          </div>
        );
      })}

      <button
        type="button"
        onClick={() => void checkServices(true)}
        title={
          status.checkedAt
            ? `${tr('Refresh service status', 'सेवा स्थिति रीफ्रेश करें', 'सेवा स्थिती रीफ्रेश करा')} (${status.checkedAt})`
            : tr('Refresh service status', 'सेवा स्थिति रीफ्रेश करें', 'सेवा स्थिती रीफ्रेश करा')
        }
        aria-label={tr('Refresh service status', 'सेवा स्थिति रीफ्रेश करें', 'सेवा स्थिती रीफ्रेश करा')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: compact ? '24px' : '26px',
          height: compact ? '24px' : '26px',
          borderRadius: '999px',
          border: '1px solid var(--border-light)',
          background: 'var(--bg-elevated)',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <RefreshCw
          size={11}
          className={refreshing ? 'animate-spin' : ''}
        />
      </button>
    </div>
  );
};
