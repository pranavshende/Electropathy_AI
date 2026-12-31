import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeContext';
import { api } from '../../services/api';
import { Badge, Card, ChipRow, FormField, PrimaryButton, ScreenHeader } from '../../components/UiPrimitives';

export const AdminAiQualityScreen: React.FC = () => {
  const { tokens } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const [defaultLang, setDefaultLang] = useState('en');
  const [detailStyle, setDetailStyle] = useState('balanced');
  const [maxCitations, setMaxCitations] = useState('5');
  const [showCitations, setShowCitations] = useState(true);
  const [highlightRedFlags, setHighlightRedFlags] = useState(true);
  const [graphMode, setGraphMode] = useState<'on' | 'shadow' | 'off'>('on');
  const [saving, setSaving] = useState(false);

  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [requestsList, setRequestsList] = useState<any[]>([]);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [sRes, fRes, kRes] = await Promise.all([
        api.adminGetPlatformSettings(),
        api.adminGetFeedbackReports('all'),
        api.adminListKnowledgeRequests('all'),
      ]);
      if (sRes.success && sRes.settings) {
        const qp = sRes.settings.ai_quality_preferences || {};
        setDefaultLang(qp.defaultLanguage || 'en');
        setDetailStyle(qp.responseDetailStyle || 'balanced');
        setMaxCitations(String(qp.maxCitationsShown ?? 5));
        setShowCitations(qp.alwaysDisplayCitations ?? true);
        setHighlightRedFlags(qp.highlightContraindications ?? true);
        setGraphMode((sRes.settings.graph_rag_mode?.mode as any) || 'on');
      }
      if (fRes.success) setFeedbackList(fRes.feedback || []);
      if (kRes.success) setRequestsList(kRes.requests || []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSavePrefs = async () => {
    setSaving(true);
    try {
      const res = await api.adminUpdatePlatformSettings('ai_quality_preferences', {
        defaultLanguage: defaultLang,
        responseDetailStyle: detailStyle,
        maxCitationsShown: Math.max(1, Number(maxCitations) || 5),
        alwaysDisplayCitations: showCitations,
        highlightContraindications: highlightRedFlags,
      });
      if (res.success) Alert.alert('Saved', 'AI Quality preferences updated.');
      else Alert.alert('Error', res.message || 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetGraphMode = async (mode: 'on' | 'shadow' | 'off') => {
    setGraphMode(mode);
    const res = await api.adminUpdatePlatformSettings('graph_rag_mode', { mode });
    if (!res.success) Alert.alert('Error', res.message || 'Failed to update GraphRAG mode.');
  };

  const handleReindex = async (mode: 'incremental' | 'full_leiden') => {
    const res = await api.adminTriggerRagReindex(mode);
    if (res.success) Alert.alert('Started', `GraphRAG ${mode} rebuild triggered (Job: ${res.jobId || 'queued'}).`);
    else Alert.alert('Error', res.message || 'Failed to trigger GraphRAG rebuild.');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load()} tintColor={tokens.primary} />}
      >
        <ScreenHeader
          title="AI Quality & Feedback"
          subtitle="Clinical assistant preferences, GraphRAG rollout & feedback triage"
        />

        <Card style={{ backgroundColor: tokens.primaryLight, borderColor: tokens.primary }}>
          <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12.5 }}>
            Clinical Safety Guardrails Locked: Clinician-only access, source grounding, and separation between Doctor decisions and AI suggestions are permanently enforced.
          </Text>
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>AI Quality Preferences</Text>
          <ChipRow
            items={[
              { id: 'en', label: 'English' },
              { id: 'hi', label: 'हिंदी' },
              { id: 'mr', label: 'मराठी' },
            ]}
            selectedId={defaultLang}
            onSelect={setDefaultLang}
          />
          <ChipRow
            items={[
              { id: 'concise', label: 'Concise' },
              { id: 'balanced', label: 'Balanced Guidance' },
              { id: 'detailed', label: 'Detailed' },
            ]}
            selectedId={detailStyle}
            onSelect={setDetailStyle}
          />
          <FormField label="Max Citations Shown" value={maxCitations} onChangeText={setMaxCitations} keyboardType="numeric" />
          <Pressable onPress={() => setShowCitations((v) => !v)} style={styles.checkRow}>
            <Badge label={showCitations ? '✓' : ' '} tone={showCitations ? 'primary' : 'neutral'} />
            <Text style={{ color: tokens.textMain, fontSize: 13 }}>Always display medical source citations</Text>
          </Pressable>
          <Pressable onPress={() => setHighlightRedFlags((v) => !v)} style={styles.checkRow}>
            <Badge label={highlightRedFlags ? '✓' : ' '} tone={highlightRedFlags ? 'primary' : 'neutral'} />
            <Text style={{ color: tokens.textMain, fontSize: 13 }}>Highlight contraindication & red-flag warnings</Text>
          </Pressable>
          <PrimaryButton label="Save AI Quality Preferences" loading={saving} onPress={() => void handleSavePrefs()} />
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={[styles.secTitle, { color: tokens.textMain }]}>GraphRAG Rollout Control</Text>
          <ChipRow
            items={[
              { id: 'on', label: 'ON' },
              { id: 'shadow', label: 'SHADOW' },
              { id: 'off', label: 'OFF' },
            ]}
            selectedId={graphMode}
            onSelect={(id) => void handleSetGraphMode(id as any)}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <PrimaryButton label="Incremental Delta Sync" compact style={{ flex: 1 }} onPress={() => void handleReindex('incremental')} />
            <PrimaryButton label="Full Leiden Rebuild" variant="outline" compact style={{ flex: 1 }} onPress={() => void handleReindex('full_leiden')} />
          </View>
        </Card>

        <Text style={[styles.secTitle, { color: tokens.textMain }]}>Doctor Feedback ({feedbackList.length})</Text>
        {feedbackList.length === 0 ? (
          <Card><Text style={{ color: tokens.textMuted, fontSize: 13 }}>No sanitized doctor feedback entries.</Text></Card>
        ) : (
          feedbackList.slice(0, 10).map((f) => (
            <Card key={f.id} style={{ gap: 6 }}>
              <View style={styles.rowBetween}>
                <Text style={{ color: tokens.textMain, fontWeight: '700', flex: 1 }}>{f.feedbackCategory || f.recommendationType}</Text>
                <Badge label={f.resolutionStatus || 'open'} tone={f.resolutionStatus === 'resolved' ? 'success' : 'warning'} />
              </View>
              <Text style={{ color: tokens.textMuted, fontSize: 12.5 }}>{f.feedbackReason || f.doctorFeedback}</Text>
              {f.resolutionStatus !== 'resolved' && (
                <PrimaryButton
                  label="Mark Resolved"
                  variant="accent"
                  compact
                  onPress={async () => {
                    await api.adminResolveFeedback(f.id, 'resolved');
                    void load();
                  }}
                />
              )}
            </Card>
          ))
        )}

        <Text style={[styles.secTitle, { color: tokens.textMain }]}>Knowledge Improvement Requests ({requestsList.length})</Text>
        {requestsList.map((r) => (
          <Card key={r.id} style={{ gap: 6 }}>
            <View style={styles.rowBetween}>
              <Text style={{ color: tokens.textMain, fontWeight: '800', flex: 1 }}>{r.topic}</Text>
              <Badge label={r.status || 'submitted'} tone={r.status === 'resolved' ? 'success' : 'warning'} />
            </View>
            <Text style={{ color: tokens.textMuted, fontSize: 12.5 }}>{r.details}</Text>
            {r.status !== 'resolved' && (
              <PrimaryButton
                label="Mark Resolved"
                variant="outline"
                compact
                onPress={async () => {
                  await api.adminResolveKnowledgeRequest(r.id, 'resolved');
                  void load();
                }}
              />
            )}
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  secTitle: { fontSize: 15, fontWeight: '800' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
