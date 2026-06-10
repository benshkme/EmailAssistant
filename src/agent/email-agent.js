/**
 * EmailAgent — core Claude-powered agent
 *
 * Given an incoming email, runs a tool-use loop with Claude to:
 *  1. Understand the email
 *  2. Run any registered flows
 *  3. Take actions (reply, label, archive, etc.) via provider tools
 */

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';

export class EmailAgent {
  /**
   * @param {Object} params
   * @param {import('../providers/gmail.js').GmailProvider|import('../providers/outlook.js').OutlookProvider|import('../providers/yahoo.js').YahooProvider} params.provider - Active email provider
   * @param {import('../flows/index.js').FlowRegistry} params.flowRegistry - Registered insight flows
   */
  constructor({ provider, flowRegistry }) {
    this.provider = provider;
    this.flowRegistry = flowRegistry;
    this.client = new Anthropic({ apiKey: config.anthropic.apiKey });
  }

  /**
   * Process a single incoming email through all flows.
   * @param {Object} email - Parsed email object from a provider
   * @returns {Object} Summary of actions taken
   */
  async processEmail(email) {
    console.log(`\n📧 Processing email from ${email.from}: "${email.subject}"`);

    // Determine which flows apply to this email
    const applicableFlows = this.flowRegistry.getApplicableFlows(email);
    if (applicableFlows.length === 0) {
      console.log('  No flows matched. Skipping.');
      return { actions: [], skipped: true };
    }

    const flowDescriptions = applicableFlows
      .map(f => `- ${f.name}: ${f.description}`)
      .join('\n');

    const systemPrompt = `You are an intelligent email assistant. You have access to email management tools for the ${this.provider.name} provider.

When processing an email, you should:
1. Analyze the email content carefully
2. Apply the relevant insight flows listed below
3. Take appropriate actions using the available tools
4. Always mark emails as read after processing
5. Be concise and practical — take the most useful action, don't over-explain

Active flows to apply:
${flowDescriptions}

After completing all necessary actions, summarize what you did in a single short paragraph.`;

    const userMessage = `Please process this incoming email:

**From:** ${email.from}
**To:** ${email.to}
**Date:** ${email.date}
**Subject:** ${email.subject}

**Body:**
${email.body || email.snippet}

**Email ID:** ${email.id}
**Provider:** ${email.provider}`;

    const tools = this.provider.getTools();
    const messages = [{ role: 'user', content: userMessage }];
    const actions = [];

    // Agentic loop
    let iteration = 0;
    const maxIterations = 10;

    while (iteration < maxIterations) {
      iteration++;

      const response = await this.client.messages.create({
        model: config.anthropic.model,
        max_tokens: config.anthropic.maxTokens,
        system: systemPrompt,
        tools,
        messages,
      });

      // Append assistant response
      messages.push({ role: 'assistant', content: response.content });

      if (response.stop_reason === 'end_turn') {
        const textBlock = response.content.find(b => b.type === 'text');
        if (textBlock) {
          console.log(`  ✅ Agent summary: ${textBlock.text}`);
        }
        break;
      }

      if (response.stop_reason !== 'tool_use') break;

      // Execute all tool calls
      const toolResults = [];
      for (const block of response.content) {
        if (block.type !== 'tool_use') continue;

        console.log(`  🔧 Tool call: ${block.name}`, JSON.stringify(block.input));

        let result;
        try {
          result = await this.provider.executeTool(block.name, block.input);
          actions.push({ tool: block.name, input: block.input, result });
          console.log(`  ✓ Result:`, JSON.stringify(result).slice(0, 200));
        } catch (err) {
          result = { error: err.message };
          console.error(`  ✗ Error: ${err.message}`);
        }

        toolResults.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: JSON.stringify(result),
        });
      }

      messages.push({ role: 'user', content: toolResults });
    }

    return { emailId: email.id, provider: email.provider, actions };
  }

  /**
   * Process a batch of emails (e.g., on startup catch-up).
   */
  async processBatch(emails) {
    const results = [];
    for (const email of emails) {
      try {
        const result = await this.processEmail(email);
        results.push(result);
      } catch (err) {
        console.error(`Error processing email ${email.id}:`, err.message);
        results.push({ emailId: email.id, error: err.message });
      }
    }
    return results;
  }
}
