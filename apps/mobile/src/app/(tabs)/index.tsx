import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import * as Speech from 'expo-speech';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ErrorBanner } from '@/components/ui';
import { Radius, Space, useTheme } from '@/constants/theme';
import { api, type Approval, type Message } from '@/lib/api';

const SUGGESTIONS = [
  'Plan my week around my top 3 priorities',
  'Remind me every weekday at 9am to review my inbox',
  'Research the best CRM for a 10-person agency',
  'I want to run a half marathon in 4 months',
];

type Item = Message | { id: string; role: 'approval'; approval: Approval; content: string; created_at: string; source: string };

export default function Chat() {
  const t = useTheme();
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState('');
  const [thinking, setThinking] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Item>>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const [transcribing, setTranscribing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ messages }, { pending }] = await Promise.all([api.messages(), api.approvals()]);
      const cards: Item[] = pending.map((a) => ({ id: `ap-${a.id}`, role: 'approval', approval: a, content: a.summary, created_at: a.created_at, source: 'approval' }));
      setItems([...messages, ...cards].sort((a, b) => a.created_at.localeCompare(b.created_at)));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // Refresh on focus, every 15s while open, and whenever a Kairo notification arrives.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, 15_000);
      return () => clearInterval(timer);
    }, [load]),
  );
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => load());
    const tap = Notifications.addNotificationResponseReceivedListener(() => load());
    return () => {
      sub.remove();
      tap.remove();
    };
  }, [load]);

  async function send(content = text) {
    const body = content.trim();
    if (!body || thinking) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setText('');
    setError(null);
    const optimistic: Message = { id: `local-${Date.now()}`, role: 'user', content: body, source: 'chat', created_at: new Date().toISOString() };
    setItems((prev) => [...prev, optimistic]);
    setThinking(true);
    try {
      const res = await api.chat(body);
      if (speak) Speech.speak(res.reply, { rate: 1.02 });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setThinking(false);
    }
  }

  async function decide(a: Approval, approve: boolean) {
    try {
      const res = await api.decide(a.id, approve);
      Haptics.notificationAsync(approve ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
      if (speak) Speech.speak(res.reply);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleRecording() {
    try {
      if (recState.isRecording) {
        await recorder.stop();
        if (!recorder.uri) return;
        setTranscribing(true);
        const { text: heard } = await api.transcribe(recorder.uri);
        setTranscribing(false);
        if (heard.trim()) await send(heard);
        return;
      }
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) return setError('Microphone access is off for Kairo in your phone settings.');
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (e) {
      setTranscribing(false);
      setError((e as Error).message);
    }
  }

  const renderItem = ({ item }: { item: Item }) => {
    if (item.role === 'approval') {
      const a = (item as Extract<Item, { role: 'approval' }>).approval;
      return (
        <View style={[styles.approval, { backgroundColor: t.card, borderColor: t.warning }]}>
          <View style={styles.row}>
            <Ionicons name="shield-checkmark" size={18} color={t.warning} />
            <Text style={[styles.approvalTitle, { color: t.text }]}>Needs your OK</Text>
          </View>
          <Text style={[styles.msg, { color: t.text }]}>{a.summary}</Text>
          <View style={[styles.row, { marginTop: Space.sm }]}>
            <Button compact label="Approve" icon="checkmark" onPress={() => decide(a, true)} />
            <Button compact variant="ghost" label="Decline" onPress={() => decide(a, false)} />
          </View>
        </View>
      );
    }
    const mine = item.role === 'user';
    const proactive = !mine && item.source !== 'chat' && item.source !== 'approval';
    return (
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, { backgroundColor: mine ? t.bubbleUser : t.bubbleBot, borderColor: t.border }]}>
        {proactive && <Text style={[styles.tag, { color: t.primary }]}>{item.source === 'reminder' ? 'REMINDER' : item.source === 'brief' ? 'MORNING BRIEF' : 'KAIRO, ON ITS OWN'}</Text>}
        <Text selectable style={[styles.msg, { color: mine ? t.bubbleUserText : t.text }]}>{item.content}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.background }}>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <View>
          <Text style={[styles.h1, { color: t.text }]}>Kairo</Text>
          <Text style={{ color: t.success, fontSize: 12, fontWeight: '600' }}>● always on</Text>
        </View>
        <Pressable accessibilityLabel="Read replies aloud" onPress={() => { setSpeak((s) => !s); Speech.stop(); }} hitSlop={12}>
          <Ionicons name={speak ? 'volume-high' : 'volume-mute'} size={22} color={speak ? t.primary : t.textSecondary} />
        </Pressable>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 50 : 0}>
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: Space.lg, flexGrow: 1 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={{ gap: Space.sm, marginTop: Space.xl }}>
              <Text style={[styles.h2, { color: t.text }]}>What can I take off your plate?</Text>
              {SUGGESTIONS.map((s) => (
                <Pressable key={s} onPress={() => send(s)} style={[styles.suggestion, { borderColor: t.border, backgroundColor: t.card }]}>
                  <Text style={{ color: t.text, fontSize: 15 }}>{s}</Text>
                </Pressable>
              ))}
            </View>
          }
          ListFooterComponent={
            <>
              {thinking && (
                <View style={[styles.bubble, styles.theirs, styles.row, { backgroundColor: t.bubbleBot, borderColor: t.border }]}>
                  <ActivityIndicator color={t.primary} />
                  <Text style={{ color: t.textSecondary }}>Working on it…</Text>
                </View>
              )}
              <ErrorBanner message={error} />
            </>
          }
        />
        <View style={[styles.composer, { borderTopColor: t.border, backgroundColor: t.card }]}>
          <Pressable
            accessibilityLabel={recState.isRecording ? 'Stop and send voice message' : 'Record a voice message'}
            onPress={toggleRecording}
            style={[styles.iconBtn, { backgroundColor: recState.isRecording ? t.danger : t.background }]}>
            {transcribing ? <ActivityIndicator color={t.primary} /> : <Ionicons name={recState.isRecording ? 'stop' : 'mic'} size={20} color={recState.isRecording ? '#fff' : t.primary} />}
          </Pressable>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={recState.isRecording ? 'Listening…' : 'Ask Kairo to do something'}
            placeholderTextColor={t.textSecondary}
            multiline
            style={[styles.input, { color: t.text, backgroundColor: t.background }]}
          />
          <Pressable accessibilityLabel="Send" onPress={() => send()} disabled={!text.trim() || thinking} style={[styles.iconBtn, { backgroundColor: text.trim() ? t.primary : t.background }]}>
            <Ionicons name="arrow-up" size={20} color={text.trim() ? '#fff' : t.textSecondary} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Space.lg, paddingVertical: Space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  h1: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  h2: { fontSize: 20, fontWeight: '700', marginBottom: Space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  bubble: { maxWidth: '86%', borderRadius: Radius.lg, paddingHorizontal: 14, paddingVertical: 10, marginBottom: Space.sm, borderWidth: StyleSheet.hairlineWidth },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 6, borderWidth: 0 },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  msg: { fontSize: 16, lineHeight: 22 },
  tag: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 },
  approval: { borderWidth: 1.5, borderRadius: Radius.md, padding: Space.md, marginBottom: Space.sm, gap: 6 },
  approvalTitle: { fontWeight: '700', fontSize: 14 },
  suggestion: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.sm, padding: Space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, borderRadius: Radius.lg, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 16, maxHeight: 140 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
