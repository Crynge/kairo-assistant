import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Empty, ErrorBanner, Pill, Title } from '@/components/ui';
import { Radius, Space, useTheme } from '@/constants/theme';
import { api, type Memory } from '@/lib/api';

export default function MemoryScreen() {
  const t = useTheme();
  const [items, setItems] = useState<Memory[]>([]);
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (query = '') => {
    try {
      setItems((await api.memories(query || undefined)).memories);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(q), [load, q]));

  function confirmForget(m: Memory) {
    Alert.alert('Forget this?', m.content, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Forget', style: 'destructive', onPress: async () => { await api.forget(m.id); load(q); } },
    ]);
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        contentContainerStyle={{ padding: Space.lg }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(q); setRefreshing(false); }} />}>
        <Title>Memory</Title>
        <Body muted style={{ marginBottom: Space.lg }}>What Kairo knows about you. It learns from your chats, and you can add or forget anything.</Body>
        <ErrorBanner message={error} />
        <View style={[styles.input, { backgroundColor: t.card, borderColor: t.border }]}>
          <Ionicons name="search" size={18} color={t.textSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search memories" placeholderTextColor={t.textSecondary} style={{ flex: 1, color: t.text, fontSize: 15 }} />
        </View>
        <View style={[styles.input, { backgroundColor: t.card, borderColor: t.border, marginBottom: Space.xl }]}>
          <Ionicons name="add" size={18} color={t.primary} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Teach Kairo something about you"
            placeholderTextColor={t.textSecondary}
            style={{ flex: 1, color: t.text, fontSize: 15 }}
            onSubmitEditing={async () => {
              if (!draft.trim()) return;
              await api.addMemory(draft.trim()).catch((e) => setError(e.message));
              setDraft('');
              load(q);
            }}
            returnKeyType="done"
          />
        </View>
        {items.length === 0 && <Empty icon="bulb" title="No memories yet" body="Tell Kairo about your work, people and preferences, and it'll remember." />}
        {items.map((m) => (
          <Pressable key={m.id} onLongPress={() => confirmForget(m)} style={[styles.memory, { backgroundColor: t.card, borderColor: t.border }]}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={{ color: t.text, fontSize: 15, lineHeight: 21 }}>{m.content}</Text>
              <Pill label={m.category} tone={m.category === 'rule' ? 'brand' : 'neutral'} />
            </View>
            <Pressable accessibilityLabel="Forget" hitSlop={10} onPress={() => confirmForget(m)}>
              <Ionicons name="trash-outline" size={18} color={t.textSecondary} />
            </Pressable>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  input: { flexDirection: 'row', gap: Space.sm, alignItems: 'center', borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Space.md, paddingVertical: 11, marginBottom: Space.sm },
  memory: { flexDirection: 'row', gap: Space.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Space.md, marginBottom: Space.sm },
});
