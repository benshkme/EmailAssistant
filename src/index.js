/**
 * EmailAssistant — entry point
 *
 * Run with: npm start
 *
 * This processes unread emails once then exits.
 * Use `npm run watch` for continuous polling.
 */

import { createActiveProviders } from './providers/index.js';
import { createDefaultRegistry } from './flows/index.js';
import { EmailAgent } from './agent/email-agent.js';
import { config } from './config.js';

async function main() {
  console.log('🚀 EmailAssistant starting (one-shot mode)...');
  console.log(`   Providers: ${config.agent.activeProviders.join(', ')}`);
  console.log(`   Model: ${config.anthropic.model}`);
  console.log('');

  const providers = createActiveProviders();
  const flowRegistry = createDefaultRegistry();

  console.log('\n📋 Registered flows:');
  flowRegistry.all().forEach(f => console.log(`  • ${f.name}: ${f.description.split('\n')[0]}`));

  for (const provider of providers) {
    console.log(`\n📬 Fetching unread emails from ${provider.name}...`);

    let emails;
    try {
      emails = await provider.listUnread({ maxResults: 10 });
    } catch (err) {
      console.error(`  Failed to list emails from ${provider.name}:`, err.message);
      continue;
    }

    console.log(`  Found ${emails.length} unread email(s).`);
    if (emails.length === 0) continue;

    const agent = new EmailAgent({ provider, flowRegistry });

    // Fetch and process full content for each email
    for (const { id } of emails) {
      try {
        const email = await provider.getEmail({ messageId: id });
        await agent.processEmail(email);
      } catch (err) {
        console.error(`  Error processing email ${id}:`, err.message);
      }
    }

    // Clean up IMAP connections if applicable
    if (provider.disconnect) await provider.disconnect();
  }

  console.log('\n✅ Done.');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
