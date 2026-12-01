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
assert.match(edge, /status: 410/);
assert.match(edge, /Yönetici erişimi bu müşteri portalında kapatılmıştır/);

console.log('PASS: SD Veresiye exposes customer-code login only; legacy administrator routes are closed.');
