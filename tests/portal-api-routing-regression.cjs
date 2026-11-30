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

for (const [file, functionName] of [
  ['api/portal-login.ts', 'veresiye-portal-login'],
  ['api/portal-admin.ts', 'veresiye-portal-admin'],
]) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert.match(source, /import proxyHandler from '\.\/veresiye\/\[function\]\.js'/, file + ' must reuse the hardened proxy');
  assert.ok(source.includes("function: '" + functionName + "'"), file + ' must pin the correct upstream function');
  assert.match(source, /await proxyHandler\(req, res\)/, file + ' must execute the proxy handler');
  assert.ok(config.functions[file], file + ' must have a configured Vercel function duration');
}

console.log('Veresiye static API routing regression: PASS');
