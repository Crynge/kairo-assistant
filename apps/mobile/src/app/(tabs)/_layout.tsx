import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { useTheme } from '@/constants/theme';
import { api } from '@/lib/api';

export default function TabLayout() {
  const t = useTheme();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const load = () => api.approvals().then((r) => setPending(r.pending.length)).catch(() => {});
    load();
    const timer = setInterval(load, 20_000);
    return () => clearInterval(timer);
  }, []);

  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: unknown; size: number }) => <Ionicons name={name} size={size} color={color as string} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.textSecondary,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Kairo', tabBarIcon: icon('sparkles') }} />
      <Tabs.Screen name="tasks" options={{ title: 'Plan', tabBarIcon: icon('checkmark-done-circle') }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', tabBarIcon: icon('shield-checkmark'), tabBarBadge: pending || undefined }} />
      <Tabs.Screen name="memory" options={{ title: 'Memory', tabBarIcon: icon('bulb') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
