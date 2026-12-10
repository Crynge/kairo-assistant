import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { Radius, Space, useTheme } from '@/constants/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.card, borderColor: t.border }, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={[styles.title, { color: t.text }]}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: object }) {
  const t = useTheme();
  return <Text style={[styles.body, { color: muted ? t.textSecondary : t.text }, style]}>{children}</Text>;
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: Space.xl }}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: t.textSecondary }]}>{title.toUpperCase()}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function Button({
  label, onPress, variant = 'primary', icon, loading, disabled, compact,
}: { label: string; onPress: () => void; variant?: 'primary' | 'ghost' | 'danger' | 'subtle'; icon?: IconName; loading?: boolean; disabled?: boolean; compact?: boolean }) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'danger' ? t.danger : variant === 'subtle' ? t.background : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? '#fff' : t.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1, borderColor: variant === 'ghost' ? t.border : 'transparent' },
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={compact ? 15 : 18} color={fg} />}
          <Text style={[styles.buttonText, compact && { fontSize: 14 }, { color: fg }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: Space.md }}>
      <Text style={[styles.label, { color: t.textSecondary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={t.textSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        style={[styles.input, { color: t.text, backgroundColor: t.input, borderColor: t.border }, props.multiline && { minHeight: 90, textAlignVertical: 'top' }]}
      />
      {hint && <Text style={[styles.hint, { color: t.textSecondary }]}>{hint}</Text>}
    </View>
  );
}

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'brand' }) {
  const t = useTheme();
  const color = { neutral: t.textSecondary, good: t.success, warn: t.warning, bad: t.danger, brand: t.primary }[tone];
  return (
    <View style={[styles.pill, { borderColor: color }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function Empty({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const t = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={36} color={t.primary} />
      <Text style={[styles.emptyTitle, { color: t.text }]}>{title}</Text>
      <Text style={[styles.body, { color: t.textSecondary, textAlign: 'center' }]}>{body}</Text>
    </View>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  const t = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.error, { borderColor: t.danger }]}>
      <Ionicons name="alert-circle" size={18} color={t.danger} />
      <Text style={[styles.body, { color: t.danger, flex: 1 }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Space.lg, marginBottom: Space.md },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: Space.lg },
  body: { fontSize: 15, lineHeight: 21 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Space.sm },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8 },
  button: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill, paddingVertical: 13, paddingHorizontal: 20, borderWidth: 1 },
  buttonCompact: { paddingVertical: 8, paddingHorizontal: 14 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15 },
  hint: { fontSize: 12, marginTop: 4 },
  pill: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  pillText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  error: { flexDirection: 'row', gap: 8, alignItems: 'center', borderWidth: 1, borderRadius: Radius.sm, padding: Space.md, marginBottom: Space.md },
});
