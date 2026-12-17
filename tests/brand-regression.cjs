const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const app = read('src/App.tsx');
const html = read('index.html');
const serviceWorker = read('public/sw.js');
const manifest = JSON.parse(read('public/manifest.webmanifest'));
const packageJson = JSON.parse(read('package.json'));

for (const asset of [
  'public/meyuba-logo-header.webp',
  'public/meyuba-app-icon-192.webp',
  'public/meyuba-app-icon-512.webp',
  'public/meyuba-maskable-icon-512.webp',
  'public/meyuba-apple-touch-icon.png',
]) {
  assert.equal(fs.existsSync(path.join(root, asset)), true, `Official MEYUBA asset missing: ${asset}`);
}
assert.ok(app.includes('src="/meyuba-logo-header.webp?v=20261217"'), 'The MEYUBA wordmark must appear in the portal.');
assert.ok(app.includes('src="/meyuba-app-icon-512.webp?v=20261217"'), 'Compact brand positions must use the MEYUBA app icon.');
assert.ok(!app.includes('silopi-dijital-logo.png') && !app.includes('src="/icon-512.png"'), 'Old Silopi logo paths must not be used by the UI.');
assert.ok(html.includes('href="/meyuba-app-icon-192.webp?v=20261217"'), 'Browser tab favicon must use the MEYUBA app icon.');
assert.ok(html.includes('href="/meyuba-apple-touch-icon.png?v=20261217"'), 'iPhone home-screen icon must use the MEYUBA icon.');
assert.ok(html.includes('content="/meyuba-logo-header.webp?v=20261217"'), 'Social preview must use the MEYUBA logo.');
assert.ok(html.includes('<title>MEYUBA Veresiye · Ferhat Büfe</title>'));
assert.ok(html.includes('content="MEYUBA Veresiye"'));
assert.ok(html.includes('mobile-web-app-capable'));
assert.ok(html.includes('apple-mobile-web-app-capable'));
assert.equal(manifest.name, 'MEYUBA Veresiye');
assert.equal(manifest.short_name, 'MEYUBA Veresiye');
assert.ok(manifest.icons.some((icon) => icon.src === '/meyuba-app-icon-192.webp?v=20261217'));
assert.ok(manifest.icons.some((icon) => icon.src === '/meyuba-app-icon-512.webp?v=20261217'));
assert.ok(manifest.icons.some((icon) => icon.src === '/meyuba-maskable-icon-512.webp?v=20261217' && icon.purpose === 'maskable'));
assert.ok(serviceWorker.includes('meyuba-veresiye-v16'), 'Service worker cache must be bumped for installed PWAs.');
assert.ok(serviceWorker.includes('meyuba-app-icon-192.webp'));
assert.ok(serviceWorker.includes('meyuba-logo-header.webp'));
assert.ok(!serviceWorker.includes('silopi-veresiye-v11') && !serviceWorker.includes("icon: '/icon-192.png'"));
assert.equal(packageJson.name, 'meyuba-veresiye', 'Package identity must use the MEYUBA product name.');
console.log('PASS: MEYUBA logo, browser icon, iOS/Android PWA icons, notification icon, metadata and cache refresh are connected.');
