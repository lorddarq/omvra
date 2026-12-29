// A made-up agent session for Elyx: what the agent did, its steps and what it asks.
import type { RuntimePermissionRequest } from '../app/components/RuntimePermissionCard';
import type { TerminalRow, TerminalStep } from '../app/utils/agentRuntimeDelivery';

const STEPS = ['Reproduce the bug', 'Fix the quoting', 'Add a regression test'];

export function terminalRows({
  scenario = 'edited-a-file',
}: {
  scenario?: 'edited-a-file' | 'command-failed' | 'nothing-yet';
} = {}): TerminalRow[] {
  if (scenario === 'nothing-yet') return [];
  const start: TerminalRow[] = [
    { id: 'message', version: 1, kind: 'prompt', text: 'Keep commas inside quoted fields.' },
    { id: 'answer', version: 1, kind: 'text', text: 'I’ll find where the fields are joined first.' },
    { id: 'read', version: 1, kind: 'action', verb: 'Read', target: 'export/csv.ts', state: 'done' },
  ];
  if (scenario === 'command-failed') {
    return [...start, { id: 'test', version: 1, kind: 'action', verb: 'Ran', target: 'npm test', state: 'failed', note: ['25 passed, 1 failed', 'Expected "a,b" to stay in one field'] }];
  }
  return [...start, {
    id: 'edit', version: 1, kind: 'action', verb: 'Edited', target: 'export/csv.ts', state: 'done', added: 1, removed: 1,
    diff: [{ sign: '-', number: 42, text: 'return fields.join(",");' }, { sign: '+', number: 42, text: 'return fields.map(quote).join(",");' }],
  }];
}

export function terminalSteps({
  done = 1,
}: {
  /**
   * How many of the three steps are done.
   * @elyx_range {min: 0, max: 3, step: 1}
   */
  done?: number;
} = {}): TerminalStep[] {
  return STEPS.map((text, index) => ({ text, state: index < done ? 'done' : index === done ? 'active' : 'waiting' }));
}

export function permissionRequest({
  message = 'Run npm test in the billing app folder?',
}: {
  message?: string;
} = {}, index = 0): RuntimePermissionRequest {
  return {
    bindingId: 'session-1',
    requestId: index + 1,
    method: 'session/request_permission',
    responseKind: 'acp-permission',
    serverName: 'claude',
    mode: 'default',
    message,
    fields: [],
    options: [
      { optionId: 'reject', name: 'Deny', kind: 'reject_once' },
      { optionId: 'allow', name: 'Allow once', kind: 'allow_once' },
    ],
  };
}
