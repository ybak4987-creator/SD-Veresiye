const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const app = read('src/App.tsx');
const client = read('src/lib/veresiye.ts');
const proxy = read('api/portal-admin.ts');
const edge = read('supabase/functions/veresiye-portal-admin/index.ts');

assert.match(app, /type View = 'customer-login' \| 'customer'/);
assert.match(app, /MÜŞTERİ GİRİŞİ/);
assert.match(app, /6 haneli giriş kodu/);
assert.doesNotMatch(app, /admin-login|handleAdminLogin|Yönetici girişi|mode="admin"|admin-entry-link/);
assert.doesNotMatch(client, /signInAdmin|invokePortalAdmin|loadAdminCustomers|revealCustomerCode|rotateCustomerCode/);
assert.match(proxy, /status\(410\)/);
assert.match(edge, /verify_staff_pin/, 'Yunus ProPOS must retain PIN-verified direct management access');
assert.match(edge, /\.eq\('role', 'admin'\)/, 'ProPOS management must require an active admin role');
assert.match(edge, /verifyAdminToken/, 'ProPOS management must use a signed session token');
assert.match(proxy, /status\(410\)/, 'the customer website admin endpoint must remain closed');

console.log('PASS: SD Veresiye exposes customer-code login only; legacy administrator routes are closed.');
