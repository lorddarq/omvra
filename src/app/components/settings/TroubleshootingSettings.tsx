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
      label: 'Test the connection',
      command: call(1, 'tools/list', '{}'),
      hint: 'Run this in Terminal. It only reads, and it uses your current address, port and token.',
    },
    {
      id: 'mcp-write-command',
      label: 'Test a change',
      command: [
        call(2, 'tools/call', '{"name":"tasks.transition_under_review","arguments":{"taskId":"<task-id>","expectedRevision":<revision>}}'),
        call(3, 'tools/call', '{"name":"tasks.update_completion_description","arguments":{"taskId":"<task-id>","completion":"<brief summary>","expectedRevision":<revision>}}'),
      ].join('\n\n'),
      hint: 'This changes a task. Replace <task-id> and <revision> with the task’s own values. If the answer is REVISION_MISMATCH, the task changed in the meantime: read it again, use its latest __mcpRevision and try once more.',
    },
    {
      id: 'mcp-tunnel-command',
      label: 'Make your connection reachable from the internet',
      command: `npx localtunnel --port ${port}`,
      hint: 'Set an access token first, because anyone with the address can try to connect. Then run this in Terminal. To stop it, press Ctrl + C in that window, or run pkill -f localtunnel if it runs in the background.',
    },
  ];
  return (
    <SettingsPage title="Troubleshooting" description="For when an app can’t connect. These commands are technical, so you may want help from a developer.">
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
