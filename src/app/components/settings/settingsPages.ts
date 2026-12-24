/** The pages of Settings, in the order of the list on the left. */
export const SETTINGS_PAGE_GROUPS = [
  { label: 'Workspace', pages: [['general', 'General'], ['tasks', 'Tasks'], ['workflows', 'Workflows']] },
  { label: 'Connections', pages: [['acp', 'ACP'], ['mcp', 'MCP'], ['troubleshooting', 'Troubleshooting'], ['activity', 'Activity']] },
  { label: 'Data and recovery', pages: [['agent-activity-cache', 'Agent activity cache'], ['data', 'Data & backup']] },
  { label: 'Miscellaneous', pages: [['about', 'About'], ['updates', 'Updates'], ['help', 'Help']] },
] as const;

export type SettingsPageId = (typeof SETTINGS_PAGE_GROUPS)[number]['pages'][number][0];
