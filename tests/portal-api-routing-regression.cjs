const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const rewrites = config.rewrites;
const fallbackIndex = rewrites.findIndex((item) => item.source === '/(.*)' && item.destination === '/index.html');
assert.ok(fallbackIndex >= 0, 'SPA fallback must be present');

const required = [
  ['/api/veresiye/health', '/api/portal-health'],
  ['/api/veresiye/veresiye-portal-login', '/api/portal-login'],
  ['/api/veresiye/veresiye-portal-admin', '/api/portal-admin'],
];
for (const [source, destination] of required) {
  const index = rewrites.findIndex((item) => item.source === source && item.destination === destination);
  assert.ok(index >= 0, source + ' must explicitly route to ' + destination);
  assert.ok(index < fallbackIndex, source + ' rewrite must run before the SPA fallback');
}
assert.ok(fallbackIndex > Math.max(...required.map(([source]) => rewrites.findIndex((item) => item.source === source))),
  'all API rewrites must precede the SPA fallback');

const loginRoute = fs.readFileSync(path.join(root, 'api/portal-login.ts'), 'utf8');
assert.match(loginRoute, /import proxyHandler from '\\.\/veresiye\/\\[function\\]\\.js'/);
assert.ok(loginRoute.includes("function: 'veresiye-portal-login'"));
assert.match(loginRoute, /await proxyHandler\\(req, res\\)/);
assert.ok(config.functions['api/portal-login.ts'], 'customer login proxy must have a configured function duration');

const adminRoute = fs.readFileSync(path.join(root, 'api/portal-admin.ts'), 'utf8');
assert.match(adminRoute, /status\\(410\\)/, 'legacy admin route must be disabled');
assert.doesNotMatch(adminRoute, /proxyHandler|functions\\/v1\\//, 'legacy admin route must not forward upstream');
console.log('Veresiye static API routing regression: PASS');
