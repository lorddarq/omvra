export interface GoalClipboardDetails {
  goalId: string;
  title: string;
  revision?: number;
  status?: string | null;
  overseerLabel?: string | null;
  agentLabels?: string[];
  deliverableLabels?: string[];
  nodeCount?: number;
  notes?: string | null;
}

export function formatGoalDetailsForClipboard({
  goalId,
  title,
  revision,
  status,
  overseerLabel,
  agentLabels = [],
  deliverableLabels = [],
  nodeCount,
  notes,
}: GoalClipboardDetails): string {
  const lines = [
    `Workflow: ${title}`,
    `ID: ${goalId}`,
    `Revision: ${revision ?? 0}`,
    `Status: ${status || 'Draft'}`,
    `Lead agent: ${overseerLabel || 'Unassigned'}`,
    `Agents: ${agentLabels.length ? agentLabels.join(', ') : 'None'}`,
    `Results: ${deliverableLabels.length ? deliverableLabels.join(', ') : 'None'}`,
    `Steps: ${nodeCount ?? 0}`,
  ];
  if (notes?.trim()) lines.push(`Notes: ${notes.trim()}`);
  return lines.join('\n');
}
