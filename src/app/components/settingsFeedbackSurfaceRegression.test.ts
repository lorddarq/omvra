import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const appDirectory = dirname(fileURLToPath(import.meta.url));
const readModule = (relativePath: string) => readFileSync(resolve(appDirectory, relativePath), 'utf8');

test('[Settings feedback] an MCP server restart failure uses a persistent, actionable toast instead of a silent or auto-dismissing one', () => {
  const source = readModule('../hooks/useMcpPanelState.ts');
  assert.ok(
    source.includes("description: result.error || 'Check the address and port, then try again.',\n        duration: 10_000,\n        closeButton: true,"),
    '[Settings > MCP] a restart failure must show its concrete error, stay for 10s, and offer a close button so the failure is never missed',
  );
  assert.ok(
    source.includes('result = { success: false, error: error instanceof Error ? error.message : undefined };'),
    '[Settings > MCP] an unexpected restart exception must reach the same toast as a reported failure',
  );
  assert.doesNotMatch(source, /window\.alert/, '[Settings > MCP] must never fall back to a native browser alert for restart feedback');
});

test('[Settings feedback] agent configuration import/export surfaces success and failure through toasts, never native alerts', () => {
  const source = readModule('../utils/exportAgentProfiles.ts');
  const view = readModule('views/AgentsView.tsx');
  const importer = readModule('../utils/agentImport.ts');
  assert.match(
    source,
    /toast\.success\('Profiles saved', \{/,
    '[Agents] a successful export must show a success toast naming the outcome',
  );
  assert.match(
    view,
    /toast\.success\(`\$\{countOf\(updates\.length \+ added\.length, 'agent'\)\} imported`, \{/,
    '[Agents] a successful import must show a success toast naming the outcome',
  );
  assert.match(
    source,
    /toast\.error\(result\.error \|\| 'Omvra couldn’t save the profiles\. Try again\.'\);/,
    '[Agents] a save failure must surface the concrete server-reported error, not a generic message only',
  );
  assert.match(
    importer,
    /failed\('Omvra couldn’t read this file\. It may be damaged\.'\);/,
    '[Agents] an unreadable import file must say what is wrong with the file, not fail silently',
  );
  assert.doesNotMatch(source + view + importer, /window\.alert/, '[Agents] must never fall back to a native browser alert for import/export feedback');
});
