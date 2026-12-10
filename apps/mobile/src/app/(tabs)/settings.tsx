import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Button, Card, ErrorBanner, Field, Pill, Section, Title } from '@/components/ui';
import { Radius, Space, useTheme } from '@/constants/theme';
import { api, type Preset } from '@/lib/api';
import { registerForPush } from '@/lib/push';
import { useSession } from '@/lib/session';

const AUTONOMY = [
  { id: 'ask', label: 'Ask first', body: 'Every change waits for your approval.' },
  { id: 'balanced', label: 'Balanced', body: 'Notes, tasks and reminders run. Anything outside the app asks.' },
  { id: 'auto', label: 'Autopilot', body: 'Only critical actions, like payments, ask.' },
] as const;

export default function Settings() {
  const t = useTheme();
  const { connection, disconnect } = useSession();
  const [values, setValues] = useState<Record<string, string>>({});
  const [original, setOriginal] = useState<Record<string, string>>({});
  const [providers, setProviders] = useState<Preset[]>([]);
  const [tools, setTools] = useState<{ name: string; risk: string; description: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api.settings();
      setValues(r.settings);
      setOriginal(r.settings);
      setProviders(r.providers);
      setTools(r.tools);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const set = (key: string) => (v: string) => setValues((s) => ({ ...s, [key]: v }));
  const dirty = Object.keys(values).some((k) => values[k] !== original[k]);
  const preset = providers.find((p) => p.id === values['llm.provider']);

  async function save() {
    setSaving(true);
    setNote(null);
    try {
      const changed = Object.fromEntries(Object.entries(values).filter(([k, v]) => v !== original[k]));
      if (changed.webhooks) JSON.parse(changed.webhooks);
      const r = await api.saveSettings(changed);
      setValues(r.settings);
      setOriginal(r.settings);
      setNote('Saved.');
      setError(null);
    } catch (e) {
      setError(e instanceof SyntaxError ? 'Automations must be valid JSON.' : (e as Error).message);
    }
    setSaving(false);
  }

  async function test() {
    setTesting(true);
    setNote(null);
    try {
      if (dirty) await save();
      const r = await api.testLlm();
      setNote(`${r.provider} · ${r.model} answered in ${r.ms} ms: "${r.reply.slice(0, 80)}"`);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
    setTesting(false);
  }

  const toggle = (key: string) => (
    <Switch value={values[key] === 'true'} onValueChange={(v) => set(key)(String(v))} trackColor={{ true: t.primary, false: t.border }} />
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: Space.lg, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <Title>Settings</Title>
          <ErrorBanner message={error} />
          {note && <Body muted style={{ marginBottom: Space.md }}>{note}</Body>}

          <Section title="Brain (any LLM)">
            <View style={styles.chips}>
              {providers.map((p) => {
                const active = p.id === values['llm.provider'];
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setValues((s) => ({ ...s, 'llm.provider': p.id, 'llm.model': '', 'llm.baseUrl': '' }))}
                    style={[styles.chip, { borderColor: active ? t.primary : t.border, backgroundColor: active ? t.primary : t.card }]}>
                    <Text style={{ color: active ? '#fff' : t.text, fontWeight: '600' }}>{p.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Field label="Model" value={values['llm.model'] ?? ''} onChangeText={set('llm.model')} placeholder={preset?.defaultModel || 'model id'} autoCapitalize="none" />
            {(values['llm.provider'] === 'custom' || values['llm.provider'] === 'ollama' || values['llm.baseUrl']) && (
              <Field label="Base URL" value={values['llm.baseUrl'] ?? ''} onChangeText={set('llm.baseUrl')} placeholder={preset?.baseUrl || 'https://…/v1'} autoCapitalize="none" keyboardType="url" />
            )}
            {preset?.needsKey !== false && (
              <Field
                label="API key"
                hint={values['llm.apiKey'] ? 'Stored encrypted on your server. Type a new key to replace it.' : 'Stored encrypted on your server, never on this phone.'}
                value={values['llm.apiKey'] ?? ''}
                onChangeText={set('llm.apiKey')}
                placeholder="sk-…"
                autoCapitalize="none"
                secureTextEntry
              />
            )}
            {preset?.keyUrl && (
              <Pressable onPress={() => Linking.openURL(preset.keyUrl!)}>
                <Text style={{ color: t.primary, marginBottom: Space.md }}>Get a {preset.label} key</Text>
              </Pressable>
            )}
            <Button label="Save and test" icon="flash" variant="ghost" loading={testing} onPress={test} />
          </Section>

          <Section title="About you">
            <Field label="Assistant name" value={values['assistant.name'] ?? ''} onChangeText={set('assistant.name')} />
            <Field label="Your name" value={values['profile.name'] ?? ''} onChangeText={set('profile.name')} />
            <Field label="About you" value={values['profile.about'] ?? ''} onChangeText={set('profile.about')} multiline placeholder="Work, routines, what matters to you" />
            <Field label="Time zone" value={values.timezone ?? ''} onChangeText={set('timezone')} placeholder="Asia/Kolkata" autoCapitalize="none" />
          </Section>

          <Section title="How much Kairo does on its own">
            {AUTONOMY.map((a) => {
              const active = values.autonomy === a.id;
              return (
                <Pressable key={a.id} onPress={() => set('autonomy')(a.id)} style={[styles.option, { borderColor: active ? t.primary : t.border, backgroundColor: t.card }]}>
                  <Text style={{ color: t.text, fontWeight: '700', fontSize: 15 }}>{a.label}</Text>
                  <Body muted>{a.body}</Body>
                </Pressable>
              );
            })}
          </Section>

          <Section title="Proactive">
            <Card>
              <Row label="Morning brief">{toggle('brief.enabled')}</Row>
              <Field label="Brief time (24h)" value={values['brief.time'] ?? ''} onChangeText={set('brief.time')} placeholder="08:00" />
              <Row label="Goal check-ins">{toggle('checkins.enabled')}</Row>
              <Row label="Learn memories from chats">{toggle('memory.autoExtract')}</Row>
            </Card>
            <View style={styles.row2}>
              <Button compact variant="ghost" icon="notifications" label="Enable push" onPress={async () => { const r = await registerForPush(); Alert.alert('Notifications', r.message); }} />
              <Button compact variant="ghost" label="Test push" onPress={() => api.testPush().then(() => setNote('Test notification sent.')).catch((e) => setError(e.message))} />
              <Button compact variant="ghost" label="Brief now" onPress={() => api.briefNow().then(() => setNote('Brief queued. It lands in chat shortly.')).catch((e) => setError(e.message))} />
            </View>
          </Section>

          <Section title="Email (IMAP and SMTP)">
            <Field label="Email address" value={values['email.user'] ?? ''} onChangeText={set('email.user')} autoCapitalize="none" keyboardType="email-address" />
            <Field label="App password" hint="Use an app password, not your main one." value={values['email.password'] ?? ''} onChangeText={set('email.password')} secureTextEntry autoCapitalize="none" />
            <Field label="IMAP host" value={values['email.imapHost'] ?? ''} onChangeText={set('email.imapHost')} placeholder="imap.gmail.com" autoCapitalize="none" />
            <Field label="SMTP host" value={values['email.smtpHost'] ?? ''} onChangeText={set('email.smtpHost')} placeholder="smtp.gmail.com" autoCapitalize="none" />
          </Section>

          <Section title="Web search">
            <Field label="Tavily key (optional)" value={values['search.tavilyKey'] ?? ''} onChangeText={set('search.tavilyKey')} secureTextEntry autoCapitalize="none" />
            <Field label="Brave key (optional)" value={values['search.braveKey'] ?? ''} onChangeText={set('search.braveKey')} secureTextEntry autoCapitalize="none" />
            <Body muted>Without a key, Kairo falls back to a keyless search.</Body>
          </Section>

          <Section title="Automations">
            <Field
              label="Webhooks (JSON)"
              hint='[{"name":"log_expense","url":"https://hook.example/...","description":"Add a row to my expenses sheet"}]'
              value={values.webhooks ?? '[]'}
              onChangeText={set('webhooks')}
              multiline
              autoCapitalize="none"
            />
            <Body muted>Point these at n8n, Zapier, Make or your own endpoints. Kairo asks before it runs one.</Body>
          </Section>

          <Section title={`Skills · ${tools.length}`}>
            <View style={styles.chips}>
              {tools.map((x) => <Pill key={x.name} label={x.name.replace(/_/g, ' ')} tone={x.risk === 'read' ? 'neutral' : x.risk === 'internal' ? 'good' : 'warn'} />)}
            </View>
          </Section>

          <Section title="Server">
            <Body muted>{connection?.serverUrl}</Body>
            <Button
              variant="danger"
              label="Disconnect"
              onPress={() => Alert.alert('Disconnect from this server?', 'Your data stays on the server.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Disconnect', style: 'destructive', onPress: disconnect }])}
            />
          </Section>
        </ScrollView>
        {dirty && (
          <View style={[styles.saveBar, { backgroundColor: t.card, borderTopColor: t.border }]}>
            <Button label="Save changes" icon="checkmark" loading={saving} onPress={save} />
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.rowLine}>
      <Text style={{ color: t.text, fontSize: 15 }}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, marginBottom: Space.md },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  option: { borderWidth: 1.5, borderRadius: Radius.md, padding: Space.md, marginBottom: Space.sm, gap: 2 },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, marginTop: Space.sm },
  rowLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  saveBar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
