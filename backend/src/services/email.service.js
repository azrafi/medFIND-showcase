/**
 * Member 2 - Email Notifications: delivery only. This is the only file that knows about EmailJS;
 * to change provider, replace postToEmailJs() and the settings it needs.
 *
 * Modes: "emailjs" sends for real (EMAIL_MODE=emailjs and all four keys set); anything else only logs.
 */
const env = require('../config/env');

const EMAILJS_URL = 'https://api.emailjs.com/api/v1.0/email/send';
const TIMEOUT_MS = 10000;
const SEND_GAP_MS = 1100; // EmailJS accepts 1 request per second
const REQUIRED = {
  serviceId: 'EMAILJS_SERVICE_ID',
  templateId: 'EMAILJS_TEMPLATE_ID',
  publicKey: 'EMAILJS_PUBLIC_KEY',
  privateKey: 'EMAILJS_PRIVATE_KEY',
};

const missingSettings = () => Object.keys(REQUIRED).filter((k) => !env.email[k]).map((k) => REQUIRED[k]);
const getMode = () => (env.email.mode === 'emailjs' && !missingSettings().length ? 'emailjs' : 'log');
/** Seeded demo accounts use this domain; nobody receives mail there, so it must never use up the quota. */
const isDemoAddress = (to) => /@example\.test$/i.test(to);

if (env.email.mode === 'emailjs' && missingSettings().length) {
  console.warn(`[email] EMAIL_MODE=emailjs but ${missingSettings().join(', ')} missing: emails are only logged`);
}

async function postToEmailJs({ to, subject, html }) {
  const { serviceId, templateId, publicKey, privateKey } = env.email;
  const res = await fetch(EMAILJS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      accessToken: privateKey,
      template_params: { to_email: to, subject, html },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`EmailJS answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

// One email at a time with a gap in between, because one event can cause several emails.
let queue = Promise.resolve();
function enqueue(task) {
  const result = queue.then(task);
  queue = result.catch(() => {}).then(() => new Promise((resolve) => { setTimeout(resolve, SEND_GAP_MS); }));
  return result;
}

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
function toText(html) {
  return html
    .replace(/<\/(p|tr|h1|div)>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e])
    .split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function logEmail({ to, subject, html }) {
  // verification and reset links are secrets, so production logs never contain the body
  const body = env.nodeEnv === 'production' ? [] : toText(html).map((line) => `    ${line}`);
  console.log([`[email:log] to=${to} subject="${subject}"`, ...body].join('\n'));
}

/** Sends (or logs) one email. Never rejects: problems are logged, and the private key is never printed. */
async function deliver({ to, subject, html }) {
  try {
    const mail = { to, subject: String(subject).replace(/\s+/g, ' ').trim(), html };
    if (getMode() === 'log' || isDemoAddress(to)) {
      logEmail(mail);
      return { sent: false, mocked: true };
    }
    await enqueue(() => postToEmailJs(mail));
    console.log(`[email] sent to=${to} subject="${mail.subject}"`);
    return { sent: true, mocked: false };
  } catch (err) {
    const key = env.email.privateKey;
    const reason = String((err && err.message) || err);
    console.error(`[email] failed to=${to} subject="${subject}": ${key ? reason.replaceAll(key, '***') : reason}`);
    return { sent: false, mocked: false };
  }
}

module.exports = { deliver, getMode };
