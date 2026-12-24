// A test agent that speaks Codex app-server or generic ACP. Usage: node <this file> <plan.json>
// The plan is { protocol: 'codex' | 'acp', turns: [step, …], lateMs }. Each prompt runs the next step.
// It appends what it was asked to do to <plan.json>.log.
const fs = require('node:fs');
const readline = require('node:readline');

const planPath = process.argv[2];
const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
const acp = plan.protocol === 'acp';
const log = text => fs.appendFileSync(`${planPath}.log`, `${text}\n`);
const send = message => process.stdout.write(`${JSON.stringify(acp ? { jsonrpc: '2.0', ...message } : message)}\n`);
let count = 0;
let stopAcpTurn = null;
log('spawn');

function runTurn(message) {
  const step = plan.turns[count++] || 'hang';
  const id = `t${count}`;
  log(`prompt ${id} ${step}`);
  const refuse = () => send({ id: message.id, error: { code: -32000, message: 'usage limit reached' } });
  const end = acp
    ? status => send({ id: message.id, result: { stopReason: status === 'completed' ? 'end_turn' : 'cancelled' } })
    : status => send({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { id, status } } });
  if (step === 'refuse') return refuse();
  if (step === 'refuse-late') return void setTimeout(refuse, 1_300);
  if (!acp) {
    send({ id: message.id, result: { turn: { id } } });
    send({ method: 'turn/started', params: { threadId: 'thread-1', turn: { id, status: 'inProgress' } } });
  }
  if (step.startsWith('ask')) send({ method: 'item/commandExecution/requestApproval', id: 77, params: { reason: 'test' } });
  if (step === 'complete') setTimeout(() => end('completed'), 30);
  if (step.startsWith('say')) {
    const item = { type: 'agentMessage', id: 'message-1' };
    send({ method: 'item/started', params: { threadId: 'thread-1', turnId: id, item } });
    for (const delta of ['Fixed it.', ' Key sk-test', '-abcdefghijklmnop1234']) send({ method: 'item/agentMessage/delta', params: { threadId: 'thread-1', turnId: id, itemId: item.id, delta } });
    send({ method: 'item/completed', params: { threadId: 'thread-1', turnId: id, item } });
    if (step === 'say-complete') setTimeout(() => end('completed'), 30);
    if (step === 'say-fail') setTimeout(() => end('failed'), 30);
    if (step === 'say-exit') setTimeout(() => process.exit(3), 100);
  }
  if (step === 'command') {
    for (const method of ['item/started', 'item/completed']) send({ method, params: { threadId: 'thread-1', turnId: id, item: { type: 'commandExecution', id: 'command-1', command: 'secret command' } } });
    setTimeout(() => end('completed'), 30);
  }
  if (step === 'ask-complete') setTimeout(() => end('completed'), 60);
  if (step === 'ask-fail') setTimeout(() => end('failed'), 60);
  if (step === 'exit') setTimeout(() => process.exit(3), 100);
  if (step === 'exit-late') setTimeout(() => process.exit(3), 1_300);
  stopAcpTurn = () => end('interrupted');
}

readline.createInterface({ input: process.stdin }).on('line', line => {
  const message = JSON.parse(line);
  const reply = result => send({ id: message.id, result });
  switch (message.method) {
    case 'initialize': return reply(acp ? { protocolVersion: 1, agentCapabilities: { loadSession: true } } : { userAgent: 'test' });
    case 'account/read': return reply({ requiresOpenaiAuth: false });
    case 'model/list': return reply({ data: [] });
    case 'thread/start':
    case 'thread/resume': return reply({ thread: { id: 'thread-1' } });
    case 'session/new': return reply({ sessionId: 'session-1' });
    case 'session/load': return reply({});
    case 'turn/start':
    case 'session/prompt': return runTurn(message);
    case 'turn/interrupt':
      log(`stop ${message.params.turnId}`);
      reply({});
      return void setTimeout(() => send({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { id: message.params.turnId, status: 'interrupted' } } }), plan.lateMs || 0);
    case 'session/cancel':
      log('stop');
      return void setTimeout(() => stopAcpTurn?.(), 20);
  }
});
process.stdin.on('end', () => process.exit(0));
