# EmailAssistant — Claude Code Context

## Project Overview
AI-powered email assistant agent. Uses `claude-opus-4-8` with tool use to process incoming emails through extensible "flows". Supports Gmail, Outlook, and Yahoo Mail.

## Key Architecture Decisions
- **ES modules** (`"type": "module"` in package.json) — use `import`/`export` throughout
- **Flow pattern**: each flow is a plain object with `name`, `description`, `matches(email)` — no classes needed. The `description` field is passed verbatim to Claude as a system prompt instruction.
- **Provider pattern**: each provider implements `getTools()` and `executeTool(name, input)` so the agent is provider-agnostic
- **Tool use loop**: the agent runs a standard Claude tool-use loop (max 10 iterations) until `stop_reason === 'end_turn'`

## Files to Know
- `src/agent/email-agent.js` — core agent, runs the Claude tool-use loop
- `src/flows/index.js` — FlowRegistry and `createDefaultRegistry()`
- `src/providers/` — Gmail, Outlook, Yahoo providers
- `src/config.js` — all config from `.env`

## Adding Flows
1. Create `src/flows/<name>.js` exporting a flow object
2. Register it in `src/flows/index.js`
3. The `description` field is what Claude sees — write it as a clear instruction

## Environment
Requires `.env` (copy from `.env.example`). Key vars:
- `ANTHROPIC_API_KEY`
- `ACTIVE_PROVIDERS` (comma-separated: gmail, outlook, yahoo)
- Provider-specific OAuth credentials and refresh tokens

## Commands
- `npm start` — process unread emails once
- `npm run watch` — continuous polling
- `npm run auth:gmail/outlook/yahoo` — OAuth setup helpers
