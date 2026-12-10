import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Card, Empty, ErrorBanner, Pill, Section, Title } from '@/components/ui';
import { Radius, Space, useTheme } from '@/constants/theme';
import { api, type Goal, type Reminder, type Task } from '@/lib/api';
import { when } from '@/lib/format';

export default function Plan() {
  const t = useTheme();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [draft, setDraft] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b, c] = await Promise.all([api.tasks(), api.reminders(), api.goals()]);
      setTasks(a.tasks);
      setReminders(b.reminders);
      setGoals(c.goals.filter((g) => g.status === 'active'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  async function add() {
    if (!draft.trim()) return;
    await api.addTask(draft.trim()).catch((e) => setError(e.message));
    setDraft('');
    load();
  }
  async function toggle(task: Task) {
    await api.updateTask(task.id, { status: task.status === 'done' ? 'open' : 'done' }).catch((e) => setError(e.message));
    load();
  }

  const open = tasks.filter((x) => !['done', 'cancelled'].includes(x.status));
  const done = tasks.filter((x) => x.status === 'done').slice(0, 10);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        contentContainerStyle={{ padding: Space.lg }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <Title>Plan</Title>
        <ErrorBanner message={error} />
        <View style={[styles.add, { backgroundColor: t.card, borderColor: t.border }]}>
          <Ionicons name="add-circle" size={22} color={t.primary} />
          <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder="Add a task" placeholderTextColor={t.textSecondary} style={{ flex: 1, color: t.text, fontSize: 16 }} returnKeyType="done" />
        </View>

        {goals.length > 0 && (
          <Section title="Goals">
            {goals.map((g) => {
              const doneCount = g.plan.filter((s) => s.done).length;
              const next = g.plan.find((s) => !s.done);
              return (
                <Card key={g.id}>
                  <Text style={[styles.taskTitle, { color: t.text }]}>{g.title}</Text>
                  <View style={[styles.bar, { backgroundColor: t.border }]}>
                    <View style={{ width: `${g.plan.length ? (doneCount / g.plan.length) * 100 : 0}%`, backgroundColor: t.primary, height: '100%', borderRadius: 4 }} />
                  </View>
                  <Body muted>{next ? `Next: ${next.step}` : 'All steps done'}</Body>
                </Card>
              );
            })}
          </Section>
        )}

        <Section title={`To do · ${open.length}`}>
          {open.length === 0 && <Empty icon="sunny" title="Nothing open" body="Ask Kairo to plan something, or add a task above." />}
          {open.map((task) => (
            <Pressable key={task.id} onPress={() => toggle(task)} style={[styles.task, { borderColor: t.border, backgroundColor: t.card }]}>
              <Ionicons name="ellipse-outline" size={22} color={t.primary} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.taskTitle, { color: t.text }]}>{task.title}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {task.due_at && <Pill label={when(task.due_at)} tone="brand" />}
                  {task.priority === 'high' && <Pill label="high" tone="bad" />}
                  {task.status !== 'open' && <Pill label={task.status.replace('_', ' ')} tone="warn" />}
                </View>
              </View>
            </Pressable>
          ))}
        </Section>

        <Section title="Reminders">
          {reminders.length === 0 && <Body muted>No reminders scheduled.</Body>}
          {reminders.map((r) => (
            <Card key={r.id} style={styles.reminder}>
              <Ionicons name={r.cron ? 'repeat' : 'alarm'} size={20} color={t.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 15 }}>{r.text}</Text>
                <Body muted>{r.cron ? `Repeats · next ${when(r.fire_at)}` : when(r.fire_at)}</Body>
              </View>
              <Pressable accessibilityLabel="Cancel reminder" hitSlop={10} onPress={async () => { await api.cancelReminder(r.id); load(); }}>
                <Ionicons name="close" size={20} color={t.textSecondary} />
              </Pressable>
            </Card>
          ))}
        </Section>

        {done.length > 0 && (
          <Section title="Recently done">
            {done.map((task) => (
              <Pressable key={task.id} onPress={() => toggle(task)} style={[styles.task, { borderColor: t.border, opacity: 0.6 }]}>
                <Ionicons name="checkmark-circle" size={22} color={t.success} />
                <Text style={[styles.taskTitle, { color: t.text, textDecorationLine: 'line-through' }]}>{task.title}</Text>
              </Pressable>
            ))}
          </Section>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Space.md, paddingVertical: 12, marginBottom: Space.xl },
  task: { flexDirection: 'row', alignItems: 'center', gap: Space.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Space.md, marginBottom: Space.sm },
  taskTitle: { fontSize: 16, fontWeight: '600' },
  bar: { height: 6, borderRadius: 4, marginVertical: 8, overflow: 'hidden' },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
});
