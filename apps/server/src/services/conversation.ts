import { all, id, now, run } from '../db.js';
import type { ChatMessage, ToolCall } from '../llm/types.js';

export interface StoredMessage {
  id: string;
  conversation_id: string;
  role: ChatMessage['role'];
  content: string;
  tool_calls: string | null;
  tool_call_id: string | null;
  name: string | null;
  source: string;
  created_at: string;
}

export function saveMessage(
  conversationId: string,
  msg: ChatMessage,
  source = 'chat',
): StoredMessage {
  const row: StoredMessage = {
    id: id(),
    conversation_id: conversationId,
    role: msg.role,
    content: msg.content ?? '',
    tool_calls: msg.toolCalls?.length ? JSON.stringify(msg.toolCalls) : null,
    tool_call_id: msg.toolCallId ?? null,
    name: msg.name ?? null,
    source,
    created_at: now(),
  };
  run(
    `INSERT INTO messages (id, conversation_id, role, content, tool_calls, tool_call_id, name, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id, row.conversation_id, row.role, row.content, row.tool_calls, row.tool_call_id, row.name, row.source, row.created_at,
  );
  return row;
}

export const toChat = (m: StoredMessage): ChatMessage => ({
  role: m.role,
  content: m.content,
  toolCalls: m.tool_calls ? (JSON.parse(m.tool_calls) as ToolCall[]) : undefined,
  toolCallId: m.tool_call_id ?? undefined,
  name: m.name ?? undefined,
});

/**
 * Recent history for the model. Starts on a user turn so a tool result is never orphaned from its call.
 */
export function history(conversationId: string, limit = 40): ChatMessage[] {
  const rows = all<StoredMessage>(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?',
    conversationId,
    limit,
  ).reverse();
  const firstUser = rows.findIndex((r) => r.role === 'user');
  return (firstUser === -1 ? [] : rows.slice(firstUser)).map(toChat);
}

/** Messages the app shows: user + assistant text only. */
export function visibleMessages(conversationId: string, before?: string, limit = 50) {
  return all<StoredMessage>(
    `SELECT * FROM messages WHERE conversation_id = ? AND role IN ('user','assistant') AND content != ''
     ${before ? 'AND created_at < ?' : ''} ORDER BY created_at DESC LIMIT ?`,
    ...(before ? [conversationId, before, limit] : [conversationId, limit]),
  ).reverse();
}
