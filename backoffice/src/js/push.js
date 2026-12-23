// New-brief alerts on this phone or computer. The browser keeps the subscription;
// the database keeps where to send it, for the signed-in member only.

/** True where this browser can show alerts. On iPhone that means the app opened from the home screen. */
export function pushSupported(win = globalThis) {
  return Boolean(win?.navigator && 'serviceWorker' in win.navigator && win.PushManager && win.Notification);
}

/** The public key, from its URL-safe base64 form, as the browser wants it. */
export function keyBytes(base64url) {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function subscribe({ registration, client, me, key, permission = () => Notification.requestPermission() }) {
  if (await permission() !== 'granted') throw new Error('Notifications are blocked for this app. Allow them in your phone or browser settings, then try again.');
  const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  const { endpoint, keys } = sub.toJSON();
  await client.from('push_subscriptions').delete().eq('endpoint', endpoint);
  const { error } = await client.from('push_subscriptions').insert({ endpoint, member_email: me, p256dh: keys.p256dh, auth: keys.auth });
  if (error) throw new Error(error.message || 'Alerts could not be turned on.');
}

export async function unsubscribe({ registration, client }) {
  const sub = await registration.pushManager.getSubscription();
  if (!sub) return;
  await client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export async function alertsOn(registration) {
  return Boolean(await registration?.pushManager?.getSubscription?.());
}
