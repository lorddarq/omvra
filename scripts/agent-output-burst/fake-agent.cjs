// A made-up ACP agent for verify-app.cjs. It contacts nothing and only streams numbered words.
// Usage: node fake-agent.cjs <steady|spike> <messages per second> <seconds>
const [mode, rate = '100', seconds = '60'] = process.argv.slice(2);
const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const chunk = text => ({ method: 'session/update', params: { sessionId: 'made-up', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } } } });
const tool = (id, status) => ({ method: 'session/update', params: { sessionId: 'made-up', update: { sessionUpdate: 'tool_call_update', toolCallId: id, kind: 'read', status } } });
let count = 0;
let prompt;
const word = () => `w${count++} `;
const finish = () => send({ id: prompt, result: { stopReason: 'end_turn' } });

function steady() {
  const started = Date.now();
  const total = Number(rate) * Number(seconds);
  let asked = false;
  const timer = setInterval(() => {
    const due = Math.min(total, Math.floor((Date.now() - started) / 1000 * Number(rate)));
    while (count < due) {
      send(chunk(word()));
      if (count % 250 === 0) { send(tool(`tool-${count}`, 'in_progress')); send(tool(`tool-${count}`, 'completed')); }
    }
    if (!asked && count >= total / 2) {
      asked = true;
      send({ id: 'ask-1', method: 'session/request_permission', params: { sessionId: 'made-up', toolCall: { title: `asked-at-${Date.now()}` }, options: [{ optionId: 'yes', name: 'Allow', kind: 'allow_once' }] } });
    }
    if (count >= total) { clearInterval(timer); finish(); }
  }, 5);
}
function spike() {
  // One provider write holding many messages, as after a stalled pipe.
  const lines = [];
  for (let index = 0; index < Number(rate); index += 1) lines.push(JSON.stringify({ jsonrpc: '2.0', ...chunk(word()) }));
  process.stdout.write(`${lines.join('\n')}\n`);
  setTimeout(finish, Number(seconds) * 1000);
}
let input = '';
process.stdin.on('data', data => {
  input += data;
  for (let end = input.indexOf('\n'); end >= 0; end = input.indexOf('\n')) {
    const message = JSON.parse(input.slice(0, end));
    input = input.slice(end + 1);
    if (message.method === 'initialize') send({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true } } });
    else if (message.method === 'session/new') send({ id: message.id, result: { sessionId: 'made-up' } });
    else if (message.method === 'session/prompt') { prompt = message.id; if (mode === 'steady') steady(); else spike(); }
  }
});
process.stdin.on('end', () => process.exit(0));
