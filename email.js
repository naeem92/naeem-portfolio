// Builds the notification email for a contact-form submission, styled like the site.
// Email clients ignore <style> and web fonts, so everything is inline with safe font stacks.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const C = { bg: '#0a0a0c', card: '#131317', inset: '#0f0f12', line: '#26262c', text: '#ededef', muted: '#9b9ba6', dim: '#6b6b76', accent: '#f0803c', accent2: '#ffb37a' };
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
const SERIF = "Georgia,'Times New Roman',serif";

const label = (t) => `<div style="font-family:${MONO};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${C.dim};padding-bottom:6px">${t}</div>`;
const field = (name, valueHtml) => `<tr><td style="padding:0 0 20px">${label(name)}<div style="font-family:${SANS};font-size:15px;line-height:1.6;color:${C.text}">${valueHtml}</div></td></tr>`;

export function renderEmail({ name, email, subject, message }, sentAt = new Date()) {
  const when = sentAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
  const replyHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Re: ${subject}`)}`;

  const text = [
    'New message from your portfolio contact form',
    '',
    `Name:    ${name}`,
    `Email:   ${email}`,
    `Subject: ${subject}`,
    `Sent:    ${when}`,
    '',
    'Message:',
    message,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.bg}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
    <tr><td style="padding:0 4px 20px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:34px;height:34px;background:${C.accent};border-radius:10px;text-align:center;vertical-align:middle;font-family:${SERIF};font-style:italic;font-size:22px;line-height:34px;color:${C.bg}">N</td>
        <td style="padding-left:10px;font-family:${SANS};font-size:16px;font-weight:600;color:${C.text}">Naeem</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:18px;padding:32px 30px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding-bottom:8px;font-family:${MONO};font-size:12px;color:${C.accent}">Contact form</td></tr>
        <tr><td style="padding-bottom:28px;font-family:${SANS};font-size:28px;line-height:1.2;font-weight:500;letter-spacing:-0.5px;color:${C.text}">New <span style="font-family:${SERIF};font-style:italic;font-weight:400;color:${C.accent2}">message</span>.</td></tr>
        ${field('Name', esc(name))}
        ${field('Email', `<a href="mailto:${esc(email)}" style="color:${C.accent2};text-decoration:none">${esc(email)}</a>`)}
        ${field('Subject', esc(subject))}
        <tr><td style="padding:0 0 28px">${label('Message')}
          <div style="background:${C.inset};border:1px solid ${C.line};border-radius:12px;padding:16px 18px;font-family:${SANS};font-size:15px;line-height:1.65;color:${C.text};white-space:pre-wrap;word-break:break-word">${esc(message)}</div>
        </td></tr>
        <tr><td>
          <a href="${esc(replyHref)}" style="display:inline-block;background:${C.accent};color:#140a03;font-family:${SANS};font-size:15px;font-weight:600;text-decoration:none;padding:13px 24px;border-radius:999px">Reply to ${esc(name)} &rarr;</a>
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:18px 4px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.dim}">Sent from your portfolio contact form &middot; ${esc(when)}<br>Hit reply to answer ${esc(name)} directly.</td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return { subject: `[Portfolio] ${subject}`, text, html };
}
