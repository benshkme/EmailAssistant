/**
 * Flow: Summary
 * Adds a short summary as a label/note (stored locally) for easy review.
 * This is a "passive" flow — it doesn't take email actions, it just logs.
 */

export const summaryFlow = {
  name: 'summary',
  description: `Generate a one-line summary of this email in the format:
"[CATEGORY] Brief description of what the email is about and any action needed."

Example summaries:
- "[Receipt] Amazon order #123 confirmed, ships in 2 days"
- "[Meeting] Alice requesting 30min sync on project X next Tuesday"
- "[Finance] Chase bank statement for May 2025 is ready"

This is for logging purposes only — do not take any email action for this flow.
Just include the summary in your final response.`,

  matches(email) {
    return true;
  },
};
