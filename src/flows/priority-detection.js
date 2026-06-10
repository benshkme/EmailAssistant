/**
 * Flow: Priority Detection
 * Identifies high-priority emails that need immediate attention.
 */

export const priorityDetectionFlow = {
  name: 'priority-detection',
  description: `Determine if this email is high priority. High priority signals include:
- Urgent language ("ASAP", "urgent", "deadline", "emergency")
- From a VIP sender (boss, key client, colleague — infer from context)
- Time-sensitive content (meeting requests, deadlines within 48 hours)
- Action required from the recipient

If high priority: label it "Priority" and keep in inbox.
If not: no special action needed for this flow.`,

  matches(email) {
    return true;
  },
};
