/**
 * Outlook / Microsoft 365 Provider
 * Uses Microsoft Graph API via OAuth2 to read and manage emails.
 * MCP-style interface: exposes tools the agent can call.
 */

import { Client } from '@microsoft/microsoft-graph-client';
import { config } from '../config.js';

export class OutlookProvider {
  constructor() {
    this.name = 'outlook';
    this._accessToken = null;
    this._tokenExpiry = null;
    this.client = Client.init({
      authProvider: async (done) => {
        try {
          const token = await this._getAccessToken();
          done(null, token);
        } catch (err) {
          done(err, null);
        }
      },
    });
  }

  async _getAccessToken() {
    if (this._accessToken && this._tokenExpiry && Date.now() < this._tokenExpiry) {
      return this._accessToken;
    }

    const params = new URLSearchParams({
      client_id: config.outlook.clientId,
      client_secret: config.outlook.clientSecret,
      refresh_token: config.outlook.refreshToken,
      grant_type: 'refresh_token',
      scope: 'https://graph.microsoft.com/Mail.ReadWrite https://graph.microsoft.com/Mail.Send',
    });

    const res = await fetch(
      `https://login.microsoftonline.com/${config.outlook.tenantId}/oauth2/v2.0/token`,
      { method: 'POST', body: params }
    );
    const data = await res.json();
    if (data.error) throw new Error(`Outlook auth error: ${data.error_description}`);

    this._accessToken = data.access_token;
    this._tokenExpiry = Date.now() + (data.expires_in - 60) * 1000;
    return this._accessToken;
  }

  /** MCP tool: List unread emails */
  async listUnread({ maxResults = 20 } = {}) {
    const res = await this.client
      .api('/me/mailFolders/inbox/messages')
      .filter('isRead eq false')
      .top(maxResults)
      .select('id,conversationId,subject,from,receivedDateTime')
      .get();
    return (res.value || []).map(m => ({ id: m.id, threadId: m.conversationId }));
  }

  /** MCP tool: Get full email by ID */
  async getEmail({ messageId }) {
    const msg = await this.client.api(`/me/messages/${messageId}`).get();
    return this._parseMessage(msg);
  }

  /** MCP tool: List recent emails */
  async listEmails({ maxResults = 20, query = '' } = {}) {
    let req = this.client.api('/me/mailFolders/inbox/messages').top(maxResults);
    if (query) req = req.filter(query);
    const res = await req.get();
    return (res.value || []).map(m => this._parseMessage(m));
  }

  /** MCP tool: Send email */
  async sendEmail({ to, subject, body, replyToMessageId = null }) {
    const message = {
      subject,
      body: { contentType: 'text', content: body },
      toRecipients: [{ emailAddress: { address: to } }],
    };

    if (replyToMessageId) {
      await this.client.api(`/me/messages/${replyToMessageId}/reply`).post({ message });
      return { success: true };
    }

    await this.client.api('/me/sendMail').post({ message, saveToSentItems: true });
    return { success: true };
  }

  /** MCP tool: Reply to email */
  async replyToEmail({ messageId, body }) {
    await this.client.api(`/me/messages/${messageId}/reply`).post({
      message: { body: { contentType: 'text', content: body } },
    });
    return { success: true };
  }

  /** MCP tool: Mark as read */
  async markAsRead({ messageId }) {
    await this.client.api(`/me/messages/${messageId}`).patch({ isRead: true });
    return { success: true };
  }

  /** MCP tool: Move to archive */
  async archiveEmail({ messageId }) {
    await this.client.api(`/me/messages/${messageId}/move`).post({ destinationId: 'archive' });
    return { success: true };
  }

  /** MCP tool: Move to a named folder (creates it if needed) */
  async labelEmail({ messageId, labelName }) {
    // Get or create folder
    const foldersRes = await this.client.api('/me/mailFolders').get();
    let folder = foldersRes.value?.find(f => f.displayName === labelName);

    if (!folder) {
      folder = await this.client.api('/me/mailFolders').post({ displayName: labelName });
    }

    await this.client.api(`/me/messages/${messageId}/move`).post({ destinationId: folder.id });
    return { success: true, folderId: folder.id };
  }

  /** Start polling for new emails */
  async *poll({ intervalMs = 60000 } = {}) {
    let lastChecked = new Date();
    while (true) {
      const isoTime = lastChecked.toISOString();
      const res = await this.client
        .api('/me/mailFolders/inbox/messages')
        .filter(`receivedDateTime gt ${isoTime} and isRead eq false`)
        .top(50)
        .get();

      lastChecked = new Date();
      for (const msg of (res.value || [])) {
        yield this._parseMessage(msg);
      }
      await new Promise(r => setTimeout(r, intervalMs));
    }
  }

  _parseMessage(msg) {
    return {
      id: msg.id,
      threadId: msg.conversationId,
      messageId: msg.internetMessageId || msg.id,
      from: msg.from?.emailAddress?.address || '',
      fromName: msg.from?.emailAddress?.name || '',
      to: (msg.toRecipients || []).map(r => r.emailAddress?.address).join(', '),
      cc: (msg.ccRecipients || []).map(r => r.emailAddress?.address).join(', '),
      subject: msg.subject || '',
      date: msg.receivedDateTime || '',
      body: msg.body?.content || '',
      snippet: msg.bodyPreview || '',
      isRead: msg.isRead,
      provider: 'outlook',
    };
  }

  getTools() {
    return [
      {
        name: 'outlook_list_unread',
        description: 'List unread Outlook/Microsoft 365 messages.',
        input_schema: {
          type: 'object',
          properties: { maxResults: { type: 'number' } },
        },
      },
      {
        name: 'outlook_get_email',
        description: 'Get full content of an Outlook message by ID.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'outlook_list_emails',
        description: 'List Outlook emails from the inbox.',
        input_schema: {
          type: 'object',
          properties: {
            maxResults: { type: 'number' },
            query: { type: 'string', description: 'OData filter query' },
          },
        },
      },
      {
        name: 'outlook_send_email',
        description: 'Send an email via Outlook.',
        input_schema: {
          type: 'object',
          properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } },
          required: ['to', 'subject', 'body'],
        },
      },
      {
        name: 'outlook_reply_to_email',
        description: 'Reply to an Outlook email.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' }, body: { type: 'string' } },
          required: ['messageId', 'body'],
        },
      },
      {
        name: 'outlook_mark_as_read',
        description: 'Mark an Outlook message as read.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'outlook_archive_email',
        description: 'Archive an Outlook message.',
        input_schema: {
          type: 'object',
          properties: { messageId: { type: 'string' } },
          required: ['messageId'],
        },
      },
      {
        name: 'outlook_label_email',
        description: 'Move an Outlook message to a named folder (creates folder if needed).',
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
      outlook_list_unread: 'listUnread',
      outlook_get_email: 'getEmail',
      outlook_list_emails: 'listEmails',
      outlook_send_email: 'sendEmail',
      outlook_reply_to_email: 'replyToEmail',
      outlook_mark_as_read: 'markAsRead',
      outlook_archive_email: 'archiveEmail',
      outlook_label_email: 'labelEmail',
    };
    const method = methodMap[toolName];
    if (!method) throw new Error(`Unknown Outlook tool: ${toolName}`);
    return this[method](input);
  }
}
