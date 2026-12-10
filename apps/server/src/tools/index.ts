import type { Tool } from '../agent/types.js';
import { coreTools } from './core.js';
import { emailTools } from './email.js';
import { webTools } from './web.js';
import { webhookTools } from './webhooks.js';

export const TOOLS: Tool[] = [...coreTools, ...webTools, ...emailTools, ...webhookTools];
export const toolByName = (name: string) => TOOLS.find((t) => t.name === name);
