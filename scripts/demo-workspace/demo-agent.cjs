// A made-up ACP agent for recording. It contacts nothing. It tells a fixed story, asks for one
// permission, and only if that is allowed writes one file in the demo project.
//   DEMO_AGENT_PACE=2 makes it half as fast.
const fs = require('node:fs');
const path = require('node:path');

const pace = Number(process.env.DEMO_AGENT_PACE) || 1;
const pause = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000 * pace));
const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const sessionId = `demo-${process.pid}`;
const update = value => send({ method: 'session/update', params: { sessionId, update: value } });
let folder = '', turn = 0, cancelled = false, asks = 0;
const answers = new Map();

async function say(text) {
  for (const word of text.match(/\S+\s*/g)) { if (cancelled) return; update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: word } }); await pause(0.09); }
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: '\n\n' } });
}
async function use(kind, seconds) {
  if (cancelled) return;
  const id = `demo-tool-${Date.now()}`;
  update({ sessionUpdate: 'tool_call', toolCallId: id, kind, status: 'in_progress', title: kind });
  await pause(seconds);
  update({ sessionUpdate: 'tool_call_update', toolCallId: id, kind, status: 'completed' });
}
function ask(title) {
  if (cancelled) return Promise.resolve(false);
  const id = `demo-ask-${++asks}`;
  send({ id, method: 'session/request_permission', params: { sessionId, toolCall: { toolCallId: id, title, kind: 'edit' }, options: [{ optionId: 'allow', name: 'Allow', kind: 'allow_once' }, { optionId: 'reject', name: 'Deny', kind: 'reject_once' }] } });
  return new Promise(resolve => answers.set(id, resolve));
}
/** Writes only in a folder that launch.cjs marked as made up. */
function write(name, text) {
  if (!fs.existsSync(path.join(folder, '.omvra-demo-project'))) return false;
  fs.writeFileSync(path.join(folder, name), text);
  return true;
}
const pageWith = body => `<!doctype html>\n<html lang="en">\n<title>Projects</title>\n<body>\n  <h1>Projects</h1>\n${body}\n</body>\n</html>\n`;

async function firstTurn() {
  await say('I read the task. I will add guidance to the empty project list and leave the other lists alone.');
  await use('read', 2);
  await say('The list lives in projects.html. It shows nothing when there are no projects.');
  await use('search', 2);
  await say('I would like to change that one file.');
  const allowed = await ask('Edit projects.html in Website refresh');
  if (cancelled) return;
  if (!allowed) { await say('You said no, so I changed nothing. Tell me what to do differently and I will continue.'); return; }
  await use('edit', 2);
  const written = write('projects.html', pageWith('  <p>A project keeps related tasks together.</p>\n  <button>Create your first project</button>'));
  if (!written) { await say('I stopped here. This folder is not the demo project, so I changed nothing.'); return; }
  await say('Done. The empty list now says what a project is for and has one button that creates the first one. I changed projects.html. Please check the wording.');
}
async function laterTurn() {
  await say('Thanks. I will continue from where we stopped.');
  await use('read', 2);
  const written = write('projects.html', pageWith('  <p>A project keeps related tasks together, so you can see how they are going.</p>\n  <button>Create a project</button>'));
  await say(written ? 'I made the sentence clearer and the button shorter. The change is in projects.html.' : 'I stopped here. This folder is not the demo project, so I changed nothing.');
}

async function handle(message) {
  if (!message.method) {
    const outcome = message.result?.outcome;
    answers.get(message.id)?.(outcome?.optionId === 'allow' || message.result?.optionId === 'allow');
    answers.delete(message.id);
    return;
  }
  const reply = result => send({ id: message.id, result });
  if (message.method === 'initialize') reply({ protocolVersion: 1, agentInfo: { name: 'demo-agent', title: 'Demo agent', version: '1.0.0' }, agentCapabilities: { loadSession: false } });
  else if (message.method === 'session/new') { folder = message.params.cwd; reply({ sessionId }); }
  else if (message.method === 'session/cancel') { cancelled = true; answers.forEach(resolve => resolve(false)); answers.clear(); }
  else if (message.method === 'session/prompt') {
    cancelled = false;
    turn += 1;
    await (turn === 1 ? firstTurn() : laterTurn());
    reply({ stopReason: cancelled ? 'cancelled' : 'end_turn' });
  } else if (message.id !== undefined) send({ id: message.id, error: { code: -32601, message: 'The demo agent does not do that.' } });
}

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', data => {
  input += data;
  for (let end = input.indexOf('\n'); end >= 0; end = input.indexOf('\n')) {
    const line = input.slice(0, end).trim();
    input = input.slice(end + 1);
    if (line) void handle(JSON.parse(line));
  }
});
process.stdin.on('end', () => process.exit(0));
