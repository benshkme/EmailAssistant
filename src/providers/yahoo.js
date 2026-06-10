/**
 * Yahoo Mail Provider
 * Uses Yahoo Mail API (OAuth2) + IMAP fallback for email access.
 * MCP-style interface: exposes tools the agent can call.
 */

import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import { config } from '../config.js';

export class YahooProvider {
  constructor() {
    this.name = 'yahoo';
    this._accessToken = null;
    this._tokenExpiry = null;
    this._imapClient = null;
  }

  async _getAccessToken() {
    if (this._accessToken && this._tokenExpiry && Date.now() < this._tokenExpiry) {
      return this._accessToken;
    }

    const params = new URLSearchParams({
      client_id: config.yahoo.clientId,
      client_secret: config.yahoo.clientSecret,
      refresh_token: config.yahoo.refreshToken,
      grant_type: 'refresh_token',
      redirect_uri: config.yahoo.redirectUri,
    });

    const res = await fetch('https://api.login.yahoo.com/oauth2/get_token', {
      method: 'POST',
      body: params,
    });
    const data = await res.json();
    if (data.error) throw new Error(`Yahoo auth error: ${data.error_description}`);

    this._accessToken = data.access_token;
    this._tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
    return this._accessToken;
  }

  async _getImapClient() {
    if (this._imapClient?.usable) return this._imapClient;

    // Prefer OAuth2 if configured, otherwise use app password
    let auth;
    if (config.yahoo.refreshToken) {
      const accessToken = await this._getAccessToken();
      auth = {
        user: config.yahoo.email,
        accessToken,
      };
    } else if (config.yahoo.appPassword) {
      auth = {
        user: config.yahoo.email,
        pass: config.yahoo.appPassword,
      };
    } else {
      throw new Error('Yahoo: No OAuth2 refresh token or app password configured');
    }

    this._imapClient = new ImapFlow({
      host: 'imap.mail.yahoo.com',
      port: 993,
      secure: true,
      auth,
      logger: false,
    });

    await this._imapClient.connect();
    return this._imapClient;
  }

  _getSmtpTransport() {
    const auth = config.yahoo.appPassword
      ? { user: config.yahoo.email, pass: config.yahoo.appPassword }
      : null;

    if (!auth) throw new Error('Yahoo SMTP requires an app password');

    return nodemailer.createTransport({
      host: 'smtp.mail.yahoo.com',
      port: 465,
      secure: true,
      auth,
    });
  }

