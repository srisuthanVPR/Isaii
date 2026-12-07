const { spawn } = require('node:child_process');
const { mkdtemp, rm } = require('node:fs/promises');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const backendDir = path.resolve(__dirname, '..');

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
    socket.close();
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

async function runJest(uri) {
  const child = spawn(process.execPath, [
    require.resolve('jest/bin/jest'),
    '--runInBand',
    '--forceExit',
    ...process.argv.slice(2),
  ], {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: 'test', VERCEL: '', VERCEL_ENV: '', MONGO_TEST_URI: uri },
    stdio: 'inherit',
  });
  return (await childExit(child)) ?? 1;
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

    const ready = (async () => {
      const deadline = Date.now() + 15000;
      while (Date.now() < deadline) {
        if (await canConnect(port)) return true;
        await delay(100);
      }
      return false;
    })();
    const state = await Promise.race([ready, mongoExit]);
    if (state !== true) {
      if (state.error?.code === 'ENOENT') {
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
