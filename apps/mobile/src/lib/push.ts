import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Registers this phone with your Kairo server so reminders, briefs and finished background tasks
 * reach you even when the app is closed. Needs a real device and an EAS project id (see README).
 */
export async function registerForPush(): Promise<{ ok: boolean; message: string }> {
  if (!Device.isDevice) return { ok: false, message: 'Push notifications need a real phone, not a simulator.' };
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Kairo',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: '#6D5BFF',
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  let status = existing.status;
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return { ok: false, message: 'Notifications are turned off for Kairo in your phone settings.' };

  const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  if (!projectId) return { ok: false, message: 'No EAS project id yet. Run `npx eas-cli init` once (see README).' };
  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await api.registerDevice(token, Platform.OS);
    return { ok: true, message: 'This phone will get Kairo notifications.' };
  } catch (e) {
    return { ok: false, message: `Couldn't register for notifications: ${(e as Error).message}` };
  }
}
