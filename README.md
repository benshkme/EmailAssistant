# EmailAssistant

An AI-powered email agent powered by [Claude](https://anthropic.com) that automatically processes incoming emails using extensible "flows" — modular logic units that define how different email types should be handled.

## Features

- **Multi-provider support**: Gmail, Outlook/Microsoft 365, Yahoo Mail
- **Claude-powered intelligence**: Uses `claude-opus-4-8` with tool use to take smart actions
- **Extensible flow architecture**: Add new behaviors by creating flow files
- **Built-in flows**: spam filtering, priority detection, auto-categorization, smart auto-reply, email summarization
- **Continuous watching**: Poll for new emails and process them automatically

## Architecture

```
src/
├── index.js              # One-shot processor (run once, process unread, exit)
├── watcher.js            # Continuous watcher (polls for new emails)
├── config.js             # Central configuration from .env
├── providers/
│   ├── gmail.js          # Gmail API provider (OAuth2)
│   ├── outlook.js        # Microsoft Graph API provider (OAuth2)
│   ├── yahoo.js          # Yahoo IMAP + OAuth2 provider
│   └── index.js          # Provider factory
├── agent/
│   └── email-agent.js    # Core Claude agent (tool-use loop)
├── flows/
│   ├── index.js          # Flow registry
│   ├── spam-filter.js    # Detect & archive spam
│   ├── priority-detection.js  # Flag high-priority emails
│   ├── categorization.js # Auto-label by category
│   ├── auto-reply.js     # Smart auto-reply for simple requests
│   └── summary.js        # Generate one-line summaries
└── auth/
    ├── gmail-auth.js     # OAuth helper for Gmail
    ├── outlook-auth.js   # OAuth helper for Outlook
    └── yahoo-auth.js     # OAuth helper for Yahoo
```

## Setup

### 1. Clone and install

```bash
git clone https://github.com/benshkme/EmailAssistant.git
cd EmailAssistant
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your credentials
```

At minimum, set:
- `ANTHROPIC_API_KEY` — get from [console.anthropic.com](https://console.anthropic.com)
- Credentials for the providers you want to use

### 3. Authenticate with email providers

#### Gmail
1. Create a project in [Google Cloud Console](https://console.cloud.google.com)
2. Enable the Gmail API
3. Create OAuth 2.0 credentials (Desktop app)
4. Set `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` in `.env`
5. Run `npm run auth:gmail` → copy the printed refresh token to `.env`

#### Outlook
1. Register an app in [Azure Portal](https://portal.azure.com) → App registrations
2. Add permissions: `Mail.ReadWrite`, `Mail.Send`, `offline_access`
3. Set `OUTLOOK_CLIENT_ID`, `OUTLOOK_CLIENT_SECRET` in `.env`
4. Run `npm run auth:outlook` → copy refresh token to `.env`

#### Yahoo Mail
Option A — App Password (simpler for IMAP):
1. Go to Yahoo Account Security → Generate app password
2. Set `YAHOO_APP_PASSWORD` and `YAHOO_EMAIL` in `.env`

Option B — OAuth2:
1. Create app at [Yahoo Developer Console](https://developer.yahoo.com/apps/)
2. Set `YAHOO_CLIENT_ID`, `YAHOO_CLIENT_SECRET` in `.env`
3. Run `npm run auth:yahoo` → copy refresh token to `.env`

### 4. Set active providers

In `.env`:
```
ACTIVE_PROVIDERS=gmail          # or: outlook, yahoo, or: gmail,outlook,yahoo
```

## Usage

**Process unread emails once:**
```bash
npm start
```

**Watch continuously for new emails:**
```bash
npm run watch
```

## Adding New Flows

Create a new file in `src/flows/` and register it in `src/flows/index.js`:

```js
// src/flows/meeting-scheduler.js
export const meetingSchedulerFlow = {
  name: 'meeting-scheduler',
  description: `If this email contains a meeting request with a specific time,
    reply confirming or suggesting an alternative time based on context.`,

  matches(email) {
    const text = (email.subject + ' ' + email.body).toLowerCase();
    return text.includes('meeting') || text.includes('schedule') || text.includes('call');
  },
};
```

Then register it in `src/flows/index.js`:
```js
import { meetingSchedulerFlow } from './meeting-scheduler.js';
// ...
registry.register(meetingSchedulerFlow);
```

The `description` field is shown directly to Claude — write it clearly and it will be used as-is.

## MCP Integration

Each email provider exposes a set of tools in the MCP style (name + input_schema). The agent calls them in a tool-use loop. To inspect available tools:

```js
import { GmailProvider } from './src/providers/gmail.js';
const p = new GmailProvider();
console.log(p.getTools());
```

## License

ISC
