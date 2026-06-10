/**
 * Flow: Auto-Reply
 * Automatically replies to emails that clearly warrant a quick acknowledgment
 * (e.g., meeting requests, simple questions where the answer is in the email context).
 *
 * This flow is conservative by default — it only auto-replies when the action
 * is unambiguous and safe. Expand the conditions as needed.
 */

export const autoReplyFlow = {
  name: 'auto-reply',
  description: `Consider whether this email warrants an automatic reply. Only auto-reply if:
1. It is an explicit meeting request asking for confirmation/acceptance
2. It asks a simple factual question that can be answered with publicly known info
3. It explicitly requests an acknowledgment (e.g., "Please confirm receipt")

Do NOT auto-reply to: newsletters, notifications, promotional emails, ambiguous requests,
anything requiring personal judgment, or any email where replying could cause harm.

If auto-reply is appropriate, send a brief, professional reply. Keep it under 3 sentences.`,

  matches(email) {
    // Don't try to auto-reply to noreply addresses
    const from = email.from?.toLowerCase() || '';
    if (from.includes('noreply') || from.includes('no-reply') || from.includes('donotreply')) {
      return false;
    }
    return true;
  },
};
