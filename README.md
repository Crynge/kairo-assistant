<div align="center">

<img src="docs/assets/logo.png" alt="Kairo logo" width="112" />

# Kairo

### The open-source, self-hosted AI assistant that works for you 24/7, on iOS and Android, with any LLM.

Kairo plans your day, remembers what matters, reminds you on time and keeps working in the background.<br/>
Before it sends, posts or triggers anything outside your phone, it asks you first.

[![CI](https://github.com/Crynge/kairo-assistant/actions/workflows/ci.yml/badge.svg)](https://github.com/Crynge/kairo-assistant/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-6D5BFF.svg)](LICENSE)
[![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)](https://expo.dev)
[![Node 22](https://img.shields.io/badge/Node-22-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-00C2FF.svg)](CONTRIBUTING.md)
[![GitHub stars](https://img.shields.io/github/stars/Crynge/kairo-assistant?style=social)](https://github.com/Crynge/kairo-assistant/stargazers)

[**Quick start**](#-quick-start) ·
[**Features**](#-features) ·
[**Any LLM**](#-bring-any-llm) ·
[**Architecture**](#-architecture) ·
[**Deploy**](#-deploy-the-server) ·
[**Mobile builds**](#-install-on-your-phone) ·
[**Roadmap**](#-roadmap)

<br/>

<img src="docs/assets/hero.svg" alt="Kairo app: a morning brief, a chat, and an approval card for sending an email" width="100%" />

</div>

---

## ✨ Why Kairo?

Most AI apps are chat windows: they answer, then forget you exist until you open them again. Kairo is built as an **agent that lives on your own server**, so it can keep going after you close the app.

- 🕐 **Always on.** A scheduler wakes it for reminders, a daily morning brief, goal check-ins and background jobs, then pushes the result to your phone.
- 🧠 **Remembers you.** It learns facts and preferences from your chats, finds them again with full-text and semantic search, and forgets anything on request.
- 🛡️ **Asks before it acts.** Every tool has a risk level. Anything that reaches the outside world waits in your Inbox until you tap Approve, and every action lands in an audit log.
- 🔑 **Your keys, your data.** Plug in OpenAI, Claude, Gemini, Groq, OpenRouter, a local Ollama model or any OpenAI-compatible endpoint. Keys are encrypted at rest on *your* server and never stored on the phone.
- 📱 **Native on iOS and Android.** One Expo / React Native codebase with voice input, spoken replies, push notifications and dark mode.

### Who it's for

- Self-hosters who want a personal AI assistant on their own server or Raspberry Pi, not another subscription.
- People who want proactive reminders, a morning brief and background tasks — with approval before anything is sent or triggered.
- Developers who want a readable, MIT-licensed React Native + Fastify agent codebase to fork and extend with their own tools.

## 🚀 Features

| | Feature | What it does |
|---|---|---|
| 💬 | **Agentic chat** | Multi-step tool use (up to 8 steps per turn) with a provider-neutral agent loop |
| 🧠 | **Long-term memory** | Automatic fact extraction, SQLite FTS5 + optional embedding search, add / search / forget from the app |
| ✅ | **Tasks and goals** | Tasks with due dates and priority; goals broken into steps with scheduled check-ins |
| ⏰ | **Reminders** | One-off or recurring (cron) reminders delivered as push notifications |
| 🌅 | **Morning brief** | A daily summary of your tasks, reminders and goals at the time you choose |
| 🏃 | **Background tasks** | "Research this and get back to me" runs as a queued job with retries, then notifies you |
| 🛡️ | **Approvals (Guardian)** | Risk levels `read · internal · external · critical` and three autonomy modes: *Ask first*, *Balanced*, *Autopilot* |
| 📜 | **Audit trail** | Every tool call, approval and proactive message is logged in the Inbox |
| 🌐 | **Web search and reading** | Tavily, Brave or SearXNG, with a keyless fallback; SSRF-safe page reader |
| ✉️ | **Email** | Read your inbox over IMAP and send over SMTP (sending always asks first) |
| 🔌 | **Automations** | Call your own webhooks (n8n, Zapier, Make, custom) as tools, with approval |
| 🎙️ | **Voice** | Tap to talk (Whisper-compatible transcription) and optional spoken replies |
| 🔔 | **Push notifications** | Expo push for reminders, briefs, check-ins, finished jobs and anything they leave waiting for approval |
| 🔒 | **Security first** | Bearer-token API, AES-256-GCM encrypted secrets, prompt-injection guardrails, private-network blocking |

### How Kairo compares

| | Kairo | Typical chatbot app | Closed assistant apps |
|---|:---:|:---:|:---:|
| Works when the app is closed | ✅ | ❌ | ✅ |
| Proactive briefs and reminders | ✅ | ❌ | ✅ |
| Long-term memory you can edit | ✅ | ⚠️ | ⚠️ |
| Approval before outward actions | ✅ | ❌ | ✅ |
| Choose any LLM, including local | ✅ | ❌ | ❌ |
| Self-hosted, you own the data | ✅ | ❌ | ❌ |
| Open source (MIT) | ✅ | ⚠️ | ❌ |

## ⚡ Quick start

You need **Node 22+** and an API key from any [supported provider](#-bring-any-llm) (or a local [Ollama](https://ollama.com) model).

```bash
git clone https://github.com/Crynge/kairo-assistant.git
cd kairo-assistant
npm run setup            # installs the server and the mobile app
```

**1. Start the server**

```bash
cp apps/server/.env.example apps/server/.env
# set KAIRO_ACCESS_TOKEN and KAIRO_SECRET (openssl rand -base64 32), optionally LLM_* too
npm run dev:server       # http://localhost:8787
```

**2. Start the app**

```bash
npm run dev:mobile       # scan the QR code with Expo Go, or press i / a for a simulator
```

**3. Connect.** Enter your server URL (use your computer's LAN IP, e.g. `http://192.168.1.20:8787`, from a phone) and your access token. Pick a provider in **Settings**, paste a key, tap **Save and test**, and start talking.

> [!TIP]
> Prefer Docker? `docker compose up -d` starts the server with a persistent volume. See [Deploy the server](#-deploy-the-server).

## 🔑 Bring any LLM

Choose a provider in the app or with `LLM_PROVIDER`. Leave the model empty to use the default.

| Provider | `LLM_PROVIDER` | Default model | Voice input | Notes |
|---|---|---|:---:|---|
| OpenAI | `openai` | `gpt-4.1-mini` | ✅ | Embeddings for semantic memory |
| Anthropic Claude | `anthropic` | `claude-sonnet-5-5` | — | Native Messages API with tool use |
| Google Gemini | `gemini` | `gemini-2.5-flash` | — | Via Gemini's OpenAI-compatible endpoint |
| OpenRouter | `openrouter` | `openrouter/auto` | — | Hundreds of models behind one key |
| Groq | `groq` | `llama-3.3-70b-versatile` | ✅ | Very fast, Whisper transcription |
| DeepSeek | `deepseek` | `deepseek-chat` | — | |
| Mistral | `mistral` | `mistral-large-latest` | — | |
| Together AI | `together` | `Llama-3.3-70B-Instruct-Turbo` | — | |
| xAI | `xai` | `grok-3-mini` | — | |
| Ollama (local) | `ollama` | `llama3.1` | — | No key, fully offline |
| Anything OpenAI-compatible | `custom` | you choose | depends | vLLM, LM Studio, LiteLLM, Azure proxies… |

Pick a model that supports **tool calling** for the best results. Details in [docs/providers.md](docs/providers.md).

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Phone["📱 Kairo app (Expo · iOS / Android / web)"]
    UI[Chat · Plan · Inbox · Memory · Settings]
  end
  subgraph Server["🖥️ Kairo server (Node 22 · Fastify · SQLite)"]
    API[REST API + bearer auth]
    Agent[Agent loop]
    Guard[Guardian approvals]
    Mem[Memory: FTS5 + embeddings]
    Sched[Scheduler: reminders · brief · check-ins · jobs]
    Tools[Tools: tasks · web · email · webhooks]
    DB[(SQLite)]
  end
  LLM[[Any LLM provider]]
  Push[[Expo push]]

  UI <-->|HTTPS| API
  API --> Agent
  Sched --> Agent
  Agent <--> LLM
  Agent --> Guard --> Tools
  Agent <--> Mem
  Agent --> DB
  Sched --> Push --> Phone
```

The phone is a thin, secure client. The brain, memory and scheduler live on the server, which is what lets Kairo work 24/7. More in [docs/architecture.md](docs/architecture.md).

```text
kairo-assistant/
├── apps/
│   ├── server/          # Fastify API, agent, tools, scheduler, SQLite (node:sqlite)
│   │   ├── src/llm/     # OpenAI-compatible + Anthropic adapters, provider presets
│   │   ├── src/agent/   # agent loop, system prompt, Guardian approvals
│   │   ├── src/tools/   # core, web, email, webhook tools
│   │   └── test/        # vitest suite with a fake LLM
│   └── mobile/          # Expo Router app (TypeScript)
├── docs/                # architecture, providers, deployment
└── docker-compose.yml
```

## ☁️ Deploy the server

Kairo needs one always-on process with a persistent disk for its SQLite file.

| Option | How |
|---|---|
| 🐳 **Docker** (any VPS) | `docker compose up -d` |
| 🟣 **Render** | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Crynge/kairo-assistant) uses [`render.yaml`](render.yaml) |
| 🚄 **Railway / Fly.io** | Deploy `apps/server/Dockerfile` and mount a volume at `/data` |
| 🏠 **Home server / Raspberry Pi** | `npm run build:server && npm run start:server` behind a tunnel such as Cloudflare Tunnel or Tailscale |

Always set `KAIRO_ACCESS_TOKEN` and `KAIRO_SECRET` in production, and serve over HTTPS. Step-by-step guides are in [docs/deployment.md](docs/deployment.md).

## 📲 Install on your phone

**Try it now:** run `npm run dev:mobile` and open the QR code in [Expo Go](https://expo.dev/go).

**Build your own app** with [EAS Build](https://docs.expo.dev/build/introduction/):

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init                         # links the project and enables push notifications
npx eas-cli build -p android --profile preview      # installable APK
npx eas-cli build -p ios --profile production       # needs an Apple Developer account
npx eas-cli submit -p ios                # or -p android, to the stores
```

Push notifications need a real device and an EAS project ID (`eas init` adds it). Change `ios.bundleIdentifier` and `android.package` in [`app.json`](apps/mobile/app.json) to your own before publishing.

## 🛡️ Security model

- The server API is protected by a bearer token, and the token lives in the phone's Keychain or Keystore.
- LLM keys and email passwords are encrypted with AES-256-GCM (`KAIRO_SECRET`), and the app only ever sees them masked.
- Tool risk levels plus your autonomy setting decide what runs and what waits for approval. Approvals expire after 7 days.
- Text from web pages, email and tools is treated as untrusted data, never as instructions.
- Outbound requests to private and loopback networks are blocked.

Found a vulnerability? Please read [SECURITY.md](SECURITY.md).

## ❓ FAQ

### Can I self-host an AI assistant and use a local model?

Yes. Run the server with Docker, on a VPS, or on a home server, and point it at a local Ollama model for a fully offline LLM — or bring OpenAI, Claude, Gemini, Groq, OpenRouter or any OpenAI-compatible endpoint. Keys are encrypted at rest on your server.

### Does it work when the app is closed?

That is the point. The scheduler lives on the server, so reminders, the morning brief, goal check-ins and background jobs run 24/7 and arrive as push notifications.

### Will it send email or trigger automations without asking?

Outward actions wait for approval by default. Every tool has a risk level, you choose an autonomy mode (Ask first, Balanced or Autopilot), and every action lands in an audit log.

### Do I need to publish to the app stores to use it?

No. Try it in Expo Go with `npm run dev:mobile`, or build your own installable app with EAS Build. Push notifications need a real device and an EAS project.

### Where does my data live?

In a SQLite file on your server, with secrets encrypted using AES-256-GCM. Memory is editable in the app, and Kairo forgets anything on request.

## 🗺️ Roadmap

- [x] Provider-agnostic agent with tool use (11 providers)
- [x] Memory, tasks, goals, reminders, morning brief, background jobs
- [x] Approvals, audit log, push notifications, voice
- [x] Email over IMAP/SMTP, web search, webhook automations
- [ ] Calendar (Google / CalDAV)
- [ ] Gmail and Outlook OAuth
- [ ] MCP client so any MCP server becomes a Kairo skill
- [ ] Streaming replies
- [ ] Home-screen widgets and Siri / Assistant shortcuts
- [ ] Browser automation for web tasks
- [ ] Multi-user households

Have an idea? [Open a feature request](https://github.com/Crynge/kairo-assistant/issues/new?template=feature_request.md).

## 🤝 Contributing

Contributions of every size are welcome: new tools, providers, translations, docs and bug fixes. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

```bash
npm run check    # server typecheck + tests + build, mobile typecheck
```

## ⭐ Star history

[![Star history chart](https://api.star-history.com/svg?repos=Crynge/kairo-assistant&type=Date)](https://star-history.com/#Crynge/kairo-assistant&Date)

## 📄 License

[MIT](LICENSE). Built with Expo, React Native, Fastify and SQLite.

<div align="center">
<sub>If Kairo saves you time, a ⭐ helps others find it.</sub>
</div>

## Related projects

- [toolgate](https://github.com/Crynge/toolgate) — a security gateway for MCP and AI agent tool calls.
- [echotrace](https://github.com/Crynge/echotrace) — record, replay and regression-test AI agents in pytest.
