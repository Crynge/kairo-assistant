import { all, logActivity, run } from '../db.js';

/** Sends a notification to every registered device through Expo's push service (works for iOS + Android). */
export async function notify(title: string, body: string, data: Record<string, unknown> = {}) {
  const devices = all<{ token: string }>('SELECT token FROM devices');
  if (!devices.length) return { sent: 0 };
  const messages = devices.map((d) => ({
    to: d.token,
    sound: 'default',
    title: title.slice(0, 120),
    body: body.slice(0, 900),
    data,
    channelId: 'default',
    priority: 'high',
  }));
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    // Drop tokens for uninstalled apps so we stop sending to them.
    json.data?.forEach((ticket, i) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        run('DELETE FROM devices WHERE token = ?', devices[i].token);
      }
    });
    return { sent: devices.length };
  } catch (err) {
    logActivity('error', 'Push notification failed', String(err));
    return { sent: 0 };
  }
}
