import { CopyField } from './CopyField';
import { SettingsCard, SettingsField, SettingsPage } from './SettingsLayout';

interface TroubleshootingSettingsProps {
  bindHost: string;
  port: number;
  accessToken: string;
}

export function TroubleshootingSettings({ bindHost, port, accessToken }: TroubleshootingSettingsProps) {
  const call = (id: number, method: string, params: string) => [
    `curl -sS -X POST http://${bindHost}:${port}/mcp \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -H 'Authorization: Bearer ${accessToken.trim() ? accessToken : '<token>'}' \\`,
    `  -d '{"jsonrpc":"2.0","id":"${id}","method":"${method}","params":${params}}'`,
  ].join('\n');
  const commands = [
    {
      id: 'mcp-test-command',
      label: 'MCP Test Command',
      command: call(1, 'tools/list', '{}'),
      hint: 'Only reads. Made from the current host, port and token.',
    },
    {
      id: 'mcp-write-command',
      label: 'MCP Write Command',
      command: [
        call(2, 'tools/call', '{"name":"tasks.transition_under_review","arguments":{"taskId":"<task-id>","expectedRevision":<revision>}}'),
        call(3, 'tools/call', '{"name":"tasks.update_completion_description","arguments":{"taskId":"<task-id>","completion":"<brief summary>","expectedRevision":<revision>}}'),
      ].join('\n\n'),
      hint: 'Changes a task. Replace <task-id> and <revision> with values from the workspace snapshot. If a write returns REVISION_MISMATCH, read the task again, use the latest __mcpRevision, then retry once.',
    },
    {
      id: 'mcp-tunnel-command',
      label: 'Local Tunnel Command',
      command: `npx localtunnel --port ${port}`,
      hint: 'Run this in Terminal to make your local connection reachable from the internet. Set an access token first. To stop it, press Ctrl + C in that window, or run pkill -f localtunnel if it runs in the background.',
    },
  ];
  return (
    <SettingsPage title="Troubleshooting" description="Check agent connections and troubleshoot access issues.">
      <SettingsCard>
        {commands.map(({ id, label, command, hint }) => (
          <SettingsField key={id} label={label} htmlFor={id} hint={hint}>
            <CopyField id={id} label={label} value={command.replace(/\s+/g, ' ')} copyValue={command} />
          </SettingsField>
        ))}
      </SettingsCard>
    </SettingsPage>
  );
}
