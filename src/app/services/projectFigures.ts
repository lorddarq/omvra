import type { WorkHistory } from '../domain/figures.ts';

export type WorkHistoryResult = { ok: true; history: WorkHistory } | { ok: false; error: string };

/** Reads agent sessions and attempts for `calculateFigures`. A failure is returned, so a screen never shows it as "no usage". */
export async function readWorkHistory(): Promise<WorkHistoryResult> {
  const read = window.electron?.agentRuntime?.sessions?.workHistory;
  if (!read) return { ok: false, error: 'WORK_HISTORY_UNAVAILABLE' };
  try {
    const result = await read();
    if (result.ok === false) return { ok: false, error: result.error || 'WORK_HISTORY_UNAVAILABLE' };
    return { ok: true, history: { sessions: result.sessions, attempts: result.attempts } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'WORK_HISTORY_UNAVAILABLE' };
  }
}
