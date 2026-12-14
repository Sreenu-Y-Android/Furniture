import { useState } from 'react';
import { api, useApi } from './api.js';
import { useStore } from './store.jsx';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function register({ config, vapidKey }) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Allow notifications in your browser settings');
  }
  // Loaded only when needed, to keep the app small.
  const [{ initializeApp, getApps }, { getMessaging, getToken }] = await Promise.all([
    import('firebase/app'),
    import('firebase/messaging'),
  ]);
  await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  const serviceWorkerRegistration = await navigator.serviceWorker.ready;
  const app = getApps()[0] || initializeApp(config);
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration });
  await api('/push/token', { method: 'POST', body: { token } });
  localStorage.setItem('fh.push', token);
}

// Hidden until the server has Firebase configured.
export function PushToggle() {
  const { setToast } = useStore();
  const setup = useApi('/push/config').data;
  const [on, setOn] = useState(() => Boolean(localStorage.getItem('fh.push')));
  const [busy, setBusy] = useState(false);
  if (!setup?.config) return null;
  if (!supported()) return <p className="pad muted">To get push notifications on iPhone, add this app to your Home Screen.</p>;

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        await api('/push/token', { method: 'DELETE', body: { token: localStorage.getItem('fh.push') } });
        localStorage.removeItem('fh.push');
      } else {
        await register(setup);
      }
      setOn(!on);
      setToast(on ? 'Push notifications turned off' : 'Push notifications turned on');
    } catch (err) {
      setToast(err.message);
    }
    setBusy(false);
  };

  return (
    <div className="pad">
      <button className="btn ghost wide" disabled={busy} onClick={toggle}>
        {on ? 'Turn off push notifications' : 'Turn on push notifications'}
      </button>
    </div>
  );
}
