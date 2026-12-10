# Architecture

Kairo has two parts: a **server** that does the thinking and runs around the clock, and a **mobile app** that is a secure remote control for it.

## Why a server?

A phone app can't run reliably in the background. iOS and Android pause apps to save battery, so an assistant that has to brief you at 8 AM, fire a reminder at 3 PM or finish research overnight needs a process that never sleeps. The server is that process. The phone only shows results and asks for your approval.

## Server (`apps/server`)

| Module | Role |
|---|---|
| `src/index.ts` | Fastify app, bearer-token auth, error handling |
| `src/routes/api.ts` | REST endpoints used by the app |
| `src/llm/` | Provider-neutral types, an OpenAI-compatible adapter, a native Anthropic adapter and presets for 11 providers |
| `src/agent/agent.ts` | The agent loop: prompt, LLM call, tool calls, repeat (max 8 steps) |
| `src/agent/prompt.ts` | System prompt with time, profile, memories, open tasks, goals and pending approvals |
| `src/agent/guardian.ts` | Decides whether a tool call runs now or waits for approval |
| `src/services/memory.ts` | Remember, recall (FTS5 + optional embeddings), forget, automatic extraction |
| `src/services/scheduler.ts` | 30-second tick: reminders, morning brief, goal check-ins, job queue with retries |
| `src/services/push.ts` | Expo push notifications |
| `src/tools/` | Tools the agent can call |
| `src/db.ts` | SQLite via Node's built-in `node:sqlite`, with migrations |

### A chat turn

1. The app posts the message to `POST /api/chat`.
2. The agent builds the system prompt and recalls relevant memories.
3. The LLM answers or asks for tools. Each tool call goes through the Guardian:
   - allowed: the tool runs and its result goes back to the LLM;
   - needs approval: an approval is stored and the LLM is told it is waiting.
4. The final reply and any approvals go back to the app.
5. In the background, new facts are extracted into memory.

### Approvals

| Risk | Examples | Ask first | Balanced | Autopilot |
|---|---|:---:|:---:|:---:|
| `read` | search, read email, list tasks | runs | runs | runs |
| `internal` | create task, set reminder, remember | asks | runs | runs |
| `external` | send email, run automation | asks | asks | runs |
| `critical` | payments, deleting outside data | asks | asks | asks |

When you tap Approve, the server runs the stored tool call and posts the result to the conversation. Every step is written to the activity log.

### Background work

The scheduler creates **jobs** (`agent_run`, `brief`, `goal_check_in`). A job runs the agent with hidden instructions, saves the reply to the conversation and sends a push notification. Failed jobs retry up to three times.

## Mobile app (`apps/mobile`)

Expo Router with five tabs: **Kairo** (chat and voice), **Plan** (tasks, reminders, goals), **Inbox** (approvals and activity), **Memory** and **Settings**. The server URL and token are kept in SecureStore (Keychain / Keystore). LLM keys are sent to the server once and never stored on the phone.

## Data

Everything lives in one SQLite file in `KAIRO_DATA_DIR`. Back up that folder to back up your assistant.