  /** MCP tool: List unread emails */
  async listUnread({ maxResults = 20 } = {}) {
    const client = await this._getImapClient();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const messages = [];
      for await (const msg of client.fetch('1:*', { envelope: true, flags: true }, { uid: true })) {
        if (!msg.flags.has('\\Seen')) {
          messages.push({ id: String(msg.uid), threadId: msg.envelope.messageId });
        }
        if (messages.length >= maxResults) break;
      }
      return messages;
    } finally {
      lock.release();
    }
  }

  /** MCP tool: Get full email by UID */
  async getEmail({ messageId }) {
    const client = await this._getImapClient();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const msg = await client.fetchOne(messageId, {
        envelope: true,
        bodyStructure: true,
        source: true,
        flags: true,
      }, { uid: true });
      return this._parseMessage(msg, messageId);
    } finally {
      lock.release();
    }
  }

  /** MCP tool: List recent emails */
  async listEmails({ maxResults = 20 } = {}) {
    const client = await this._getImapClient();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const messages = [];
      for await (const msg of client.fetch('1:*', { envelope: true, flags: true }, { uid: true })) {
        messages.push(this._parseMessage(msg, String(msg.uid)));
        if (messages.length >= maxResults) break;
      }
      return messages.reverse();
    } finally {
      lock.release();
    }
  }

  /** MCP tool: Send email */
  async sendEmail({ to, subject, body }) {
    const transport = this._getSmtpTransport();
    const info = await transport.sendMail({
      from: config.yahoo.email,
      to,
      subject,
      text: body,
    });
    return { messageId: info.messageId };
  }

  /** MCP tool: Reply to email */
  async replyToEmail({ messageId, body }) {
    const original = await this.getEmail({ messageId });
    return this.sendEmail({
      to: original.from,
      subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
      body,
    });
  }

  /** MCP tool: Mark as read */
  async markAsRead({ messageId }) {
    const client = await this._getImapClient();
    const lock = await client.getMailboxLock('INBOX');
    try {
      await client.messageFlagsAdd(messageId, ['\\Seen'], { uid: true });
      return { success: true };
    } finally {
      lock.release();
    }
  }

  /** MCP tool: Archive email (move to Archive folder) */
  async archiveEmail({ messageId }) {
    const client = await this._getImapClient();
    const lock = await client.getMailboxLock('INBOX');
    try {
      await client.messageMove(messageId, 'Archive', { uid: true });
      return { success: true };
    } finally {
      lock.release();
    }
  }

  /** MCP tool: Move to labeled folder */
  async labelEmail({ messageId, labelName }) {
    const client = await this._getImapClient();
    // Create folder if needed
    try {
      await client.mailboxCreate(labelName);
    } catch {
      // Folder may already exist
    }
    const lock = await client.getMailboxLock('INBOX');
    try {
      await client.messageCopy(messageId, labelName, { uid: true });
      await client.messageFlagsAdd(messageId, ['\\Deleted'], { uid: true });
      return { success: true };
    } finally {
      lock.release();
    }
  }

  /** Start polling for new emails */
  async *poll({ intervalMs = 60000 } = {}) {
    while (true) {
      const unread = await this.listUnread({ maxResults: 50 });
      for (const { id } of unread) {
        yield await this.getEmail({ messageId: id });
      }
      await new Promise(r => setTimeout(r, intervalMs));
    }
  }

  _parseMessage(msg, uid) {
    const env = msg.envelope || {};
    const source = msg.source?.toString('utf-8') || '';

    // Extract plain-text body from raw source
    let body = '';
    const match = source.match(/\r\n\r\n([\s\S]*)/);
    if (match) body = match[1].trim();

    return {
      id: String(uid),
      threadId: env.messageId || uid,
      messageId: env.messageId || uid,
      from: env.from?.[0] ? `${env.from[0].name || ''} <${env.from[0].address}>`.trim() : '',
      to: (env.to || []).map(r => r.address).join(', '),
      cc: (env.cc || []).map(r => r.address).join(', '),
      subject: env.subject || '',
      date: env.date?.toISOString() || '',
      body,
      snippet: body.slice(0, 200),
      isRead: msg.flags?.has('\\Seen') ?? false,
      provider: 'yahoo',
    };
  }

  async disconnect() {
    if (this._imapClient?.usable) {
      await this._imapClient.logout();
    }
  }

  getTools() {
    return [
      {
        name: 'yahoo_list_unread',
        description: 'List unread Yahoo Mail messages.',
        input_schema: { type: 'object', properties: { maxResults: { type: 'number' } } },
      },
      {
        name: 'yahoo_get_email',
        description: 'Get full content of a Yahoo Mail message by UID.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'yahoo_list_emails',
        description: 'List recent Yahoo Mail emails.',
        input_schema: { type: 'object', properties: { maxResults: { type: 'number' } } },
      },
      {
        name: 'yahoo_send_email',
        description: 'Send an email via Yahoo Mail.',
        input_schema: {
          type: 'object',
          properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } },
          required: ['to', 'subject', 'body'],
        },
      },
      {
        name: 'yahoo_reply_to_email',
        description: 'Reply to a Yahoo Mail email.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' }, body: { type: 'string' } },
          required: ['messageId', 'body'],
        },
      },
      {
        name: 'yahoo_mark_as_read',
        description: 'Mark a Yahoo Mail message as read.',
        input_schema: { type: 'object', properties: { messageId: { type: 'string' } }, required: ['messageId'] },
      },
      {
        name: 'yahoo_archive_email',
        description: 'Archive a Yahoo Mail message.',
        input_schema: { type: 'object', properties: { messageId: { type: 'string' } }, required: ['messageId'] },
      },
      {
        name: 'yahoo_label_email',
        description: 'Move a Yahoo Mail message to a named folder.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' }, labelName: { type: 'string' } },
          required: ['messageId', 'labelName'],
        },
      },
    ];
  }

  async executeTool(toolName, input) {
    const methodMap = {
      yahoo_list_unread: 'listUnread',
      yahoo_get_email: 'getEmail',
      yahoo_list_emails: 'listEmails',
      yahoo_send_email: 'sendEmail',
      yahoo_reply_to_email: 'replyToEmail',
      yahoo_mark_as_read: 'markAsRead',
      yahoo_archive_email: 'archiveEmail',
      yahoo_label_email: 'labelEmail',
    };
    const method = methodMap[toolName];
    if (!method) throw new Error(`Unknown Yahoo tool: ${toolName}`);
    return this[method](input);
  }
}
