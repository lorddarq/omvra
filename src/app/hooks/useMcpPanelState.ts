import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { applyMcpChanges, generateMcpAccessToken, getMcpSettingsSignature, isMcpStatusFor } from '../utils/mcpPreferences.ts';
import type { McpPreferencesShape } from '../utils/mcpPreferences.ts';

export interface McpServiceResult {
  success: boolean;
  error?: string;
  listenerStatus?: McpListenerStatus;
  /** Set when another app uses the chosen port. */
  freePort?: number | null;
}

const SAVE_ATTEMPTS = 40;
const SAVE_WAIT_MS = 50;

export interface McpAuditSummaryEntry extends McpAuditEntry {
  auditId: string;
  timestamp: string;
}

interface UseMcpPanelStateOptions<TPreferences extends McpPreferencesShape> {
  preferences: TPreferences;
  setPreferences: React.Dispatch<React.SetStateAction<TPreferences>>;
  runHealthCheck: () => Promise<unknown> | unknown;
}

export function useMcpPanelState<TPreferences extends McpPreferencesShape>({
  preferences,
  setPreferences,
  runHealthCheck,
}: UseMcpPanelStateOptions<TPreferences>) {
  const [appliedMcpSettingsSignature, setAppliedMcpSettingsSignature] = useState(() =>
    getMcpSettingsSignature(preferences)
  );
  const [mcpListenerStatus, setMcpListenerStatus] = useState<McpListenerStatus | null>(null);
  const [mcpAuditLog, setMcpAuditLog] = useState<McpAuditSummaryEntry[]>([]);
  const [mcpAuditSummary, setMcpAuditSummary] = useState<McpAuditSummary | null>(null);

  const adoptAppliedSignatureFromListener = useCallback((listenerStatus: McpListenerStatus | null) => {
    if (!listenerStatus || !preferences.mcpAgentAccessEnabled) return;
    if (listenerStatus.status !== 'running' || !listenerStatus.listening) return;
    if (listenerStatus.restartRequired) return;
    if (listenerStatus.host !== preferences.mcpBindHost) return;
    if (listenerStatus.port !== preferences.mcpPort) return;
    setAppliedMcpSettingsSignature(getMcpSettingsSignature(preferences));
  }, [preferences]);

  const refreshMcpListenerStatus = useCallback(async () => {
    try {
      if (window.electron?.mcp?.getListenerStatus) {
        const result = await window.electron.mcp.getListenerStatus();
        if (result?.ok) {
          setMcpListenerStatus(result.data);
          adoptAppliedSignatureFromListener(result.data);
        }
      }
    } catch {
      // Keep the last known listener state if the bridge is temporarily unavailable.
    }
  }, [adoptAppliedSignatureFromListener]);

  const refreshMcpAuditLog = useCallback(async () => {
    try {
      const [logResult, summaryResult] = await Promise.all([
        window.electron?.mcp?.getAuditLog?.({ limit: 25 }),
        window.electron?.mcp?.getAuditSummary?.({ limit: 200 }),
      ]);
      if (logResult?.ok && Array.isArray(logResult.data)) {
          setMcpAuditLog(
            logResult.data.filter(
              (entry): entry is McpAuditSummaryEntry =>
                Boolean(entry && typeof entry.auditId === 'string' && typeof entry.timestamp === 'string')
            )
          );
      }
      if (summaryResult?.ok && summaryResult.data) {
        setMcpAuditSummary(summaryResult.data);
      }
    } catch {
      // Keep the last known audit log if the bridge is temporarily unavailable.
    }
  }, []);

  useEffect(() => {
    if (!preferences.mcpAgentAccessEnabled) return;

    let cancelled = false;
    const refreshStatus = async () => {
      if (cancelled) return;
      await refreshMcpListenerStatus();
    };

    void refreshStatus();

    if (mcpListenerStatus?.status !== 'starting') {
      return () => {
        cancelled = true;
      };
    }

    const intervalId = window.setInterval(() => {
      void refreshStatus();
    }, 750);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [mcpListenerStatus?.status, preferences.mcpAgentAccessEnabled, refreshMcpListenerStatus]);

  useEffect(() => {
    adoptAppliedSignatureFromListener(mcpListenerStatus);
  }, [adoptAppliedSignatureFromListener, mcpListenerStatus]);

  useEffect(() => {
    if (!preferences.mcpAgentAccessEnabled) return;

    const unsubscribe = window.electron?.onStoreChanged?.((payload) => {
      if (Array.isArray(payload?.keys) && !payload.keys.includes('omvra.mcp.audit.v1')) return;
      void refreshMcpAuditLog();
    });

    return () => {
      unsubscribe?.();
    };
  }, [preferences.mcpAgentAccessEnabled, refreshMcpAuditLog]);

  // Both are read after a wait, when the values from the first render are out of date.
  const latest = useRef({ preferences, runHealthCheck });
  useEffect(() => { latest.current = { preferences, runHealthCheck }; }, [preferences, runHealthCheck]);

  const restart = useCallback(async (): Promise<McpServiceResult> => {
    const result = await window.electron?.mcp?.restartServer?.();
    if (!result) return { success: false, error: 'Open the Omvra desktop app to connect apps.' };
    if (result.listenerStatus) setMcpListenerStatus(result.listenerStatus);
    else await refreshMcpListenerStatus();
    setAppliedMcpSettingsSignature(getMcpSettingsSignature(latest.current.preferences));
    return result;
  }, [refreshMcpListenerStatus]);

  /** Saves changed settings and restarts the service when it needs one. */
  const applyMcpSettings = useCallback(async (changes: Partial<McpPreferencesShape>): Promise<McpServiceResult> => {
    const issuedAt = changes.mcpAccessToken ? { mcpAccessTokenIssuedAt: new Date().toISOString() } : {};
    const next = applyMcpChanges(latest.current.preferences, { ...changes, ...issuedAt });
    latest.current.preferences = next;
    setPreferences(previous => applyMcpChanges(previous, { ...changes, ...issuedAt }));
    try {
      // The service reads the saved settings, and saving takes a moment.
      let status: McpListenerStatus | undefined;
      for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt += 1) {
        status = (await window.electron?.mcp?.getListenerStatus())?.data;
        if (status && isMcpStatusFor(status, next)) break;
        status = undefined;
        await new Promise(resolve => setTimeout(resolve, SAVE_WAIT_MS));
      }
      if (!status) return { success: false, error: 'Omvra couldn’t save the change. Try again.' };
      const running = status.listening && status.boundAddress === `${status.host}:${status.port}`;
      if (next.mcpAgentAccessEnabled ? !running : status.listening) {
        const result = await restart();
        return next.mcpAgentAccessEnabled ? result : { success: true };
      }
      setMcpListenerStatus(status);
      return { success: true, listenerStatus: status };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Omvra couldn’t apply the change.' };
    }
  }, [restart, setPreferences]);

  const handleRestartMcpServer = useCallback(async () => {
    let result: McpServiceResult;
    try {
      result = await restart();
    } catch (error) {
      result = { success: false, error: error instanceof Error ? error.message : undefined };
    }
    if (!result.success) {
      toast.error('Omvra couldn’t restart the connection service', {
        description: result.error || 'Check the address and port, then try again.',
        duration: 10_000,
        closeButton: true,
      });
      return;
    }
    void refreshMcpAuditLog();
    await Promise.resolve(latest.current.runHealthCheck());
  }, [refreshMcpAuditLog, restart]);

  const handleRotateMcpAccessToken = useCallback(() => {
    setPreferences(prev => ({
      ...prev,
      mcpAccessToken: generateMcpAccessToken(),
      mcpAccessTokenIssuedAt: new Date().toISOString(),
    }));
  }, [setPreferences]);

  return {
    appliedMcpSettingsSignature,
    mcpListenerStatus,
    mcpAuditLog,
    mcpAuditSummary,
    refreshMcpListenerStatus,
    refreshMcpAuditLog,
    applyMcpSettings,
    handleRestartMcpServer,
    handleRotateMcpAccessToken,
    isMcpRestartPending: getMcpSettingsSignature(preferences) !== appliedMcpSettingsSignature,
  };
}
