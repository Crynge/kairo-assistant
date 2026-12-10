import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Button, Card, Empty, ErrorBanner, Pill, Section, Title, type IconName } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { api, type Activity, type Approval } from '@/lib/api';
import { ago } from '@/lib/format';

const KIND_ICON: Record<string, IconName> = {
  tool_call: 'flash', approval: 'shield-checkmark', reminder: 'alarm', job: 'rocket', proactive: 'sparkles', settings: 'settings', error: 'warning',
};

export default function Inbox() {
  const t = useTheme();
  const [pending, setPending] = useState<Approval[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.approvals(), api.activity()]);
      setPending(a.pending);
      setActivity(b.activity);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  async function decide(a: Approval, approve: boolean) {
    setBusy(a.id + approve);
    try {
      await api.decide(a.id, approve);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(null);
    load();
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        contentContainerStyle={{ padding: Space.lg }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Title>Inbox</Title>
        <ErrorBanner message={error} />
        <Section title={`Waiting for you · ${pending.length}`}>
          {pending.length === 0 && <Empty icon="shield-checkmark" title="Nothing waiting" body="Kairo asks here before it sends, posts or triggers anything outside the app." />}
          {pending.map((a) => (
            <Card key={a.id}>
              <View style={styles.row}>
                <Pill label={a.risk} tone={a.risk === 'critical' ? 'bad' : 'warn'} />
                <Body muted>{ago(a.created_at)}</Body>
              </View>
              <Text style={[styles.summary, { color: t.text }]}>{a.summary}</Text>
              <View style={[styles.row, { justifyContent: 'flex-start' }]}>
                <Button compact label="Approve" icon="checkmark" loading={busy === a.id + 'true'} onPress={() => decide(a, true)} />
                <Button compact variant="ghost" label="Decline" loading={busy === a.id + 'false'} onPress={() => decide(a, false)} />
              </View>
            </Card>
          ))}
        </Section>
        <Section title="Activity log">
          {activity.length === 0 && <Body muted>Everything Kairo does on your behalf is recorded here.</Body>}
          {activity.map((x) => (
            <View key={x.id} style={[styles.activity, { borderBottomColor: t.border }]}>
              <Ionicons name={KIND_ICON[x.kind] ?? 'ellipse'} size={16} color={x.kind === 'error' ? t.danger : t.primary} />
              <Text style={{ color: t.text, flex: 1, fontSize: 14 }}>{x.summary}</Text>
              <Text style={{ color: t.textSecondary, fontSize: 12 }}>{ago(x.created_at)}</Text>
            </View>
          ))}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.sm },
  summary: { fontSize: 16, fontWeight: '600', marginVertical: Space.sm },
  activity: { flexDirection: 'row', gap: Space.sm, alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
});
