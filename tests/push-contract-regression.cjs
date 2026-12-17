const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const api = read('api/push.ts');
const notifications = read('src/notifications.ts');
const app = read('src/App.tsx');
const serviceWorker = read('public/sw.js');
const pushEdge = read('supabase/functions/veresiye-push-list/index.ts');
const returnMigration = read('database/migrations/20261217150000_veresiye_push_sale_returns.sql');
const vercel = JSON.parse(read('vercel.json'));

for (const route of ['push-status', 'push-config', 'push-subscribe', 'push-unsubscribe', 'push-test', 'push-webhook']) {
  assert.ok(vercel.rewrites.some((item) => item.source === `/api/veresiye/${route}`), `missing Vercel rewrite: ${route}`);
}
for (const handler of ['handleStatus', 'handleTest', 'handleWebhook']) {
  assert.ok(api.includes(handler), `missing server handler: ${handler}`);
}
assert.ok(notifications.includes('subscribeToPush') && notifications.includes('sendTestPush'));
assert.ok(notifications.includes('unsubscribeFromPush'));
assert.ok(api.includes('handleUnsubscribe') && api.includes("'unsubscribe'"));
assert.ok(api.includes('Bildirimler aktif edildi. MEYUBA Veresiye artık yeni alışveriş ve ödeme hareketlerini size bildirecek.'));
assert.ok(app.includes("import { collectDiagnostics, sendTestPush, subscribeToPush, unsubscribeFromPush, type PushDiagnostic } from '@/notifications';"), 'customer app must import the notification helpers it renders');
const appShellMatch = serviceWorker.match(/const APP_SHELL = \[([\s\S]*?)\];/);
assert.ok(appShellMatch, 'service worker app shell must be declared');
const appShellUrls = [...appShellMatch[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
assert.equal(new Set(appShellUrls).size, appShellUrls.length, 'service worker precache must not contain duplicate URLs');
assert.ok(app.includes('function PushNotificationPanel') && app.includes('<PushNotificationPanel sessionToken={sessionToken} />'));
assert.ok(app.includes('<BellOff size={19} />') && app.includes('handleUnsubscribe'));
const headerActionsAt = app.indexOf('<div className="customer-header-actions">');
const storeAt = app.indexOf('<div className="store-identity">', headerActionsAt);
const bellAt = app.indexOf('<PushNotificationPanel sessionToken={sessionToken} />', headerActionsAt);
const logoutAt = app.indexOf('<button className="header-logout"', headerActionsAt);
assert.ok(headerActionsAt >= 0 && storeAt < bellAt && bellAt < logoutAt, 'notification bell must sit in the top header immediately after Ferhat Büfe');
assert.ok(app.indexOf('<PushNotificationPanel sessionToken={sessionToken} />', app.indexOf('<main className="customer-main">')) < 0, 'notification panel must not sit under customer profile');
assert.ok(api.includes("['sales', 'customer_payments', 'sale_returns']"), 'webhook must accept sale_returns INSERT events');
assert.ok(pushEdge.includes('["sales","customer_payments","sale_returns"]'), 'Edge Function must validate sale_returns events');
assert.ok(pushEdge.includes('db.from("sale_returns")'), 'return notifications must resolve the inserted return row');
assert.ok(pushEdge.includes('["credit","split"].includes(String(sale.payment_method))'), 'return notifications must only follow returns that affect customer credit');
assert.ok(pushEdge.includes('eventKey=`sale_returns:${sale.id}:${refundTotal.toFixed(2)}`'), 'multiple returned items in one transaction must deduplicate to one notification');
assert.ok(pushEdge.includes('title="İade işlemi kaydedildi"'), 'return notifications must have a clear title');
assert.ok(returnMigration.includes('sd_veresiye_push_sale_returns_insert'), 'database migration must attach the generic push webhook to sale_returns');
assert.ok(returnMigration.includes("'sale_returns'::text"), 'push event constraint must allow sale_returns events');
assert.ok(serviceWorker.includes("self.addEventListener('push'"));
assert.ok(serviceWorker.includes("self.addEventListener('notificationclick'"));
assert.ok(fs.existsSync(path.join(__dirname, '..', 'supabase/functions/veresiye-push-list/index.ts')));
assert.ok(fs.existsSync(path.join(__dirname, '..', 'supabase/functions/veresiye-push-subscribe/index.ts')));


const styles = read('src/index.css');
const headerStackingRule = styles.match(/\.customer-header\s*\{\s*position:\s*relative;\s*z-index:\s*(\d+)/);
const mainStackingRule = styles.match(/\.customer-main\s*\{\s*position:\s*relative;\s*z-index:\s*(\d+)/);
const popoverStackingRule = styles.match(/\.push-menu-popover\s*\{[^}]*z-index:\s*(\d+)/);
assert.ok(headerStackingRule && mainStackingRule && popoverStackingRule, 'notification header, main and popover stacking rules must exist');
assert.ok(Number(headerStackingRule[1]) > Number(mainStackingRule[1]), 'notification header must stack above the customer profile/main content');
assert.ok(Number(popoverStackingRule[1]) > 0, 'notification popover must have its own positive stacking order');

console.log('PASS: notification UI, Service Worker, Vercel routes and Supabase Push Edge Function sources are connected.');
