// Sends email through whichever provider is configured in server/.env.
//   BREVO_API_KEY + MAIL_FROM : HTTPS API, works where SMTP ports are blocked
//   SMTP_USER + SMTP_PASS     : any SMTP server (Gmail app password by default)
// With neither, local development shows the code on screen instead.
let override;
export const setMailSender = (fn) => { override = fn; }; // used by tests

export function mailMode() {
  if (override) return 'test';
  if (process.env.BREVO_API_KEY && process.env.MAIL_FROM) return 'brevo';
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return 'smtp';
  return process.env.USE_LOCAL_DB ? 'screen' : null;
}

const NAME = 'FurnitureHub';

export async function sendMail({ to, subject, text }) {
  const mode = mailMode();
  if (mode === 'test') return override({ to, subject, text });
  if (mode === 'screen') return console.log(`[email not configured] to ${to}: ${text}`);

  if (mode === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: { name: NAME, email: process.env.MAIL_FROM }, to: [{ email: to }], subject, textContent: text }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return undefined;
  }

  if (mode === 'smtp') {
    const { default: nodemailer } = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    await nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 15000,
    }).sendMail({ from: `${NAME} <${process.env.MAIL_FROM || process.env.SMTP_USER}>`, to, subject, text });
    return undefined;
  }

  throw new Error('No email provider is configured');
}
