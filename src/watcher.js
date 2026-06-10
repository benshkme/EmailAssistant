/**
 * Email Watcher — polls for new emails and triggers the agent
 *
 * Run with: npm run watch
 *
 * This is the long-running process that:
 * 1. Connects to all active email providers
 * 2. Polls for new emails on a configured interval
 * 3. Feeds each new email to the EmailAgent for processing
 */

import { createActiveProviders } from './providers/index.js';
import { createDefaultRegistry } from './flows/index.js';
import { EmailAgent } from './agent/email-agent.js';
import { config } from './config.js';

async function main() {
  console.log('🚀 EmailAssistant Watcher starting...');
  console.log(`   Providers: ${config.agent.activeProviders.join(', ')}`);
  console.log(`   Poll interval: ${config.agent.pollIntervalMs / 1000}s`);
  console.log(`   Model: ${config.anthropic.model}`);
  console.log('');

  const providers = createActiveProviders();
  const flowRegistry = createDefaultRegistry();

  console.log('\n📋 Flows registered:');
  flowRegistry.all().forEach(f => console.log(`  • ${f.name}`));

  // Start a watcher per provider in parallel
  await Promise.all(providers.map(provider => watchProvider(provider, flowRegistry)));
}

async function watchProvider(provider, flowRegistry) {
  const agent = new EmailAgent({ provider, flowRegistry });
  console.log(`\n👀 Watching ${provider.name} for new emails...`);

  for await (const email of provider.poll({ intervalMs: config.agent.pollIntervalMs })) {
    try {
      await agent.processEmail(email);
    } catch (err) {
      console.error(`Error processing email from ${provider.name}:`, err.message);
    }
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
