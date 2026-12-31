import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export const ScreenHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => {
  const { tokens } = useTheme();
  return (
    <View style={styles.headerWrap}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.headerTitle, { color: tokens.textMain }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.headerSub, { color: tokens.textMuted }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.headerRight}>{right}</View> : null}
    </View>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}> = ({ children, style, onPress }) => {
  const { tokens } = useTheme();
  const baseStyle: ViewStyle = {
    backgroundColor: tokens.bgSurface,
    borderColor: tokens.borderLight,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  };
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [baseStyle, style, pressed && { opacity: 0.85 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[baseStyle, style]}>{children}</View>;
};

export const Badge: React.FC<{
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral' | 'accent';
}> = ({ label, tone = 'neutral' }) => {
  const { tokens } = useTheme();
  const palette: Record<string, { bg: string; fg: string }> = {
    primary: { bg: tokens.primaryLight, fg: tokens.primary },
    accent: { bg: tokens.accentLight, fg: tokens.accent },
    success: { bg: tokens.successLight, fg: tokens.success },
    warning: { bg: tokens.warningLight, fg: tokens.warning },
    danger: { bg: tokens.dangerLight, fg: tokens.danger },
    neutral: { bg: tokens.bgSubtle, fg: tokens.textMuted },
  };
  const c = palette[tone] || palette.neutral;
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text style={[styles.badgeText, { color: c.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
};

export const ChipRow: React.FC<{
  items: Array<{ id: string; label: string }>;
  selectedId: string;
  onSelect: (id: string) => void;
}> = ({ items, selectedId, onSelect }) => {
  const { tokens } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <Pressable
            key={item.id}
            onPress={() => onSelect(item.id)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? tokens.primary : tokens.bgSurface,
                borderColor: active ? tokens.primary : tokens.borderMedium,
              },
            ]}
          >
            <Text
              style={{
                color: active ? '#FFFFFF' : tokens.textMain,
                fontSize: 12,
                fontWeight: '700',
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  accentColor?: string;
  onPress?: () => void;
}> = ({ label, value, accentColor, onPress }) => {
  const { tokens } = useTheme();
  return (
    <Card onPress={onPress} style={styles.kpiCard}>
      <Text style={[styles.kpiVal, { color: accentColor || tokens.primary }]}>{value}</Text>
      <Text style={[styles.kpiLabel, { color: tokens.textMuted }]} numberOfLines={2}>
        {label}
      </Text>
    </Card>
  );
};

export const PrimaryButton: React.FC<{
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'accent' | 'outline' | 'danger';
  compact?: boolean;
  style?: ViewStyle;
}> = ({ label, onPress, loading, disabled, variant = 'primary', compact, style }) => {
  const { tokens } = useTheme();
  const bg =
    variant === 'primary'
      ? tokens.primary
      : variant === 'accent'
        ? tokens.accent
        : variant === 'danger'
          ? tokens.dangerLight
          : tokens.bgSurface;
  const fg =
    variant === 'outline'
      ? tokens.textMain
      : variant === 'danger'
        ? tokens.danger
        : '#FFFFFF';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        compact && styles.btnCompact,
        {
          backgroundColor: bg,
          borderColor: variant === 'outline' ? tokens.borderMedium : 'transparent',
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: disabled || loading ? 0.6 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.btnText, compact && { fontSize: 12 }, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
};

export const FormField: React.FC<
  TextInputProps & { label: string }
> = ({ label, style, ...rest }) => {
  const { tokens } = useTheme();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: tokens.textMuted, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      <TextInput
        placeholderTextColor={tokens.textLight}
        style={[
          styles.input,
          {
            color: tokens.textMain,
            backgroundColor: tokens.bgElevated,
            borderColor: tokens.borderMedium,
          },
          style,
        ]}
        {...rest}
      />
    </View>
  );
};

export const SheetModal: React.FC<{
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ visible, title, onClose, children }) => {
  const { tokens } = useTheme();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderLight }]}>
          <View style={[styles.modalHeader, { borderBottomColor: tokens.borderLight }]}>
            <Text style={[styles.modalTitle, { color: tokens.textMain }]}>{title}</Text>
            <Pressable onPress={onClose} style={[styles.closeBtn, { backgroundColor: tokens.bgSubtle }]}>
              <Text style={{ color: tokens.textMain, fontWeight: '800', fontSize: 13 }}>✕</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  headerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 4,
  },
  headerTitle: { fontSize: 21, fontWeight: '800' },
  headerSub: { fontSize: 12.5, marginTop: 2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  kpiCard: { width: '48.3%', padding: 13, gap: 4 },
  kpiVal: { fontSize: 23, fontWeight: '800' },
  kpiLabel: { fontSize: 11.5, fontWeight: '700' },
  btn: {
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: { minHeight: 34, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9 },
  btnText: { fontSize: 13.5, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 20, 46, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { padding: 16, gap: 12, paddingBottom: 32 },
});
