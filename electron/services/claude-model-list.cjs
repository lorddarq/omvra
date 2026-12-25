const { spawn } = require('node:child_process');
const { buildRuntimeEnvironment } = require('./agent-runtime-environment.cjs');

const REQUEST_ID = 'omvra-models';
const MAX_OUTPUT_LENGTH = 1024 * 1024;
const text = (value, maxLength) => typeof value === 'string' ? value.trim().slice(0, maxLength) : '';

/** Keeps the names only. The same answer also holds account details, which Omvra must not read or store. */
function readModels(value) {
  return (Array.isArray(value) ? value : []).slice(0, 100).flatMap(model => {
    const id = text(model?.value, 256);
    // "default" is the same as choosing no model.
    if (!id || id === 'default') return [];
    const resolved = text(model.resolvedModel, 256);
    const label = text(text(model.description, 400).split(' · ')[0] || model.displayName, 80);
    return [{ id, ...(label ? { label } : {}), ...(resolved && resolved !== id ? { resolved } : {}) }];
  });
}

/**
 * Asks Claude Code which models it offers. No message is sent, so no model runs, and the
 * person's hooks and MCP servers stay off. Any failure gives an empty list: older versions can't answer.
 */
function listClaudeModels(profile, workspacePath, { spawnProcess = spawn, timeoutMs = 8_000 } = {}) {
  const fixedArgs = profile.fixedArgs || [];
  // A second --settings would replace the person's own.
  if (fixedArgs.some(argument => argument.startsWith('--settings'))) return Promise.resolve([]);
  return new Promise(resolve => {
    let child;
    let buffer = '';
    let settled = false;
    const finish = models => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child?.kill();
      resolve(models);
    };
    const timer = setTimeout(() => finish([]), timeoutMs);
    try {
      child = spawnProcess(profile.executablePath, [
        ...fixedArgs, '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
        '--no-session-persistence', '--strict-mcp-config', '--settings', '{"disableAllHooks":true}',
      ], { cwd: workspacePath, env: buildRuntimeEnvironment(), shell: false, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      child.once('error', () => finish([]));
      child.once('exit', () => finish([]));
      child.stdin.on?.('error', () => finish([]));
      child.stderr?.resume?.();
      child.stdout.on('data', chunk => {
        buffer += chunk;
        if (buffer.length > MAX_OUTPUT_LENGTH) return finish([]);
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          let message;
          try { message = JSON.parse(line); } catch { continue; }
          if (message?.type === 'control_response' && message.response?.request_id === REQUEST_ID) {
            finish(readModels(message.response.response?.models));
          }
        }
      });
      child.stdin.write(`${JSON.stringify({ type: 'control_request', request_id: REQUEST_ID, request: { subtype: 'initialize' } })}\n`);
    } catch { finish([]); }
  });
}

module.exports = { listClaudeModels };
