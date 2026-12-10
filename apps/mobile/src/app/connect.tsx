import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Button, Card, ErrorBanner, Field } from '@/components/ui';
import { Space, useTheme } from '@/constants/theme';
import { api, normalizeUrl } from '@/lib/api';
import { useSession } from '@/lib/session';

export default function Connect() {
  const t = useTheme();
  const { connect } = useSession();
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    setBusy(true);
    try {
      const conn = { serverUrl: normalizeUrl(url), token: token.trim() };
      await api.verify(conn);
      await connect(conn);
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: Space.xl }} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Text style={[styles.logo, { color: t.primary }]}>◐ Kairo</Text>
            <Text style={[styles.tagline, { color: t.text }]}>Your always-on AI agent.</Text>
            <Body muted>Kairo runs on your own server, works while your phone sleeps, and uses whichever AI model you choose.</Body>
          </View>
          <Card>
            <ErrorBanner message={error} />
            <Field label="Server URL" placeholder="https://kairo.yourdomain.com" value={url} onChangeText={setUrl} keyboardType="url" />
            <Field label="Access token" placeholder="KAIRO_ACCESS_TOKEN from your server" value={token} onChangeText={setToken} secureTextEntry />
            <Button label="Connect" icon="link" onPress={submit} loading={busy} disabled={!url || !token} />
          </Card>
          <Body muted style={{ marginTop: Space.md }}>
            Don't have a server yet? Deploy one in a few minutes with Docker, Render or Railway. The README in the GitHub repo has one-click options.
          </Body>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  hero: { marginTop: Space.xl, marginBottom: Space.xl, gap: 8 },
  logo: { fontSize: 22, fontWeight: '800' },
  tagline: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
});
