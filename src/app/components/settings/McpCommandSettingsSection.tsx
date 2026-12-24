import { Button } from '../ui/button';
import { FilesCopyIcon } from '../icons/FilesCopyIcon';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

interface McpCommandSettingsSectionProps {
  testCommand: string;
  writeCommand: string;
  tunnelCommand: string;
  retryGuidance: string;
  copiedTestCommand: boolean;
  copiedWriteCommand: boolean;
  copiedTunnelCommand: boolean;
  onCopyTestCommand: () => void;
  onCopyWriteCommand: () => void;
  onCopyTunnelCommand: () => void;
}

const DESCRIPTION_CLASS = 'text-xs leading-4 text-[var(--omvra-color-text-secondary)] text-pretty';
export function McpCommandSettingsSection({
  testCommand,
  writeCommand,
  tunnelCommand,
  retryGuidance,
  copiedTestCommand,
  copiedWriteCommand,
  copiedTunnelCommand,
  onCopyTestCommand,
  onCopyWriteCommand,
  onCopyTunnelCommand,
}: McpCommandSettingsSectionProps) {
  return (
    <div className="space-y-8">
      <CommandField
        id="mcp-test-command"
        title="Read-only connection check"
        description="Generated from the current connection host, port, and token settings."
        command={testCommand}
        copied={copiedTestCommand}
        onCopy={onCopyTestCommand}
      />

      <CommandField
        id="mcp-write-command"
        title="Workspace update check"
        description="Replace `<task-id>` and `<revision>` with values from the workspace snapshot."
        command={writeCommand}
        copied={copiedWriteCommand}
        onCopy={onCopyWriteCommand}
        footer={retryGuidance}
      />

      <CommandField
        id="mcp-tunnel-command"
        title="Local Tunnel Command"
        description="Run this in Terminal to expose your local connection endpoint publicly."
        command={tunnelCommand}
        copied={copiedTunnelCommand}
        onCopy={onCopyTunnelCommand}
        footer="To close localtunnel: press `Ctrl + C` in that terminal window. If it was started in background: `pkill -f localtunnel`."
      />
    </div>
  );
}

function CommandField({
  id,
  title,
  description,
  command,
  copied,
  onCopy,
  footer,
}: {
  id: string;
  title: string;
  description: string;
  command: string;
  copied: boolean;
  onCopy: () => void;
  footer?: string;
}) {
  return (
    <div className="space-y-3">
      <Label htmlFor={id}>
        {title}
      </Label>
      <p className={DESCRIPTION_CLASS}>{description}</p>
      <div className="relative">
        <Input id={id} value={command.replace(/\s+/g, ' ')} readOnly className="pr-10" />
        <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2"
          type="button"
          onClick={onCopy}
          aria-label={copied ? 'Copied' : `Copy ${title}`}
          title={copied ? 'Copied' : `Copy ${title}`}
        >
          <FilesCopyIcon className="size-4" />
        </Button>
      </div>
      {footer && <p className={DESCRIPTION_CLASS}>{footer}</p>}
    </div>
  );
}
