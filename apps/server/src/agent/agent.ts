import { logActivity } from '../db.js';
import { llm } from '../llm/index.js';
import type { ChatMessage, LLMProvider, ToolCall } from '../llm/types.js';
import { history, saveMessage } from '../services/conversation.js';
import { extractMemories } from '../services/memory.js';
import { getSetting } from '../settings.js';
import { TOOLS, toolByName } from '../tools/index.js';
import { getApproval, needsApproval, requestApproval, setApprovalStatus, type Approval } from './guardian.js';
import { systemPrompt } from './prompt.js';

const MAX_STEPS = 8;

export interface AgentResult {
  reply: string;
  approvals: Approval[];
  toolsUsed: string[];
}

export async function executeTool(call: ToolCall, conversationId: string, approved: boolean): Promise<{ output: unknown; approval?: Approval }> {
  const tool = toolByName(call.name);
  if (!tool) return { output: { error: `Unknown tool ${call.name}` } };
  if (!approved && needsApproval(tool.risk)) {
    const approval = requestApproval(tool, call.arguments, conversationId);
    return {
      output: { status: 'awaiting_approval', approval_id: approval.id, summary: approval.summary },
      approval,
    };
  }
  try {
    const output = await tool.run(call.arguments as never, { conversationId, approved });
    if (tool.risk !== 'read') logActivity('tool_call', tool.summarize?.(call.arguments) ?? tool.name, { tool: tool.name, args: call.arguments });
    return { output };
  } catch (err) {
    logActivity('error', `${tool.name} failed: ${(err as Error).message}`);
    return { output: { error: (err as Error).message } };
  }
}

/**
 * The agent loop: think → call tools → observe → repeat, until the model answers in plain text.
 * Every step is persisted, so a background run and the chat share one memory of what happened.
 */
export async function runAgent(opts: {
  conversationId?: string;
  userText: string;
  source?: string;
  /** Instructions for proactive/background runs, not shown as a user message. */
  hidden?: boolean;
  provider?: LLMProvider;
}): Promise<AgentResult> {
  const conversationId = opts.conversationId ?? 'main';
  const provider = opts.provider ?? llm();
  const source = opts.source ?? 'chat';
  const temperature = Number(getSetting('llm.temperature') || 0.4);

  const prior = history(conversationId, 40);
  if (!opts.hidden) saveMessage(conversationId, { role: 'user', content: opts.userText }, source);

  const messages: ChatMessage[] = [
    { role: 'system', content: await systemPrompt(opts.userText) },
    ...prior,
    { role: 'user', content: opts.hidden ? `[Internal instruction, not from the user's chat] ${opts.userText}` : opts.userText },
  ];

  const approvals: Approval[] = [];
  const toolsUsed: string[] = [];
  let reply = '';

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await provider.chat({ messages, tools: TOOLS, temperature });
    if (!res.toolCalls.length) {
      reply = res.content.trim();
      break;
    }
    const assistantTurn: ChatMessage = { role: 'assistant', content: res.content, toolCalls: res.toolCalls };
    messages.push(assistantTurn);
    saveMessage(conversationId, assistantTurn, source);

    for (const call of res.toolCalls) {
      toolsUsed.push(call.name);
      const { output, approval } = await executeTool(call, conversationId, false);
      if (approval) approvals.push(approval);
      const toolMsg: ChatMessage = { role: 'tool', content: JSON.stringify(output ?? null).slice(0, 12_000), toolCallId: call.id, name: call.name };
      messages.push(toolMsg);
      saveMessage(conversationId, toolMsg, source);
    }
    if (step === MAX_STEPS - 1) {
      const final = await provider.chat({ messages: [...messages, { role: 'user', content: 'Summarize where things stand for the user in a few lines.' }], temperature });
      reply = final.content.trim();
    }
  }

  if (!reply) reply = approvals.length ? 'I need your approval before I go ahead. Check the card in Inbox.' : 'Done.';
  saveMessage(conversationId, { role: 'assistant', content: reply }, source);

  if (!opts.hidden) {
    extractMemories(opts.userText, reply).catch((err) => logActivity('error', 'Memory extraction failed', String(err)));
  }
  return { reply, approvals, toolsUsed };
}

/** Runs an approved action, then lets the agent tell the user what happened. */
export async function resolveApproval(approvalId: string, approve: boolean): Promise<{ approval: Approval; reply: string }> {
  const approval = getApproval(approvalId);
  if (!approval) throw new Error('Approval not found');
  if (approval.status !== 'pending') throw new Error(`This action was already ${approval.status}`);

  if (!approve) {
    setApprovalStatus(approvalId, 'rejected');
    logActivity('approval', `Declined: ${approval.summary}`);
    const reply = `Okay, I won't ${approval.summary.charAt(0).toLowerCase()}${approval.summary.slice(1)}.`;
    saveMessage(approval.conversation_id, { role: 'assistant', content: reply }, 'approval');
    return { approval: getApproval(approvalId)!, reply };
  }

  setApprovalStatus(approvalId, 'approved');
  const { output } = await executeTool(
    { id: approval.id, name: approval.tool, arguments: JSON.parse(approval.args) },
    approval.conversation_id,
    true,
  );
  const failed = Boolean(output && typeof output === 'object' && 'error' in (output as object));
  setApprovalStatus(approvalId, failed ? 'failed' : 'executed', output);
  logActivity('approval', `${failed ? 'Failed' : 'Approved and done'}: ${approval.summary}`);

  const reply = failed
    ? `I tried to ${approval.summary.toLowerCase()} but it failed: ${(output as { error: string }).error}`
    : `Done: ${approval.summary}.`;
  saveMessage(approval.conversation_id, { role: 'assistant', content: reply }, 'approval');
  return { approval: getApproval(approvalId)!, reply };
}
