/**
 * Central configuration — loads from .env
 */

import 'dotenv/config';

function require(key, fallback = undefined) {
  const val = process.env[key] ?? fallback;
  if (val === undefined) {
    console.warn(`Warning: ${key} is not set in .env`);
  }
  return val;
}

export const config = {
  anthropic: {
    apiKey: require('ANTHROPIC_API_KEY'),
    model: process.env.CLAUDE_MODEL || 'claude-opus-4-8',
    maxTokens: parseInt(process.env.CLAUDE_MAX_TOKENS || '4096', 10),
  },

  gmail: {
    clientId: process.env.GMAIL_CLIENT_ID,
    clientSecret: process.env.GMAIL_CLIENT_SECRET,
    redirectUri: process.env.GMAIL_REDIRECT_URI || 'http://localhost:3000/auth/gmail/callback',
    refreshToken: process.env.GMAIL_REFRESH_TOKEN,
    email: process.env.GMAIL_EMAIL,
  },

  outlook: {
    clientId: process.env.OUTLOOK_CLIENT_ID,
    clientSecret: process.env.OUTLOOK_CLIENT_SECRET,
    tenantId: process.env.OUTLOOK_TENANT_ID || 'common',
    redirectUri: process.env.OUTLOOK_REDIRECT_URI || 'http://localhost:3000/auth/outlook/callback',
    refreshToken: process.env.OUTLOOK_REFRESH_TOKEN,
    email: process.env.OUTLOOK_EMAIL,
  },

  yahoo: {
    clientId: process.env.YAHOO_CLIENT_ID,
    clientSecret: process.env.YAHOO_CLIENT_SECRET,
    redirectUri: process.env.YAHOO_REDIRECT_URI || 'http://localhost:3000/auth/yahoo/callback',
    refreshToken: process.env.YAHOO_REFRESH_TOKEN,
    appPassword: process.env.YAHOO_APP_PASSWORD,
    email: process.env.YAHOO_EMAIL,
  },

  agent: {
    activeProviders: (process.env.ACTIVE_PROVIDERS || 'gmail').split(',').map(s => s.trim()),
    pollIntervalMs: parseInt(process.env.POLL_INTERVAL_SECONDS || '60', 10) * 1000,
  },
};
