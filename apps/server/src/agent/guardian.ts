import { get, id, logActivity, now, run, all } from '../db.js';
import { getSetting } from '../settings.js';
import type { Risk, Tool } from './types.js';

/**
 * Guardian decides which tool calls run on their own and which wait for the user.
 * It sits between the model and the outside world, so a prompt injection in an email or web page
 * can never send, post or spend without a tap from the user.
 */
export function needsApproval(risk: Risk, autonomy = getSetting('autonomy')): boolean {
  if (risk === 'read') return false;
  if (risk === 'critical') return true;
  if (autonomy === 'ask') return true;
  if (autonomy === 'auto') return false;
  return risk === 'external'; // balanced
}

export interface Approval {
  id: string;
  tool: string;
  args: string;
  summary: string;
  risk: Risk;
  status: string;
  result: string | null;
  conversation_id: string;
  created_at: string;
  decided_at: string | null;
}

export function requestApproval(tool: Tool, args: Record<string, unknown>, conversationId: string): Approval {
  const a: Approval = {
    id: id(),
    tool: tool.name,
    args: JSON.stringify(args),
    summary: tool.summarize?.(args) ?? `${tool.name}(${JSON.stringify(args).slice(0, 200)})`,
    risk: tool.risk,
    status: 'pending',
    result: null,
    conversation_id: conversationId,
    created_at: now(),
    decided_at: null,
  };
  run(
    'INSERT INTO approvals (id, tool, args, summary, risk, status, conversation_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    a.id, a.tool, a.args, a.summary, a.risk, a.status, a.conversation_id, a.created_at,
  );
  logActivity('approval', `Waiting for approval: ${a.summary}`, { approvalId: a.id });
  return a;
}

export const getApproval = (approvalId: string) => get<Approval>('SELECT * FROM approvals WHERE id = ?', approvalId);
export const pendingApprovals = () => all<Approval>("SELECT * FROM approvals WHERE status = 'pending' ORDER BY created_at DESC");
export const recentApprovals = (limit = 50) => all<Approval>('SELECT * FROM approvals ORDER BY created_at DESC LIMIT ?', limit);

export function setApprovalStatus(approvalId: string, status: string, result?: unknown) {
  run(
    'UPDATE approvals SET status = ?, result = COALESCE(?, result), decided_at = COALESCE(decided_at, ?) WHERE id = ?',
    status, result === undefined ? null : JSON.stringify(result).slice(0, 8000), now(), approvalId,
  );
}

/** Pending approvals older than 7 days expire so stale actions never fire. */
export function expireOldApprovals() {
  const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
  run("UPDATE approvals SET status = 'expired' WHERE status = 'pending' AND created_at < ?", cutoff);
}
