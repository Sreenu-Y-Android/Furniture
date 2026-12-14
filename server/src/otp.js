import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { mailMode, sendMail } from './mail.js';
import { Otp } from './models.js';
import { HttpError } from './util.js';

const VALID_MS = 10 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const PER_HOUR = 5;
const MAX_TRIES = 5;

const SUBJECTS = { register: 'Verify your email', login: 'Your sign-in code', reset: 'Reset your password' };

// Only a keyed hash of the code is stored.
const hash = (email, purpose, code) => createHmac('sha256', process.env.JWT_SECRET).update(`${email}|${purpose}|${code}`).digest('hex');

// `deliver` is false for unknown addresses: same limits and reply, but no mail.
export async function issueOtp(email, purpose, deliver = true) {
  const mode = mailMode();
  if (!mode) throw new HttpError(503, 'Email is not set up on the server yet');

  const now = Date.now();
  const old = await Otp.findOne({ email, purpose });
  if (old && now - old.sentAt < RESEND_MS) throw new HttpError(429, 'Wait a minute before asking for another code');
  const sameHour = old && now - old.windowStart < 3600_000;
  if (sameHour && old.sends >= PER_HOUR) throw new HttpError(429, 'Too many codes requested. Try again in an hour.');

  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const windowStart = sameHour ? old.windowStart : new Date(now);
  await Otp.updateOne(
    { email, purpose },
    {
      codeHash: hash(email, purpose, code),
      expiresAt: new Date(now + VALID_MS),
      purgeAt: new Date(windowStart.getTime() + 3600_000 + VALID_MS),
      sentAt: new Date(now),
      windowStart,
      sends: sameHour ? old.sends + 1 : 1,
      tries: 0,
    },
    { upsert: true },
  );
  if (!deliver) return { sent: true };

  try {
    await sendMail({
      to: email,
      subject: `${SUBJECTS[purpose]} – FurnitureHub`,
      text: `Your FurnitureHub code is ${code}. It is valid for 10 minutes. If you did not ask for it, ignore this email.`,
    });
  } catch (err) {
    console.error('Email failed:', err.message);
    await Otp.deleteOne({ email, purpose });
    throw new HttpError(502, 'We could not send the email. Try again shortly.');
  }
  return { sent: true, ...(mode === 'screen' && { devCode: code }) };
}

// Throws unless the code is right. Each code works once and allows a few attempts.
export async function useOtp(email, purpose, code) {
  const wrong = new HttpError(400, 'That code is wrong or has expired');
  const otp = await Otp.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: new Date() }, tries: { $lt: MAX_TRIES } },
    { $inc: { tries: 1 } },
  );
  if (!otp || !/^\d{6}$/.test(code) || !timingSafeEqual(Buffer.from(otp.codeHash), Buffer.from(hash(email, purpose, code)))) throw wrong;
  const used = await Otp.deleteOne({ _id: otp._id, codeHash: otp.codeHash });
  if (!used.deletedCount) throw wrong;
}
