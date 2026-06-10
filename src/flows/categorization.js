/**
 * Flow: Categorization
 * Automatically labels emails by topic/type.
 */

export const categorizationFlow = {
  name: 'categorization',
  description: `Categorize this email into exactly ONE of the following labels and apply it:
- "Newsletters" — subscription newsletters, blog digests, product updates
- "Receipts" — purchase confirmations, invoices, payment receipts
- "Travel" — flight/hotel confirmations, travel itineraries
- "Finance" — bank statements, financial alerts, investment updates
- "Social" — social media notifications, forum digests
- "Work" — work-related professional emails
- "Personal" — personal correspondence
- "Action Required" — emails requiring a specific action or response

Choose the best-fitting label and apply it.`,

  matches(email) {
    return true;
  },
};
