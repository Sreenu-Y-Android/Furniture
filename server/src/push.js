// Push notifications through Firebase Cloud Messaging. Off until configured:
//   FIREBASE_WEB_CONFIG  : the web app's config, as one line of JSON (public)
//   FIREBASE_VAPID_KEY   : Web Push certificate public key (public)
//   server/firebase-service-account.json : private key (secret, never commit)
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { User } from './models.js';

const keyFile = () => process.env.FIREBASE_SERVICE_ACCOUNT
  || fileURLToPath(new URL('../firebase-service-account.json', import.meta.url));

let override;
export const setPushSender = (fn) => { override = fn; }; // used by tests

export function webPushConfig() {
  const { FIREBASE_WEB_CONFIG: raw, FIREBASE_VAPID_KEY: vapidKey } = process.env;
  if (override) return { config: {}, vapidKey: 'test' };
  if (!raw || !vapidKey || !existsSync(keyFile())) return null;
  try {
    return { config: JSON.parse(raw), vapidKey };
  } catch {
    console.error('FIREBASE_WEB_CONFIG is not valid JSON');
    return null;
  }
}

let messaging;
async function send(message) {
  if (override) return override(message);
  if (!messaging) {
    const { cert, initializeApp } = await import('firebase-admin/app');
    const { getMessaging } = await import('firebase-admin/messaging');
    messaging = getMessaging(initializeApp({ credential: cert(keyFile()) }));
  }
  return messaging.sendEachForMulticast(message);
}

const DEAD = ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'];

// Best effort: a push failure must never break the action that caused it.
export async function push(userIds, title, body, link) {
  if (!webPushConfig()) return;
  try {
    const users = await User.find({ _id: { $in: userIds }, blocked: false }).select('+pushTokens');
    const tokens = users.flatMap((u) => u.pushTokens);
    if (!tokens.length) return;
    // Data-only, so our service worker decides how it looks.
    const result = await send({ tokens, data: { title, body: body || '', link: link || '/notifications' } });
    const dead = tokens.filter((_, i) => DEAD.includes(result?.responses?.[i]?.error?.code));
    if (dead.length) await User.updateMany({ pushTokens: { $in: dead } }, { $pull: { pushTokens: { $in: dead } } });
  } catch (err) {
    console.error('Push failed:', err.message);
  }
}
