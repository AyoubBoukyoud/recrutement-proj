const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, requires = {}, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports: module.exports, module, require: (name) => requires[name] ?? require(name), URL, process, console, ...globals });
  return module.exports;
}
test('all interface keys are translated, with matching interpolation variables', () => {
  const content = load('src/i18n/content.ts');
  let config;
  const i18n = { use() { return this; }, init(value) { config = value; } };
  load('src/i18n/index.ts', { i18next: i18n, 'react-i18next': { initReactI18next: {} }, './content': content });
  const en = config.resources.en.translation;
  for (const language of ['fr', 'ar', 'de']) {
    for (const [key, english] of Object.entries(en)) {
      const translated = config.resources[language].translation[key];
      assert.equal(typeof translated, 'string', `${language}:${key}`);
      assert.ok(translated.length, `${language}:${key} is empty`);
      const vars = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).filter((v) => !(language === 'ar' && key.endsWith('_one') && v === 'count')).sort();
      assert.deepEqual(vars(translated), vars(english), `${language}:${key} interpolation`);
      if (translated === english && !key.includes('placeholder')) {
        assert.equal(content.copyResources[language]?.[english], translated, `${language}:${key} has no explicit translation`);
      }
    }
  }
});
test('release builds reject absent, HTTP and local server URLs', () => {
  const configure = require('../app.config.js');
  const before = { ...process.env };
  try {
    process.env.EAS_BUILD_PROFILE = 'production';
    delete process.env.EXPO_PUBLIC_API_URL;
    assert.throws(configure, /EXPO_PUBLIC_API_URL/);
    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:8000/api';
    assert.throws(configure, /HTTPS/);
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.org/api';
    process.env.EXPO_PUBLIC_WEB_URL = 'https://example.org';
    const config = configure();
    assert.equal(config.ios.bundleIdentifier, config.android.package);
    assert.ok(config.plugins.includes('expo-secure-store'));
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});

test('offline writes are discarded on explicit sign-out', async () => {
  const storage = new Map();
  let writes = 0;
  const queue = load('src/lib/offlineQueue.web.ts', {
    '@react-native-community/netinfo': { fetch: async () => ({ isConnected: false }) },
    './api': { api: { request: async () => { writes++; } } },
    './tokenStore': { getToken: async () => 'account-a-token' },
  }, { localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } });
  await queue.queueOrSend('put', '/candidate/profile', { first_name: 'Account A' });
  assert.equal(queue.pendingCount(), 1);
  queue.clearPendingChanges();
  await queue.flushQueue();
  assert.equal(queue.pendingCount(), 0);
  assert.equal(writes, 0);
});
test('an in-flight flush stops when the signed-in account changes', async () => {
  const storage = new Map();
  let token = 'account-a-token';
  const calls = [];
  const queue = load('src/lib/offlineQueue.web.ts', {
    '@react-native-community/netinfo': { fetch: async () => ({ isConnected: false }) },
    './api': { api: { request: async (config) => { calls.push(config); token = 'account-b-token'; } } },
    './tokenStore': { getToken: async () => token },
  }, { localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } });
  await queue.queueOrSend('put', '/candidate/profile', { first_name: 'Account A' });
  await queue.queueOrSend('put', '/candidate/profile', { last_name: 'Second write' });
  await queue.flushQueue();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.Authorization, 'Bearer account-a-token');
  assert.equal(queue.pendingCount(), 1);
});
