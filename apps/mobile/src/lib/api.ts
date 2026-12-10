import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const URL_KEY = 'kairo.serverUrl';
const TOKEN_KEY = 'kairo.token';

export interface Connection {
  serverUrl: string;
  token: string;
}

let current: Connection | null = null;

// SecureStore (Keychain / Keystore) on phones; localStorage when running the web build.
const store = Platform.OS === 'web'
  ? {
      getItemAsync: async (k: string) => globalThis.localStorage?.getItem(k) ?? null,
      setItemAsync: async (k: string, v: string) => globalThis.localStorage?.setItem(k, v),
      deleteItemAsync: async (k: string) => globalThis.localStorage?.removeItem(k),
    }
  : SecureStore;

export async function loadConnection(): Promise<Connection | null> {
  const [serverUrl, token] = await Promise.all([store.getItemAsync(URL_KEY), store.getItemAsync(TOKEN_KEY)]);
  current = serverUrl && token ? { serverUrl, token } : null;
  return current;
}

export async function saveConnection(c: Connection | null) {
  if (!c) {
    await Promise.all([store.deleteItemAsync(URL_KEY), store.deleteItemAsync(TOKEN_KEY)]);
  } else {
    await store.setItemAsync(URL_KEY, c.serverUrl);
    await store.setItemAsync(TOKEN_KEY, c.token);
  }
  current = c;
}

export const normalizeUrl = (u: string) => u.trim().replace(/\/+$/, '').replace(/^(?!https?:\/\/)/, 'https://');

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function request<T = any>(path: string, init: RequestInit & { json?: unknown } = {}, conn = current): Promise<T> {
  if (!conn) throw new ApiError('Not connected to a Kairo server', 0);
  const headers: Record<string, string> = { Authorization: `Bearer ${conn.token}`, ...(init.headers as Record<string, string>) };
  let body = init.body;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }
  let res: Response;
  try {
    res = await fetch(`${conn.serverUrl}${path}`, { ...init, headers, body });
  } catch {
    throw new ApiError("Can't reach your Kairo server. Check the URL and that it's running.", 0);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data as T;
}

// ---- Types shared with the server ----
export interface Message { id: string; role: 'user' | 'assistant'; content: string; source: string; created_at: string }
export interface Approval { id: string; tool: string; summary: string; risk: string; status: string; result: string | null; created_at: string }
export interface Task { id: string; title: string; notes: string; status: string; priority: string; due_at: string | null; created_at: string }
export interface Reminder { id: string; text: string; fire_at: string; cron: string | null }
export interface Memory { id: string; content: string; category: string; importance: number; created_at: string }
export interface Activity { id: string; kind: string; summary: string; created_at: string }
export interface Goal { id: string; title: string; why: string; status: string; plan: { step: string; done: boolean }[] }
export interface Preset { id: string; label: string; defaultModel: string; baseUrl: string; keyUrl?: string; needsKey: boolean }

export const api = {
  health: (conn: Connection) => fetch(`${conn.serverUrl}/api/health`).then((r) => r.ok),
  verify: (conn: Connection) => request<{ settings: Record<string, string> }>('/api/settings', {}, conn),
  messages: () => request<{ messages: Message[] }>('/api/messages?limit=100'),
  chat: (text: string) => request<{ reply: string; approvals: Approval[]; toolsUsed: string[] }>('/api/chat', { method: 'POST', json: { text } }),
  transcribe: async (uri: string) => {
    const form = new FormData();
    form.append('file', { uri, name: 'voice.m4a', type: 'audio/m4a' } as unknown as Blob);
    return request<{ text: string }>('/api/transcribe', { method: 'POST', body: form });
  },
  approvals: () => request<{ pending: Approval[]; recent: Approval[] }>('/api/approvals'),
  decide: (id: string, approve: boolean) =>
    request<{ approval: Approval; reply: string }>(`/api/approvals/${id}/${approve ? 'approve' : 'reject'}`, { method: 'POST' }),
  activity: () => request<{ activity: Activity[] }>('/api/activity?limit=100'),
  tasks: () => request<{ tasks: Task[] }>('/api/tasks'),
  addTask: (title: string) => request<Task>('/api/tasks', { method: 'POST', json: { title } }),
  updateTask: (id: string, patch: Partial<Task>) => request<Task>(`/api/tasks/${id}`, { method: 'PATCH', json: patch }),
  deleteTask: (id: string) => request(`/api/tasks/${id}`, { method: 'DELETE' }),
  reminders: () => request<{ reminders: Reminder[] }>('/api/reminders'),
  cancelReminder: (id: string) => request(`/api/reminders/${id}`, { method: 'DELETE' }),
  goals: () => request<{ goals: Goal[] }>('/api/goals'),
  memories: (q?: string) => request<{ memories: Memory[] }>(`/api/memories${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  addMemory: (content: string) => request<Memory>('/api/memories', { method: 'POST', json: { content, importance: 4 } }),
  forget: (id: string) => request(`/api/memories/${id}`, { method: 'DELETE' }),
  settings: () => request<{ settings: Record<string, string>; providers: Preset[]; tools: { name: string; risk: string; description: string }[] }>('/api/settings'),
  saveSettings: (values: Record<string, string>) => request<{ settings: Record<string, string> }>('/api/settings', { method: 'PUT', json: values }),
  testLlm: () => request<{ ok: boolean; provider: string; model: string; reply: string; ms: number }>('/api/settings/test-llm', { method: 'POST' }),
  registerDevice: (token: string, platform: string) => request('/api/devices', { method: 'POST', json: { token, platform } }),
  testPush: () => request('/api/notify/test', { method: 'POST' }),
  briefNow: () => request('/api/brief/now', { method: 'POST' }),
};
