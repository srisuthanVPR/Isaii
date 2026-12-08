const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const { createRequire } = require('node:module');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { promisify } = require('node:util');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const express = require('express');
const { app, io } = require('../server');
const { connectDB, disconnectDB } = require('../config/db');
const { seedAll } = require('../seeds/seedData');

assert.match(process.env.MONGO_TEST_URI || '', /^mongodb:\/\/127\.0\.0\.1:\d+$/);
assert.ok(process.env.GRAMAFORGE_TEMP_MONGO, 'Run through the temporary MongoDB test runner');

const frontend = path.resolve(__dirname, '../../frontend');
const accounts = [
  ['superadmin', 'admin'], ['admin.erode', 'admin'], ['artisan1', 'artisan'],
  ['customer1', 'customer'], ['supplier1', 'supplier'],
];

async function until(read, description) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const value = await read();
    if (value) return value;
    await delay(100);
  }
  throw new Error('Timed out waiting for ' + description);
}

async function run() {
  const browserDir = await mkdtemp(path.join(tmpdir(), 'gramaforge-chrome-'));
  let chrome;
  let server;
  let socket;
  try {
    const frontendRequire = createRequire(path.join(frontend, 'package.json'));
    const vite = path.join(path.dirname(frontendRequire.resolve('vite/package.json')), 'bin/vite.js');
    const dist = path.join(browserDir, 'dist');
    await promisify(execFile)(process.execPath, [vite, 'build', '--outDir', dist], {
      cwd: frontend,
      env: { ...process.env, VITE_API_URL: '/api', VITE_SOCKET_URL: '', VITE_SAMPLE_WORKSPACE: '0' },
    });
    await connectDB(process.env.MONGO_TEST_URI, { dbName: 'gramaforge_browser' });
    await seedAll({ clearExisting: false });
    const site = express();
    site.use('/api', (req, res) => {
      req.url = '/api' + req.url;
      app(req, res);
    });
    site.use(express.static(dist));
    site.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
    server = await new Promise((resolve, reject) => {
      const listener = site.listen(0, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    chrome = spawn(process.env.CHROME_PATH || 'chrome', [
      '--headless', '--no-first-run', '--disable-background-networking',
      '--remote-debugging-port=0', '--user-data-dir=' + path.join(browserDir, 'profile'), 'about:blank',
    ], { stdio: 'ignore', windowsHide: true });
    let launchError;
    chrome.on('error', (error) => { launchError = error; });
    const debuggingPort = await until(async () => {
      if (launchError) throw launchError;
      if (chrome.exitCode !== null) throw new Error('Chrome exited with code ' + chrome.exitCode);
      return readFile(path.join(browserDir, 'profile', 'DevToolsActivePort'), 'utf8')
        .then((file) => Number(file.split('\n')[0])).catch(() => null);
    }, 'Chrome DevTools');
    const [page] = await (await fetch('http://127.0.0.1:' + debuggingPort + '/json/list', { signal: AbortSignal.timeout(5000) })).json();
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });

    let id = 0;
    let label = 'startup';
    const pending = new Map();
    const failures = [];
    const requests = [];
    socket.addEventListener('message', ({ data }) => {
      const event = JSON.parse(data);
      if (pending.has(event.id)) {
        const { resolve, reject } = pending.get(event.id);
        pending.delete(event.id);
        if (event.error) reject(new Error(event.error.message));
        else resolve(event.result);
      }
      const { method, params } = event;
      if (method === 'Runtime.exceptionThrown') {
        failures.push(label + ' JavaScript: ' + (params.exceptionDetails.exception?.description || params.exceptionDetails.text));
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        failures.push(label + ' console: ' + params.args.map((arg) => arg.value || arg.description).join(' '));
      }
      if (method === 'Network.responseReceived') {
        const { url, status } = params.response;
        if (!url.startsWith(base + '/api/')) return;
        requests.push({ path: new URL(url).pathname, status });
        if (status >= 400) failures.push(label + ' HTTP ' + status + ' ' + new URL(url).pathname);
      }
    });
    const call = (method, params) => new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || expression);
      return result.result.value;
    };
    async function navigate(route) {
      const navigation = await call('Page.navigate', { url: base + route });
      assert.equal(navigation.errorText, undefined, route);
      await until(() => evaluate(`location.pathname === ${JSON.stringify(route)} && document.querySelector('main h1, h1')?.textContent`), route).catch(async (error) => {
        console.error(await evaluate('location.href + String.fromCharCode(10) + document.body?.innerText.slice(0, 500)'), failures);
        throw error;
      });
      await delay(250);
    }
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map((method) => call(method)));
    const source = await readFile(path.join(frontend, 'src/App.jsx'), 'utf8');
    const paths = [...source.matchAll(/<Route path="([\w-]+)" element=/g)].map((match) => match[1]);
    const start = paths.indexOf('dashboard');
    const sections = paths.slice(start).join(',').split(/,(?=dashboard)/).map((section) => section.split(','));
    for (const route of ['/', '/login', '/register', '/verify']) {
      label = route;
      await navigate(route);
    }
    await call('Page.navigate', { url: base + '/admin/dashboard' });
    await until(() => evaluate(`location.pathname === '/login' && document.querySelector('#sign-in-email') !== null`), 'unauthenticated redirect');
    for (const [account, section] of accounts) {
      label = account + ' sign-in';
      await call('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
      await navigate('/login');
      await evaluate('sessionStorage.clear(); localStorage.clear()');
      await evaluate(`(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        for (const [selector, value] of [['#sign-in-email', '${account}@gramaforge.demo'], ['#sign-in-password', 'Demo@123']]) {
          const input = document.querySelector(selector);
          set.call(input, value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        document.querySelector('form').requestSubmit();
      })()`);
      await until(() => evaluate(`location.pathname === '/${section}/dashboard'`), label);
      const routes = sections[['admin', 'artisan', 'customer', 'supplier'].indexOf(section)];
      for (const name of routes.filter((route) => account === 'superadmin' || route !== 'users')) {
        label = account + ' /' + section + '/' + name;
        await navigate('/' + section + '/' + name);
        console.log('Rendered ' + label);
        if (account === 'supplier1' && name === 'catalogue') {
          await until(() => evaluate(`document.querySelector('form button[type="submit"]:not([disabled])') !== null`), 'supplier catalogue load');
          const before = requests.length;
          await evaluate(`(() => {
            const input = document.querySelector('input[placeholder="Material Name"]');
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Browser audit cotton');
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.form.requestSubmit();
          })()`);
          await until(() => requests.slice(before).some(({ path, status }) => path.endsWith('/catalogue') && status === 200), 'successful catalogue update');
          await until(() => evaluate(`document.body.innerText.includes('Browser audit cotton')`), 'saved catalogue item displayed');
        }
        if (account === 'superadmin' && name === 'waste') {
          await until(() => evaluate(`document.querySelector('form select[required]')?.options.length > 1`), 'waste cluster options');
          const before = requests.length;
          await evaluate(`(() => {
            const cluster = document.querySelector('form select[required]');
            cluster.value = [...cluster.options].find(option => option.textContent.includes('Erode')).value;
            cluster.dispatchEvent(new Event('change', { bubbles: true }));
          })()`);
          await evaluate(`document.querySelector('form').requestSubmit()`);
          await until(() => requests.slice(before).some(({ path, status }) => path === '/api/waste' && status === 201), 'successful waste record');
        }
        if (account === 'superadmin' && name === 'production') {
          await until(() => evaluate(`[...document.querySelectorAll('select')].some(select => [...select.options].some(option => option.textContent.includes('Erode')))`), 'optimizer cluster options');
          const before = requests.length;
          assert.equal(await evaluate(`(() => {
            const button = [...document.querySelectorAll('button')].find(item => item.textContent.includes('Optimize'));
            return button?.disabled;
          })()`), true, 'Optimize must require a cluster');
          await evaluate(`(() => {
            const button = [...document.querySelectorAll('button')].find(item => item.textContent.includes('Optimize'));
            const select = button.parentElement.parentElement.querySelector('select');
            select.value = [...select.options].find(option => option.textContent.includes('Erode')).value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
          })()`);
          await evaluate(`[...document.querySelectorAll('button')].find(item => item.textContent.includes('Optimize')).click()`);
          await until(() => requests.slice(before).some(({ path, status }) => path === '/api/production/optimize' && status === 200), 'successful production optimization');
        }
      }
      if (account !== 'superadmin') {
        label = account + ' denied Super Admin page';
        await call('Page.navigate', { url: base + '/admin/users' });
        await until(() => evaluate(`location.pathname === '/' && document.querySelector('h1') !== null`), label);
      }
    }
    assert.deepEqual([...new Set(failures)], []);
    console.log('Chrome route and sign-in smoke test passed for all five roles.');
  } finally {
    socket?.close();
    if (chrome?.pid && chrome.exitCode === null) {
      const exited = new Promise((resolve) => chrome.once('exit', resolve));
      chrome.kill();
      await Promise.race([exited, delay(3000)]);
    }
    server?.closeAllConnections();
    if (server) await new Promise((resolve) => server.close(resolve));
    await io.close();
    await disconnectDB();
    await rm(browserDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
