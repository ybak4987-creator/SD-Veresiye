const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const api = read('api/push.ts');
const notifications = read('src/notifications.ts');
const app = read('src/App.tsx');
const serviceWorker = read('public/sw.js');
const vercel = JSON.parse(read('vercel.json'));

for (const route of ['push-status', 'push-config', 'push-subscribe', 'push-test', 'push-webhook']) {
  assert.ok(vercel.rewrites.some((item) => item.source === `/api/veresiye/${route}`), `missing Vercel rewrite: ${route}`);
}
for (const handler of ['handleStatus', 'handleTest', 'handleWebhook']) {
  assert.ok(api.includes(handler), `missing server handler: ${handler}`);
}
assert.ok(notifications.includes('subscribeToPush') && notifications.includes('sendTestPush'));
assert.ok(app.includes("import { collectDiagnostics, sendTestPush, subscribeToPush, type PushDiagnostic } from '@/notifications';"), 'customer app must import the notification helpers it renders');
const appShellMatch = serviceWorker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
assert.ok(appShellMatch, 'service worker app shell must be declared');
const appShellUrls = [...appShellMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
assert.equal(new Set(appShellUrls).size, appShellUrls.length, 'service worker precache must not contain duplicate URLs');
assert.ok(app.includes('function PushNotificationPanel') && app.includes('<PushNotificationPanel sessionToken={sessionToken} />'));
assert.ok(serviceWorker.includes("self.addEventListener('push'"));
assert.ok(serviceWorker.includes("self.addEventListener('notificationclick'"));
assert.ok(fs.existsSync(path.join(__dirname, '..', 'supabase/functions/veresiye-push-list/index.ts')));
assert.ok(fs.existsSync(path.join(__dirname, '..', 'supabase/functions/veresiye-push-subscribe/index.ts')));

console.log('PASS: notification UI, Service Worker, Vercel routes and Supabase Push Edge Function sources are connected.');
