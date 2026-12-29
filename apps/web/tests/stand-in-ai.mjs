// Plays the part of OpenRouter in tests, so nothing is spent and no key is needed. Start the app with OPENROUTER_API_KEY=stand-in and AI_URL=http://127.0.0.1:3999.
import { createServer } from 'node:http';

const PLAIN = { whose: null, player: null, made: null, period: null, from_clock: null, to_clock: null, score: null, soon_after: null };
// It looks for made threes, then answers with the count it was given. Asked to lie, it makes a number up instead.
function reply(body) {
  // Shown film, it sees one play it is sure of and one it is not, in the first piece only.
  const said = body.messages[0].content;
  if (Array.isArray(said)) return { usage: { cost: .01 }, choices: [{ message: { role: 'assistant', content: JSON.stringify({ plays: [{ time: 10, team: 'A', number: '12', kind: 'three', made: true, sure: true }, { time: 20, team: 'B', number: null, kind: 'steal', made: null, sure: false }, { time: 25, team: 'B', number: '4', kind: 'two', made: false, sure: true }] }) } }] };
  const question = body.messages.find(m => m.role === 'user').content, got = body.messages.filter(m => m.role === 'tool').map(m => JSON.parse(m.content)).find(r => r.search);
  const [name, args] = !got ? ['find_plays', { ...PLAIN, what: 'three', made: true }]
    : ['answer', { text: question.includes('lie') ? 'They made 98 threes.' : `There were ${got.plays} made threes in this game. The first was by ${got.list[0].match(/\[\w+ \d+\]/)[0]}.`, searches: [got.search], plays: [] }];
  return { usage: { cost: .01 }, choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `c${body.messages.length}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] };
}
export async function standIn() {
  const sent = [];
  const server = createServer(async (req, res) => {
    let text = ''; for await (const c of req) text += c;
    if (req.headers.authorization !== 'Bearer stand-in') return res.writeHead(401).end('{"error":{"code":401}}');
    const body = JSON.parse(text); sent.push(body); res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply(body)));
  });
  await new Promise((r, no) => server.once('error', no).listen(3999, '127.0.0.1', r));
  return { sent, stop: () => new Promise(r => { server.close(r); server.closeAllConnections(); }) };
}
// Run by itself while a worker is watching film, because the test waits for the worker without answering anyone.
if (process.argv[1] === import.meta.filename) { await standIn(); console.log('ready'); }
