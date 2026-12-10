# Contributing to Kairo

Thanks for helping! Kairo is a small, readable TypeScript codebase, and most features are a single file.

## Set up

```bash
git clone https://github.com/Crynge/kairo-assistant.git
cd kairo-assistant
npm run setup
cp apps/server/.env.example apps/server/.env
npm run dev:server     # terminal 1
npm run dev:mobile     # terminal 2
```

Run every check before you open a pull request:

```bash
npm run check
```

The server tests use a fake LLM, so they need no API key.

## Add a tool (a new "skill")

1. Create a file in `apps/server/src/tools/` and export a tool made with `defineTool`:

   ```ts
   import { defineTool } from '../agent/types.js';

   export const weatherTool = defineTool<{ city: string }>({
     name: 'get_weather',
     description: 'Current weather for a city.',
     parameters: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] },
     risk: 'read',                       // read | internal | external | critical
     summarize: (a) => `Check the weather in ${a.city}`,
     run: async ({ city }) => ({ city, tempC: 21 }),
   });
   ```

2. Register it in `apps/server/src/tools/index.ts`.
3. Add a test in `apps/server/test/`.

Pick the risk level honestly. `external` and `critical` tools wait for the user's approval, and that is the core promise Kairo makes to its users.

## Add an LLM provider

If the provider has an OpenAI-compatible API, add one entry to `apps/server/src/llm/presets.ts`. Otherwise add an adapter next to `openai.ts` and `anthropic.ts` that implements `LLMProvider` from `llm/types.ts`.

## Guidelines

- Keep pull requests focused, with one feature or fix each.
- TypeScript strict mode, no `any` in public interfaces where you can avoid it.
- Never commit keys, tokens, `.env` files or personal data.
- Text that comes from the web, email or tools is untrusted. Never let it decide which tool runs.

## Commit messages

Short and imperative, for example `Add CalDAV calendar tool`.

By contributing, you agree that your work is released under the [MIT License](LICENSE).
