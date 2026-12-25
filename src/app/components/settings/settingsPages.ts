/** The pages of Settings, in the order of the list on the left. */
export const SETTINGS_PAGE_GROUPS = [
  { label: 'Workspace', pages: [['general', 'General'], ['tasks', 'Tasks'], ['workflows', 'Workflows']] },
  { label: 'Connections', pages: [['acp', 'Agent apps'], ['mcp', 'Connected apps'], ['troubleshooting', 'Troubleshooting'], ['activity', 'Activity']] },
  { label: 'Data and recovery', pages: [['agent-activity-cache', 'Agent history'], ['data', 'Data & backup']] },
  { label: 'About Omvra', pages: [['about', 'About'], ['updates', 'Updates'], ['help', 'Help']] },
] as const;

export type SettingsPageId = (typeof SETTINGS_PAGE_GROUPS)[number]['pages'][number][0];
