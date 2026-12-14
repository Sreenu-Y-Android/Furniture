// Usage: npm run test-email -- you@example.com
import 'dotenv/config';
import { mailMode, sendMail } from './mail.js';

const to = process.argv[2];
if (!to || !['brevo', 'smtp'].includes(mailMode())) {
  console.error('Set BREVO_API_KEY and MAIL_FROM (or SMTP_USER and SMTP_PASS) in server/.env, then:');
  console.error('  npm run test-email -- you@example.com');
  process.exit(1);
}
try {
  await sendMail({ to, subject: 'FurnitureHub test', text: 'Email sending works.' });
  console.log(`Sent through ${mailMode()}. Check ${to}, including the spam folder.`);
} catch (err) {
  console.error('Failed:', err.message);
  process.exit(1);
}
