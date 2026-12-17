import express from 'express';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'node:url';
import { renderEmail } from './email.js';

const {
  PORT = '3000',
  SMTP_HOST,
  SMTP_PORT = '465',
  SMTP_SECURE,
  SMTP_USER,
  SMTP_PASS,
  MAIL_TO = SMTP_USER,
  MAIL_FROM = SMTP_USER,
  TRUST_PROXY,
} = process.env;

const missing = Object.entries({ SMTP_HOST, SMTP_USER, SMTP_PASS }).filter(([, v]) => !v).map(([k]) => k);
if (missing.length) {
  console.error(`Missing SMTP settings: ${missing.join(', ')}. Copy .env.example to .env and fill it in.`);
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: SMTP_HOST,
  port: Number(SMTP_PORT),
  // 465 = implicit TLS; 587/25 = STARTTLS upgrade
  secure: SMTP_SECURE ? SMTP_SECURE === 'true' : Number(SMTP_PORT) === 465,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

transporter.verify().then(
  () => console.log(`SMTP ready (${SMTP_HOST}:${SMTP_PORT})`),
  (err) => console.error(`SMTP check failed: ${err.message}. The contact form will return errors until this is fixed.`),
);

// shortcut: in-memory rate limit, resets on restart and isn't shared across instances; move to Redis if you scale out.
const hits = new Map();
const LIMIT = 5, WINDOW_MS = 15 * 60 * 1000;
const rateLimit = (req, res, next) => {
  const now = Date.now();
  const recent = (hits.get(req.ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) return res.status(429).json({ error: 'Too many messages. Please try again later.' });
  recent.push(now);
  hits.set(req.ip, recent);
  next();
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const validate = (body) => {
  const name = str(body.name), email = str(body.email), subject = str(body.subject), message = str(body.message);
  if (!name || !email || !subject || !message) return { error: 'Please fill in all fields.' };
  if (name.length > 100 || subject.length > 150 || message.length > 5000) return { error: 'One of the fields is too long.' };
  if (email.length > 254 || !EMAIL_RE.test(email)) return { error: 'Please enter a valid email address.' };
  if (/[\r\n]/.test(name + subject)) return { error: 'Name and subject must be a single line.' };
  return { name, email, subject, message };
};

const app = express();
app.disable('x-powered-by');
if (TRUST_PROXY) app.set('trust proxy', 1); // behind Render/Railway/Nginx, so req.ip is the visitor, not the proxy

app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));

app.post('/api/contact', express.json({ limit: '20kb' }), rateLimit, async (req, res) => {
  if (str(req.body?.website)) return res.json({ ok: true }); // honeypot filled → bot; pretend success

  const data = validate(req.body || {});
  if (data.error) return res.status(400).json({ error: data.error });

  try {
    await transporter.sendMail({
      from: { name: 'Portfolio contact form', address: MAIL_FROM },
      to: MAIL_TO,
      replyTo: { name: data.name, address: data.email },
      ...renderEmail(data),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('sendMail failed:', err.message);
    res.status(502).json({ error: 'Message could not be sent right now. Please email me directly.' });
  }
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large' || err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  next(err);
});

// On Vercel the platform runs the exported app as a function and serves public/ from its CDN.
if (!process.env.VERCEL) app.listen(Number(PORT), () => console.log(`Portfolio running at http://localhost:${PORT}`));

export default app;
