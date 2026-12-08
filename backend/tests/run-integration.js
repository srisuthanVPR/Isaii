const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const backendDir = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const withLocalAi = args.includes('--with-local-ai');

function childExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
}

async function reservePort() {
  const socket = net.createServer();
  try {
    await new Promise((resolve, reject) => {
      socket.once('error', reject);
      socket.listen(0, '127.0.0.1', resolve);
    });
    return socket.address().port;
  } finally {
    await new Promise((resolve) => socket.close(resolve));
  }
}

function canConnect(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host: '127.0.0.1' });
    const finish = (connected) => {
      socket.destroy();
      resolve(connected);
    };
    socket.setTimeout(500, () => finish(false));
    socket.once('error', () => finish(false));
    socket.once('connect', () => finish(true));
  });
}

async function waitForPort(port, exit, timeoutMs) {
  const stop = new AbortController();
  try {
    const ready = (async () => {
      const deadline = Date.now() + timeoutMs;
      while (!stop.signal.aborted && Date.now() < deadline) {
        if (await canConnect(port)) return true;
        await delay(100, undefined, { signal: stop.signal });
      }
      return false;
    })();
    return await Promise.race([ready, exit]);
  } finally {
    stop.abort();
  }
}

async function runJest(uri) {
  const testEnv = {
    ...process.env,
    NODE_ENV: 'test',
    VERCEL: '',
    VERCEL_ENV: '',
    MONGO_URI: uri,
    MONGODB_URI: uri,
    MONGO_TEST_URI: uri,
    AI_SERVICE_URL: 'http://127.0.0.1:1',
    AI_SERVICE_API_KEY: randomBytes(32).toString('hex'),
    RUN_LOCAL_AI_INTEGRATION: withLocalAi ? '1' : '0',
  };

  let ai;
  let aiExit;
  try {
    if (withLocalAi) {
      const port = await reservePort();
      testEnv.AI_SERVICE_URL = 'http://127.0.0.1:' + port;
      ai = spawn(process.env.PYTHON_PATH || 'python', [
        '-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', String(port), '--log-level', 'warning',
      ], {
        cwd: path.resolve(backendDir, '../ai-service'),
        env: { ...testEnv, YOLO_WEIGHTS_PATH: '' },
        stdio: 'inherit',
        windowsHide: true,
      });
      aiExit = childExit(ai).then((code) => ({ code }), (error) => ({ error }));
      if (await waitForPort(port, aiExit, 30000) !== true) {
        throw new Error('Local FastAPI failed to start. Check Python and install ai-service requirements.');
      }
      const response = await fetch(testEnv.AI_SERVICE_URL + '/ai/health', {
        headers: { 'X-AI-Service-Key': testEnv.AI_SERVICE_API_KEY },
        signal: AbortSignal.timeout(3000),
      });
      const health = await response.json();
      if (!response.ok || health.service !== 'gramaforge-ai-service' || health.status !== 'ok') {
        throw new Error('Local FastAPI did not pass its authenticated health check.');
      }
      console.log('Using a local FastAPI instance for the authenticated waste integration test.');
    }

    const child = spawn(process.execPath, [
      require.resolve('jest/bin/jest'), '--runInBand', ...args.filter((arg) => arg !== '--with-local-ai'),
    ], { cwd: backendDir, env: testEnv, stdio: 'inherit' });
    return (await childExit(child)) ?? 1;
  } finally {
    if (ai?.pid && ai.exitCode === null && ai.signalCode === null) ai.kill();
    if (aiExit) await aiExit;
  }
}

async function main() {
  if (process.env.MONGO_TEST_URI) return runJest(process.env.MONGO_TEST_URI);

  // The only directory removed below is the absolute directory created by mkdtemp.
  const dbDir = await mkdtemp(path.join(os.tmpdir(), 'gramaforge-mongo-test-'));
  let mongo;
  let mongoExit;
  try {
    const port = await reservePort();
    mongo = spawn(process.env.MONGOD_PATH || 'mongod', [
      '--bind_ip', '127.0.0.1', '--port', String(port), '--dbpath', dbDir,
      '--logpath', path.join(dbDir, 'mongod.log'),
    ], { stdio: 'ignore', windowsHide: true });
    mongoExit = childExit(mongo).then((code) => ({ code }), (error) => ({ error }));

    const state = await waitForPort(port, mongoExit, 15000);
    if (state !== true) {
      if (state?.error?.code === 'ENOENT') {
        throw new Error('mongod is not on PATH. Set MONGOD_PATH or use a disposable MONGO_TEST_URI.');
      }
      throw new Error('Temporary MongoDB failed to start. Check mongod and available disk space.');
    }

    console.log('Using a temporary MongoDB instance for backend tests.');
    return await runJest('mongodb://127.0.0.1:' + port);
  } finally {
    if (mongo?.pid && mongo.exitCode === null && mongo.signalCode === null) mongo.kill();
    if (mongoExit) await mongoExit;
    await rm(dbDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

main().then((code) => {
  process.exitCode = code;
}).catch((error) => {
  console.error('[Backend test setup]', error.message);
  process.exitCode = 1;
});
