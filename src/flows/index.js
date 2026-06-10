/**
 * Flow Registry
 *
 * Flows are the extensible "insight" units that define how the agent
 * should handle different types of emails. Each flow has:
 *   - name: unique identifier
 *   - description: what it does (shown to Claude)
 *   - matches(email): returns true if this flow applies
 *
 * Add new flows by creating files in this directory and registering them here.
 */

import { autoReplyFlow } from './auto-reply.js';
import { categorizationFlow } from './categorization.js';
import { priorityDetectionFlow } from './priority-detection.js';
import { spamFilterFlow } from './spam-filter.js';
import { summaryFlow } from './summary.js';

export class FlowRegistry {
  constructor() {
    this.flows = [];
  }

  /** Register a flow */
  register(flow) {
    this.flows.push(flow);
    console.log(`  Flow registered: ${flow.name}`);
    return this;
  }

  /** Get all flows that apply to the given email */
  getApplicableFlows(email) {
    return this.flows.filter(flow => {
      try {
        return flow.matches(email);
      } catch {
        return false;
      }
    });
  }

  /** Get all registered flows */
  all() {
    return [...this.flows];
  }
}

/** Create the default registry with all built-in flows */
export function createDefaultRegistry() {
  const registry = new FlowRegistry();
  registry
    .register(spamFilterFlow)
    .register(priorityDetectionFlow)
    .register(categorizationFlow)
    .register(autoReplyFlow)
    .register(summaryFlow);
  return registry;
}
