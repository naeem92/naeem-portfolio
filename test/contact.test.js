// Runs server.js against a local fake SMTP server and checks the contact endpoint end to end.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';

const freePort = async () => {
  const s = net.createServer().listen(0);
  await once(s, 'listening');
  const { port } = s.address();
  s.close();
  return port;
};

const inbox = [];
let smtp, web, base;

before(async () => {
  smtp = new SMTPServer({
    disabledCommands: ['STARTTLS'],
    allowInsecureAuth: true,
    onAuth: (auth, session, cb) => (auth.username === 'u' && auth.password === 'p' ? cb(null, { user: 'u' }) : cb(new Error('bad auth'))),
    onData: (stream, session, cb) => simpleParser(stream).then((m) => { inbox.push(m); cb(); }, cb),
  });
  smtp.listen(0);
  await once(smtp.server, 'listening');

  const port = await freePort();
  base = `http://localhost:${port}`;
  web = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: String(port), SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.server.address().port), SMTP_SECURE: 'false', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_TO: 'owner@example.com', MAIL_FROM: 'site@example.com' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve) => web.stdout.on('data', (d) => String(d).includes('Portfolio running') && resolve()));
});

after(() => { web?.kill(); smtp?.close(); });

const post = (body) => fetch(`${base}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const valid = { name: 'Jane Doe', email: 'jane@company.com', subject: 'Hello', message: 'Interested in your <RAG> work & evals.' };

test('serves the site', async () => {
  const res = await fetch(base);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Send a message/);
  assert.equal((await fetch(`${base}/.env`)).status, 404);
  assert.equal((await fetch(`${base}/server.js`)).status, 404);
});

test('valid message is delivered via SMTP with reply-to set to the visitor', async () => {
  const res = await post(valid);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  const mail = inbox.at(-1);
  assert.equal(mail.to.text, 'owner@example.com');
  assert.equal(mail.replyTo.value[0].address, 'jane@company.com');
  assert.equal(mail.subject, '[Portfolio] Hello');
  // every field is in both the plain-text and the HTML version
  for (const line of ['Name:    Jane Doe', 'Email:   jane@company.com', 'Subject: Hello', 'Interested in your <RAG> work & evals.']) assert.ok(mail.text.includes(line), line);
  for (const part of ['Jane Doe', 'jane@company.com', 'Hello', 'Reply to Jane Doe']) assert.ok(mail.html.includes(part), part);
  // visitor input is escaped in the HTML
  assert.ok(mail.html.includes('Interested in your &lt;RAG&gt; work &amp; evals.'));
  assert.ok(!mail.html.includes('<RAG>'));
});

test('rejects bad input', async () => {
  assert.equal((await post({ ...valid, email: 'not-an-email' })).status, 400);
  assert.equal((await post({ ...valid, subject: 'a\r\nBcc: x@y.z' })).status, 400);
  assert.equal((await post({ ...valid, message: 'x'.repeat(5001) })).status, 400);
});

test('honeypot submissions are dropped silently', async () => {
  const before = inbox.length;
  const res = await post({ ...valid, website: 'http://spam.example' });
  assert.equal(res.status, 200);
  assert.equal(inbox.length, before);
});

test('rate limits after 5 messages per IP', async () => {
  // 1 valid + 3 invalid + 1 honeypot = 5 already counted → this 6th one is blocked
  const res = await post(valid);
  assert.equal(res.status, 429);
});
