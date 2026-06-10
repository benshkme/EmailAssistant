/**
 * Provider factory — instantiate providers based on config
 */

import { config } from '../config.js';
import { GmailProvider } from './gmail.js';
import { OutlookProvider } from './outlook.js';
import { YahooProvider } from './yahoo.js';

const PROVIDERS = {
  gmail: GmailProvider,
  outlook: OutlookProvider,
  yahoo: YahooProvider,
};

export function createProvider(name) {
  const Cls = PROVIDERS[name.toLowerCase()];
  if (!Cls) throw new Error(`Unknown email provider: ${name}. Use: gmail, outlook, yahoo`);
  return new Cls();
}

export function createActiveProviders() {
  return config.agent.activeProviders.map(name => {
    console.log(`  Initializing provider: ${name}`);
    return createProvider(name);
  });
}

export { GmailProvider, OutlookProvider, YahooProvider };
