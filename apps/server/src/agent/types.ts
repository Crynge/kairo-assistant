import type { ToolSpec } from '../llm/types.js';

/**
 * read      - looks things up, changes nothing (always runs)
 * internal  - changes Kairo's own data: tasks, memory, reminders (runs unless autonomy = ask)
 * external  - reaches the outside world: email, webhooks (asks unless autonomy = auto)
 * critical  - money, deletion of outside data, anything irreversible (always asks)
 */
export type Risk = 'read' | 'internal' | 'external' | 'critical';

export interface ToolContext {
  conversationId: string;
  /** True when the call runs after the user approved it. */
  approved: boolean;
}

export interface Tool<A = any> extends ToolSpec {
  risk: Risk;
  /** One line shown on the approval card. */
  summarize?: (args: A) => string;
  run: (args: A, ctx: ToolContext) => Promise<unknown> | unknown;
}

export const defineTool = <A>(t: Tool<A>) => t;
