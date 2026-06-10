/**
 * Flow: Spam Filter
 * Detects likely spam and moves it out of inbox.
 */

export const spamFilterFlow = {
  name: 'spam-filter',
  description: `Identify spam emails. If this email appears to be spam or promotional junk (unsolicited
marketing, phishing attempts, too-good-to-be-true offers), label it "Spam" and archive it.
If it's legitimate, do not take any spam-related action.`,

  matches(email) {
    // Always check all emails for spam
    return true;
  },
};
