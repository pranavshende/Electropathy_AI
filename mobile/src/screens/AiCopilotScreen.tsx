import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';
import { Badge, Card, ChipRow, FormField, PrimaryButton, SheetModal } from '../components/UiPrimitives';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modeUsed?: string;
}

function coerceText(val: unknown): string {
  return typeof val === 'string' ? val : '';
}

function extractAiReplyText(res: any): string {
  if (!res) return 'No response received.';
  const direct =
    coerceText(res.answer).trim() ||
    coerceText(res.response).trim() ||
    coerceText(res.clinicalBrief).trim();
  if (direct) return direct;

  const msg = res.message;
  if (typeof msg === 'string' && msg.trim()) return msg;
  if (msg && typeof msg === 'object') {
    const nested =
      coerceText(msg.content).trim() ||
      coerceText(msg.messageText).trim() ||
      coerceText(msg.structuredPayload?.clinicalBrief).trim();
    if (nested) return nested;
  }
  return 'No response received.';
}

export const AiCopilotScreen: React.FC = () => {
  const route = useRoute<any>();
  const { tokens } = useTheme();
  const { language, tr } = useTranslation();

  const [mode, setMode] = useState<'general' | 'patient'>('general');
  const [ragMode, setRagMode] = useState<'auto' | 'local' | 'global' | 'drift'>('auto');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [selectedConsultationId, setSelectedConsultationId] = useState<string>('');
  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [consultations, setConsultations] = useState<any[]>([]);
  const [threads, setThreads] = useState<any[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [patientPickerOpen, setPatientPickerOpen] = useState(false);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqTopic, setReqTopic] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqSaving, setReqSaving] = useState(false);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  const loadThreads = useCallback(async (q = '') => {
    try {
      const res = await api.listAiConversations({ search: q });
      if (res.success) setThreads(res.conversations || []);
    } catch {
      // ignore
    }
  }, []);

  const loadConsultationsList = useCallback(async () => {
    try {
      const res = await api.getConsultations({ limit: 30 });
      if (res.success) setConsultations(res.consultations || []);
    } catch {
      // ignore
    }
  }, []);

  const openThread = useCallback(async (convId: string) => {
    setLoading(true);
    try {
      const res = await api.getAiConversationById(convId);
      const conv = res.conversation || res;
      if (conv?.messages) {
        setConversationId(convId);
        setMode(conv.mode === 'patient_consultation' ? 'patient' : 'general');
        if (conv.consultationId) setSelectedConsultationId(conv.consultationId);
        setMessages(
          conv.messages.map((m: any, idx: number) => ({
            id: String(m.id || `m-${idx}`),
            role: m.senderRole === 'user' || m.role === 'user' ? 'user' : 'assistant',
            text:
              coerceText(m.messageText) ||
              coerceText(m.content) ||
              coerceText(m.text) ||
              coerceText(m.structuredPayload?.clinicalBrief),
          }))
        );
      }
    } finally {
      setLoading(false);
      setHistoryOpen(false);
    }
  }, []);

  useEffect(() => {
    void loadThreads();
    void loadConsultationsList();
  }, [loadThreads, loadConsultationsList]);

  useEffect(() => {
    const params = route.params || {};
    if (params.conversationId) {
      void openThread(params.conversationId);
    } else if (params.consultationId) {
      setMode('patient');
      setSelectedConsultationId(params.consultationId);
      setSelectedLabel(params.patientName || 'Selected Consultation');
      void (async () => {
        const res = await api.getConsultationAiHistory(params.consultationId);
        if (res.success && Array.isArray(res.messages)) {
          setMessages(
            res.messages.map((m: any, idx: number) => ({
              id: String(m.id || `cm-${idx}`),
              role: m.senderRole === 'user' || m.role === 'user' ? 'user' : 'assistant',
              text:
                coerceText(m.messageText) ||
                coerceText(m.content) ||
                coerceText(m.structuredPayload?.clinicalBrief),
            }))
          );
        }
      })();
    } else if (params.mode === 'patient' && params.patientId) {
      setMode('patient');
      setSelectedLabel(params.patientName || '');
      const match = consultations.find((c) => c.patientId === params.patientId);
      if (match) setSelectedConsultationId(match.id);
    } else if (params.mode === 'general') {
      setMode('general');
    }
  }, [route.params, consultations, openThread]);

  const handleNewChat = () => {
    setConversationId(undefined);
    setMessages([]);
    setHistoryOpen(false);
  };

  const handleSend = async () => {
    const q = input.trim();
    if (!q || loading) return;
    if (mode === 'patient' && !selectedConsultationId) {
      setPatientPickerOpen(true);
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setLoading(true);
    try {
      const res =
        mode === 'patient'
          ? await api.askConsultationAi(selectedConsultationId, q, language, ragMode)
          : await api.askGeneralAi(q, ragMode, language, conversationId);

      if (res?.aiConversationId && !conversationId) setConversationId(res.aiConversationId);
      const reply = extractAiReplyText(res);
      const modeUsed = typeof res?.ragModeUsed === 'string' ? res.ragModeUsed : ragMode;
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply, modeUsed },
      ]);
      void loadThreads();
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: 'Unable to reach AI Copilot right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitKnowledgeReq = async () => {
    if (!reqTopic.trim() || !reqDetails.trim()) return;
    setReqSaving(true);
    try {
      const res = await api.createKnowledgeImprovementRequest({
        category: 'clinical_gap',
        topic: reqTopic.trim(),
        details: reqDetails.trim(),
      });
      if (res.success) {
        Alert.alert('Submitted', 'Knowledge improvement request sent to Admin.');
        setReqTopic('');
        setReqDetails('');
        setReqOpen(false);
      } else {
        Alert.alert('Error', res.message || 'Unable to submit request.');
      }
    } finally {
      setReqSaving(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.header, { borderBottomColor: tokens.borderLight, backgroundColor: tokens.bgSurface }]}>
          <View style={styles.topActions}>
            <Text style={[styles.title, { color: tokens.textMain }]}>
              {tr('Clinical AI Assistant', 'एआई क्लिनिकल असिस्टेंट', 'एआय क्लिनिकल असिस्टंट')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <PrimaryButton label={tr('History', 'इतिहास', 'इतिहास')} variant="outline" compact onPress={() => setHistoryOpen(true)} />
              <PrimaryButton label="+ New" compact onPress={handleNewChat} />
            </View>
          </View>

          <View style={[styles.segment, { backgroundColor: tokens.bgSubtle }]}>
            {(['general', 'patient'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  setMode(m);
                  if (m === 'patient' && !selectedConsultationId) setPatientPickerOpen(true);
                }}
                style={[styles.segBtn, mode === m && { backgroundColor: tokens.primary }]}
              >
                <Text style={{ color: mode === m ? '#FFFFFF' : tokens.textMuted, fontWeight: '700', fontSize: 12 }}>
                  {m === 'general' ? tr('General Medical', 'सामान्य चिकित्सा', 'सामान्य वैद्यकीय') : tr('Patient Consultation', 'रोगी परामर्श', 'रुग्ण सल्ला')}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === 'patient' && (
            <Pressable
              onPress={() => setPatientPickerOpen(true)}
              style={[styles.contextBanner, { backgroundColor: tokens.primaryLight, borderColor: tokens.primary }]}
            >
              <Text style={{ color: tokens.primary, fontWeight: '700', fontSize: 12 }} numberOfLines={1}>
                {selectedConsultationId
                  ? `${tr('Active Visit:', 'सक्रिय परामर्श:', 'सक्रिय भेट:')} ${selectedLabel || selectedConsultationId.slice(0, 8)}`
                  : tr('Tap to select a patient consultation…', 'रोगी परामर्श चुनने के लिए टैप करें…', 'रुग्ण भेट निवडण्यासाठी टॅप करा…')}
              </Text>
            </Pressable>
          )}

          <View style={styles.modeFooter}>
            <View style={{ flex: 1 }}>
              <ChipRow
                items={[
                  { id: 'auto', label: 'Auto' },
                  { id: 'local', label: 'Local' },
                  { id: 'global', label: 'Global' },
                  { id: 'drift', label: 'DRIFT' },
                ]}
                selectedId={ragMode}
                onSelect={(id) => setRagMode(id as any)}
              />
            </View>
            <Pressable onPress={() => setReqOpen(true)} style={[styles.reqBtn, { borderColor: tokens.borderMedium }]}>
              <Text style={{ color: tokens.textMuted, fontSize: 11, fontWeight: '700' }}>+ Update Req</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.chatList}>
          {messages.length === 0 && (
            <View style={styles.emptyWrap}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 15, textAlign: 'center' }}>
                {mode === 'general'
                  ? tr('Ask general medical, symptom, or Electropathy literature questions', 'सामान्य चिकित्सा या इलेक्ट्रोपैथी प्रश्न पूछें', 'सामान्य वैद्यकीय किंवा इलेक्ट्रोपॅथी प्रश्न विचारा')
                  : tr('Ask consultation-scoped differential & 4-bottle protocol questions', 'रोगी परामर्श के अनुसार निदान व प्रोटोकॉल पूछें', 'रुग्ण भेटीनुसार निदान व प्रोटोकॉल विचारा')}
              </Text>
              <Text style={{ color: tokens.textMuted, fontSize: 12.5, textAlign: 'center' }}>
                {mode === 'general'
                  ? tr('General conversations stay completely separate from patient charts.', 'सामान्य संवाद रोगी चार्ट से अलग रहते हैं।', 'सामान्य संभाषणे रुग्ण नोंदींपासून वेगळी राहतात.')
                  : tr('Includes verified patient context & safety contraindications.', 'सत्यापित रोगी संदर्भ और सुरक्षा चेतावनियाँ शामिल हैं।', 'पडताळलेला रुग्ण संदर्भ आणि सुरक्षा सूचना समाविष्ट आहेत.')}
              </Text>
            </View>
          )}
          {messages.map((m) => (
            <View
              key={m.id}
              style={[
                styles.bubble,
                m.role === 'user'
                  ? { alignSelf: 'flex-end', backgroundColor: tokens.primary }
                  : { alignSelf: 'flex-start', backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight, borderWidth: 1 },
              ]}
            >
              <Text style={{ color: m.role === 'user' ? '#FFFFFF' : tokens.textMain, fontSize: 14, lineHeight: 20 }}>
                {m.text}
              </Text>
              {m.modeUsed && (
                <Text style={{ color: tokens.textMuted, fontSize: 10, marginTop: 4 }}>GraphRAG: {m.modeUsed}</Text>
              )}
            </View>
          ))}
          {loading && <ActivityIndicator color={tokens.primary} style={{ marginTop: 8 }} />}
        </ScrollView>

        <View style={[styles.composer, { borderTopColor: tokens.borderLight, backgroundColor: tokens.bgSurface }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={tr('Ask clinical assistant...', 'क्लिनिकल प्रश्न पूछें...', 'क्लिनिकल प्रश्न विचारा...')}
            placeholderTextColor={tokens.textLight}
            multiline
            style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
          />
          <Pressable onPress={() => void handleSend()} style={[styles.sendBtn, { backgroundColor: tokens.primary }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{tr('Ask', 'पूछें', 'विचारा')}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <SheetModal visible={historyOpen} title={tr('AI Chat History', 'एआई चैट इतिहास', 'एआय चॅट इतिहास')} onClose={() => setHistoryOpen(false)}>
        <FormField
          label={tr('Search chats', 'चैट खोजें', 'चॅट शोधा')}
          value={threadSearch}
          onChangeText={(t) => {
            setThreadSearch(t);
            void loadThreads(t);
          }}
          placeholder="Search..."
        />
        {threads.map((t) => (
          <Card key={t.id} onPress={() => void openThread(t.id)} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: tokens.textMain, fontWeight: '700', fontSize: 14, flex: 1 }} numberOfLines={1}>
                {t.title || 'AI Thread'}
              </Text>
              <Pressable
                onPress={async () => {
                  await api.deleteAiConversation(t.id);
                  void loadThreads(threadSearch);
                }}
              >
                <Text style={{ color: tokens.danger, fontSize: 12, fontWeight: '700' }}>Delete</Text>
              </Pressable>
            </View>
            <Text style={{ color: tokens.textMuted, fontSize: 11.5 }}>
              {t.mode === 'patient_consultation' ? 'Patient Consultation' : 'General Research'} • {new Date(t.updatedAt || t.createdAt).toLocaleDateString()}
            </Text>
          </Card>
        ))}
      </SheetModal>

      <SheetModal visible={patientPickerOpen} title={tr('Select Consultation', 'परामर्श चुनें', 'सल्ला निवडा')} onClose={() => setPatientPickerOpen(false)}>
        {consultations.length === 0 ? (
          <Text style={{ color: tokens.textMuted }}>No active consultations found. Start one in Visits tab first.</Text>
        ) : (
          consultations.map((c) => (
            <Card
              key={c.id}
              onPress={() => {
                setSelectedConsultationId(c.id);
                setSelectedLabel(`${c.patient?.fullName || 'Patient'} (${c.chiefComplaint || 'Visit'})`);
                setPatientPickerOpen(false);
                setMessages([]);
              }}
              style={{ gap: 4 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: tokens.textMain, fontWeight: '700' }}>{c.patient?.fullName || 'Patient'}</Text>
                <Badge label={c.status || 'in_progress'} tone="primary" />
              </View>
              <Text style={{ color: tokens.textMuted, fontSize: 12 }} numberOfLines={2}>
                {c.chiefComplaint || 'Clinical visit'}
              </Text>
            </Card>
          ))
        )}
      </SheetModal>

      <SheetModal visible={reqOpen} title={tr('Request Knowledge Update', 'ज्ञान अपडेट अनुरोध', 'ज्ञान अद्यतन विनंती')} onClose={() => setReqOpen(false)}>
        <FormField label="Topic" value={reqTopic} onChangeText={setReqTopic} placeholder="e.g. Pediatrics S1 Dosing" />
        <FormField label="Clinical Details" value={reqDetails} onChangeText={setReqDetails} placeholder="Describe missing guidance or reference..." multiline />
        <PrimaryButton label="Submit Request" loading={reqSaving} onPress={() => void handleSubmitKnowledgeReq()} />
      </SheetModal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  header: { padding: 12, borderBottomWidth: 1, gap: 8 },
  topActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 18, fontWeight: '800', flex: 1 },
  segment: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 4 },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  contextBanner: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, borderWidth: 1 },
  modeFooter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reqBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  chatList: { padding: 14, gap: 10, flexGrow: 1 },
  emptyWrap: { marginTop: 40, paddingHorizontal: 16, gap: 6 },
  bubble: { maxWidth: '88%', borderRadius: 14, padding: 12 },
  composer: { flexDirection: 'row', padding: 10, gap: 8, borderTopWidth: 1, alignItems: 'flex-end' },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, maxHeight: 110 },
  sendBtn: { paddingHorizontal: 16, paddingVertical: 11, borderRadius: 12, minHeight: 42, justifyContent: 'center' },
});
