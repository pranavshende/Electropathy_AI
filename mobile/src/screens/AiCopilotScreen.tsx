import React, { useState } from 'react';
import {
  ActivityIndicator,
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
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { api } from '../services/api';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modeUsed?: string;
}

export const AiCopilotScreen: React.FC = () => {
  const { tokens } = useTheme();
  const { tr } = useTranslation();
  const [ragMode, setRagMode] = useState<'auto' | 'local' | 'global' | 'drift'>('auto');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  const handleSend = async () => {
    const q = input.trim();
    if (!q || loading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInput('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await api.askGeneralAi(q, ragMode);
      const reply = res?.answer || res?.message || res?.response || 'No response received.';
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: reply, modeUsed: res?.ragModeUsed || ragMode },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'assistant', text: 'Unable to reach AI Copilot right now.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.bgPage }} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={[styles.header, { borderBottomColor: tokens.borderLight, backgroundColor: tokens.bgSurface }]}>
          <Text style={[styles.title, { color: tokens.textMain }]}>
            {tr('AI Clinical Copilot', 'एआई क्लिनिकल कोपायलट', 'एआय क्लिनिकल कोपायलट')}
          </Text>
          <View style={styles.modeRow}>
            {(['auto', 'local', 'global', 'drift'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setRagMode(m)}
                style={[
                  styles.modeChip,
                  {
                    backgroundColor: ragMode === m ? tokens.primary : tokens.bgSubtle,
                    borderColor: tokens.borderLight,
                  },
                ]}
              >
                <Text style={{ color: ragMode === m ? '#FFFFFF' : tokens.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' }}>
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.chatList}>
          {messages.length === 0 && (
            <Text style={{ color: tokens.textMuted, textAlign: 'center', marginTop: 40, fontSize: 14 }}>
              {tr('Ask Electropathy Materia Medica or clinical questions.', 'इलेक्ट्रोपैथी या क्लिनिकल प्रश्न पूछें।', 'इलेक्ट्रोपॅथी किंवा क्लिनिकल प्रश्न विचारा.')}
            </Text>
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
            placeholder={tr('Ask clinical question...', 'क्लिनिकल प्रश्न पूछें...', 'क्लिनिकल प्रश्न विचारा...')}
            placeholderTextColor={tokens.textLight}
            style={[styles.input, { color: tokens.textMain, backgroundColor: tokens.bgElevated, borderColor: tokens.borderMedium }]}
          />
          <Pressable onPress={handleSend} style={[styles.sendBtn, { backgroundColor: tokens.primary }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{tr('Send', 'भेजें', 'पाठवा')}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  header: { padding: 14, borderBottomWidth: 1, gap: 8 },
  title: { fontSize: 18, fontWeight: '800' },
  modeRow: { flexDirection: 'row', gap: 6 },
  modeChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  chatList: { padding: 14, gap: 10, flexGrow: 1 },
  bubble: { maxWidth: '86%', borderRadius: 14, padding: 12 },
  composer: { flexDirection: 'row', padding: 10, gap: 8, borderTopWidth: 1, alignItems: 'center' },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  sendBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, minHeight: 44, justifyContent: 'center' },
});
