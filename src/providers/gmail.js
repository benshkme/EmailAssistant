/**
 * Gmail Provider
 * Uses Google Gmail API via OAuth2 to read and manage emails.
 * MCP-style interface: exposes tools the agent can call.
 */

import { google } from 'googleapis';
import { config } from '../config.js';

export class GmailProvider {
  constructor() {
    this.auth = new google.auth.OAuth2(
      config.gmail.clientId,
      config.gmail.clientSecret,
      config.gmail.redirectUri
    );
    this.auth.setCredentials({ refresh_token: config.gmail.refreshToken });
    this.gmail = google.gmail({ version: 'v1', auth: this.auth });
    this.name = 'gmail';
  }

  /** MCP tool: List unread emails */
  async listUnread({ maxResults = 20 } = {}) {
    const res = await this.gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread',
      maxResults,
    });
    const messages = res.data.messages || [];
    return messages.map(m => ({ id: m.id, threadId: m.threadId }));
  }

  /** MCP tool: Get full email by ID */
  async getEmail({ messageId }) {
    const res = await this.gmail.users.messages.get({
      userId: 'me',
      id: messageId,
      format: 'full',
    });
    return this._parseMessage(res.data);
  }

  /** MCP tool: List recent emails (read + unread) */
  async listEmails({ maxResults = 20, query = '' } = {}) {
    const res = await this.gmail.users.messages.list({
      userId: 'me',
      q: query,
      maxResults,
    });
    const messages = res.data.messages || [];
    const emails = await Promise.all(messages.map(m => this.getEmail({ messageId: m.id })));
    return emails;
  }

  /** MCP tool: Send an email */
  async sendEmail({ to, subject, body, replyToMessageId = null }) {
    const headers = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'Content-Type: text/plain; charset=utf-8',
      'MIME-Version: 1.0',
    ];

    let threadId = null;
    if (replyToMessageId) {
      const original = await this.getEmail({ messageId: replyToMessageId });
      headers.push(`In-Reply-To: ${original.messageId}`);
      headers.push(`References: ${original.messageId}`);
      threadId = original.threadId;
    }

    const raw = Buffer.from(
      headers.join('\r\n') + '\r\n\r\n' + body
    ).toString('base64url');

    const params = { userId: 'me', requestBody: { raw } };
    if (threadId) params.requestBody.threadId = threadId;

    const res = await this.gmail.users.messages.send(params);
    return { messageId: res.data.id, threadId: res.data.threadId };
  }

  /** MCP tool: Reply to an email */
  async replyToEmail({ messageId, body }) {
    const original = await this.getEmail({ messageId });
    return this.sendEmail({
      to: original.from,
      subject: original.subject.startsWith('Re:') ? original.subject : `Re: ${original.subject}`,
      body,
      replyToMessageId: messageId,
    });
  }

  /** MCP tool: Mark email as read */
  async markAsRead({ messageId }) {
    await this.gmail.users.messages.modify({
      userId: 'me',
      id: messageId,
      requestBody: { removeLabelIds: ['UNREAD'] },
    });
    return { success: true };
  }

  /** MCP tool: Archive email */
  async archiveEmail({ messageId }) {
    await this.gmail.users.messages.modify({
      userId: 'me',
      id: messageId,
      requestBody: { removeLabelIds: ['INBOX'] },
    });
    return { success: true };
  }

  /** MCP tool: Label/categorize email */
  async labelEmail({ messageId, labelName }) {
    // Get or create label
    const labelsRes = await this.gmail.users.labels.list({ userId: 'me' });
    let label = labelsRes.data.labels?.find(l => l.name === labelName);

    if (!label) {
      const created = await this.gmail.users.labels.create({
        userId: 'me',
        requestBody: { name: labelName, labelListVisibility: 'labelShow', messageListVisibility: 'show' },
      });
      label = created.data;
    }

    await this.gmail.users.messages.modify({
      userId: 'me',
      id: messageId,
      requestBody: { addLabelIds: [label.id] },
    });
    return { success: true, labelId: label.id };
  }

  /** Start polling for new emails */
  async *poll({ intervalMs = 60000 } = {}) {
    let lastChecked = new Date();
    while (true) {
      const query = `after:${Math.floor(lastChecked.getTime() / 1000)} is:unread`;
      const ids = await this.listUnread({ maxResults: 50 });
      const emails = [];
      for (const { id } of ids) {
        const email = await this.getEmail({ messageId: id });
        if (new Date(email.date) > lastChecked) {
          emails.push(email);
        }
      }
      lastChecked = new Date();
      for (const email of emails) yield email;
      await new Promise(r => setTimeout(r, intervalMs));
    }
  }

  _parseMessage(msg) {
    const headers = msg.payload?.headers || [];
    const get = name => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    let body = '';
    const parts = msg.payload?.parts || [];
    const textPart = parts.find(p => p.mimeType === 'text/plain') || msg.payload;
    if (textPart?.body?.data) {
      body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
    }

    return {
      id: msg.id,
      threadId: msg.threadId,
      messageId: get('Message-ID'),
      from: get('From'),
      to: get('To'),
      cc: get('Cc'),
      subject: get('Subject'),
      date: get('Date'),
      body,
      snippet: msg.snippet || '',
      labels: msg.labelIds || [],
      provider: 'gmail',
    };
  }

  /** Return MCP tool definitions for this provider */
  getTools() {
    return [
      {
        name: 'gmail_list_unread',
        description: 'List unread Gmail messages. Returns message IDs.',
        input_schema: {
          type: 'object',
          properties: {
            maxResults: { type: 'number', description: 'Max emails to return (default 20)' },
          },
        },
      },
      {
        name: 'gmail_get_email',
        description: 'Get full content of a Gmail message by ID.',
        input_schema: {
          type: 'object',
          properties: {
            messageId: { type: 'string', description: 'Gmail message ID' },
          },
          required: ['messageId'],
        },
      },
      {
        name: 'gmail_list_emails',
        description: 'List Gmail emails with optional search query.',
        input_schema: {
          type: 'object',
          properties: {
            maxResults: { type: 'number' },
            query: { type: 'string', description: 'Gmail search query (e.g. "from:boss@co.com")' },
          },
        },
      },
      {
        name: 'gmail_send_email',
        description: 'Send an email via Gmail.',
        input_schema: {
          type: 'object',
          properties: {
            to: { type: 'string' },
            subject: { type: 'string' },
            body: { type: 'string' },
            replyToMessageId: { type: 'string', description: 'Message ID to reply to (optional)' },
          },
          required: ['to', 'subject', 'body'],
        },
      },
      {
        name: 'gmail_reply_to_email',
        description: 'Reply to an existing Gmail email.',
        input_schema: {
          type: 'object',
          properties: {
            messageId: { type: 'string' },
            body: { type: 'string' },
          },
          required: ['messageId', 'body'],
        },
      },
      {
        name: 'gmail_mark_as_read',
        description: 'Mark a Gmail message as read.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'gmail_archive_email',
        description: 'Archive (remove from inbox) a Gmail message.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'gmail_label_email',
        description: 'Add a label/category to a Gmail message. Creates label if it does not exist.',
        input_schema: {
          type: 'object',
          properties: {
            messageId: { type: 'string' },
            labelName: { type: 'string' },
          },
          required: ['messageId', 'labelName'],
        },
      },
    ];
  }

  /** Execute a tool call by name */
  async executeTool(toolName, input) {
    const methodMap = {
      gmail_list_unread: 'listUnread',
      gmail_get_email: 'getEmail',
      gmail_list_emails: 'listEmails',
      gmail_send_email: 'sendEmail',
      gmail_reply_to_email: 'replyToEmail',
      gmail_mark_as_read: 'markAsRead',
      gmail_archive_email: 'archiveEmail',
      gmail_label_email: 'labelEmail',
    };
    const method = methodMap[toolName];
    if (!method) throw new Error(`Unknown Gmail tool: ${toolName}`);
    return this[method](input);
  }
}
